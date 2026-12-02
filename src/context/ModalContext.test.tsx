import { afterEach, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { financeSyncHookHarness as harness } from "./finance/financeSyncHookTestHarness";
import { ModalProvider } from "./ModalContext";

vi.mock("react", async (importOriginal) => {
    const { financeSyncHookHarness } = await import("./finance/financeSyncHookTestHarness");
    return { ...await importOriginal<object>(), ...financeSyncHookHarness.hooks };
});

let uid: string | null = "conta-a";
vi.mock("./FinanceContext", () => ({ useFinanceSession: () => ({ user: uid ? { uid } : null }) }));

type ModalValue = { modal: unknown; openModal: (modal: unknown) => void };
const renderModal = () => (harness.render(() => ModalProvider({ children: null })) as ReactElement<{ value: ModalValue }>).props.value;

afterEach(() => harness.unmount());

it("descarta o modal aberto ao sair da conta", () => {
    renderModal().openModal("editar carteira");
    expect(renderModal().modal).toBe("editar carteira");

    uid = null;
    expect(renderModal().modal).toBeNull();
    uid = "conta-a";
    expect(renderModal().modal).toBeNull();
});
