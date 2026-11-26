-- Two devices completing the same goal would record two purchases. Once a goal
-- is completed, only its own completion may be edited; reopen it first.
create or replace function public.guard_goal_double_completion()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
    if old.status = 'completed' and new.status = 'completed'
       and new.completion_transaction_id is distinct from old.completion_transaction_id then
        raise exception 'GOAL_ALREADY_COMPLETED' using errcode = '23514';
    end if;
    return new;
end;
$$;

create trigger wish_items_guard_double_completion before update on public.wish_items
    for each row execute function public.guard_goal_double_completion();
