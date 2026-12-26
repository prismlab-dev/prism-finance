// Proxy da Pluggy (uso pessoal): o Client Secret fica no banco e nunca volta ao navegador.
import { createClient } from "npm:@supabase/supabase-js@2";

const API = "https://api.pluggy.ai";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Credentials {
    client_id: string;
    client_secret: string;
    item_ids: string[];
}

class UserError extends Error {}

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function authenticate({ client_id, client_secret }: Credentials): Promise<string> {
    const response = await fetch(`${API}/auth`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId: client_id, clientSecret: client_secret }),
    });
    if (!response.ok) throw new UserError("A Pluggy recusou o Client ID ou o Client Secret.");
    return (await response.json()).apiKey;
}

async function pluggyGet(apiKey: string, path: string) {
    const response = await fetch(`${API}${path}`, { headers: { "X-API-KEY": apiKey } });
    if (!response.ok) throw new UserError(`A Pluggy respondeu com erro ${response.status}. Confira os IDs das conexões.`);
    return response.json();
}

async function listAccounts(apiKey: string, itemIds: string[]) {
    const pages = await Promise.all(itemIds.map(async (id) => {
        const [item, accounts] = await Promise.all([pluggyGet(apiKey, `/items/${id}`), pluggyGet(apiKey, `/accounts?itemId=${id}`)]);
        return accounts.results.map((account: Record<string, unknown>) => ({ ...account, bank: item.connector?.name }));
    }));
    return pages.flat().map((account) => ({
        id: account.id,
        type: account.type,
        name: account.marketingName || account.name,
        number: account.number ?? "",
        balance: account.balance,
        bank: account.bank ?? "",
    }));
}

// deno-lint-ignore no-explicit-any
function isSameOwner(item: any): boolean {
    const payer = item.paymentData?.payer?.documentNumber?.value;
    return Boolean(payer && payer === item.paymentData?.receiver?.documentNumber?.value) || /^same person transfer/i.test(item.category ?? "");
}

async function listTransactions(apiKey: string, accountId: string, from: string) {
    const results = [];
    let query: string | null = `?accountId=${accountId}&dateFrom=${from}`;
    // ponytail: teto de 20 páginas (10 mil lançamentos) por busca.
    for (let page = 0; query && page < 20; page++) {
        const body = await pluggyGet(apiKey, `/v2/transactions${query}`);
        results.push(...body.results);
        query = body.next;
    }
    return results.map((item) => ({
        id: item.id,
        date: item.date,
        description: item.description,
        amount: item.amount,
        type: item.type,
        status: item.status,
        installmentNumber: item.creditCardMetadata?.installmentNumber ?? null,
        totalInstallments: item.creditCardMetadata?.totalInstallments ?? null,
        purchaseDate: item.creditCardMetadata?.purchaseDate ?? null,
        // Só o resultado sai daqui: os documentos não vão para o navegador.
        sameOwner: isSameOwner(item),
    }));
}

Deno.serve(async (request) => {
    if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });

    try {
        const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const token = request.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
        const { data: auth } = await admin.auth.getUser(token);
        if (!auth.user) return json({ error: "Faça login novamente." }, 401);

        const table = admin.from("pluggy_connections");
        const input = await request.json();

        if (input.action === "disconnect") {
            const { error } = await table.delete().eq("user_id", auth.user.id);
            if (error) throw error;
            return json({ connected: false });
        }

        if (input.action === "save") {
            const credentials: Credentials = {
                client_id: String(input.clientId ?? "").trim(),
                client_secret: String(input.clientSecret ?? "").trim(),
                item_ids: Array.isArray(input.itemIds) ? input.itemIds.map(String) : [],
            };
            if (!credentials.client_id || !credentials.client_secret) throw new UserError("Informe o Client ID e o Client Secret.");
            if (credentials.item_ids.length < 1 || credentials.item_ids.length > 5 || !credentials.item_ids.every((id) => UUID.test(id))) {
                throw new UserError("Informe de 1 a 5 IDs de conexão válidos.");
            }
            // Só grava o que a Pluggy aceita.
            const accounts = await listAccounts(await authenticate(credentials), credentials.item_ids);
            const { error } = await table.upsert({ user_id: auth.user.id, ...credentials, updated_at: new Date().toISOString() });
            if (error) throw error;
            return json({ connected: true, accounts });
        }

        const { data: credentials, error } = await table.select("client_id, client_secret, item_ids").eq("user_id", auth.user.id).maybeSingle<Credentials>();
        if (error) throw error;
        if (!credentials) return json({ connected: false, accounts: [] });
        const apiKey = await authenticate(credentials);

        if (input.action === "add-items") {
            const itemIds = [...new Set([...credentials.item_ids, ...(Array.isArray(input.itemIds) ? input.itemIds.map(String) : [])])];
            if (itemIds.length > 5 || !itemIds.every((id) => UUID.test(id))) throw new UserError("São no máximo 5 conexões, com IDs válidos.");
            const accounts = await listAccounts(apiKey, itemIds);
            const update = await admin.from("pluggy_connections").update({ item_ids: itemIds, updated_at: new Date().toISOString() }).eq("user_id", auth.user.id);
            if (update.error) throw update.error;
            return json({ connected: true, accounts });
        }

        if (input.action === "accounts") {
            return json({ connected: true, accounts: await listAccounts(apiKey, credentials.item_ids) });
        }

        if (input.action === "transactions") {
            if (!UUID.test(input.accountId) || !/^\d{4}-\d{2}-\d{2}$/.test(input.from)) throw new UserError("Conta ou data inválida.");
            return json({ transactions: await listTransactions(apiKey, input.accountId, input.from) });
        }

        return json({ error: "Ação desconhecida." }, 400);
    } catch (error) {
        if (error instanceof UserError) return json({ error: error.message }, 400);
        console.error(error);
        return json({ error: "Não foi possível falar com a Pluggy agora." }, 500);
    }
});
