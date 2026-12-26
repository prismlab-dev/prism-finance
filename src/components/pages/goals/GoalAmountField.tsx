import { extractCurrencyDigits, formatCurrencyFromDigits, parseCurrencyDigitsToNumber } from "../../../lib/currencyMask";
import { SHEET_CHIP_ACTIVE_CLASS, SHEET_CHIP_CLASS, SheetAmount } from "../../transactions/TransactionSheet";
import { formatCurrency } from "../planning/planningTimelineUtils";
import type { AmountShortcut } from "./goalShortcuts";

interface GoalAmountFieldProps {
    digits: string;
    onChange: (digits: string) => void;
    shortcuts: AmountShortcut[];
    error: string | null;
    autoFocus?: boolean;
    disabled?: boolean;
}

/** Valor em destaque de guardar/tirar: só a mensagem de erro embaixo, e os atalhos de um clique. */
export function GoalAmountField({ digits, onChange, shortcuts, error, autoFocus, disabled = false }: GoalAmountFieldProps) {
    const amount = parseCurrencyDigitsToNumber(digits);
    return (
        <div className="shrink-0">
            <SheetAmount autoFocus={autoFocus} value={digits ? formatCurrencyFromDigits(digits) : ""} onChange={(value) => onChange(extractCurrencyDigits(value))} disabled={disabled} />
            {error ? <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p> : null}
            {shortcuts.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-2">
                    {shortcuts.map((shortcut) => {
                        const active = Math.abs(amount - shortcut.value) < 0.005;
                        return (
                            <button
                                key={shortcut.name}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onChange(String(Math.round(shortcut.value * 100)))}
                                disabled={disabled}
                                className={`${SHEET_CHIP_CLASS} ${active ? SHEET_CHIP_ACTIVE_CLASS : ""}`}
                            >
                                {shortcut.name} {formatCurrency(shortcut.value)}
                            </button>
                        );
                    })}
                </div>
            ) : null}
        </div>
    );
}
