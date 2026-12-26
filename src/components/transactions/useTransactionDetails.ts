import { useFinanceActions } from "../../context/FinanceContext";
import { useEffect, useMemo, useRef, useState } from "react";
import { createTransactionAttachmentDownloadUrl, loadTransactionDetails, saveTransactionDetails } from "../../supabase/finance/transactionDetailsService";
import type { TransactionAttachment } from "../../types/transactionDetails";

const MAX_ATTACHMENT_COUNT = 5;
const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;

interface UseTransactionDetailsOptions {
    transactionId: string;
    userId: string | null | undefined;
    loadExisting: boolean;
    /** Anotação já preenchida numa transação nova (não carregada do banco). */
    initialAnnotation?: string;
}

export interface TransactionDetailsController {
    annotation: string;
    attachments: TransactionAttachment[];
    stagedFiles: File[];
    loading: boolean;
    error: string;
    /** A leitura dos detalhes falhou; `retryLoad` tenta de novo. */
    loadFailed: boolean;
    retryLoad: () => void;
    disabled: boolean;
    setAnnotation: (value: string) => void;
    addFiles: (files: File[]) => void;
    removeStagedFile: (file: File) => void;
    removeAttachment: (attachment: TransactionAttachment) => void;
    downloadAttachment: (attachment: TransactionAttachment) => Promise<void>;
    commit: () => Promise<void>;
}

function formatLoadError(error: unknown): string {
    if (error instanceof Error && error.message) {
        return error.message;
    }
    return "Não foi possível carregar os detalhes da transação.";
}

export function useTransactionDetails({ transactionId, userId, loadExisting, initialAnnotation: prefilledAnnotation = "" }: UseTransactionDetailsOptions): TransactionDetailsController {
    const { materializeTransaction } = useFinanceActions();
    const [annotation, setAnnotation] = useState(prefilledAnnotation);
    const [initialAnnotation, setInitialAnnotation] = useState("");
    const [attachments, setAttachments] = useState<TransactionAttachment[]>([]);
    const [stagedFiles, setStagedFiles] = useState<File[]>([]);
    const [attachmentsToRemove, setAttachmentsToRemove] = useState<TransactionAttachment[]>([]);
    const [loading, setLoading] = useState(loadExisting);
    const [error, setError] = useState("");
    const [loadFailed, setLoadFailed] = useState(false);
    const [loadAttempt, setLoadAttempt] = useState(0);
    // Sem edição, a anotação na tela pode não ser a gravada (leitura falhou) e não deve ser enviada.
    const annotationTouched = useRef(false);
    // Rascunho novo: trocar o tipo troca o ID, mas a anotação e os anexos são do rascunho; a gravação usa o ID atual.
    const detailsKey = loadExisting ? transactionId : null;

    useEffect(() => {
        // Transação nova pode chegar com a anotação preenchida (ex.: reembolso da equipe).
        setAnnotation(detailsKey ? "" : prefilledAnnotation);
        setInitialAnnotation("");
        annotationTouched.current = false;
        setAttachments([]);
        setStagedFiles([]);
        setAttachmentsToRemove([]);
        setError("");
    }, [detailsKey, prefilledAnnotation, userId]);

    useEffect(() => {
        let cancelled = false;
        setLoadFailed(false);

        if (!detailsKey || !userId) {
            setLoading(false);
            return () => {
                cancelled = true;
            };
        }

        setLoading(true);
        void loadTransactionDetails(userId, detailsKey)
            .then((details) => {
                if (cancelled) {
                    return;
                }
                if (!annotationTouched.current) {
                    setAnnotation(details.annotation);
                }
                setInitialAnnotation(details.annotation);
                setAttachments(details.attachments);
                setError("");
            })
            .catch((loadError: unknown) => {
                if (!cancelled) {
                    setError(formatLoadError(loadError));
                    setLoadFailed(true);
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [detailsKey, loadAttempt, userId]);

    const editAnnotation = (value: string) => {
        annotationTouched.current = true;
        setAnnotation(value);
    };

    const visibleAttachmentCount = useMemo(() => attachments.length + stagedFiles.length, [attachments.length, stagedFiles.length]);

    const addFiles = (files: File[]) => {
        setError("");
        const availableSlots = Math.max(0, MAX_ATTACHMENT_COUNT - visibleAttachmentCount);
        if (availableSlots < 1) {
            setError(`Você pode adicionar até ${MAX_ATTACHMENT_COUNT} anexos por transação.`);
            return;
        }

        const acceptedFiles = files.slice(0, availableSlots);
        const oversizedFile = acceptedFiles.find((file) => file.size > MAX_ATTACHMENT_SIZE_BYTES);
        if (oversizedFile) {
            setError(`O arquivo “${oversizedFile.name}” ultrapassa o limite de 10 MB.`);
            return;
        }

        setStagedFiles((current) => [...current, ...acceptedFiles]);
        if (files.length > availableSlots) {
            setError(`Apenas ${availableSlots} arquivo(s) foram adicionados para respeitar o limite de ${MAX_ATTACHMENT_COUNT}.`);
        }
    };

    const removeStagedFile = (file: File) => {
        setStagedFiles((current) => current.filter((item) => item !== file));
        setError("");
    };

    const removePersistedAttachment = (attachment: TransactionAttachment) => {
        setAttachments((current) => current.filter((item) => item.id !== attachment.id));
        setAttachmentsToRemove((current) => (current.some((item) => item.id === attachment.id) ? current : [...current, attachment]));
        setError("");
    };

    const downloadAttachment = async (attachment: TransactionAttachment) => {
        try {
            setError("");
            const downloadUrl = await createTransactionAttachmentDownloadUrl(attachment.storagePath);
            window.open(downloadUrl, "_blank", "noopener,noreferrer");
        } catch (downloadError) {
            setError(formatLoadError(downloadError));
        }
    };

    const commit = async () => {
        const annotationChanged = (annotationTouched.current || !detailsKey) && annotation.trim() !== initialAnnotation.trim();
        if (!annotationChanged && stagedFiles.length === 0 && attachmentsToRemove.length === 0) {
            return;
        }

        if (!userId) {
            if (annotation.trim() || stagedFiles.length > 0 || attachmentsToRemove.length > 0) {
                throw new Error("Faça login para salvar anotações e anexos.");
            }
            return;
        }

        await materializeTransaction(transactionId);
        const details = await saveTransactionDetails({
            userId,
            transactionId,
            annotation: annotationChanged ? annotation : undefined,
            files: stagedFiles,
            attachmentsToRemove,
        });
        setAnnotation(details.annotation);
        setInitialAnnotation(details.annotation);
        annotationTouched.current = false;
        setAttachments(details.attachments);
        setStagedFiles([]);
        setAttachmentsToRemove([]);
        setError("");
    };

    return {
        annotation,
        attachments,
        stagedFiles,
        loading,
        error,
        loadFailed,
        retryLoad: () => setLoadAttempt((attempt) => attempt + 1),
        disabled: !userId,
        setAnnotation: editAnnotation,
        addFiles,
        removeStagedFile,
        removeAttachment: removePersistedAttachment,
        downloadAttachment,
        commit,
    };
}
