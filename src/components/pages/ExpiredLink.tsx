import { Hexagon, Mail } from "lucide-react";
import { useState, type FormEvent } from "react";
import { resolveSupabaseAuthErrorMessage } from "../../supabase/auth/authErrorMessages";
import type { ExpiredLinkPurpose } from "../../auth/expiredLink";
import { resendSignUpConfirmation, sendSupabasePasswordReset } from "../../supabase/auth/authService";
import { IconTextField } from "../transactions/IconTextField";
import { SettingsFeedback } from "./settings/SettingsSection";

type ExpiredLinkPageProps = {
    /** Finalidade do link vencido; null quando o redirect não a informou. */
    purpose: ExpiredLinkPurpose | null;
    isSignedIn: boolean;
    onLeave: () => void;
};

const PURPOSE_HINT = {
    signup: "Informe seu e-mail para receber um novo link de confirmação do cadastro.",
    recovery: "Informe seu e-mail para receber um novo link de redefinição de senha.",
    none: "Informe seu e-mail e escolha qual link você queria receber de novo: redefinir a senha ou confirmar o cadastro.",
};

const PURPOSE_BUTTON = {
    signup: "Reenviar confirmação de cadastro",
    recovery: "Enviar novo link",
    none: "Enviar link de redefinição de senha",
};

export function ExpiredLinkPage({ purpose, isSignedIn, onLeave }: ExpiredLinkPageProps) {
    const [email, setEmail] = useState("");
    const [feedback, setFeedback] = useState<{ type: "error" | "success"; message: string } | null>(null);
    const [loading, setLoading] = useState(false);

    async function resend(kind: ExpiredLinkPurpose) {

        const normalizedEmail = email.trim();
        if (!normalizedEmail) {
            setFeedback({ type: "error", message: "Digite seu e-mail para receber um novo link." });
            return;
        }

        setFeedback(null);
        setLoading(true);

        try {
            await (kind === "signup" ? resendSignUpConfirmation(normalizedEmail) : sendSupabasePasswordReset(normalizedEmail));
            setFeedback({ type: "success", message: "Se houver uma conta com este e-mail, o novo link chega em alguns minutos." });
        } catch (err) {
            console.error("Falha ao reenviar link de autenticação:", err);
            setFeedback({ type: "error", message: resolveSupabaseAuthErrorMessage(err, "Não foi possível enviar um novo link agora. Tente novamente em alguns minutos.") });
        } finally {
            setLoading(false);
        }
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        void resend(purpose ?? "recovery");
    }

    return (
        <main className="flex min-h-screen flex-col bg-canvas px-4 py-8 text-white sm:px-8">
            <div className="flex items-center gap-2 font-medium">
                <Hexagon size={25} aria-hidden />
                <span className="uppercase">Silus</span>
            </div>

            <div className="mx-auto my-auto w-full max-w-sm py-10">
                <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.025em]">Este link expirou ou já foi usado</h1>
                <p className="mt-2 text-sm leading-relaxed text-neutral-400">{PURPOSE_HINT[purpose ?? "none"]}</p>

                <form onSubmit={handleSubmit} className="mt-8 flex flex-col gap-3">
                    <IconTextField
                        ariaLabel="E-mail"
                        type="email"
                        autoComplete="email"
                        icon={Mail}
                        value={email}
                        onChange={setEmail}
                        placeholder="E-mail"
                        disabled={loading}
                    />

                    <SettingsFeedback feedback={feedback} />

                    <button
                        type="submit"
                        disabled={loading}
                        className="mt-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-canvas transition hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70"
                    >
                        {loading ? "Enviando..." : PURPOSE_BUTTON[purpose ?? "none"]}
                    </button>
                    {purpose === null ? (
                        <button
                            type="button"
                            disabled={loading}
                            onClick={() => void resend("signup")}
                            className="rounded-xl border border-white/15 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-70"
                        >
                            Reenviar confirmação de cadastro
                        </button>
                    ) : null}
                    <button
                        type="button"
                        onClick={onLeave}
                        className="rounded-xl px-4 py-2.5 text-sm text-neutral-400 transition hover:text-white focus-visible:outline-2 focus-visible:outline-white"
                    >
                        {isSignedIn ? "Continuar no Silus" : "Voltar para o login"}
                    </button>
                </form>
            </div>
        </main>
    );
}
