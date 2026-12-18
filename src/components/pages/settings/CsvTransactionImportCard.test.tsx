// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { FinanceActionsValue } from "../../../context/finance/contextTypes";
import type { StatementImportPreview } from "../../../context/finance/statementImport/types";
import { MockFinanceProvider } from "../../../stories/mocks/MockFinanceProvider";
import { downloadFinanceBackupFile } from "../../../lib/financeBackup";
import { FinanceRevisionConflictError } from "../../../supabase/finance";
import { CsvTransactionImportCard } from "./CsvTransactionImportCard";

vi.mock("../../../lib/financeBackup", () => ({ buildFinanceBackupFile: vi.fn(), downloadFinanceBackupFile: vi.fn() }));

const CSV = [
    "Data Lançamento,Data Contábil,Título,Descrição,Entrada(R$),Saída(R$)",
    '10/03/2026,10/03/2026,Compra,Padaria,,"18,90"',
    '09/03/2026,09/03/2026,Pix,Aluguel,,"2.100,00"',
    '05/03/2026,05/03/2026,Pix,Salário,"7.800,00",',
].join("\n");
const PREVIEW: StatementImportPreview = {
    revision: 7,
    rows: [
        { status: "new", match: null },
        { status: "possible_duplicate", match: { title: "Aluguel de março", date: "2026-03-08", isPending: true } },
        { status: "imported", match: null },
    ],
};

async function openReview(overrides: Partial<FinanceActionsValue> = {}) {
    const actions = {
        previewStatementImport: vi.fn(async () => PREVIEW),
        importStatement: vi.fn(async () => ({ revision: 8, imported: 1, alreadyImported: 1, leftOut: 1 })),
        listStatementImports: vi.fn(async () => []),
        undoStatementImport: vi.fn(),
        ...overrides,
    } as unknown as FinanceActionsValue;
    const { container } = render(<MemoryRouter><MockFinanceProvider actions={actions}><CsvTransactionImportCard /></MockFinanceProvider></MemoryRouter>);
    const file = new File([CSV], "extrato.csv", { type: "text/csv" });
    fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
    return actions;
}

const enabledImportButtons = () => screen.queryAllByRole("button", { name: /^(Importar \d|Importando)/ }).filter((button) => !(button as HTMLButtonElement).disabled);

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
});

describe("CsvTransactionImportCard", () => {
    it("mostra a possível duplicada e a deixa de fora por padrão", async () => {
        const actions = await openReview();
        const section = await screen.findByRole("region", { name: "Possíveis duplicadas" });
        expect(section.textContent).toContain('parece com "Aluguel de março", de 08/03/2026, ainda pendente');
        expect(within(section).getByRole("switch").getAttribute("aria-checked")).toBe("false");

        fireEvent.click(screen.getByRole("button", { name: "Importar 1 transação" }));
        await screen.findByText("1 transação importada; 1 já estava na carteira; 1 ficou de fora.");
        const [draft] = vi.mocked(actions.importStatement).mock.calls[0];
        expect([draft.revision, draft.fileName, draft.rows.length, [...draft.chosenRows]]).toEqual([7, "extrato.csv", 3, []]);
        await waitFor(() => expect(actions.listStatementImports).toHaveBeenCalledTimes(2));
    });

    it("importa a possível duplicada quando o usuário marca", async () => {
        const actions = await openReview();
        fireEvent.click(await screen.findByRole("switch"));
        fireEvent.click(screen.getByRole("button", { name: "Importar 2 transações" }));
        await waitFor(() => expect(actions.importStatement).toHaveBeenCalled());
        expect([...vi.mocked(actions.importStatement).mock.calls[0][0].chosenRows]).toEqual([1]);
    });

    it("refaz a conferência quando os dados mudaram, sem importar sozinho", async () => {
        const actions = await openReview({ importStatement: vi.fn(async () => { throw new FinanceRevisionConflictError(9); }) });
        await screen.findByRole("switch");
        fireEvent.click(screen.getByRole("button", { name: "Importar 1 transação" }));
        await screen.findByText(/Refiz a conferência/);
        expect(actions.previewStatementImport).toHaveBeenCalledTimes(2);
        expect(actions.importStatement).toHaveBeenCalledTimes(1);
    });

    it("importa direto depois da conferência, sem digitar confirmação, e baixa o backup antes", async () => {
        const actions = await openReview();
        const button = await screen.findByRole("button", { name: "Importar 1 transação" });
        expect(screen.queryByLabelText(/para confirmar/)).toBeNull();
        expect((button as HTMLButtonElement).disabled).toBe(false);

        fireEvent.click(button);
        await waitFor(() => expect(actions.importStatement).toHaveBeenCalledTimes(1));
        expect(downloadFinanceBackupFile).toHaveBeenCalledTimes(1);
        expect(vi.mocked(downloadFinanceBackupFile).mock.invocationCallOrder[0]).toBeLessThan(vi.mocked(actions.importStatement).mock.invocationCallOrder[0]);
    });

    it("não deixa importar enquanto a conferência carrega", async () => {
        let finishPreview: (preview: StatementImportPreview) => void = () => {};
        const actions = await openReview({ previewStatementImport: vi.fn(() => new Promise<StatementImportPreview>((resolve) => { finishPreview = resolve; })) });
        await screen.findByText("Conferindo o que já está na carteira...");
        expect(enabledImportButtons()).toEqual([]);

        finishPreview(PREVIEW);
        await screen.findByRole("button", { name: "Importar 1 transação" });
        expect(enabledImportButtons()).toHaveLength(1);
        expect(actions.importStatement).not.toHaveBeenCalled();
    });

    it("não oferece importar quando não há nada novo no arquivo", async () => {
        const allImported: StatementImportPreview = { revision: 7, rows: PREVIEW.rows.map(() => ({ status: "imported", match: null })) };
        const actions = await openReview({ previewStatementImport: vi.fn(async () => allImported) });
        await screen.findByText("Nada novo para importar neste arquivo.");
        expect(enabledImportButtons()).toEqual([]);
        expect(actions.importStatement).not.toHaveBeenCalled();
    });

    it("explica quando o servidor ainda não tem a importação e não oferece importar", async () => {
        const missing = { code: "PGRST202", message: "Could not find the function" };
        await openReview({ previewStatementImport: vi.fn(async () => { throw missing; }) });
        expect((await screen.findByRole("alert")).textContent).toContain("ainda não está disponível");
        expect(screen.queryByRole("button", { name: /^Importar \d/ })).toBeNull();
        expect(screen.getByRole("button", { name: "Conferir de novo" })).toBeTruthy();
    });

    it("pede confirmação antes de desfazer e diz quantas editadas ficaram", async () => {
        const batch = { id: "b1", walletId: "wallet-conta", fileName: "março.csv", importedCount: 3, createdAt: "2026-03-20T12:00:00Z", undone: null };
        const actions = await openReview({ listStatementImports: vi.fn(async () => [batch]), undoStatementImport: vi.fn(async () => ({ revision: 9, removed: 2, kept: 1 })) });
        fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
        expect(actions.undoStatementImport).not.toHaveBeenCalled();
        fireEvent.click(screen.getByRole("button", { name: "Desfazer importação" }));
        await screen.findByText("Importação desfeita: 2 transações apagadas. 1 transação que você editou continua na carteira.");
        expect(actions.undoStatementImport).toHaveBeenCalledWith("b1");
    });
});
