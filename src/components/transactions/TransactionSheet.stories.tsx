import type { Meta, StoryObj } from "@storybook/react-vite";
import { useState } from "react";
import { SAMPLE_TRANSACTIONS } from "../../stories/mocks/sampleFinance";
import { EditTransaction } from "../modal/EditTransaction";
import { DateField } from "./DateField";
import { TransactionDetailsRows } from "./TransactionDetailsRows";
import { SHEET_CHIP_CLASS, SheetAmount, SheetGroup, SheetRow, SheetToggleChip, TransactionTypeSwitch, type TransactionSheetKind } from "./TransactionSheet";
import { TransactionModeField } from "./TransactionModeField";
import { useTransactionDetails } from "./useTransactionDetails";
import type { TransactionMode } from "../../context/FinanceContext";

// Modal de transação "ficha" (direção A): seletor de tipo, valor, chips e grupos de linhas.
const meta = { title: "Componentes/Formulários/Ficha de transação", parameters: { layout: "padded" } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

function TypeSwitchDemo() {
    const [kind, setKind] = useState<TransactionSheetKind>("spending");
    return <TransactionTypeSwitch value={kind} onChange={setKind} />;
}

export const SeletorDeTipo: Story = { name: "TransactionTypeSwitch", render: () => <TypeSwitchDemo /> };
export const SeletorTravado: Story = { name: "TransactionTypeSwitch — travado (edição)", render: () => <TransactionTypeSwitch value="card" /> };

function SheetDemo() {
    const [amount, setAmount] = useState("R$ 1.240,00");
    return (
        <div className="flex w-[680px] max-w-full flex-col gap-4">
            <section>
                <SheetAmount value={amount} onChange={setAmount} />
                <div className="mt-3.5 flex gap-2"><span className={SHEET_CHIP_CLASS}>Hoje, 05/12</span><span className={SHEET_CHIP_CLASS}>Única</span></div>
            </section>
            <SheetGroup title="O quê">
                <SheetRow label="Descrição"><span className="text-sm">Reforma do banheiro</span></SheetRow>
                <SheetRow label="Categoria" meta="sugerida"><span className="text-sm">Casa › Manutenção</span></SheetRow>
            </SheetGroup>
            <SheetGroup title="De onde sai" aside="saldo R$ 4.380,12">
                <SheetRow label="Carteira"><span className="text-sm text-white/40">Selecione uma carteira</span></SheetRow>
            </SheetGroup>
        </div>
    );
}

export const Ficha: Story = { name: "SheetGroup + SheetRow", render: () => <SheetDemo /> };

const installment = SAMPLE_TRANSACTIONS.find((transaction) => transaction.installmentNumber === 3) ?? SAMPLE_TRANSACTIONS[0];
export const EditandoParcela: Story = { name: "Editando parcela", render: () => <EditTransaction transaction={installment} /> };

function ChipsDemo() {
    const [status, setStatus] = useState<"paid" | "pending">("paid");
    const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
    const [mode, setMode] = useState<TransactionMode>("installment");
    const [count, setCount] = useState("12");
    const [recurrence, setRecurrence] = useState("");
    return (
        <div className="flex flex-wrap items-center gap-2">
            <SheetToggleChip label="Status" options={[{ value: "paid", label: "Pago", dotClassName: "bg-emerald-400" }, { value: "pending", label: "Pendente", dotClassName: "bg-amber-300" }]} value={status} onChange={setStatus} />
            <DateField hideLabel chip triggerClassName={SHEET_CHIP_CLASS} value={date} onChange={setDate} />
            <TransactionModeField chipClassName={SHEET_CHIP_CLASS} mode={mode} onModeChange={setMode} installmentCountInput={count} onInstallmentCountChange={setCount} recurrenceCountInput={recurrence} onRecurrenceCountChange={setRecurrence} />
        </div>
    );
}

export const Chips: Story = { name: "Chips — status, data e repetição", render: () => <ChipsDemo /> };

function DetailsDemo() {
    const details = useTransactionDetails({ transactionId: "story", userId: "story-user", loadExisting: false, initialAnnotation: "" });
    return <div className="w-[680px] max-w-full"><SheetGroup title="Mais"><TransactionDetailsRows details={details} /></SheetGroup></div>;
}

export const AnotacaoEAnexos: Story = { name: "TransactionDetailsRows", render: () => <DetailsDemo /> };
