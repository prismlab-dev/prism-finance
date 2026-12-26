import type { ReactNode } from "react";
import { formatCurrency } from "../../../../lib/formatters";
import { getLocalDateFromOffset } from "../../../../lib/localDate";
import type { PluggyAccount } from "../../../../lib/pluggyImport";
import { Button } from "../../../ui/Button";
import { CategoryPathLabel } from "../../../common/CategoryPathLabel";
import { SettingsFeedback } from "../SettingsSection";
import { SingleSelectCombobox } from "../../../transactions/SingleSelectCombobox";
import { SHEET_TRIGGER_CLASS } from "../../../transactions/TransactionSheet";
import { NO_WALLET_OPTION, toWalletEndpoint, WalletEndpointContent } from "../../../transactions/WalletEndpoint";
import { CategorySelect } from "./CategorySelect";
import { ImportRow, ImportSection } from "./ImportRow";
import { Figure, Note, ReviewColumns } from "./ReviewColumns";
import { useWalletImport, type RowKind, type WalletRow } from "./useWalletImport";

interface WalletReviewProps {
    account: PluggyAccount;
    wallet: { id: string; name: string; balance: number };
    /** Demais contas do Open Finance, para achar a outra ponta de uma transferência. */
    others: { id: string; walletId: string }[];
    from: string;
    header: ReactNode;
    onImported: (date: string) => void;
}

const SECTIONS: { kind: RowKind; title: string; aside: string }[] = [
    { kind: "new", title: "Novas", aside: "categoria sugerida" },
    { kind: "transfer", title: "Entre suas carteiras", aside: "não conta como gasto nem receita" },
    { kind: "team", title: "Equipe", aside: "registra o acerto e quita as partes" },
    { kind: "planned", title: "Já previstas", aside: "marca como paga, sem duplicar" },
    { kind: "duplicate", title: "Possíveis duplicadas", aside: "ficam de fora até você ligar" },
    { kind: "deleted", title: "Apagadas por você", aside: "ficam de fora até você ligar" },
];

const REPLACED_LABEL = { income: "receita", spending: "despesa", transfer: "transferência" } as const;

const shortDate = (date: string) => date.split("-").reverse().join("/");

export function WalletReview({ account, wallet, others, from, header, onImported }: WalletReviewProps) {
    const { otherWalletOf, chooseOtherWallet, wallets, treatAsPlain, rows, loading, busy, done, feedback, categories, isOn, toggle, categoryOf, chooseCategory, confirm } = useWalletImport(account, wallet.id, from, others);

    const selected = done ? [] : rows.filter(isOn);
    const balanceAfter = wallet.balance + selected.reduce((sum, row) => sum + row.amount, 0);
    const planned = selected.filter((row) => row.kind === "planned").length;
    const settlements = selected.filter((row) => row.kind === "team").length;
    const transfers = selected.filter((row) => row.kind === "transfer").length;
    const fresh = selected.length - planned - settlements - transfers;
    const count = (kind: RowKind) => rows.filter((row) => row.kind === kind && !isOn(row)).length;

    const detailOf = (row: WalletRow) => {
        if (row.planned) return `prevista ${formatCurrency(Math.abs(row.planned.value))}: ${row.planned.description}`;
        if (row.transfer) {
            const { replaces, walletId } = row.transfer;
            return replaces && walletId === otherWalletOf(row) ? `substitui a ${REPLACED_LABEL[replaces.type]} "${replaces.description}"` : undefined;
        }
        if (row.member) return row.amount < 0 ? `você paga ${row.member.displayName}` : `${row.member.displayName} te pagou`;
        if (row.existing?.status === "cancelled" || row.existing?.status === "skipped") return `parece com "${row.existing.description}", ignorada, de ${shortDate(row.existing.date)}`;
        if (row.match) return `parece com "${row.match.title}", de ${shortDate(row.match.date)}`;
        return undefined;
    };

    const categoryCell = (row: WalletRow) => {
        if (row.planned) return <span className="text-sm text-white/55"><CategoryPathLabel category={row.planned.category} /></span>;
        if (row.kind === "transfer") {
            const label = row.amount < 0 ? "Para qual carteira" : "De qual carteira";
            return (
                <div className="space-y-1">
                    <SingleSelectCombobox
                        hideLabel
                        label={label}
                        placeholder={label}
                        emptyMessage="Nenhuma carteira encontrada."
                        triggerClassName={SHEET_TRIGGER_CLASS}
                        value={otherWalletOf(row)}
                        options={[...wallets.filter((item) => item.isActive && item.id !== wallet.id).map(toWalletEndpoint), NO_WALLET_OPTION]}
                        onChange={(id) => chooseOtherWallet(row, id)}
                        overlayWidth={240}
                        renderOptionContent={(option) => <WalletEndpointContent option={option} />}
                    />
                    <Button variant="ghost" size="sm" disabled={busy} onClick={() => treatAsPlain(row.index)}>Não é transferência</Button>
                </div>
            );
        }
        if (!isOn(row)) return null;
        if (row.member) return <Button variant="ghost" size="sm" onClick={() => treatAsPlain(row.index)}>Não é acerto</Button>;
        return <CategorySelect categories={categories} amount={row.amount} value={categoryOf(row)} onChange={(id) => chooseCategory(row, id)} />;
    };

    const handleConfirm = async () => {
        if (await confirm()) onImported(getLocalDateFromOffset(0));
    };

    return (
        <ReviewColumns
            header={header}
            busy={busy}
            done={done}
            count={selected.length}
            hint={transfers + settlements + planned > 0 ? "Só as novas dá para desfazer em Importações recentes." : "Dá para desfazer em Importações recentes."}
            onConfirm={() => void handleConfirm()}
            summary={
                <>
                    <Figure label={`Saldo ${wallet.name}`} value={balanceAfter} />
                    <Figure label="Diferença para o banco" value={account.balance - balanceAfter} compare />
                    <Note label="Entram" lines={[fresh > 0 && `${fresh} ${fresh === 1 ? "nova" : "novas"}`, transfers > 0 && `${transfers} ${transfers === 1 ? "transferência" : "transferências"}`, settlements > 0 && `${settlements} de acerto com a equipe`, planned > 0 && `${planned} previstas pagas`]} />
                    <Note
                        label="Ficam de fora"
                        lines={[
                            count("duplicate") > 0 && `${count("duplicate")} ${count("duplicate") === 1 ? "possível duplicada" : "possíveis duplicadas"}`,
                            count("imported") > 0 && `${count("imported")} já importadas`,
                        ]}
                    />
                    {!done && Math.abs(account.balance - wallet.balance) < 0.005 ? (
                        <SettingsFeedback feedback={{ type: "info", message: `O saldo de ${wallet.name} já bate com o do banco. Provavelmente não precisa importar nada.` }} />
                    ) : null}
                </>
            }
        >
            <SettingsFeedback feedback={feedback} />
            {loading ? <p role="status" className="text-sm text-white/60">Buscando transações...</p> : null}
            {!loading && !feedback && rows.every((row) => row.kind === "imported") ? (
                <p className="text-sm text-white/60">Tudo em dia: nada novo desde {shortDate(from)}.</p>
            ) : null}
            {done
                ? null
                : SECTIONS.map(({ kind, title, aside }) => {
                      const list = rows.filter((row) => row.kind === kind);
                      return list.length < 1 ? null : (
                          <ImportSection key={kind} title={title} aside={aside}>
                              {list.map((row) => (
                                  <ImportRow
                                      key={row.index}
                                      title={row.description}
                                      date={row.date}
                                      detail={detailOf(row)}
                                      amount={row.amount}
                                      checked={isOn(row)}
                                      disabled={busy}
                                      onToggle={() => toggle(row.index)}
                                      category={categoryCell(row)}
                                  />
                              ))}
                          </ImportSection>
                      );
                  })}
        </ReviewColumns>
    );
}
