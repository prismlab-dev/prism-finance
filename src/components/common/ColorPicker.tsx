import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Pipette, Plus } from "lucide-react";
import { hexToHsv, hsvToHex, parseHexColor, type Hsv } from "../../lib/color";
import { AnchoredOverlay } from "../transactions/AnchoredOverlay";
import { IconButton } from "../ui/IconButton";

const PRESETS = ["#64748B", "#34D399", "#60A5FA", "#A78BFA", "#F472B6", "#FBBF24", "#F87171"];
const SWATCH_CLASS = "h-6 w-6 shrink-0 rounded-full outline-offset-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:hover:scale-100";

interface EyeDropperConstructor {
    new (): { open: () => Promise<{ sRGBHex: string }> };
}

interface ColorPickerProps {
    /** Nome acessível (ex.: "Cor da carteira"). */
    ariaLabel: string;
    value: string;
    onChange: (hex: string) => void;
    disabled?: boolean;
}

/** Amostras prontas, mais um seletor próprio (área de tom, matiz, código hex e conta-gotas). */
export function ColorPicker({ ariaLabel, value, onChange, disabled = false }: ColorPickerProps) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const overlayRef = useRef<HTMLDivElement>(null);
    const current = parseHexColor(value) ?? PRESETS[0];
    const isCustom = !PRESETS.includes(current);

    useEffect(() => {
        if (!open) return;
        const close = (event: MouseEvent) => {
            const target = event.target as Node;
            if (!overlayRef.current?.contains(target) && !triggerRef.current?.contains(target)) setOpen(false);
        };
        const escape = (event: globalThis.KeyboardEvent) => {
            if (event.key !== "Escape") return;
            setOpen(false);
            triggerRef.current?.focus();
        };
        document.addEventListener("mousedown", close, true);
        document.addEventListener("keydown", escape);
        return () => {
            document.removeEventListener("mousedown", close, true);
            document.removeEventListener("keydown", escape);
        };
    }, [open]);

    return (
        <div role="group" aria-label={ariaLabel} className="flex flex-wrap items-center gap-2.5 py-2">
            {PRESETS.map((preset) => (
                <button
                    key={preset}
                    type="button"
                    aria-label={preset}
                    aria-pressed={preset === current}
                    disabled={disabled}
                    onClick={() => onChange(preset)}
                    className={`${SWATCH_CLASS} ${preset === current ? "outline-2 outline-white" : ""} ${disabled ? "opacity-40" : ""}`}
                    style={{ backgroundColor: preset }}
                />
            ))}
            <button
                ref={triggerRef}
                type="button"
                aria-label="Cor personalizada"
                aria-haspopup="dialog"
                aria-expanded={open}
                title="Cor personalizada"
                disabled={disabled}
                onClick={() => setOpen((state) => !state)}
                className={`${SWATCH_CLASS} flex items-center justify-center ${isCustom ? "outline-2 outline-white" : "border border-dashed border-white/40 text-white/60"} ${disabled ? "opacity-40" : ""}`}
                style={isCustom ? { backgroundColor: current } : undefined}
            >
                {isCustom ? null : <Plus size={13} />}
            </button>
            <span className="font-mono text-xs text-white/40">{current}</span>

            <AnchoredOverlay anchorRef={triggerRef} overlayRef={overlayRef} isOpen={open && !disabled} overlayWidth={248} preferredMaxHeight={300} align="center" surface="solid" className="p-3">
                <ColorPanel value={current} onChange={onChange} />
            </AnchoredOverlay>
        </div>
    );
}

export function ColorPanel({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
    // O HSV fica no estado para o matiz não se perder em cinzas e pretos.
    const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value));
    const [draft, setDraft] = useState(value);
    const EyeDropper = (window as { EyeDropper?: EyeDropperConstructor }).EyeDropper;

    const apply = (next: Hsv) => {
        const hex = hsvToHex(next);
        setHsv(next);
        setDraft(hex);
        onChange(hex);
    };
    const applyHex = (hex: string) => {
        setHsv(hexToHsv(hex));
        setDraft(hex);
        onChange(hex);
    };
    const pick = (event: PointerEvent<HTMLDivElement>) => {
        const box = event.currentTarget.getBoundingClientRect();
        const clamp = (n: number) => Math.min(1, Math.max(0, n));
        apply({ h: hsv.h, s: clamp((event.clientX - box.left) / box.width), v: 1 - clamp((event.clientY - box.top) / box.height) });
    };
    const nudge = (event: KeyboardEvent<HTMLDivElement>) => {
        const step = { ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[event.key];
        if (!step) return;
        event.preventDefault();
        apply({ h: hsv.h, s: Math.min(1, Math.max(0, hsv.s + step[0])), v: Math.min(1, Math.max(0, hsv.v + step[1])) });
    };

    return (
        <div className="flex flex-col gap-3">
            <div
                role="slider"
                tabIndex={0}
                aria-label="Saturação e brilho"
                aria-valuenow={Math.round(hsv.s * 100)}
                aria-valuetext={`Saturação ${Math.round(hsv.s * 100)}%, brilho ${Math.round(hsv.v * 100)}%`}
                onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    pick(event);
                }}
                onPointerMove={(event) => event.buttons === 1 && pick(event)}
                onKeyDown={nudge}
                className="relative h-36 cursor-crosshair touch-none rounded-lg outline-offset-2 focus-visible:outline-2 focus-visible:outline-accent"
                style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
            >
                <span aria-hidden="true" className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
            </div>
            <input
                type="range"
                min={0}
                max={359}
                value={Math.round(hsv.h)}
                aria-label="Matiz"
                onChange={(event) => apply({ ...hsv, h: Number(event.target.value) })}
                className="h-3 w-full cursor-pointer appearance-none rounded-full [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,0.5)]"
                style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
            />
            <div className="flex items-center gap-2">
                <span aria-hidden="true" className="h-9 w-9 shrink-0 rounded-lg border border-white/[0.12]" style={{ backgroundColor: hsvToHex(hsv) }} />
                <input
                    aria-label="Código hexadecimal"
                    value={draft}
                    spellCheck={false}
                    maxLength={7}
                    onFocus={(event) => event.currentTarget.select()}
                    onChange={(event) => {
                        const text = event.target.value;
                        setDraft(text);
                        const hex = text.replace("#", "").length === 6 ? parseHexColor(text) : null;
                        if (!hex) return;
                        setHsv(hexToHsv(hex));
                        onChange(hex);
                    }}
                    onBlur={() => applyHex(parseHexColor(draft) ?? hsvToHex(hsv))}
                    onKeyDown={(event) => {
                        if (event.key !== "Enter") return;
                        event.preventDefault();
                        applyHex(parseHexColor(draft) ?? hsvToHex(hsv));
                    }}
                    className="field-embedded-input min-w-0 flex-1 rounded-lg border border-white/[0.1] bg-black/35 px-2.5 py-2 font-mono text-sm uppercase text-white outline-none focus:border-white/[0.4]"
                />
                {EyeDropper ? (
                    <IconButton aria-label="Conta-gotas" title="Pegar uma cor da tela" onClick={() => void new EyeDropper().open().then((result) => applyHex(parseHexColor(result.sRGBHex) ?? value), () => undefined)}>
                        <Pipette size={15} />
                    </IconButton>
                ) : null}
            </div>
        </div>
    );
}
