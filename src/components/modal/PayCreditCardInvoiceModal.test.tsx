// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { normalizeCreditCardInvoice } from "../../context/finance/financeCore";
import { fixtureCard } from "../../context/finance/financeTestFixtures";
import { ModalProvider } from "../../context/ModalContext";
import { PayCreditCardInvoiceModal } from "./PayCreditCardInvoiceModal";

const payCreditCardInvoice = vi.hoisted(() => vi.fn());

vi.mock("../../context/FinanceContext", () => ({
    useFinanceActions: () => ({ payCreditCardInvoice }),
    useFinanceWallets: () => [],
    useFinanceSession: () => ({ user: null }),
    useFinanceCreditCardInvoices: () => [],
}));

afterEach(cleanup);

function renderModal() {
    const invoice = normalizeCreditCardInvoice({
        id: "invoice-partial-payment",
        creditCardId: fixtureCard.id,
        cycleKey: "2026-03",
        closingDate: "2026-03-10",
        dueDate: "2026-03-17",
        totalAmount: 0.4,
        paidAmount: 0.1,
    }, new Set([fixtureCard.id]));

    render(
        <ModalProvider>
            <PayCreditCardInvoiceModal invoice={invoice} creditCard={fixtureCard} defaultSettleWithoutWallet />
        </ModalProvider>,
    );
    return screen.getByRole("textbox", { name: "Valor do pagamento" });
}

it("exibe quitação ao preencher o saldo em centavos de uma fatura parcialmente paga", () => {
    renderModal();

    expect(screen.getByText("Fatura quitada")).toBeTruthy();
});

it("bloqueia valor acima do saldo em aberto", () => {
    fireEvent.change(renderModal(), { target: { value: "R$ 0,31" } });

    expect(screen.getByRole("alert").textContent).toContain("maior que o saldo em aberto");
    expect(screen.getByText("como está hoje")).toBeTruthy();
    expect((screen.getByRole("button", { name: "Pagar fatura" }) as HTMLButtonElement).disabled).toBe(true);
});

it("avisa que nada foi alterado quando o pagamento falha", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    payCreditCardInvoice.mockRejectedValueOnce(new Error("falhou"));
    fireEvent.keyDown(renderModal(), { key: "Enter" });

    expect(await screen.findByText(/Nada foi alterado/)).toBeTruthy();
    expect(screen.getByRole("button", { name: /Tentar de novo/ })).toBeTruthy();
});
