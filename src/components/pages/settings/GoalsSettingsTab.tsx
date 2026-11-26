import { useMemo } from "react";
import type { GoalSettings } from "../../../context/finance/domainTypes";
import { useFinanceActions, useFinanceGoalSettings, useFinanceWishItems } from "../../../context/FinanceContext";
import { SingleSelectCombobox, type ComboboxOptionBase } from "../../transactions/SingleSelectCombobox";
import { SettingsSection } from "./SettingsSection";

const DEDUCTION_OPTIONS: (ComboboxOptionBase & { id: GoalSettings["deductionRule"] })[] = [
    { id: "lowest_priority_first", label: "Menor prioridade primeiro", searchText: "menor prioridade" },
    { id: "proportional", label: "Proporcional ao guardado", searchText: "proporcional" },
    { id: "fixed_goal", label: "Sempre da mesma meta", searchText: "meta fixa" },
];

const HEADER_OPTIONS: (ComboboxOptionBase & { id: GoalSettings["headerBalanceMode"] })[] = [
    { id: "total", label: "Saldo total (inclui metas)", searchText: "total" },
    { id: "free_only", label: "Só o saldo livre", searchText: "livre" },
];

function renderLabel(option: ComboboxOptionBase) {
    return <span className="truncate">{option.label}</span>;
}

export function GoalsSettingsTab() {
    const settings = useFinanceGoalSettings();
    const goals = useFinanceWishItems();
    const { updateGoalSettings } = useFinanceActions();

    // A dedução só alcança metas com carteira.
    const goalOptions = useMemo(
        () =>
            goals
                .filter((goal) => goal.status === "active" && goal.walletId !== null)
                .map((goal) => ({ id: goal.id, label: goal.description || "Sem nome", searchText: goal.description })),
        [goals],
    );

    function setRule(value: string) {
        const rule = DEDUCTION_OPTIONS.find((option) => option.id === value)?.id;
        if (!rule) return;
        updateGoalSettings({ ...settings, deductionRule: rule, deductionGoalId: rule === "fixed_goal" ? settings.deductionGoalId : null });
    }

    function setHeaderMode(value: string) {
        const mode = HEADER_OPTIONS.find((option) => option.id === value)?.id;
        if (mode) updateGoalSettings({ ...settings, headerBalanceMode: mode });
    }

    return (
        <div>
            <SettingsSection
                title="Dedução automática"
                description="Quando uma saída sem meta passa do saldo livre da carteira, a diferença sai das metas dela por esta regra."
            >
                <div className="flex flex-col gap-3">
                    <SingleSelectCombobox
                        label="Regra de dedução"
                        value={settings.deductionRule}
                        placeholder="Escolha a regra"
                        emptyMessage="Nenhuma regra encontrada."
                        options={DEDUCTION_OPTIONS}
                        onChange={setRule}
                        disableSearch
                        renderOptionContent={renderLabel}
                    />
                    {settings.deductionRule === "fixed_goal" ? (
                        <SingleSelectCombobox
                            label="Meta usada na dedução"
                            value={settings.deductionGoalId ?? ""}
                            placeholder="Escolha a meta"
                            emptyMessage="Nenhuma meta com carteira."
                            options={goalOptions}
                            onChange={(goalId) => updateGoalSettings({ ...settings, deductionGoalId: goalId })}
                            renderOptionContent={renderLabel}
                        />
                    ) : null}
                    {settings.deductionRule === "fixed_goal" && !settings.deductionGoalId ? (
                        <p className="text-xs text-white/45">Sem meta escolhida, a dedução usa "menor prioridade primeiro" até você escolher uma.</p>
                    ) : null}
                </div>
            </SettingsSection>
            <SettingsSection
                title="Saldo do header"
                description="Escolha se o saldo atual mostra o dinheiro guardado nas metas. Cada meta pode sobrescrever isso no próprio card."
            >
                <SingleSelectCombobox
                    label="Modo do saldo"
                    value={settings.headerBalanceMode}
                    placeholder="Escolha o modo"
                    emptyMessage="Nenhum modo encontrado."
                    options={HEADER_OPTIONS}
                    onChange={setHeaderMode}
                    disableSearch
                    renderOptionContent={renderLabel}
                />
            </SettingsSection>
        </div>
    );
}
