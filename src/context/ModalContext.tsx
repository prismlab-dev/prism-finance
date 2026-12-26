import { createContext, ReactNode, useContext, useMemo, useState } from "react";
import { useFinanceSession } from "./FinanceContext";

interface ModalContextType {
    modal: ReactNode | null;
    setModal: (modal: ReactNode | null) => void;
    closeModal: () => void;
    openModal: (modalType: ReactNode, modalData?: unknown) => void;
    setData: (data: unknown) => void;
    data: unknown;
}

interface OwnedModalState {
    ownerId: string | null;
    modal: ReactNode | null;
    data: unknown;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export function ModalProvider({ children }: { children: ReactNode }) {
    // O modal pertence a quem o abriu: sair ou trocar de conta o descarta.
    const ownerId = useFinanceSession().user?.uid ?? null;
    const [state, setState] = useState<OwnedModalState>({ ownerId, modal: null, data: null });
    const ownerChanged = state.ownerId !== ownerId;
    if (ownerChanged) setState({ ownerId, modal: null, data: null });
    const modal = ownerChanged ? null : state.modal;
    const data = ownerChanged ? null : state.data;

    const value = useMemo<ModalContextType>(() => {
        const update = (changes: Partial<OwnedModalState>) => setState((previous) => ({
            ...(previous.ownerId === ownerId ? previous : { modal: null, data: null }),
            ...changes,
            ownerId,
        }));
        return {
            modal,
            data,
            setModal: (nextModal) => update({ modal: nextModal }),
            setData: (nextData) => update({ data: nextData }),
            openModal: (modalType, modalData = null) => update({ modal: modalType, data: modalData }),
            closeModal: () => update({ modal: null, data: null }),
        };
    }, [data, modal, ownerId]);

    return (
        <ModalContext.Provider value={value}>
            {children}
        </ModalContext.Provider>
    );
}

export function useModal() {
    const context = useContext(ModalContext);
    if (!context) {
        throw new Error("useModal must be used within a ModalProvider");
    }
    return context;
}
