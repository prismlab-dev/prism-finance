import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { normalizeCreditCardInvoice } from "../../context/finance/financeCore";
import { fixtureCard } from "../../context/finance/financeTestFixtures";
import { ModalProvider } from "../../context/ModalContext";
import { PayCreditCardInvoiceModal } from "./PayCreditCardInvoiceModal";

vi.mock("../../context/FinanceContext", () => ({
    useFinanceActions: () => ({ payCreditCardInvoice: vi.fn() }),
    useFinanceWallets: () => [],
    useFinanceSession: () => ({ user: null }),
}));

it("exibe quitação ao preencher o saldo em centavos de uma fatura parcialmente paga", () => {
    const invoice = normalizeCreditCardInvoice({
        id: "invoice-partial-payment",
        creditCardId: fixtureCard.id,
        cycleKey: "2026-03",
        closingDate: "2026-03-10",
        dueDate: "2026-03-17",
        totalAmount: 0.4,
        paidAmount: 0.1,
    }, new Set([fixtureCard.id]));

    const markup = renderToStaticMarkup(
        <ModalProvider>
            <PayCreditCardInvoiceModal invoice={invoice} creditCard={fixtureCard} defaultSettleWithoutWallet />
        </ModalProvider>,
    );

    expect(markup).toContain("Fatura quitada");
});
