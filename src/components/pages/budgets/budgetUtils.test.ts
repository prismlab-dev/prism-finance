import { describe, expect, it } from "vitest";
import type { Category, PlanningBudget, Transaction } from "../../../context/FinanceContext";
import { normalizePlanningBudgets } from "../../../context/finance/planningBudgets";
import { normalizeCreditCardInvoice, type CreditCardInvoice } from "../../../context/financeTypes";
import { buildBudgetRuleContext, matchesBudgetRules } from "./budgetRules";
import { buildBudgetSpendingByMonth, buildBudgetsOverview, getBudgetHistoryPointStatus, readBudgetMonthParam, previewBudgetRules, removeBudgetById, suggestBudgetAmount, upsertBudgetById } from "./budgetUtils";

function category(id: string, parentId: string | null = null): Category {
    return {
        id,
        userId: null,
        parentId,
        name: id,
        type: "expense",
        icon: "tag",
        color: null,
        isActive: true,
        isSystem: false,
        sortOrder: 0,
        createdAt: "2026-01-01T00:00:00.000Z",
    };
}

function spending(id: string, value: number, date: string, overrides: Partial<Transaction> = {}): Transaction {
    return {
        id,
        groupId: `group-${id}`,
        type: "spending",
        value,
        date,
        inWallet: "wallet",
        destinationWalletId: null,
        categoryId: "water",
        beneficiaryId: null,
        tagIds: [],
        description: id,
        status: "paid",
        installmentNumber: null,
        invoiceId: null,
        paymentMethod: "wallet",
        creditCardId: null,
        systemKind: null,
        invoicePaymentMeta: null,
        meta: { criado_em: "2026-01-01T00:00:00.000Z", atualizado_em: null },
        category: { id: "water", label: "water", parentLabel: "bills", icon: "tag", color: null, type: "expense" },
        beneficiary: "",
        tags: [],
        ...overrides,
    };
}

function budget(id: string, rules: Pick<PlanningBudget, "include" | "exclude">, amount: number, alertPercent = 80): PlanningBudget {
    return { id, name: id, ...rules, amount, alertPercent, createdAt: "2026-01-01T00:00:00.000Z" };
}

// Contas (pai) com água, energia e assinaturas; mercado à parte.
const categories = [category("bills"), category("water", "bills"), category("power", "bills"), category("subscriptions", "bills"), category("market")];
const billsWithoutSubscriptions = budget("bills", { include: [{ kind: "category", categoryId: "bills" }], exclude: [{ kind: "category", categoryId: "subscriptions" }] }, 500);
const subscriptions = budget("subs", { include: [{ kind: "category", categoryId: "subscriptions" }], exclude: [] }, 60);

describe("matchesBudgetRules", () => {
    const context = buildBudgetRuleContext(categories);

    it("entra por qualquer regra de inclusão e sai por qualquer exclusão", () => {
        const rules = {
            include: [
                { kind: "category" as const, categoryId: "market" },
                { kind: "tag" as const, tagId: "trip" },
            ],
            exclude: [
                { kind: "text" as const, text: "Farmácia" },
                { kind: "beneficiary" as const, beneficiaryId: "mom" },
            ],
        };

        expect(matchesBudgetRules(spending("a", 1, "2026-10-01", { categoryId: "market" }), rules, context)).toBe(true);
        expect(matchesBudgetRules(spending("b", 1, "2026-10-01", { tagIds: ["trip"] }), rules, context)).toBe(true);
        expect(matchesBudgetRules(spending("c", 1, "2026-10-01", { categoryId: "market", description: "Compra na FARMACIA" }), rules, context)).toBe(false);
        expect(matchesBudgetRules(spending("d", 1, "2026-10-01", { categoryId: "market", beneficiaryId: "mom" }), rules, context)).toBe(false);
        expect(matchesBudgetRules(spending("e", 1, "2026-10-01"), rules, context)).toBe(false);
    });

    it("casa uma série recorrente pelo grupo", () => {
        const rules = { include: [{ kind: "recurring" as const, groupId: "netflix" }], exclude: [] };
        expect(matchesBudgetRules(spending("n", 1, "2026-10-01", { groupId: "netflix" }), rules, context)).toBe(true);
        expect(matchesBudgetRules(spending("o", 1, "2026-10-01"), rules, context)).toBe(false);
    });

    it("segue a série depois de \"esta e próximas\" criar outro grupo", () => {
        const rule = (startNumber: number) => ({ frequency: "monthly", interval: 1, anchorDate: "2026-01-10", end: { kind: "never" }, amount: 100, seriesId: "netflix", startNumber }) as never;
        const groups = [
            { id: "netflix", recurrenceRule: rule(1) },
            { id: "netflix-rev", recurrenceRule: rule(5) },
        ];
        const seriesContext = buildBudgetRuleContext(categories, groups);
        const projected = spending("p", 150, "2026-10-10", { groupId: "netflix-rev", isProjected: true, status: "pending" });
        const rules = { include: [{ kind: "recurring" as const, groupId: "netflix" }], exclude: [] };
        expect(matchesBudgetRules(projected, rules, seriesContext)).toBe(true);
        // Regra antiga que guardou o grupo de revisão também casa com a série inteira.
        expect(matchesBudgetRules(spending("q", 1, "2026-02-10", { groupId: "netflix" }), { include: [{ kind: "recurring", groupId: "netflix-rev" }], exclude: [] }, seriesContext)).toBe(true);
    });
});

describe("buildBudgetsOverview", () => {
    it("separa contas de assinaturas, distingue realizado de previsto e conta cada despesa uma vez nos totais", () => {
        const overview = buildBudgetsOverview({
            budgets: [billsWithoutSubscriptions, subscriptions],
            categories,
            groups: [],
            transactions: [
                spending("water", 120, "2026-10-05"),
                spending("power", 200, "2026-10-20", { categoryId: "power", status: "pending" }),
                spending("netflix", 50, "2026-10-10", { categoryId: "subscriptions" }),
                spending("projected", 30, "2026-10-01", { isProjected: true }),
                spending("cancelled", 999, "2026-10-02", { status: "cancelled" }),
                spending("invoice", 999, "2026-10-02", { systemKind: "invoice_payment" }),
                spending("old", 90, "2026-09-02"),
                spending("market", 40, "2026-10-03", { categoryId: "market" }),
            ],
            creditCardInvoices: [],
            monthKey: "2026-10",
            today: "2026-10-13",
        });

        const bills = overview.progresses.find((progress) => progress.budget.id === "bills")!;
        const subs = overview.progresses.find((progress) => progress.budget.id === "subs")!;

        expect(bills).toMatchObject({ spent: 120, forecast: 230, projected: 350, remaining: 150, status: "ok", sharedCount: 0 });
        expect(bills.entries.map((entry) => [entry.transaction.id, entry.isForecast])).toEqual([
            ["power", true],
            ["water", false],
            ["projected", true],
        ]);
        // 150 livres / 19 dias restantes (13 a 31, inclusive)
        expect(bills.dailyAllowance).toBeCloseTo(7.89, 2);
        expect(bills.history[bills.history.length - 2]).toEqual({ monthKey: "2026-09", amount: 90, spent: 90 });
        expect(subs).toMatchObject({ spent: 50, status: "warning" });
        expect(overview).toMatchObject({ budgeted: 560, spent: 170, projected: 400, unbudgetedSpent: 40, unbudgetedProjected: 40, remainingInCaps: 160, exceededCount: 0, attentionCount: 1 });
    });

    it("aponta despesas que caem em dois orçamentos sem duplicar o total", () => {
        const overview = buildBudgetsOverview({
            budgets: [budget("bills", { include: [{ kind: "category", categoryId: "bills" }], exclude: [] }, 500), subscriptions],
            categories,
            groups: [],
            transactions: [spending("netflix", 45, "2026-10-10", { categoryId: "subscriptions" })],
            creditCardInvoices: [],
            monthKey: "2026-10",
            today: "2026-10-13",
        });

        const bills = overview.progresses.find((progress) => progress.budget.id === "bills")!;
        expect(bills.sharedCount).toBe(1);
        expect(bills.entries[0].alsoInBudgetIds).toEqual(["subs"]);
        expect(overview.spent).toBe(45);
    });

    it("marca estouro e alerta pelo realizado, e só calcula ritmo diário no mês corrente", () => {
        const overview = buildBudgetsOverview({
            budgets: [
                budget("over", { include: [{ kind: "recurring", groupId: "netflix" }], exclude: [] }, 40),
                budget("warn", { include: [{ kind: "category", categoryId: "market" }], exclude: [] }, 100, 50),
            ],
            categories,
            groups: [],
            transactions: [spending("n", 45.9, "2026-08-05", { groupId: "netflix" }), spending("m", 60, "2026-08-06", { categoryId: "market" })],
            creditCardInvoices: [],
            monthKey: "2026-08",
            today: "2026-10-13",
        });

        expect(overview.progresses.map((progress) => [progress.budget.id, progress.status, progress.dailyAllowance])).toEqual([
            ["over", "exceeded", null],
            ["warn", "warning", null],
        ]);
    });

    it.each([
        [100.04, 75.02, "ok"],
        [100.04, 75.03, "warning"],
        [100.01, 75, "ok"],
    ])("classifica teto %s e gasto %s com alerta de 75%% como %s", (cap, spent, status) => {
        const overview = buildBudgetsOverview({
            budgets: [{ ...billsWithoutSubscriptions, amount: cap, alertPercent: 75 }],
            categories,
            groups: [],
            transactions: [spending("water", spent, "2026-10-05")],
            creditCardInvoices: [],
            monthKey: "2026-10",
            today: "2026-10-13",
        });

        expect(overview.progresses[0].status).toBe(status);
    });
});

describe("previewBudgetRules", () => {
    it("mostra o que as regras em edição puxam e onde elas se sobrepõem", () => {
        const preview = previewBudgetRules({ include: [{ kind: "category", categoryId: "bills" }], exclude: [] }, [subscriptions], {
            categories,
            groups: [],
            transactions: [spending("water", 120, "2026-10-05"), spending("netflix", 45, "2026-10-10", { categoryId: "subscriptions" })],
            creditCardInvoices: [],
            monthKey: "2026-10",
            today: "2026-10-13",
        });

        expect(preview).toMatchObject({ spent: 165, forecast: 0 });
        expect(preview.entries.map((entry) => [entry.transaction.id, entry.alsoInBudgetIds])).toEqual([
            ["netflix", ["subs"]],
            ["water", []],
        ]);
    });
});

describe("suggestBudgetAmount", () => {
    it("usa a média dos 3 meses anteriores com as regras, arredondada para cima", () => {
        const transactions = [
            spending("1", 100, "2026-07-10"),
            spending("2", 200.5, "2026-08-10"),
            spending("3", 300, "2026-09-10"),
            spending("sub", 999, "2026-09-11", { categoryId: "subscriptions" }),
            spending("4", 5000, "2026-10-01"),
        ];
        expect(suggestBudgetAmount(billsWithoutSubscriptions, { categories, groups: [], transactions, creditCardInvoices: [], monthKey: "2026-10" })).toBe(201);
        expect(suggestBudgetAmount({ include: [{ kind: "category", categoryId: "market" }], exclude: [] }, { categories, groups: [], transactions, creditCardInvoices: [], monthKey: "2026-10" })).toBeNull();
    });
});

describe("normalizePlanningBudgets", () => {
    it("descarta inválidos, limita o alerta, remove regras repetidas e converte o formato antigo", () => {
        const budgets = normalizePlanningBudgets([
            {
                id: "rules",
                name: " Contas ",
                include: [{ kind: "category", categoryId: "bills" }, { kind: "category", categoryId: "bills" }, { kind: "text", text: "  " }, { kind: "other" }],
                exclude: [{ kind: "tag", tagId: "trip" }],
                amount: 200,
                alertPercent: 500,
                createdAt: "2026-02-01T00:00:00.000Z",
            },
            { id: "legacy", target: { kind: "recurring", groupId: "netflix" }, amount: 50, createdAt: "2026-01-01T00:00:00.000Z" },
            { id: "no-rules", include: [], amount: 10 },
            { id: "zero", include: [{ kind: "category", categoryId: "market" }], amount: 0 },
        ]);

        expect(budgets).toEqual([
            { id: "legacy", name: "", include: [{ kind: "recurring", groupId: "netflix" }], exclude: [], amount: 50, alertPercent: 80, createdAt: "2026-01-01T00:00:00.000Z" },
            {
                id: "rules",
                name: "Contas",
                include: [{ kind: "category", categoryId: "bills" }],
                exclude: [{ kind: "tag", tagId: "trip" }],
                amount: 200,
                alertPercent: 100,
                createdAt: "2026-02-01T00:00:00.000Z",
            },
        ]);
    });
});

describe("regras de carteira e cartão", () => {
    const context = buildBudgetRuleContext([]);
    const fromWallet = spending("pix", 10, "2026-03-05");
    const onCard = spending("card", 20, "2026-03-05", { creditCardId: "nubank", paymentMethod: "credit_card" });

    it("carteira pega só o que saiu direto dela, não compras no cartão do mesmo banco", () => {
        const rules = { include: [{ kind: "wallet" as const, walletId: "wallet" }], exclude: [] };
        expect(matchesBudgetRules(fromWallet, rules, context)).toBe(true);
        expect(matchesBudgetRules(onCard, rules, context)).toBe(false);
    });

    it("cartão pega as compras do cartão e sobrevive à normalização", () => {
        const [budget] = normalizePlanningBudgets([{ id: "b", include: [{ kind: "creditCard", creditCardId: "nubank" }], exclude: [], amount: 100 }]);
        expect(matchesBudgetRules(onCard, budget, context)).toBe(true);
        expect(matchesBudgetRules(fromWallet, budget, context)).toBe(false);
    });
});

describe("parcelas no cartão", () => {
    const installment = (number: number, invoiceId: string) =>
        spending(`parcel-${number}`, 100, "2026-11-15", { paymentMethod: "credit_card", creditCardId: "card", commitment: "posted", status: "pending", installmentNumber: number, invoiceId });
    const amounts = (transactions: Transaction[], creditCardInvoices: CreditCardInvoice[] = []) =>
        ["2026-11", "2026-12", "2027-01"].map((monthKey) => buildBudgetsOverview({ budgets: [billsWithoutSubscriptions], categories, groups: [], transactions, creditCardInvoices, monthKey, today: "2026-11-22" }).progresses[0].projected);

    it("entram no mês da própria fatura, não todas no mês da compra", () => {
        expect(amounts([installment(1, "invoice-card-2026-12"), installment(2, "invoice-card-2027-01")])).toEqual([0, 100, 100]);
    });

    it("avançam um mês por parcela quando o id da fatura não traz o ciclo", () => {
        expect(amounts([installment(1, "legacy-a"), installment(2, "legacy-b")])).toEqual([100, 100, 0]);
    });

    it("usam o vencimento da fatura vinculada mesmo quando o id não traz o ciclo", () => {
        const invoice = normalizeCreditCardInvoice({ id: "legacy-b", creditCardId: "card", cycleKey: "2026-12", dueDate: "2026-12-17", totalAmount: 100 }, new Set(["card"]));
        expect(amounts([installment(3, "legacy-b")], [invoice])).toEqual([0, 100, 0]);
    });
});

describe("caixa do mês", () => {
    it("cartão entra pela fatura que vence no mês: o pago é feito, o resto (lançado + previsto) é previsto", () => {
        const cards = new Set(["card"]);
        const dueNow = { ...normalizeCreditCardInvoice({ id: "due-oct", creditCardId: "card", cycleKey: "2026-10", dueDate: "2026-10-10", totalAmount: 500, paidAmount: 200 }, cards), forecastAmount: 50 };
        const dueNext = normalizeCreditCardInvoice({ id: "due-nov", creditCardId: "card", cycleKey: "2026-11", dueDate: "2026-11-10", totalAmount: 900 }, cards);
        const overview = buildBudgetsOverview({
            budgets: [],
            categories,
            groups: [],
            transactions: [
                spending("rent", 1000, "2026-10-05"),
                spending("power", 200, "2026-10-20", { status: "pending" }),
                spending("card-purchase", 300, "2026-10-12", { creditCardId: "card", commitment: "posted" }),
            ],
            creditCardInvoices: [dueNow, dueNext],
            monthKey: "2026-10",
            today: "2026-10-13",
        });
        expect(overview).toMatchObject({ cashSpent: 1200, cashForecast: 550 });
    });
});

describe("orçamento conta a despesa quando ela é paga", () => {
    it("delivery no cartão em dezembro entra no orçamento de janeiro: previsto com a fatura aberta, gasto depois de paga", () => {
        const cap = budget("snacks", { include: [{ kind: "category", categoryId: "market" }], exclude: [] }, 300);
        const cards = new Set(["card"]);
        const delivery = spending("delivery", 50, "2026-12-10", { categoryId: "market", creditCardId: "card", invoiceId: "inv-jan", commitment: "posted" });
        const run = (monthKey: string, status: "open" | "paid") =>
            buildBudgetsOverview({
                budgets: [cap],
                categories,
                groups: [],
                transactions: [delivery],
                creditCardInvoices: [{ ...normalizeCreditCardInvoice({ id: "inv-jan", creditCardId: "card", cycleKey: "2027-01", dueDate: "2027-01-10", totalAmount: 50 }, cards), status }],
                monthKey,
                today: "2026-12-12",
            }).progresses[0];
        expect(run("2026-12", "open")).toMatchObject({ spent: 0, forecast: 0, remaining: 300 });
        expect(run("2027-01", "open")).toMatchObject({ spent: 0, forecast: 50, remaining: 250 });
        expect(run("2027-01", "paid")).toMatchObject({ spent: 50, forecast: 0, remaining: 250 });
    });
});

describe("despesas do orçamento no Planejamento", () => {
    it("compra à vista no cartão conta no mês em que a fatura vence, não no da compra", () => {
        const cap = budget("market", { include: [{ kind: "category", categoryId: "market" }], exclude: [] }, 500);
        const invoice = normalizeCreditCardInvoice({ id: "inv-nov", creditCardId: "card", cycleKey: "2026-11", dueDate: "2026-11-10", totalAmount: 80 }, new Set(["card"]));
        const byMonth = buildBudgetSpendingByMonth({
            budgets: [cap],
            categories,
            groups: [],
            transactions: [spending("card", 80, "2026-10-25", { categoryId: "market", creditCardId: "card", invoiceId: "inv-nov" }), spending("pix", 30, "2026-10-26", { categoryId: "market" })],
            creditCardInvoices: [invoice],
        });
        expect(byMonth.get("2026-10")?.get("market")?.map((transaction) => transaction.id)).toEqual(["pix"]);
        expect(byMonth.get("2026-11")?.get("market")?.map((transaction) => transaction.id)).toEqual(["card"]);
    });
});

describe("alterações por id", () => {
    it("salvar ou excluir um orçamento preserva o criado em outra aba depois de abrir o formulário", () => {
        const latest = [billsWithoutSubscriptions, subscriptions];
        const edited = { ...billsWithoutSubscriptions, amount: 600 };
        expect(upsertBudgetById(latest, edited)).toEqual([edited, subscriptions]);
        expect(removeBudgetById(latest, "bills")).toEqual([subscriptions]);
        expect(upsertBudgetById([subscriptions], billsWithoutSubscriptions)).toEqual([subscriptions, billsWithoutSubscriptions]);
    });
});

describe("receitas do mês", () => {
    it("acerto de equipe não conta como receita", () => {
        const salary = spending("salary", 1000, "2026-10-05", { type: "income" });
        const settlement = spending("settlement", 100, "2026-10-06", { type: "income", systemKind: "team_settlement" });
        const overview = buildBudgetsOverview({ budgets: [], categories, groups: [], transactions: [salary, settlement], creditCardInvoices: [], monthKey: "2026-10", today: "2026-10-20" });
        expect(overview.income).toBe(1000);
    });
});

describe("histórico do orçamento", () => {
    it("despesa só prevista acima do teto é risco, não estouro", () => {
        const pending = spending("pending", 100, "2026-10-25", { status: "pending" });
        const cap = budget("water", { include: [{ kind: "category", categoryId: "water" }], exclude: [] }, 80);
        const [progress] = buildBudgetsOverview({ budgets: [cap], categories, groups: [], transactions: [pending], creditCardInvoices: [], monthKey: "2026-10", today: "2026-10-20" }).progresses;
        expect(progress.status).toBe("at_risk");
        const point = progress.history[progress.history.length - 1];
        expect(point).toMatchObject({ amount: 100, spent: 0 });
        expect(getBudgetHistoryPointStatus(point, 80)).toBe("at_risk");
        expect(getBudgetHistoryPointStatus({ ...point, spent: 90 }, 80)).toBe("exceeded");
    });
});

describe("mês na URL", () => {
    it("aceita só yyyy-MM válido", () => {
        expect(readBudgetMonthParam("2026-03")).toBe("2026-03");
        expect(readBudgetMonthParam("2026-13")).toBeNull();
        expect(readBudgetMonthParam(null)).toBeNull();
    });
});
