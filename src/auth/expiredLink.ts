/** O Supabase usa o mesmo código para link vencido e link já usado, de qualquer e-mail de autenticação. */
export function isExpiredAuthLink(href: string): boolean {
    const url = new URL(href);
    const hash = new URLSearchParams(url.hash.slice(1));

    return (url.searchParams.get("error_code") ?? hash.get("error_code")) === "otp_expired";
}

export type ExpiredLinkPurpose = "signup" | "recovery";

/** Finalidade gravada pelo app no redirect do e-mail (`?link=`); o Supabase a devolve junto do erro. */
export function getExpiredLinkPurpose(href: string): ExpiredLinkPurpose | null {
    const link = new URL(href).searchParams.get("link");
    return link === "signup" || link === "recovery" ? link : null;
}
