import { Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import type { PlanningBudget, PlanningBudgetRule } from "../../context/FinanceContext";
import { DEFAULT_BUDGET_ALERT_PERCENT, getBudgetRuleKey } from "../../context/finance/planningBudgets";
import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../lib/currencyMask";
import { BudgetIconField } from "../pages/budgets/BudgetIconField";
import { BudgetRuleField } from "../pages/budgets/BudgetRuleField";
import { createBudgetRuleResolver, type BudgetRuleLabelResolver, type BudgetRuleOptions, getBudgetDisplayName } from "../pages/budgets/budgetRuleOptions";
import type { BudgetRuleSet } from "../pages/budgets/budgetRules";
import { BudgetFormPreview } from "../pages/budgets/BudgetFormPreview";
import type { BudgetRulesPreview } from "../pages/budgets/budgetUtils";
import { formatReportCurrency } from "../pages/planning/planningReportFormatting";
import { useSaveAndContinue } from "../transactions/SaveAndContinue";
import { SheetGroup, SheetRow } from "../transactions/TransactionSheet";
import { ModalFooterAction } from "./ModalChrome";
import { ModalStructure } from "./ModalStructure";
import { NameInput, REGISTRY_MODAL_WIDTH, RegistryModal, type SaveMode, useRegistrySubmit } from "./RegistryModal";

export type BudgetFormDraft = Pick<PlanningBudget, "name" | "include" | "exclude" | "amount" | "alertPercent" | "icon">;

interface BudgetFormModalProps {
    initialBudget?: PlanningBudget;
    ruleOptions: BudgetRuleOptions;
    labelOf: BudgetRuleLabelResolver;
    monthLabel: string;
    /** Nome de cada orçamento já salvo, para apontar sobreposições na prévia. */
    budgetNameById: Map<string, string>;
    previewRules: (rules: BudgetRuleSet) => BudgetRulesPreview;
    suggestAmount: (rules: BudgetRuleSet) => number | null;
    onSubmit: (draft: BudgetFormDraft) => Promise<void> | void;
    /** Só na edição: pede a confirmação de exclusão. */
    onDelete?: () => void;
}

function formatAmountInput(amount: number): string {
    return formatCurrencyFromDigits(String(Math.round(amount * 100)));
}

function withoutRule(rules: PlanningBudgetRule[], rule: PlanningBudgetRule): PlanningBudgetRule[] {
    const key = getBudgetRuleKey(rule);
    return rules.filter((item) => getBudgetRuleKey(item) !== key);
}

export function BudgetFormModal(props: BudgetFormModalProps) {
    const { formKey, justSaved, markSaved } = useSaveAndContinue();
    return (
        <ModalStructure height="auto" width={REGISTRY_MODAL_WIDTH}>
            <BudgetForm key={formKey} {...props} justSaved={justSaved} onSavedAndContinue={markSaved} />
        </ModalStructure>
    );
}

function BudgetForm({ initialBudget, ruleOptions, labelOf, monthLabel, budgetNameById, previewRules, suggestAmount, onSubmit, onDelete, justSaved, onSavedAndContinue }: BudgetFormModalProps & { justSaved: boolean; onSavedAndContinue: () => void }) {
    const { submitting, error, setError, run } = useRegistrySubmit(onSavedAndContinue);
    const [name, setName] = useState(initialBudget?.name ?? "");
    const [include, setInclude] = useState<PlanningBudgetRule[]>(initialBudget?.include ?? []);
    const [exclude, setExclude] = useState<PlanningBudgetRule[]>(initialBudget?.exclude ?? []);
    const [amountInput, setAmountInput] = useState(initialBudget ? formatAmountInput(initialBudget.amount) : "R$ 0,00");
    const [alertPercent, setAlertPercent] = useState(initialBudget?.alertPercent ?? DEFAULT_BUDGET_ALERT_PERCENT);

    const [icon, setIcon] = useState(initialBudget?.icon);

    const rules = useMemo(() => ({ include, exclude }), [exclude, include]);
    const preview = useMemo(() => previewRules(rules), [previewRules, rules]);
    const suggestion = useMemo(() => (include.length > 0 ? suggestAmount(rules) : null), [include.length, rules, suggestAmount]);
    const { visualOf, visualOfBudget } = useMemo(() => createBudgetRuleResolver(ruleOptions), [ruleOptions]);
    const amount = parseCurrencyDigitsToNumber(extractCurrencyDigits(amountInput));
    const fallbackName = include.length > 0 ? getBudgetDisplayName({ name: "", include }, labelOf) : "";

    const visual = visualOfBudget({ include, icon });
    const missingRules = Boolean(error) && include.length === 0;
    const missingAmount = Boolean(error) && !missingRules && amount <= 0;
    const suggestionButton =
        suggestion !== null ? (
            <button type="button" onClick={() => setAmountInput(formatAmountInput(suggestion))} className="text-accent-bright transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:text-white/45 sm:hover:text-accent-bright">
                usar média: {formatReportCurrency(suggestion)}
            </button>
        ) : null;

    const save = (mode: SaveMode = "close") => {
        if (include.length === 0) {
            setError("Adicione pelo menos uma regra de despesas que entram.");
            return;
        }

        if (amount <= 0) {
            setError("Informe um teto maior que zero.");
            return;
        }

        void run(async () => onSubmit({ name: name.trim(), include, exclude, amount, alertPercent, icon }), mode);
    };

    return (
        <RegistryModal
            title={initialBudget ? "Editando orçamento" : "Novo orçamento"}
            error={error}
            submitting={submitting}
            justSaved={justSaved}
            submitLabel={initialBudget ? "Salvar alterações" : "Criar orçamento"}
            onSubmit={() => save()}
            onContinue={initialBudget ? undefined : () => save("continue")}
            footer={
                onDelete ? (
                    <ModalFooterAction tone="danger" onClick={onDelete} disabled={submitting}>
                        <Trash2 size={15} /> Excluir orçamento
                    </ModalFooterAction>
                ) : null
            }
            preview={
                <BudgetFormPreview
                    name={name.trim() || fallbackName || "Novo orçamento"}
                    visual={visual}
                    amount={amount}
                    alertPercent={alertPercent}
                    preview={include.length > 0 ? preview : null}
                    monthLabel={monthLabel}
                    budgetNameById={budgetNameById}
                />
            }
        >
            <NameInput label="Nome do orçamento" placeholder={fallbackName || "Ex.: Contas da casa"} value={name} onChange={setName} maxLength={60} />

            <BudgetRuleField
                include={include}
                exclude={exclude}
                options={ruleOptions}
                labelOf={labelOf}
                invalid={missingRules}
                onAdd={(tone, rule) => (tone === "include" ? setInclude : setExclude)((current) => [...current, rule])}
                onRemove={(tone, rule) => (tone === "include" ? setInclude : setExclude)((current) => withoutRule(current, rule))}
            />

            <div className="shrink-0">
                <SheetGroup title="Limite">
                    <div className={missingAmount ? "rounded-t-xl shadow-[inset_2px_0_0_#fca5a5]" : undefined}>
                        <SheetRow label="Teto mensal" meta={missingAmount ? <span className="text-red-300">Informe o teto</span> : suggestionButton}>
                            <input
                                aria-label="Teto mensal"
                                aria-invalid={missingAmount}
                                className="min-h-12 w-full bg-transparent font-mono text-sm tabular-nums text-white caret-accent outline-none"
                                inputMode="numeric"
                                value={amountInput}
                                onChange={(event) => setAmountInput(formatCurrencyFromDigits(extractCurrencyDigits(event.target.value)))}
                                onFocus={(event) => event.currentTarget.select()}
                            />
                        </SheetRow>
                    </div>
                    <SheetRow label="Avisar em" meta={amount > 0 ? `${alertPercent}% · ${formatReportCurrency((amount * alertPercent) / 100)}` : `${alertPercent}%`}>
                        <input
                            aria-label="Avisar ao atingir"
                            aria-valuetext={`${alertPercent}%`}
                            type="range"
                            min={50}
                            max={100}
                            step={5}
                            value={alertPercent}
                            onChange={(event) => setAlertPercent(Number(event.target.value))}
                            className="block w-full accent-accent"
                        />
                    </SheetRow>
                </SheetGroup>
            </div>

            <BudgetIconField value={icon} ruleIconName={visualOf(include[0]).iconName} color={visual.color} onChange={setIcon} />
        </RegistryModal>
    );
}
