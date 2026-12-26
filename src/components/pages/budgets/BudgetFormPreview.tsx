import { PreviewFigure, PreviewItem } from "../../modal/RegistryModal";
import { formatReportCurrency } from "../planning/planningReportFormatting";
import { BudgetIconTile } from "./BudgetIconTile";
import { BudgetProgressBar } from "./BudgetProgressBar";
import type { BudgetRuleResolver } from "./budgetRuleOptions";
import { BudgetRulesPreviewPanel } from "./BudgetRulesPreviewPanel";
import { resolveStatus, type BudgetRulesPreview } from "./budgetUtils";

interface BudgetFormPreviewProps {
    name: string;
    visual: ReturnType<BudgetRuleResolver["visualOf"]>;
    amount: number;
    alertPercent: number;
    /** Null enquanto não há regra de entrada. */
    preview: BudgetRulesPreview | null;
    monthLabel: string;
    budgetNameById: Map<string, string>;
}

/** Coluna "Como vai ficar" do orçamento: o cartão, o mês contra o teto e as despesas puxadas. */
export function BudgetFormPreview({ name, visual, amount, alertPercent, preview, monthLabel, budgetNameById }: BudgetFormPreviewProps) {
    const remaining = preview ? amount - preview.projected : 0;

    return (
        <>
            <PreviewItem mark={<BudgetIconTile iconName={visual.iconName} color={visual.color} />} title={name} sub={`avisa em ${alertPercent}%`} value={formatReportCurrency(amount)} />
            {preview ? (
                <>
                    <div className="shrink-0">
                        <PreviewFigure
                            label={`Gasto em ${monthLabel}`}
                            value={formatReportCurrency(preview.spent)}
                            sub={[
                                preview.forecast > 0 ? `+ ${formatReportCurrency(preview.forecast)} previsto` : "",
                                amount > 0 ? `${remaining < 0 ? "passa" : "sobram"} ${formatReportCurrency(Math.abs(remaining))}` : "",
                            ].filter(Boolean).join(" · ")}
                        />
                        {amount > 0 ? (
                            <BudgetProgressBar
                                className="mt-2 h-1.5"
                                progress={{ budget: { amount, alertPercent }, spent: preview.spent, projected: preview.projected, status: resolveStatus(preview.spent, preview.projected, { amount, alertPercent }) }}
                            />
                        ) : null}
                    </div>
                    <BudgetRulesPreviewPanel preview={preview} monthLabel={monthLabel} budgetNameById={budgetNameById} />
                </>
            ) : (
                <p className="shrink-0 rounded-xl border border-dashed border-white/[0.08] px-3 py-6 text-center text-[13px] text-white/45">Nenhuma despesa ainda</p>
            )}
        </>
    );
}
