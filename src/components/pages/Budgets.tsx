import { useMemo } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { monthPeriod } from "../../context/finance/recurrence/period";
import {
    type PlanningBudget,
    useFinanceActions,
    useFinanceBeneficiaries,
    useFinanceCreditCardInvoices,
    useFinanceCreditCards,
    useFinanceWallets,
    useFinanceCategories,
    useFinancePlanning,
    useFinanceTags,
    useFinanceTransactionGroups,
    useFinanceTransactions,
} from "../../context/FinanceContext";
import { useModal } from "../../context/ModalContext";
import { getLocalTodayDate } from "../../lib/localDate";
import { BudgetFormModal, type BudgetFormDraft } from "../modal/BudgetFormModal";
import { ConfirmActionModal } from "../modal/ConfirmActionModal";
import { BudgetCard } from "./budgets/BudgetCard";
import { BudgetDetailView } from "./budgets/BudgetDetailView";
import { BudgetsEmptyState } from "./budgets/BudgetsEmptyState";
import { BudgetsOverviewPanel } from "./budgets/BudgetsOverviewPanel";
import { BudgetsTotalsCard } from "./budgets/BudgetsTotalsCard";
import { BudgetsToolbar } from "./budgets/BudgetsToolbar";
import { buildBudgetRuleOptions, createBudgetRuleResolver, getBudgetDisplayName } from "./budgets/budgetRuleOptions";
import type { BudgetRuleSet } from "./budgets/budgetRules";
import { BUDGET_HISTORY_MONTHS, BUDGET_MONTH_PARAM, buildBudgetsOverview, previewBudgetRules, readBudgetMonthParam, removeBudgetById, suggestBudgetAmount, upsertBudgetById } from "./budgets/budgetUtils";
import { PlanningPageHeader } from "./planning/PlanningPageHeader";
import { mergePlanningUpdate } from "./planning/planningTimelineUtils";
import { formatMonthLabel, getCurrentMonthKey } from "./statement/statementPageShared";
import { Button } from "../ui/Button";

export function BudgetsPage() {
    const planning = useFinancePlanning();
    const categories = useFinanceCategories();
    const groups = useFinanceTransactionGroups();
    const tags = useFinanceTags();
    const beneficiaries = useFinanceBeneficiaries();
    const wallets = useFinanceWallets();
    const creditCards = useFinanceCreditCards();
    const { updatePlanningState } = useFinanceActions();
    const { openModal } = useModal();
    const navigate = useNavigate();
    const location = useLocation();
    const { budgetId } = useParams<{ budgetId?: string }>();
    // O mês vive na URL: no mobile, abrir um orçamento troca a rota e remonta a página.
    const [searchParams, setSearchParams] = useSearchParams();
    const monthKey = readBudgetMonthParam(searchParams.get(BUDGET_MONTH_PARAM)) ?? getCurrentMonthKey();
    const setMonthKey = (nextMonthKey: string) => setSearchParams({ [BUDGET_MONTH_PARAM]: nextMonthKey }, { replace: true });
    const budgetPeriod = monthPeriod(monthKey, BUDGET_HISTORY_MONTHS - 1);
    const transactions = useFinanceTransactions(budgetPeriod);
    const creditCardInvoices = useFinanceCreditCardInvoices(budgetPeriod);
    const budgets = planning.budgets;
    const today = getLocalTodayDate();

    const overview = useMemo(() => buildBudgetsOverview({ budgets, categories, groups, transactions, creditCardInvoices, monthKey, today }), [budgets, categories, groups, creditCardInvoices, monthKey, today, transactions]);
    const ruleOptions = useMemo(() => buildBudgetRuleOptions({ categories, groups, tags, beneficiaries, wallets, creditCards }), [beneficiaries, categories, creditCards, groups, tags, wallets]);
    const { labelOf, visualOf } = useMemo(() => createBudgetRuleResolver(ruleOptions), [ruleOptions]);
    const budgetNameById = useMemo(() => new Map(budgets.map((budget) => [budget.id, getBudgetDisplayName(budget, labelOf)])), [budgets, labelOf]);

    // O modal guarda o render em que abriu; a alteração vale por id sobre o planejamento mais recente.
    const saveBudgets = (change: (current: PlanningBudget[]) => PlanningBudget[]) =>
        updatePlanningState((current) => mergePlanningUpdate(current, { budgets: change(current.budgets ?? []) }));

    const handleSubmitBudget = (editingBudget: PlanningBudget | undefined, draft: BudgetFormDraft) => {
        const nextBudget: PlanningBudget = {
            id: editingBudget?.id ?? `planning-budget-${Date.now()}-${Math.floor(Math.random() * 1_000_000)}`,
            createdAt: editingBudget?.createdAt ?? new Date().toISOString(),
            ...draft,
        };

        return saveBudgets((current) => upsertBudgetById(current, nextBudget));
    };

    const openBudgetForm = (editingBudget?: PlanningBudget) => {
        const otherBudgets = budgets.filter((budget) => budget.id !== editingBudget?.id);

        openModal(
            <BudgetFormModal
                initialBudget={editingBudget}
                ruleOptions={ruleOptions}
                labelOf={labelOf}
                monthLabel={formatMonthLabel(monthKey)}
                budgetNameById={budgetNameById}
                previewRules={(rules: BudgetRuleSet) => previewBudgetRules(rules, otherBudgets, { categories, groups, transactions, creditCardInvoices, monthKey, today })}
                suggestAmount={(rules: BudgetRuleSet) => suggestBudgetAmount(rules, { categories, groups, transactions, creditCardInvoices, monthKey })}
                onSubmit={(draft) => handleSubmitBudget(editingBudget, draft)}
            />,
        );
    };

    const listPath = location.pathname.startsWith("/orcamentos") ? "/orcamentos" : "/budgets";
    const monthQuery = `?${BUDGET_MONTH_PARAM}=${monthKey}`;
    const openBudget = (id: string) => navigate(`${listPath}/${id}${monthQuery}`);
    const backToList = () => navigate(`${listPath}${monthQuery}`);

    const confirmDeleteBudget = (budget: PlanningBudget) => {
        openModal(
            <ConfirmActionModal
                title="Excluir orçamento"
                description={`O orçamento "${budgetNameById.get(budget.id) ?? "sem nome"}" será removido. Suas transações não são alteradas.`}
                confirmLabel="Excluir"
                onConfirm={async () => {
                    await saveBudgets((current) => removeBudgetById(current, budget.id));
                    if (budgetId === budget.id) backToList();
                }}
            />,
        );
    };

    if (budgetId) {
        const progress = overview.progresses.find((item) => item.budget.id === budgetId);

        if (!progress) {
            return (
                <div className="flex min-h-full flex-col items-center justify-center gap-3 text-center">
                    <p className="text-sm text-white/55">Este orçamento não existe mais.</p>
                    <Button variant="secondary" type="button" onClick={backToList}>
                        Voltar para orçamentos
                    </Button>
                </div>
            );
        }

        const { iconName, color } = visualOf(progress.budget.include[0]);

        return (
            <BudgetDetailView
                progress={progress}
                name={budgetNameById.get(progress.budget.id) ?? "Orçamento"}
                iconName={iconName}
                color={color}
                monthKey={monthKey}
                onMonthChange={setMonthKey}
                budgetNameById={budgetNameById}
                onBack={backToList}
                onEdit={() => openBudgetForm(progress.budget)}
                onDelete={() => confirmDeleteBudget(progress.budget)}
            />
        );
    }

    return (
        <div className="flex min-h-full flex-col gap-3">
            <PlanningPageHeader toolbar={<BudgetsToolbar monthKey={monthKey} onMonthChange={setMonthKey} onCreate={() => openBudgetForm()} />} />

            {budgets.length === 0 ? (
                <BudgetsEmptyState onCreate={() => openBudgetForm()} />
            ) : (
                <div className="flex flex-col-reverse gap-4 lg:flex-row lg:items-start">
                    <section className="grid min-w-0 flex-1 content-start gap-4 sm:grid-cols-2">
                        {overview.progresses.map((progress, index) => {
                            const { iconName, color } = visualOf(progress.budget.include[0]);

                            return (
                                <BudgetCard
                                    key={progress.budget.id}
                                    index={index}
                                    progress={progress}
                                    name={budgetNameById.get(progress.budget.id) ?? "Orçamento"}
                                    iconName={iconName}
                                    color={color}
                                    onOpen={() => openBudget(progress.budget.id)}
                                />
                            );
                        })}
                    </section>
                    <div className="flex w-full flex-col gap-4 lg:sticky lg:top-4 lg:w-80 lg:shrink-0">
                        <BudgetsOverviewPanel overview={overview} />
                        <BudgetsTotalsCard overview={overview} />
                    </div>
                </div>
            )}
        </div>
    );
}
