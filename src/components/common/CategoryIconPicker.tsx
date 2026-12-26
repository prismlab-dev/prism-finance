import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { CATEGORY_ICON_NAMES, getCategoryIconComponent, hasCategoryIconName, lucideRegistryName, normalizeCategoryIconName } from "../../lib/categoryIcons";
import { useD2Sprites, type D2Set } from "../../lib/d2Icons";
import { searchIcons, type SearchableIcon } from "../../lib/iconSearch";
import { FIELD_EMBEDDED_INPUT_CLASS, FIELD_ICON_CONTROL_CLASS } from "../transactions/transactionForm.constants";
import { EmptyState } from "../ui/EmptyState";

const ICONS_PER_BATCH = 96;
const DEFAULT_COLOR = "#64748B";

const D2_SECTIONS: { set: D2Set; label: string }[] = [
    { set: "solar-linear", label: "Solar · Linear" },
    { set: "solar-bold", label: "Solar · Bold" },
    { set: "solar-bold-duotone", label: "Solar · Bold duotone" },
    { set: "solar-line-duotone", label: "Solar · Line duotone" },
    { set: "solar-line-dual", label: "Solar · Line dual" },
    { set: "solar-broken", label: "Solar · Broken" },
    { set: "solar-outline", label: "Solar · Outline" },
    { set: "vadivam", label: "Vadivam" },
];
const D2_SETS = D2_SECTIONS.map((section) => section.set);

const SUGGESTED_ICON_NAMES = [
    "shopping-cart", "utensils", "coffee", "pizza", "car", "fuel", "bus", "plane", "house", "zap", "droplet", "wifi", "smartphone", "heart-pulse", "pill", "dumbbell", "graduation-cap", "book-open", "baby", "paw-print",
    "shirt", "scissors", "gift", "gamepad-2", "clapperboard", "music", "tv", "wrench", "receipt", "landmark", "credit-card", "wallet", "piggy-bank", "trending-up", "briefcase", "hand-coins", "banknote", "percent", "shield", "heart",
].filter(hasCategoryIconName);

type TagMap = Record<string, string[]>;

/** Etiquetas oficiais do Lucide (as mesmas da busca do site), baixadas só quando o seletor abre. */
function useLucideTags(): TagMap | null {
    const [tags, setTags] = useState<TagMap | null>(null);
    useEffect(() => {
        let active = true;
        void import("lucide-static/tags.json").then((module) => active && setTags(module.default as TagMap));
        return () => {
            active = false;
        };
    }, []);
    return tags;
}

interface CategoryIconPickerProps {
    value: string;
    categoryType: "expense" | "income";
    onChange: (iconName: string) => void;
    /** Cor da categoria, usada para pintar o ícone escolhido. */
    color?: string;
}

export function CategoryIconPicker({ value, categoryType, onChange, color = DEFAULT_COLOR }: CategoryIconPickerProps) {
    const activeIcon = normalizeCategoryIconName(value, categoryType);
    const [query, setQuery] = useState("");
    const [visibleCount, setVisibleCount] = useState(ICONS_PER_BATCH);
    const scrollRef = useRef<HTMLDivElement | null>(null);
    const lucideTags = useLucideTags();
    const { sprites, loading, failed } = useD2Sprites(D2_SETS);

    // Lucide sem os apelidos repetidos: a lista canônica é a do arquivo de etiquetas.
    const lucideIcons = useMemo<SearchableIcon[]>(() => {
        if (!lucideTags) return CATEGORY_ICON_NAMES.map((name) => ({ id: name, name, tags: [] }));
        return Object.entries(lucideTags)
            .map(([name, tags]) => ({ id: lucideRegistryName(name), name, tags }))
            .filter((icon) => hasCategoryIconName(icon.id));
    }, [lucideTags]);

    const sections = useMemo(() => {
        const all = [
            { label: "Lucide", icons: lucideIcons },
            ...D2_SECTIONS.map(({ set, label }) => ({
                label,
                icons: Array.from(sprites[set]?.keys() ?? [], (name) => ({ id: `${set}:${name}`, name, tags: lucideTags?.[name] ?? [] })),
            })),
        ];
        return all.map(({ label, icons }) => ({ label, ids: query.trim() ? searchIcons(icons, query) : icons.map((icon) => icon.id) }));
    }, [lucideIcons, sprites, lucideTags, query]);
    const total = sections.reduce((sum, section) => sum + section.ids.length, 0);

    // Renderiza em lotes conforme a rolagem; são milhares de ícones.
    let budget = visibleCount;
    const visibleSections = sections.flatMap(({ label, ids }) => {
        const slice = ids.slice(0, budget);
        budget -= slice.length;
        return slice.length ? [{ label, ids: slice }] : [];
    });

    useEffect(() => {
        setVisibleCount(ICONS_PER_BATCH);
        scrollRef.current?.scrollTo({ top: 0 });
    }, [query]);

    const handleScroll = () => {
        const element = scrollRef.current;
        if (element && element.scrollTop + element.clientHeight >= element.scrollHeight - 80 && visibleCount < total) {
            setVisibleCount((current) => current + ICONS_PER_BATCH);
        }
    };

    const renderIcon = (iconName: string) => {
        const Icon = getCategoryIconComponent(iconName, categoryType);
        const isSelected = iconName === activeIcon;
        const label = iconName.slice(iconName.indexOf(":") + 1);

        return (
            <button
                type="button"
                key={iconName}
                onClick={() => onChange(iconName)}
                title={label}
                aria-label={label}
                aria-pressed={isSelected}
                className={`flex aspect-square w-full items-center justify-center rounded-lg border transition-colors ${isSelected ? "" : "border-transparent text-white/70 hover:border-white/[0.15] hover:bg-white/[0.06] hover:text-white"}`}
                style={isSelected ? { color, borderColor: `${color}88`, backgroundColor: `${color}26` } : undefined}
            >
                <Icon size={20} />
            </button>
        );
    };

    return (
        <div className="flex flex-col gap-2 rounded-xl border border-white/[0.08] p-2">
            <label className={`${FIELD_ICON_CONTROL_CLASS} flex items-center gap-2 py-2`}>
                <Search size={14} className="shrink-0 text-white/40" />
                <input aria-label="Buscar ícone" type="text" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar ícone (ex.: mercado, carro, salário)" className={FIELD_EMBEDDED_INPUT_CLASS} />
                {query ? (
                    <button type="button" onClick={() => setQuery("")} className="shrink-0 text-white/45 transition-colors hover:text-white" aria-label="Limpar busca">
                        <X size={14} />
                    </button>
                ) : null}
            </label>
            <div ref={scrollRef} onScroll={handleScroll} className="elegant-scrollbar h-[224px] overflow-y-auto pr-1">
                {!query.trim() ? (
                    <>
                        <p className="px-1 pb-1.5 text-xs text-white/45">Sugestões</p>
                        <div className="grid grid-cols-7 gap-1 sm:grid-cols-10">{SUGGESTED_ICON_NAMES.map(renderIcon)}</div>
                    </>
                ) : null}
                {visibleSections.map((section) => (
                    <div key={section.label}>
                        <p className="px-1 pb-1.5 pt-3 text-xs text-white/45">{section.label}</p>
                        <div className="grid grid-cols-7 gap-1 sm:grid-cols-10">{section.ids.map(renderIcon)}</div>
                    </div>
                ))}
                {loading ? <EmptyState variant="plain" size="lg" align="center">Carregando ícones...</EmptyState> : null}
                {failed ? <EmptyState variant="plain" size="lg" align="center">Não deu para carregar todas as coleções. Confira a conexão.</EmptyState> : null}
                {!loading && !failed && total === 0 ? <EmptyState variant="plain" size="lg" align="center">Nenhum ícone para “{query.trim()}”.</EmptyState> : null}
            </div>

            <p className="flex justify-between gap-3 px-1 text-[11px] text-white/35">
                <span className="tabular-nums">{total} ícones</span>
                <a href="/licencas-icones.md" target="_blank" rel="noreferrer" className="hover:text-white/60">
                    Solar por 480 Design (CC BY 4.0), modificado · licenças
                </a>
            </p>
        </div>
    );
}
