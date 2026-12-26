import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronsUpDown, Search } from "lucide-react";
import { normalizeComparisonText } from "../../context/finance/helpers";
import { AnchoredOverlay } from "./AnchoredOverlay";

export interface ComboboxOptionBase {
    id: string;
    label: string;
    searchText: string;
    disabled?: boolean;
}

interface SingleSelectComboboxProps<T extends ComboboxOptionBase> {
    label: string;
    value: string;
    placeholder: string;
    emptyMessage: string;
    options: T[];
    filterOption?: (option: T, query: string) => boolean;
    onChange: (value: string) => void;
    renderOptionContent: (option: T) => ReactNode;
    renderSelectedContent?: (option: T) => ReactNode;
    labelClassName?: string;
    hideLabel?: boolean;
    disabled?: boolean;
    disableSearch?: boolean;
    compactTrigger?: boolean;
    triggerClassName?: string;
    leadingIcon?: ReactNode;
    /** Esconde a setinha do gatilho (chips). */
    hideIndicator?: boolean;
    /** Substitui a setinha (ex.: saldo e "›"). */
    indicator?: ReactNode;
    searchPlaceholder?: string;
    /** Largura do menu quando ele deve ser maior que o gatilho. */
    overlayWidth?: number;
}

const DEFAULT_LABEL_CLASS = "text-[11px] uppercase tracking-[0.12em] text-white/50";

export function SingleSelectCombobox<T extends ComboboxOptionBase>({
    label,
    value,
    placeholder,
    emptyMessage,
    options,
    filterOption,
    onChange,
    renderOptionContent,
    renderSelectedContent,
    labelClassName = DEFAULT_LABEL_CLASS,
    hideLabel = false,
    disabled = false,
    disableSearch = false,
    compactTrigger = false,
    triggerClassName,
    leadingIcon,
    hideIndicator = false,
    indicator,
    searchPlaceholder = "Buscar",
    overlayWidth,
}: SingleSelectComboboxProps<T>) {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState("");
    const wrapperRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const searchInputRef = useRef<HTMLInputElement>(null);

    const selectedOption = useMemo(() => options.find((option) => option.id === value) ?? null, [options, value]);
    const filteredOptions = useMemo(() => {
        if (filterOption) return options.filter((option) => filterOption(option, query));
        const normalizedQuery = normalizeComparisonText(query);
        if (!normalizedQuery) {
            return options;
        }

        return options.filter((option) => normalizeComparisonText(option.searchText).includes(normalizedQuery));
    }, [filterOption, options, query]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const handleOutsideClick = (event: MouseEvent) => {
            if (!wrapperRef.current) {
                return;
            }

            if (event.target instanceof Node && !wrapperRef.current.contains(event.target) && !overlayRef.current?.contains(event.target)) {
                setIsOpen(false);
                setQuery("");
            }
        };

        const handleEscapeKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsOpen(false);
                setQuery("");
                triggerRef.current?.focus();
            }
        };

        document.addEventListener("mousedown", handleOutsideClick, true);
        document.addEventListener("keydown", handleEscapeKey);
        return () => {
            document.removeEventListener("mousedown", handleOutsideClick, true);
            document.removeEventListener("keydown", handleEscapeKey);
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) {
            return;
        }

        const focusTimeout = window.setTimeout(() => {
            searchInputRef.current?.focus();
        }, 0);

        return () => window.clearTimeout(focusTimeout);
    }, [isOpen]);

    useEffect(() => {
        if (!disabled) {
            return;
        }

        setIsOpen(false);
        setQuery("");
    }, [disabled]);

    const handleSelect = (nextValue: string) => {
        onChange(nextValue);
        setIsOpen(false);
        setQuery("");
    };

    const resolvedTriggerClassName =
        triggerClassName ??
        `flex w-full items-center justify-between rounded-xl border border-white/[0.1] bg-black/35 px-3 ${
            compactTrigger ? "py-1.5 text-xs" : "py-2.5 text-sm"
        } text-left text-white transition-colors`;

    return (
        <div ref={wrapperRef} className={`relative flex flex-col ${hideLabel ? "" : "gap-1.5"}`}>
            {!hideLabel && <span className={labelClassName}>{label}</span>}
            <button
                ref={triggerRef}
                type="button"
                onClick={() => {
                    if (disabled) {
                        return;
                    }
                    setIsOpen((current) => !current);
                }}
                disabled={disabled}
                aria-label={hideLabel ? label : undefined}
                className={`${resolvedTriggerClassName} ${disabled ? "cursor-not-allowed opacity-60" : "hover:border-white/[0.2]"}`}
            >
                <div className="flex min-w-0 flex-1 items-center gap-2">
                    {leadingIcon}
                    <div className="min-w-0 flex-1">
                        {selectedOption ? renderSelectedContent ? renderSelectedContent(selectedOption) : renderOptionContent(selectedOption) : <span className="text-white/40">{placeholder}</span>}
                    </div>
                </div>
                {hideIndicator ? null : indicator ?? <ChevronsUpDown size={15} className="ml-2 shrink-0 text-white/55" />}
            </button>

            <AnchoredOverlay anchorRef={triggerRef} overlayRef={overlayRef} isOpen={isOpen && !disabled} preferredMaxHeight={330} overlayWidth={overlayWidth} surface="solid" className="p-2">
                    {!disableSearch && (
                        <div className="relative mb-2">
                            <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-white/40" />
                            <input
                                ref={searchInputRef}
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder={searchPlaceholder}
                                className="w-full rounded-lg border border-white/[0.1] bg-black/45 py-2 pl-8 pr-2 text-sm text-white outline-none transition-colors placeholder:text-white/35 focus:border-white/[0.25]"
                            />
                        </div>
                    )}

                    <div className="elegant-scrollbar pr-1 max-h-56 space-y-1 overflow-y-auto">
                        {filteredOptions.map((option) => {
                            const selected = option.id === value;
                            return (
                                <button
                                    key={option.id}
                                    type="button"
                                    disabled={option.disabled}
                                    onClick={() => handleSelect(option.id)}
                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors ${
                                        selected ? "bg-white/[0.1] text-white" : "text-white/80 hover:bg-white/[0.06]"
                                    }`}
                                >
                                    <div className="min-w-0 flex-1">{renderOptionContent(option)}</div>
                                </button>
                            );
                        })}
                        {filteredOptions.length === 0 && <p className="px-2.5 py-1.5 text-sm text-white/45">{emptyMessage}</p>}
                    </div>
            </AnchoredOverlay>
        </div>
    );
}
