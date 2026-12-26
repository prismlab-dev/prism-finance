import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, LoaderCircle, Share2 } from "lucide-react";
import { useFinanceSession } from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { buildTransactionLink } from "../../context/PageContext";
import { resolveUserDisplayName } from "../../lib/userProfile";
import { loadTransactionDetails } from "../../supabase/finance/transactionDetailsService";
import { ModalPanel } from "../modal/ModalChrome";
import { ModalStructure } from "../modal/ModalStructure";
import { Alert } from "../ui/Alert";
import { Button } from "../ui/Button";
import { Kbd } from "../ui/Kbd";
import { canShareImage, copyImageAndMessage, downloadImage, renderNodeToBlob, renderNodeToImage, shareImage } from "./shareTransactionImage";
import { buildShareMessage } from "./shareTransactionMessage";
import { ShareMessagePreview } from "./ShareMessagePreview";
import { TransactionShowcase, type TransactionShowcaseProps } from "./TransactionShowcase";
import { SummaryPanel } from "./TransactionSummaryPanel";

// Testa com um arquivo vazio só para saber se o navegador aceita compartilhar imagens.
const SHARE_SUPPORTED = typeof navigator !== "undefined" && canShareImage(new File([], "teste.png", { type: "image/png" }));

const ACTION_CLASS = "h-10 w-full gap-2";
const OUTLINE_CLASS = `${ACTION_CLASS} border-white/[0.08]! text-white!`;

type ShareTransactionModalProps = Omit<TransactionShowcaseProps, "ref">;

export function ShareTransactionModal({ transaction, sourceLabel, note, team, owner }: ShareTransactionModalProps) {
    const { closeModal } = useModal();
    const { user, profile } = useFinanceSession();
    const userId = user?.uid;
    const [annotation, setAnnotation] = useState("");
    // Mesma regra do cabeçalho: o perfil do app vence a foto do login.
    const userOwner = { kind: "user" as const, name: profile?.displayName ?? resolveUserDisplayName(user), image: profile ? profile.photoURL : user?.photoURL?.trim() ? user.photoURL : null };

    // A anotação fica fora do snapshot; sem ela o comprovante sai só com a descrição.
    useEffect(() => {
        if (note !== undefined || !userId || transaction.isProjected) return;
        let cancelled = false;
        loadTransactionDetails(userId, transaction.id)
            .then((details) => !cancelled && setAnnotation(details.annotation))
            .catch(() => undefined);
        return () => {
            cancelled = true;
        };
    }, [note, transaction.id, transaction.isProjected, userId]);
    const showcaseRef = useRef<HTMLDivElement>(null);
    const [busy, setBusy] = useState<"share" | "download" | "copy" | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [copied, setCopied] = useState<"all" | "text" | null>(null);

    useEffect(() => {
        if (!copied) return;
        const timeout = window.setTimeout(() => setCopied(null), 2500);
        return () => window.clearTimeout(timeout);
    }, [copied]);

    const message = buildShareMessage({
        transaction,
        link: buildTransactionLink(transaction, Boolean(team)),
        team,
        teamName: owner?.kind === "team" ? owner.name : undefined,
    });

    const handleCopy = async () => {
        const node = showcaseRef.current;
        if (!node || busy) return;
        setBusy("copy");
        setErrorMessage(null);
        // A Promise da imagem vai direto para a área de transferência, ainda dentro do clique.
        const image = renderNodeToBlob(node).then((blob) => blob ?? Promise.reject(new Error("empty image")));
        try {
            setCopied(await copyImageAndMessage(image, message));
        } catch (error) {
            console.error("Failed to copy transaction:", error);
            setErrorMessage("Não foi possível copiar. Use o compartilhar ou baixe a imagem.");
        } finally {
            setBusy(null);
        }
    };

    const run = async (mode: "share" | "download") => {
        if (!showcaseRef.current || busy) return;
        setBusy(mode);
        setErrorMessage(null);
        try {
            const file = await renderNodeToImage(showcaseRef.current, `transacao-${transaction.date}.png`);
            if (!file) throw new Error("empty image");
            if (mode === "share") await shareImage(file, transaction.description || "Transação");
            else downloadImage(file);
        } catch (error) {
            console.error("Failed to share transaction image:", error);
            setErrorMessage(mode === "share" ? "O compartilhamento falhou. Use o copiar ou baixe a imagem." : "Não foi possível gerar a imagem. Tente de novo.");
        } finally {
            setBusy(null);
        }
    };

    const actionContent = (mode: NonNullable<typeof busy>, icon: React.ReactNode, label: string) =>
        busy === mode ? (
            <>
                <LoaderCircle size={16} className="animate-spin motion-reduce:animate-none" aria-hidden /> Gerando imagem...
            </>
        ) : (
            <>
                {icon} {label}
            </>
        );
    const showcaseProps = { transaction, sourceLabel, note: note ?? annotation, team, owner: owner ?? userOwner };

    return (
        <ModalStructure height="auto" width="776px">
            {/* No celular as duas partes empilham e o modal inteiro rola. */}
            <ModalPanel className="p-0! max-sm:overflow-y-auto! sm:flex-row max-sm:[&>aside]:max-h-none">
                <div className="flex min-w-0 shrink-0 flex-col sm:min-h-0 sm:flex-1 sm:shrink">
                    <h2 className="shrink-0 px-5 pb-1 pt-5 text-xs uppercase tracking-[0.08em] text-white/40">Compartilhar transação</h2>
                    <div className="elegant-scrollbar flex flex-col gap-3.5 px-5 pb-5 pt-2 sm:min-h-0 sm:flex-1 sm:overflow-y-auto">
                        {/* No modal o card aparece solto; a cópia com o quadro fica fora da tela só para gerar a imagem. */}
                        <div className="flex justify-center pb-4 pt-2">
                            <div className={`max-w-full ${team ? "w-[400px]" : "w-[360px]"}`}>
                                <TransactionShowcase bare {...showcaseProps} />
                            </div>
                        </div>
                        {errorMessage ? <Alert tone="error">{errorMessage}</Alert> : null}
                        {copied === "all" ? <Alert tone="info">Imagem e mensagem copiadas. É só colar na conversa.</Alert> : null}
                        {copied === "text" ? <Alert tone="warning" role="status">Este navegador só deixou copiar a mensagem com o link; a imagem ficou de fora.</Alert> : null}
                    </div>
                </div>

                <div aria-hidden className="pointer-events-none fixed -left-[10000px] top-0">
                    <TransactionShowcase ref={showcaseRef} {...showcaseProps} />
                </div>

                <SummaryPanel
                    onClose={closeModal}
                    actions={
                        <>
                            <Button variant="ghost" shape="rounded" onClick={closeModal} className={ACTION_CLASS}>
                                Cancelar
                                <Kbd keys={["Esc"]} className="max-sm:hidden" />
                            </Button>
                            <Button variant="ghost" shape="rounded" onClick={() => void run("download")} disabled={busy !== null} className={OUTLINE_CLASS}>
                                {actionContent("download", <Download size={16} aria-hidden />, "Baixar imagem")}
                            </Button>
                            <Button
                                variant={copied ? "success" : SHARE_SUPPORTED ? "ghost" : "primary"}
                                shape="rounded"
                                onClick={() => void handleCopy()}
                                disabled={busy !== null}
                                className={copied || !SHARE_SUPPORTED ? ACTION_CLASS : OUTLINE_CLASS}
                            >
                                {actionContent("copy", copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />, copied ? "Copiado" : "Copiar")}
                            </Button>
                            {SHARE_SUPPORTED ? (
                                <Button variant="primary" shape="rounded" onClick={() => void run("share")} disabled={busy !== null} className={ACTION_CLASS}>
                                    {actionContent("share", <Share2 size={16} aria-hidden />, "Compartilhar")}
                                </Button>
                            ) : null}
                        </>
                    }
                >
                    <ShareMessagePreview message={message} canShare={SHARE_SUPPORTED} />
                </SummaryPanel>
            </ModalPanel>
        </ModalStructure>
    );
}
