import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { fn } from "storybook/test";
import { SAMPLE_PLANNING_SUMMARY, SAMPLE_TODAY_DATE } from "../../../stories/mocks/sampleReports";
import { SAMPLE_SNAPSHOT } from "../../../stories/mocks/sampleFinance";
import { CreditCardOptionContent } from "./CreditCardOptionContent";
import { PlanningAlertsPanel } from "./PlanningAlertsPanel";
import { PlanningControlGroup } from "./PlanningControlGroup";
import { PlanningFiltersPanel } from "./PlanningFiltersPanel";
import { PlanningMonthBoard } from "./PlanningMonthBoard";
import { PlanningMonthList } from "./PlanningMonthList";
import { PlanningMonthSummary } from "./PlanningMonthSummary";
import { PlanningPageHeader } from "./PlanningPageHeader";
import { PlanningProjectionContextMenu } from "./PlanningProjectionContextMenu";
import { PlanningSimulatorPanel } from "./PlanningSimulatorPanel";
import { PlanningSummaryCards } from "./PlanningSummaryCards";
import { PlanningTable } from "./PlanningTable";
import { PlanningTimelineToolbar, WalletOptionContent } from "./PlanningTimelineToolbar";
import { PlanningToggleRow } from "./PlanningToggleRow";
import { buildPlanningProjectionContextActions } from "./planningProjectionContextActions";
import { usePlanningPage } from "./usePlanningPage";

// Linha do tempo do planejamento. As peças com dados usam o mesmo hook da página (`usePlanningPage`) sobre os dados fictícios.
const meta = { title: "Componentes/Planejamento/Linha do tempo", parameters: { layout: "padded", route: "/planning" } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

const s = SAMPLE_SNAPSHOT;

function Harness({ children }: { children: (page: ReturnType<typeof usePlanningPage>) => React.ReactNode }) {
    return <>{children(usePlanningPage())}</>;
}

export const Cabecalho: Story = { name: "PlanningPageHeader", render: () => <PlanningPageHeader toolbar={<span className="text-sm text-white/60">toolbar</span>} /> };

export const BarraDeFerramentas: Story = {
    name: "PlanningTimelineToolbar",
    render: () => {
        const [months, setMonths] = useState(9);
        const [walletIds, setWalletIds] = useState(s.wallets.map((wallet) => wallet.id));
        const [cardIds, setCardIds] = useState(s.creditCards.map((card) => card.id));
        return (
            <PlanningTimelineToolbar timelineMonthCount={months} wallets={s.wallets} creditCards={s.creditCards}
                selectedWalletIds={walletIds} selectedCreditCardIds={cardIds}
                onSelectedWalletIdsChange={setWalletIds} onSelectedCreditCardIdsChange={setCardIds} onTimelineMonthCountChange={setMonths} />
        );
    },
};

export const MesAberto: Story = {
    name: "PlanningMonthBoard",
    render: () => <Harness>{(page) => <PlanningMonthBoard planning={page} />}</Harness>,
};
export const ListaDeMeses: Story = {
    name: "PlanningMonthList",
    render: () => (
        <div className="w-[300px]">
            <PlanningMonthList
                selectedMonthKey="2027-01"
                onSelect={fn()}
                months={[
                    { monthKey: "2026-12", name: "Dezembro", year: "2026", start: 8420, balance: 920, end: 9340 },
                    { monthKey: "2027-01", name: "Janeiro", year: "2027", start: 9340, balance: -10574, end: -1234 },
                    { monthKey: "2027-02", name: "Fevereiro", year: "2027", start: 1234567, balance: -1234567, end: 1234567 },
                ]}
            />
        </div>
    ),
};
export const ResumoDoMes: Story = {
    name: "PlanningMonthSummary",
    render: () => <PlanningMonthSummary start={3550} income={17220} outflow={20210} end={560} tables={[]} />,
};
export const TabelaDoMes: Story = {
    name: "PlanningTable",
    render: () => (
        <Harness>{(page) => page.board?.expense ? <div className="w-80"><PlanningTable table={page.board.expense} onToggleTable={fn()} onToggleRow={fn()} onRowMenu={fn()} onAdd={fn()} /></div> : null}</Harness>
    ),
};
const ROW = { canToggle: true, active: true, iconName: "shopping-cart", tone: "expense" } as const;

export const LinhaComChave: Story = {
    name: "PlanningToggleRow",
    render: () => (
        <div className="w-80 space-y-1">
            <PlanningToggleRow onToggle={fn()} row={{ ...ROW, label: "Freelance para a agência Horizonte Criativo", meta: "dia 20", amount: 2400, tone: "income", iconName: "briefcase" }} />
            <PlanningToggleRow onToggle={fn()} row={{ ...ROW, label: "Mercado", budgetUse: { spent: 1100, cap: 2500 }, amount: 1400, color: "#fcd34d", badge: { iconName: "shopping-cart", color: "#fcd34d", count: 14, title: "14 despesas" } }} />
            <PlanningToggleRow onToggle={fn()} row={{ ...ROW, active: false, label: "Academia", meta: "dia 8", amount: 150, badge: { iconName: "shopping-cart", color: "#93c5fd", title: "Orçamento Lazer" } }} />
        </div>
    ),
};
export const MenuDaProjecao: Story = {
    name: "PlanningProjectionContextMenu",
    parameters: { layout: "fullscreen" },
    render: () => <PlanningProjectionContextMenu state={{ itemId: "x", x: 80, y: 40 }} actions={buildPlanningProjectionContextActions({ itemType: "expense", isActive: true, canMove: true })} onSelect={fn()} onClose={fn()} />,
};
export const GrupoDeControles: Story = { name: "PlanningControlGroup", render: () => <PlanningControlGroup label="Visão"><span className="text-sm">Controles agrupados</span></PlanningControlGroup> };
export const FiltroDeMes: Story = {
    name: "PlanningFiltersPanel",
    render: () => {
        const [month, setMonth] = useState(SAMPLE_PLANNING_SUMMARY.selectedMonth);
        return <PlanningFiltersPanel selectedMonth={month} onMonthChange={setMonth} />;
    },
};
export const Resumo: Story = { name: "PlanningSummaryCards", render: () => <PlanningSummaryCards summary={SAMPLE_PLANNING_SUMMARY} /> };
export const Alertas: Story = { name: "PlanningAlertsPanel", render: () => <PlanningAlertsPanel summary={SAMPLE_PLANNING_SUMMARY} /> };
export const Simulador: Story = {
    name: "PlanningSimulatorPanel",
    render: () => (
        <PlanningSimulatorPanel amountInput="1200" paymentMethod="credit_card" walletId={s.wallets[0].id} creditCardId={s.creditCards[0].id} purchaseDate={SAMPLE_TODAY_DATE} installments={3}
            wallets={s.wallets} creditCards={s.creditCards} simulation={SAMPLE_PLANNING_SUMMARY.simulation} onAmountInputChange={fn()} onPaymentMethodChange={fn()} onWalletIdChange={fn()}
            onCreditCardIdChange={fn()} onPurchaseDateChange={fn()} onInstallmentsChange={fn()} onResetSimulation={fn()} />
    ),
};
export const OpcoesDoPlanejamento: Story = {
    name: "CreditCardOptionContent e WalletOptionContent",
    render: () => (
        <div className="w-64 space-y-2 text-sm">
            <CreditCardOptionContent option={{ id: s.creditCards[0].id, label: s.creditCards[0].name, searchText: "", creditCard: s.creditCards[0] }} />
            <WalletOptionContent option={{ id: s.wallets[0].id, label: s.wallets[0].name, searchText: "", wallet: s.wallets[0] }} />
        </div>
    ),
};
