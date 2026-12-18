import { useState, type ReactNode } from "react";
import type { StatementReview, StatementReviewRow } from "../../../../context/finance/statementImport/reviewStatementImport";
import { formatCurrency } from "../../../../lib/formatters";
import { Button } from "../../../ui/Button";
import { Switch } from "../../../ui/Switch";

function formatDate(date: string): string {
    return date.split("-").reverse().join("/");
}

function ReviewRow({ row, detail, control }: { row: StatementReviewRow; detail?: string; control?: ReactNode }) {
    return (
        <li className="flex items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
                <p className="break-words text-sm text-white">{row.description}</p>
                <p className="mt-0.5 text-xs text-white/45">
                    {formatDate(row.date)}
                    {detail ? ` · ${detail}` : null}
                </p>
            </div>
            <span className={`shrink-0 text-sm tabular-nums ${row.amount > 0 ? "text-emerald-200" : "text-white/80"}`}>{formatCurrency(row.amount)}</span>
            {control}
        </li>
    );
}

function RowList({ children }: { children: ReactNode }) {
    return <ul className="max-h-72 divide-y divide-white/[0.06] overflow-y-auto rounded-xl border border-white/[0.08] bg-white/[0.02]">{children}</ul>;
}

interface ChoiceSectionProps {
    title: string;
    description: string;
    rows: StatementReviewRow[];
    chosenRows: ReadonlySet<number>;
    disabled: boolean;
    onChoose: (indexes: number[], isChosen: boolean) => void;
    describe: (row: StatementReviewRow) => string | undefined;
}

/** Linhas que só entram se o usuário mandar. Começam de fora. */
function ChoiceSection({ title, description, rows, chosenRows, disabled, onChoose, describe }: ChoiceSectionProps) {
    if (rows.length < 1) return null;
    const areAllChosen = rows.every((row) => chosenRows.has(row.index));

    return (
        <section aria-label={title} className="space-y-2">
            <div className="flex flex-wrap items-end justify-between gap-2">
                <div className="min-w-0">
                    <h4 className="text-sm font-medium text-white">{title} ({rows.length})</h4>
                    <p className="mt-0.5 max-w-[60ch] text-sm text-white/50">{description}</p>
                </div>
                <Button size="sm" disabled={disabled} onClick={() => onChoose(rows.map((row) => row.index), !areAllChosen)}>
                    {areAllChosen ? "Deixar todas de fora" : "Importar todas"}
                </Button>
            </div>
            <RowList>
                {rows.map((row) => (
                    <ReviewRow
                        key={row.index}
                        row={row}
                        detail={describe(row)}
                        control={
                            <Switch
                                aria-label={`Importar ${row.description} de ${formatDate(row.date)}`}
                                checked={chosenRows.has(row.index)}
                                disabled={disabled}
                                onCheckedChange={(isChosen) => onChoose([row.index], isChosen)}
                            />
                        }
                    />
                ))}
            </RowList>
        </section>
    );
}

/** Lista só de leitura, recolhida até o usuário querer conferir. */
function CollapsedSection({ title, rows }: { title: string; rows: StatementReviewRow[] }) {
    const [isOpen, setIsOpen] = useState(false);
    if (rows.length < 1) return null;

    return (
        <section aria-label={title} className="space-y-2">
            <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-medium text-white">{title} ({rows.length})</h4>
                <Button size="sm" variant="ghost" aria-expanded={isOpen} onClick={() => setIsOpen((current) => !current)}>
                    {isOpen ? "Ocultar" : "Ver"}
                </Button>
            </div>
            {isOpen ? <RowList>{rows.map((row) => <ReviewRow key={row.index} row={row} />)}</RowList> : null}
        </section>
    );
}

function describeMatch({ match }: StatementReviewRow): string | undefined {
    return match ? `parece com "${match.title}", de ${formatDate(match.date)}${match.isPending ? ", ainda pendente" : ""}` : undefined;
}

interface StatementImportReviewProps {
    review: StatementReview;
    chosenRows: ReadonlySet<number>;
    disabled: boolean;
    onChoose: (indexes: number[], isChosen: boolean) => void;
}

/** Conferência do extrato: o que precisa de decisão vem antes do que já está resolvido. */
export function StatementImportReview({ review, chosenRows, disabled, onChoose }: StatementImportReviewProps) {
    const { byStatus } = review;
    return (
        <div className="space-y-5">
            <ChoiceSection
                title="Possíveis duplicadas"
                description="Já existe uma transação com o mesmo valor, em data próxima, nesta carteira. Ficam de fora até você marcar as que são outra compra."
                rows={byStatus.possible_duplicate}
                chosenRows={chosenRows}
                disabled={disabled}
                onChoose={onChoose}
                describe={describeMatch}
            />
            <ChoiceSection
                title="Apagadas por você"
                description="Foram importadas antes e você apagou. Ficam de fora, a não ser que queira de volta."
                rows={byStatus.deleted}
                chosenRows={chosenRows}
                disabled={disabled}
                onChoose={onChoose}
                describe={() => undefined}
            />
            <CollapsedSection title="Novas" rows={byStatus.new} />
            <CollapsedSection title="Já importadas" rows={byStatus.imported} />
        </div>
    );
}
