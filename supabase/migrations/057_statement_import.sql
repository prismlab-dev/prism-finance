-- Importação de extrato sem duplicar, com desfazer.
--
-- Identidade de uma linha = impressão digital do conteúdo (carteira, data, valor
-- com sinal, descrição normalizada) + número da ocorrência dentro do arquivo.
-- Duas compras iguais no mesmo dia são as ocorrências 1 e 2: as duas entram, e um
-- arquivo sobreposto que traz as mesmas duas volta a numerá-las 1 e 2.
--
-- A mesma função classifica as linhas na prévia e na importação; a importação roda
-- sob a trava de revisão e grava pela apply_finance_changes, então ledger, saldos,
-- tombstones, revisão e Realtime são os de qualquer outra gravação.
--
-- Os registros ficam fora do snapshot: só as RPCs abaixo gravam aqui.

create table public.finance_import_batches (
    user_id uuid not null references public.finance_owners(id) on delete cascade,
    id text not null,
    -- 'credit_card_invoice' fica reservado para a importação de faturas.
    source text not null check (source in ('bank_statement', 'credit_card_invoice')),
    wallet_id text,
    credit_card_id text,
    file_name text check (char_length(file_name) <= 200),
    revision bigint not null,
    imported_count integer not null check (imported_count > 0),
    created_at timestamptz not null default now(),
    undone_at timestamptz,
    removed_count integer,
    kept_count integer,
    primary key (user_id, id),
    foreign key (user_id, wallet_id) references public.wallets(user_id, id) on delete cascade,
    foreign key (user_id, credit_card_id) references public.credit_cards(user_id, id) on delete cascade,
    constraint finance_import_batches_target_check check (
        (source = 'bank_statement' and wallet_id is not null and credit_card_id is null)
        or (source = 'credit_card_invoice' and credit_card_id is not null and wallet_id is null)
    )
);

create index finance_import_batches_user_created_idx on public.finance_import_batches(user_id, created_at desc);

create table public.finance_import_rows (
    user_id uuid not null,
    fingerprint text not null,
    occurrence integer not null check (occurrence > 0),
    batch_id text not null,
    -- Sem FK de propósito: a linha sobrevive à exclusão da transação, para a
    -- reimportação saber que o usuário a apagou, e volta a valer se ela for restaurada.
    transaction_id text not null,
    -- Conteúdo da transação logo após a importação; diferente dele = editada.
    imported_state text not null,
    primary key (user_id, fingerprint, occurrence),
    unique (user_id, transaction_id),
    foreign key (user_id, batch_id) references public.finance_import_batches(user_id, id) on delete cascade
);

create index finance_import_rows_batch_idx on public.finance_import_rows(user_id, batch_id);

alter table public.finance_import_batches enable row level security;
alter table public.finance_import_rows enable row level security;
create policy "finance-import-batches-own-read" on public.finance_import_batches
    for select to authenticated using (user_id = auth.uid());
create policy "finance-import-rows-own-read" on public.finance_import_rows
    for select to authenticated using (user_id = auth.uid());
revoke all on public.finance_import_batches, public.finance_import_rows from anon, authenticated;
grant select on public.finance_import_batches, public.finance_import_rows to authenticated;

-- target_key separa os destinos: 'wallet:<id>' hoje, 'credit_card:<id>' para faturas.
create function public.finance_import_fingerprint(target_key text, entry_date date, signed_amount numeric, description text)
returns text
language sql
stable
set search_path = public, pg_temp
as $$
    select encode(sha256(convert_to(concat_ws(chr(31),
        'v1',
        target_key,
        to_char(entry_date, 'YYYY-MM-DD'),
        round(signed_amount * 100)::bigint::text,
        -- Sem acento, sem diferença de maiúsculas e com espaços simples.
        btrim(regexp_replace(lower(regexp_replace(normalize(coalesce(description, ''), NFD), '[\u0300-\u036f]', '', 'g')), '\s+', ' ', 'g'))
    ), 'UTF8')), 'hex');
$$;

-- Resumo do que o usuário pode editar. Usa valores efetivos, então regravar a
-- transação sem mudar nada não conta como edição; nomes desnormalizados ficam fora.
create function public.finance_import_transaction_state(owner_id uuid, target_transaction_id text)
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select md5(jsonb_build_object(
        'type', g.type,
        'mode', g.transaction_mode,
        'group_size', (select count(*) from public.transactions s where s.user_id = t.user_id and s.group_id = t.group_id),
        'amount', t.amount,
        'date', t.scheduled_date,
        'status', t.status,
        'paid_at', extract(epoch from t.paid_at),
        'title', coalesce(t.title, g.title),
        'notes', t.notes,
        'category', coalesce(t.category_id, g.category_id),
        'beneficiary', coalesce(t.beneficiary_id, g.beneficiary_id),
        'source_wallet', public.resolve_transaction_routing(t.source_wallet_id, g.source_wallet_id, t.routing_override),
        'destination_wallet', public.resolve_transaction_routing(t.destination_wallet_id, g.destination_wallet_id, t.routing_override),
        'credit_card', public.resolve_transaction_routing(t.credit_card_id, g.credit_card_id, t.routing_override),
        'invoice_payment', t.payment_for_invoice_id,
        'goal', t.goal_id,
        'team_expense', g.team_expense,
        'annotation', coalesce((select d.annotation from public.transaction_details d where d.user_id = t.user_id and d.transaction_id = t.id), ''),
        'attachments', (select jsonb_agg(a.id order by a.id) from public.transaction_attachments a where a.user_id = t.user_id and a.transaction_id = t.id),
        'tags', (select jsonb_agg(tt.tag_id order by tt.tag_id) from public.transaction_tags tt where tt.user_id = t.user_id and tt.transaction_id = t.id)
    )::text)
      from public.transactions t
      join public.transaction_groups g on g.user_id = t.user_id and g.id = t.group_id
     where t.user_id = owner_id and t.id = target_transaction_id;
$$;

-- Impressão digital, ocorrência e situação de cada linha diante do que já foi importado.
--   new       nunca importada (ou a importação dela foi desfeita)
--   imported  a transação existe, mesmo que tenha sido editada depois
--   deleted   importada e apagada pelo usuário
create function public.number_statement_rows(owner_id uuid, target_wallet_id text, statement_rows jsonb)
returns table(row_index integer, entry_date date, signed_amount numeric, description text, chosen boolean, fingerprint text, occurrence integer, status text)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    with parsed as (
        select (e.position - 1)::integer as row_index,
               (e.item ->> 'date')::date as entry_date,
               (e.item ->> 'amount')::numeric as signed_amount,
               e.item ->> 'description' as description,
               coalesce((e.item ->> 'import')::boolean, false) as chosen
          from jsonb_array_elements(statement_rows) with ordinality as e(item, position)
    ), fingerprinted as (
        select p.*, public.finance_import_fingerprint('wallet:' || target_wallet_id, p.entry_date, p.signed_amount, p.description) as fingerprint
          from parsed p
    ), numbered as (
        select f.*, row_number() over (partition by f.fingerprint order by f.row_index)::integer as occurrence
          from fingerprinted f
    )
    select n.row_index, n.entry_date, n.signed_amount, n.description, n.chosen, n.fingerprint, n.occurrence,
           case when r.transaction_id is null then 'new'
                when t.id is null then 'deleted'
                else 'imported' end
      from numbered n
      left join public.finance_import_rows r
        on r.user_id = owner_id and r.fingerprint = n.fingerprint and r.occurrence = n.occurrence
      left join public.transactions t on t.user_id = r.user_id and t.id = r.transaction_id;
$$;

-- Acrescenta possible_duplicate: linha nova parecida com uma transação sem impressão
-- digital (digitada à mão ou importada antes desta versão) na mesma carteira, com o
-- mesmo valor e a até 3 dias, o bastante para um pagamento de sexta lançado na segunda.
-- O par é um para um, do mais próximo ao mais distante: uma transação digitada não
-- segura duas linhas iguais do extrato.
create function public.classify_statement_rows(owner_id uuid, target_wallet_id text, statement_rows jsonb)
returns table(row_index integer, entry_date date, signed_amount numeric, description text, chosen boolean, fingerprint text, occurrence integer, status text, match_transaction_id text)
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
    pair record;
    matches jsonb := '{}'::jsonb;
    used_transactions text[] := '{}';
begin
    for pair in
        with wallet_entries as (
            select t.id, t.scheduled_date, (t.paid_at at time zone 'America/Sao_Paulo')::date as paid_date, side.signed_amount
              from public.transactions t
              join public.transaction_groups g on g.user_id = t.user_id and g.id = t.group_id
              cross join lateral (values
                  (public.resolve_transaction_routing(t.source_wallet_id, g.source_wallet_id, t.routing_override),
                   case when g.type = 'income' then abs(t.amount) else -abs(t.amount) end),
                  (case when g.type = 'transfer' then public.resolve_transaction_routing(t.destination_wallet_id, g.destination_wallet_id, t.routing_override) end,
                   abs(t.amount))
              ) as side(wallet_id, signed_amount)
             where t.user_id = owner_id
               and t.status in ('pending', 'paid')
               and side.wallet_id = target_wallet_id
               and public.resolve_transaction_routing(t.credit_card_id, g.credit_card_id, t.routing_override) is null
               and not exists (select 1 from public.finance_import_rows r where r.user_id = t.user_id and r.transaction_id = t.id)
        )
        select n.row_index, w.id as transaction_id
          from public.number_statement_rows(owner_id, target_wallet_id, statement_rows) n
          join wallet_entries w on w.signed_amount = n.signed_amount
         cross join lateral (select least(abs(w.scheduled_date - n.entry_date), abs(w.paid_date - n.entry_date)) as days) distance
         -- Linhas apagadas também ocupam o par delas, para não empurrá-lo a outra linha.
         where n.status <> 'imported' and distance.days <= 3
         order by distance.days, n.row_index, w.id
    loop
        if matches ? pair.row_index::text or pair.transaction_id = any(used_transactions) then
            continue;
        end if;
        matches := matches || jsonb_build_object(pair.row_index::text, pair.transaction_id);
        used_transactions := used_transactions || pair.transaction_id;
    end loop;

    return query
        select n.row_index, n.entry_date, n.signed_amount, n.description, n.chosen, n.fingerprint, n.occurrence,
               case when n.status = 'new' and matches ? n.row_index::text then 'possible_duplicate' else n.status end,
               matches ->> n.row_index::text
          from public.number_statement_rows(owner_id, target_wallet_id, statement_rows) n
         order by n.row_index;
end;
$$;

create function public.assert_statement_import_input(owner_id uuid, target_wallet_id text, statement_rows jsonb)
returns void
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
    if owner_id is null then
        raise exception 'FINANCE_AUTH_REQUIRED' using errcode = 'P0001';
    end if;
    if not exists (select 1 from public.wallets w where w.user_id = owner_id and w.id = target_wallet_id) then
        raise exception 'IMPORT_WALLET_NOT_FOUND' using errcode = 'P0002';
    end if;
    if jsonb_typeof(statement_rows) is distinct from 'array' then
        raise exception 'IMPORT_ROWS_INVALID' using errcode = '22023';
    end if;
    if jsonb_array_length(statement_rows) > 2000 then
        raise exception 'IMPORT_TOO_MANY_ROWS' using errcode = '22023';
    end if;
    if exists (
        select 1
          from jsonb_array_elements(statement_rows) e(item)
         where jsonb_typeof(e.item) is distinct from 'object'
            or coalesce(e.item ->> 'date', '') !~ '^\d{4}-\d{2}-\d{2}$'
            or jsonb_typeof(e.item -> 'amount') is distinct from 'number'
            or (e.item ->> 'amount')::numeric = 0
            or (e.item ->> 'amount')::numeric <> round((e.item ->> 'amount')::numeric, 2)
            or coalesce(btrim(e.item ->> 'description'), '') = ''
            or char_length(e.item ->> 'description') > 1000
    ) then
        raise exception 'IMPORT_ROWS_INVALID' using errcode = '22023';
    end if;
end;
$$;

-- Bloqueia a revisão do livro antes de qualquer decisão; a apply_finance_changes
-- refaz a mesma conferência na mesma transação.
create function public.lock_finance_revision(owner_id uuid, expected_revision bigint, client_id text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    current_revision bigint;
begin
    insert into public.finance_sync_state(user_id, revision, updated_at, updated_by)
    values (owner_id, 0, now(), client_id)
    on conflict (user_id) do nothing;
    select s.revision into current_revision from public.finance_sync_state s where s.user_id = owner_id for update;
    if current_revision is distinct from expected_revision then
        raise exception 'FINANCE_REVISION_CONFLICT:%', current_revision using errcode = 'P0001';
    end if;
end;
$$;

-- Prévia: não grava nada. A revisão é lida antes da classificação, então um commit
-- no meio do caminho vira conflito na importação, nunca uma prévia velha aceita.
create function public.preview_statement_import(target_wallet_id text, statement_rows jsonb, target_team_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
    owner_id uuid := auth.uid();
    current_revision bigint;
begin
    if target_team_id is not null then
        return public.run_as_team_finance_owner(target_team_id, array['owner', 'admin', 'member'], 'import_preview',
            jsonb_build_object('wallet_id', target_wallet_id, 'rows', statement_rows));
    end if;
    perform public.assert_statement_import_input(owner_id, target_wallet_id, statement_rows);
    select coalesce(max(s.revision), 0) into current_revision from public.finance_sync_state s where s.user_id = owner_id;

    return jsonb_build_object(
        'revision', current_revision,
        'rows', (
            select coalesce(jsonb_agg(jsonb_build_object(
                       'row_index', c.row_index,
                       'status', c.status,
                       'match', case when c.status = 'possible_duplicate' then (
                           select jsonb_build_object('title', coalesce(t.title, g.title), 'date', t.scheduled_date, 'status', t.status)
                             from public.transactions t
                             join public.transaction_groups g on g.user_id = t.user_id and g.id = t.group_id
                            where t.user_id = owner_id and t.id = c.match_transaction_id
                       ) end
                   ) order by c.row_index), '[]'::jsonb)
              from public.classify_statement_rows(owner_id, target_wallet_id, statement_rows) c
        )
    );
end;
$$;

-- Importa tudo ou nada. Linha nova entra; já importada nunca entra; possível
-- duplicada e apagada pelo usuário só entram com "import": true.
create function public.import_statement(
    expected_revision bigint,
    target_wallet_id text,
    statement_rows jsonb,
    defaults jsonb,
    statement_name text,
    client_id text,
    target_team_id uuid default null
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
    owner_id uuid := auth.uid();
    new_batch_id text := gen_random_uuid()::text;
    planned jsonb;
    planned_count integer;
    already_imported integer;
    left_out integer;
    commit_result jsonb;
    committed_revision bigint;
begin
    if target_team_id is not null then
        return public.run_as_team_finance_owner(target_team_id, array['owner', 'admin', 'member'], 'import_commit',
            jsonb_build_object('expected_revision', expected_revision, 'wallet_id', target_wallet_id, 'rows', statement_rows,
                'defaults', defaults, 'name', statement_name, 'client_id', client_id));
    end if;
    perform public.assert_statement_import_input(owner_id, target_wallet_id, statement_rows);
    perform public.lock_finance_revision(owner_id, expected_revision, client_id);

    select coalesce(jsonb_agg(jsonb_build_object(
               -- O índice no id mantém a ordem do arquivo entre lançamentos do mesmo dia.
               'id', 'tx-import-' || new_batch_id || '-' || lpad(c.row_index::text, 4, '0'),
               'date', c.entry_date, 'amount', c.signed_amount, 'description', c.description,
               'fingerprint', c.fingerprint, 'occurrence', c.occurrence
           ) order by c.row_index) filter (where c.status = 'new' or (c.status <> 'imported' and c.chosen)), '[]'::jsonb),
           count(*) filter (where c.status = 'imported'),
           count(*) filter (where c.status in ('possible_duplicate', 'deleted') and not c.chosen)
      into planned, already_imported, left_out
      from public.classify_statement_rows(owner_id, target_wallet_id, statement_rows) c;

    planned_count := jsonb_array_length(planned);
    if planned_count = 0 then
        return jsonb_build_object('batch_id', null, 'revision', expected_revision, 'imported', 0,
            'already_imported', already_imported, 'left_out', left_out);
    end if;

    -- Mesmos campos que o app grava ao criar uma transação única e paga na carteira.
    commit_result := public.apply_finance_changes(expected_revision, (
        with entries as (
            select p.id, p.date, abs(p.amount) as amount, btrim(p.description) as description,
                   case when p.amount > 0 then 'income' else 'expense' end as type
              from jsonb_to_recordset(planned) as p(id text, date date, amount numeric, description text)
        )
        select jsonb_build_object(
            'protocol_version', 2,
            'deletes', '[]'::jsonb,
            'upserts', jsonb_build_object(
                'transaction_groups', jsonb_agg(jsonb_build_object(
                    'id', 'group-' || e.id,
                    'beneficiary_id', b.id, 'beneficiary_name', coalesce(b.name, 'Eu'),
                    'category_id', c.id, 'category_name', coalesce(parent.name, c.name, 'Sem categoria'),
                    'subcategory_name', case when parent.id is not null then c.name end,
                    'title', e.description, 'notes', e.description, 'type', e.type, 'transaction_mode', 'single',
                    'total_amount', e.amount, 'source_wallet_id', target_wallet_id, 'created_at', now()
                )),
                'transactions', jsonb_agg(jsonb_build_object(
                    'id', e.id, 'group_id', 'group-' || e.id, 'amount', e.amount, 'scheduled_date', e.date,
                    'status', 'paid', 'paid_at', (e.date + time '12:00') at time zone 'America/Sao_Paulo',
                    'notes', e.description, 'created_at', now()
                ))
            )
        )
          from entries e
          left join public.categories c on c.user_id = owner_id and c.type = e.type
               and c.id = case when e.type = 'income' then defaults ->> 'income_category_id' else defaults ->> 'expense_category_id' end
          left join public.categories parent on parent.user_id = owner_id and parent.id = c.parent_id
          left join public.beneficiaries b on b.user_id = owner_id and b.id = defaults ->> 'beneficiary_id'
    ), client_id);
    committed_revision := (commit_result ->> 'revision')::bigint;

    insert into public.finance_import_batches(user_id, id, source, wallet_id, file_name, revision, imported_count)
    values (owner_id, new_batch_id, 'bank_statement', target_wallet_id, nullif(left(btrim(statement_name), 200), ''), committed_revision, planned_count);

    -- Só sobra registro aqui para linhas apagadas que o usuário pediu de volta;
    -- qualquer outra repetição esbarra na chave primária e desfaz tudo.
    delete from public.finance_import_rows r
     using jsonb_to_recordset(planned) as p(fingerprint text, occurrence integer)
     where r.user_id = owner_id and r.fingerprint = p.fingerprint and r.occurrence = p.occurrence
       and not exists (select 1 from public.transactions t where t.user_id = owner_id and t.id = r.transaction_id);
    insert into public.finance_import_rows(user_id, fingerprint, occurrence, batch_id, transaction_id, imported_state)
    select owner_id, p.fingerprint, p.occurrence, new_batch_id, p.id, public.finance_import_transaction_state(owner_id, p.id)
      from jsonb_to_recordset(planned) as p(id text, fingerprint text, occurrence integer);

    return jsonb_build_object('batch_id', new_batch_id, 'revision', committed_revision, 'imported', planned_count,
        'already_imported', already_imported, 'left_out', left_out);
end;
$$;

-- Desfaz uma importação: apaga o que ela criou e continua intacto, mantém o que foi
-- editado. As linhas mantidas seguem registradas (não duplicam ao reimportar); as
-- outras são liberadas, inclusive as que o usuário já tinha apagado.
create function public.undo_statement_import(expected_revision bigint, target_batch_id text, client_id text, target_team_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
declare
    owner_id uuid := auth.uid();
    batch public.finance_import_batches;
    removable text[];
    kept integer;
    committed_revision bigint := expected_revision;
begin
    if target_team_id is not null then
        return public.run_as_team_finance_owner(target_team_id, array['owner', 'admin', 'member'], 'import_undo',
            jsonb_build_object('expected_revision', expected_revision, 'batch_id', target_batch_id, 'client_id', client_id));
    end if;
    if owner_id is null then
        raise exception 'FINANCE_AUTH_REQUIRED' using errcode = 'P0001';
    end if;
    perform public.lock_finance_revision(owner_id, expected_revision, client_id);

    select * into batch from public.finance_import_batches b where b.user_id = owner_id and b.id = target_batch_id;
    if not found then
        raise exception 'IMPORT_BATCH_NOT_FOUND' using errcode = 'P0002';
    end if;
    if batch.undone_at is not null then
        raise exception 'IMPORT_ALREADY_UNDONE' using errcode = '22023';
    end if;

    select coalesce(array_agg(r.transaction_id) filter (where s.state = r.imported_state), '{}'),
           count(*) filter (where s.state <> r.imported_state)
      into removable, kept
      from public.finance_import_rows r
      cross join lateral (select public.finance_import_transaction_state(owner_id, r.transaction_id) as state) s
     where r.user_id = owner_id and r.batch_id = target_batch_id and s.state is not null;

    if cardinality(removable) > 0 then
        committed_revision := (public.apply_finance_changes(expected_revision, jsonb_build_object(
            'protocol_version', 2,
            'upserts', '{}'::jsonb,
            'deletes', (
                select jsonb_agg(d.entry)
                  from public.transactions t
                  cross join lateral (values
                      (jsonb_build_object('entity_type', 'transaction', 'entity_id', t.id)),
                      (jsonb_build_object('entity_type', 'transaction_group', 'entity_id', t.group_id))
                  ) as d(entry)
                 where t.user_id = owner_id and t.id = any(removable)
            )
        ), client_id) ->> 'revision')::bigint;
    end if;

    delete from public.finance_import_rows r
     where r.user_id = owner_id and r.batch_id = target_batch_id
       and not exists (select 1 from public.transactions t where t.user_id = owner_id and t.id = r.transaction_id);
    update public.finance_import_batches b
       set undone_at = now(), removed_count = cardinality(removable), kept_count = kept
     where b.user_id = owner_id and b.id = target_batch_id;

    return jsonb_build_object('revision', committed_revision, 'removed', cardinality(removable), 'kept', kept);
end;
$$;

create function public.list_statement_imports(target_team_id uuid default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, pg_temp
as $$
begin
    if target_team_id is not null then
        return public.run_as_team_finance_owner(target_team_id, array['owner', 'admin', 'member', 'viewer'], 'import_list', '{}'::jsonb);
    end if;
    return (
        select coalesce(jsonb_agg(to_jsonb(recent) - 'user_id' order by recent.created_at desc), '[]'::jsonb)
          from (
              select * from public.finance_import_batches b
               where b.user_id = auth.uid() and b.source = 'bank_statement'
               order by b.created_at desc
               limit 10
          ) recent
    );
end;
$$;

-- Mesmo corpo da migration 034, com as chamadas de importação.
create or replace function public.run_as_team_finance_owner(target_team_id uuid, allowed_roles text[], call text, args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    caller_id uuid := auth.uid();
    result jsonb;
begin
    if caller_id is null then
        raise exception 'TEAM_AUTH_REQUIRED' using errcode = '42501';
    end if;
    if not coalesce(public.current_team_role(target_team_id) = any(allowed_roles), false) then
        raise exception 'TEAM_FINANCE_FORBIDDEN' using errcode = '42501';
    end if;

    perform set_config('request.jwt.claim.sub', target_team_id::text, true);
    if call = 'snapshot' then
        result := public.load_finance_snapshot();
    elsif call = 'changes' then
        result := public.load_finance_changes((args ->> 'since_revision')::bigint, (args ->> 'revision_limit')::integer);
    elsif call = 'apply' then
        result := public.apply_finance_changes((args ->> 'expected_revision')::bigint, args -> 'changes', args ->> 'client_id');
    elsif call = 'import_preview' then
        result := public.preview_statement_import(args ->> 'wallet_id', args -> 'rows');
    elsif call = 'import_commit' then
        result := public.import_statement((args ->> 'expected_revision')::bigint, args ->> 'wallet_id', args -> 'rows',
            args -> 'defaults', args ->> 'name', args ->> 'client_id');
    elsif call = 'import_undo' then
        result := public.undo_statement_import((args ->> 'expected_revision')::bigint, args ->> 'batch_id', args ->> 'client_id');
    elsif call = 'import_list' then
        result := public.list_statement_imports();
    else
        raise exception 'TEAM_FINANCE_CALL_INVALID' using errcode = '22023';
    end if;
    perform set_config('request.jwt.claim.sub', caller_id::text, true);
    return result;
end;
$$;

-- "revoke from public" não remove o EXECUTE que o Supabase concede a anon/authenticated.
revoke all on function public.finance_import_fingerprint(text, date, numeric, text) from public, anon, authenticated;
revoke all on function public.finance_import_transaction_state(uuid, text) from public, anon, authenticated;
revoke all on function public.number_statement_rows(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.classify_statement_rows(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.assert_statement_import_input(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.lock_finance_revision(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.run_as_team_finance_owner(uuid, text[], text, jsonb) from public, anon, authenticated;
revoke all on function public.preview_statement_import(text, jsonb, uuid) from public, anon, authenticated;
revoke all on function public.import_statement(bigint, text, jsonb, jsonb, text, text, uuid) from public, anon, authenticated;
revoke all on function public.undo_statement_import(bigint, text, text, uuid) from public, anon, authenticated;
revoke all on function public.list_statement_imports(uuid) from public, anon, authenticated;
grant execute on function public.preview_statement_import(text, jsonb, uuid) to authenticated;
grant execute on function public.import_statement(bigint, text, jsonb, jsonb, text, text, uuid) to authenticated;
grant execute on function public.undo_statement_import(bigint, text, text, uuid) to authenticated;
grant execute on function public.list_statement_imports(uuid) to authenticated;

notify pgrst, 'reload schema';
