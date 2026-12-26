import { FunctionsHttpError } from "@supabase/supabase-js";
import type { PluggyAccount, PluggyTransaction } from "../../lib/pluggyImport";
import { getSupabaseClient } from "../supabaseClient";

interface PluggyStatus {
    connected: boolean;
    accounts: PluggyAccount[];
}

async function invoke<T>(body: Record<string, unknown>): Promise<T> {
    const { data, error } = await getSupabaseClient().functions.invoke("pluggy-pessoal", { body });
    if (error) {
        const detail = error instanceof FunctionsHttpError ? await error.context.json().catch(() => null) : null;
        throw new Error(detail?.error ?? "Não foi possível acessar o Open Finance agora.");
    }

    return data as T;
}

export const loadPluggyAccounts = () => invoke<PluggyStatus>({ action: "accounts" });

export const savePluggyConnection = (credentials: { clientId: string; clientSecret: string; itemIds: string[] }) =>
    invoke<PluggyStatus>({ action: "save", ...credentials });

export const addPluggyItems = (itemIds: string[]) => invoke<PluggyStatus>({ action: "add-items", itemIds });

export const loadPluggyTransactions = async (accountId: string, from: string) =>
    (await invoke<{ transactions: PluggyTransaction[] }>({ action: "transactions", accountId, from })).transactions;

export const disconnectPluggy = () => invoke<PluggyStatus>({ action: "disconnect" });
