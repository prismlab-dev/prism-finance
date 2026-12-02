import type { Session, User, UserIdentity } from "@supabase/supabase-js";
import type { AppUser } from "../../auth/appUser";
import { savePostLoginPath } from "../../auth/postLoginRedirect";
import { getSupabaseClient } from "../supabaseClient";

function redirectWithPurpose(link: "signup" | "recovery"): string {
    return `${window.location.origin}/?link=${link}`;
}

function asOptionalString(value: unknown): string | null {
    return typeof value === "string" && value.trim() ? value.trim() : null;
}

function resolveProviderData(user: User): AppUser["providerData"] {
    const providerIds = new Set<string>();

    user.identities?.forEach((identity) => {
        if (identity.provider) {
            providerIds.add(identity.provider === "email" ? "password" : identity.provider);
        }
    });

    const providers = Array.isArray(user.app_metadata.providers) ? user.app_metadata.providers : [];
    providers.forEach((provider) => {
        if (typeof provider === "string" && provider.trim()) {
            providerIds.add(provider === "email" ? "password" : provider);
        }
    });

    if (providerIds.size === 0 && user.email) {
        providerIds.add("password");
    }

    return Array.from(providerIds).map((providerId) => ({ providerId }));
}

export function mapSupabaseUser(user: User | null | undefined): AppUser | null {
    if (!user) {
        return null;
    }

    return {
        uid: user.id,
        email: user.email?.trim() || null,
        displayName: asOptionalString(user.user_metadata.display_name) ?? asOptionalString(user.user_metadata.name),
        photoURL: asOptionalString(user.user_metadata.photo_url) ?? asOptionalString(user.user_metadata.avatar_url),
        providerData: resolveProviderData(user),
        metadata: {
            creationTime: user.created_at,
        },
    };
}

export function mapSupabaseSession(session: Session | null): AppUser | null {
    return mapSupabaseUser(session?.user);
}

export async function signInWithEmail(email: string, password: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.signInWithPassword({
        email,
        password,
    });

    if (error) {
        throw error;
    }
}

/** Retorna true quando o Supabase exige confirmação de e-mail antes do primeiro login. */
export async function signUpWithEmail(email: string, password: string): Promise<boolean> {
    const { data, error } = await getSupabaseClient().auth.signUp({
        email,
        password,
        options: { emailRedirectTo: redirectWithPurpose("signup") },
    });

    if (error) {
        throw error;
    }

    // Com confirmação ligada, o Supabase não acusa e-mail existente: devolve um usuário sem identidades.
    if (data.user?.identities?.length === 0) {
        throw new Error("User already registered");
    }

    return data.session === null;
}

export async function resendSignUpConfirmation(email: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.resend({
        type: "signup",
        email,
        options: { emailRedirectTo: redirectWithPurpose("signup") },
    });

    if (error) {
        throw error;
    }
}

export async function signInWithGoogle(): Promise<void> {
    // O OAuth volta sempre à raiz; guarda o destino (ex.: link compartilhado) para retomar depois do login.
    savePostLoginPath(`${window.location.pathname}${window.location.search}${window.location.hash}`);
    const { error } = await getSupabaseClient().auth.signInWithOAuth({
        provider: "google",
        options: {
            redirectTo: window.location.origin,
            scopes: "openid email profile",
            queryParams: {
                prompt: "select_account",
            },
        },
    });

    if (error) {
        throw error;
    }
}

export async function signOutSupabase(): Promise<void> {
    // Só este dispositivo: o escopo global derrubaria as sessões dos outros aparelhos.
    const { error } = await getSupabaseClient().auth.signOut({ scope: "local" });

    if (error) {
        throw error;
    }
}

export async function updateSupabaseProfile(params: { displayName: string; photoURL: string | null; photoPublicId?: string | null }): Promise<AppUser | null> {
    const { data, error } = await getSupabaseClient().auth.updateUser({
        data: {
            display_name: params.displayName,
            name: params.displayName,
            photo_url: params.photoURL,
            avatar_url: params.photoURL,
            photo_public_id: params.photoPublicId ?? null,
        },
    });

    if (error) {
        throw error;
    }

    return mapSupabaseUser(data.user);
}

export async function updateSupabasePassword(params: { email: string; currentPassword: string; newPassword: string }): Promise<void> {
    await signInWithEmail(params.email, params.currentPassword);
    const { error } = await getSupabaseClient().auth.updateUser({
        password: params.newPassword,
    });

    if (error) {
        throw error;
    }
}

export async function setSupabasePassword(newPassword: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.updateUser({
        password: newPassword,
    });

    if (error) {
        throw error;
    }
}

export async function sendSupabasePasswordReset(email: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.resetPasswordForEmail(email, {
        redirectTo: redirectWithPurpose("recovery"),
    });

    if (error) {
        throw error;
    }
}

export async function listSupabaseIdentities(): Promise<UserIdentity[]> {
    const { data, error } = await getSupabaseClient().auth.getUserIdentities();

    if (error) {
        throw error;
    }

    return data.identities;
}

/** Vincula o Google à conta logada; redireciona para o Google e volta às configurações. */
export async function linkGoogleIdentity(): Promise<void> {
    const { error } = await getSupabaseClient().auth.linkIdentity({
        provider: "google",
        options: {
            redirectTo: `${window.location.origin}/configuracoes`,
            scopes: "openid email profile",
            queryParams: {
                prompt: "select_account",
            },
        },
    });

    if (error) {
        throw error;
    }
}

export async function unlinkSupabaseIdentity(identity: UserIdentity): Promise<void> {
    const { error } = await getSupabaseClient().auth.unlinkIdentity(identity);

    if (error) {
        throw error;
    }
}

/** Pede a troca de e-mail; só vale depois que o usuário confirma pelo link enviado. */
export async function requestSupabaseEmailChange(newEmail: string): Promise<void> {
    const { error } = await getSupabaseClient().auth.updateUser(
        { email: newEmail },
        { emailRedirectTo: `${window.location.origin}/configuracoes` }
    );

    if (error) {
        throw error;
    }
}

/** Apaga a conta logada e todos os dados dela no servidor; depois encerra a sessão local. */
export async function deleteOwnSupabaseAccount(): Promise<void> {
    const client = getSupabaseClient();
    const { error } = await client.rpc("delete_own_account");

    if (error) {
        throw error;
    }

    // A sessão já não existe no servidor; limpa só a local.
    await client.auth.signOut({ scope: "local" });
}
