import { useEffect, useState } from "react";
import type { LucideProps } from "lucide-react";
import solarLinear from "@icons-d2/svg/sprite/linear.svg?url";
import solarBold from "@icons-d2/svg/sprite/bold.svg?url";
import solarBoldDuotone from "@icons-d2/svg/sprite/bold-duotone.svg?url";
import solarLineDuotone from "@icons-d2/svg/sprite/line-duotone.svg?url";
import solarLineDual from "@icons-d2/svg/sprite/line-dual.svg?url";
import solarBroken from "@icons-d2/svg/sprite/broken.svg?url";
import solarOutline from "@icons-d2/svg/sprite/outline.svg?url";
import pixelRegular from "@icons-d2/svg/pixelarticons/sprite/regular.svg?url";
import pixelSharp from "@icons-d2/svg/pixelarticons/sprite/sharp.svg?url";
import pixelSolid from "@icons-d2/svg/pixelarticons/sprite/solid.svg?url";
import vadivam from "@icons-d2/svg/vadivam/sprite/outline.svg?url";

// Conjuntos da D2 Studio (https://icons.d2studio.dev). Cada sprite só é baixado quando um ícone dele aparece.
// Nome salvo na categoria: "<conjunto>:<ícone>".
const SPRITE_URLS = {
    "solar-linear": solarLinear,
    "solar-bold": solarBold,
    "solar-bold-duotone": solarBoldDuotone,
    "solar-line-duotone": solarLineDuotone,
    "solar-line-dual": solarLineDual,
    "solar-broken": solarBroken,
    "solar-outline": solarOutline,
    "pixel-regular": pixelRegular,
    "pixel-sharp": pixelSharp,
    "pixel-solid": pixelSolid,
    vadivam,
};

export type D2Set = keyof typeof SPRITE_URLS;
export type D2Sprite = Map<string, { viewBox: string; body: string }>;

export function parseD2Name(name: string): { set: D2Set; id: string } | null {
    const [set, id, rest] = name.split(":");
    if (rest !== undefined || !id || !Object.prototype.hasOwnProperty.call(SPRITE_URLS, set) || !/^[a-z0-9-]+$/.test(id)) return null;
    return { set: set as D2Set, id };
}

const loaded = new Map<D2Set, D2Sprite>();
const pending = new Map<D2Set, Promise<D2Sprite>>();

async function fetchSprite(set: D2Set): Promise<D2Sprite> {
    const response = await fetch(SPRITE_URLS[set]);
    if (!response.ok) throw new Error(`sprite ${set}: ${response.status}`);
    const parsed = new DOMParser().parseFromString(await response.text(), "image/svg+xml");
    const sprite: D2Sprite = new Map(Array.from(parsed.querySelectorAll("symbol"), (symbol) => [symbol.id, { viewBox: symbol.getAttribute("viewBox") ?? "0 0 24 24", body: symbol.innerHTML }]));
    loaded.set(set, sprite);
    return sprite;
}

function loadD2Sprite(set: D2Set): Promise<D2Sprite> {
    let request = pending.get(set);
    if (!request) {
        request = fetchSprite(set);
        pending.set(set, request);
        request.catch(() => pending.delete(set));
    }
    return request;
}

export function useD2Sprite(set: D2Set | null): { sprite: D2Sprite | null; failed: boolean } {
    const [settled, setSettled] = useState<{ set: D2Set; failed: boolean } | null>(null);
    useEffect(() => {
        if (!set || loaded.has(set)) return;
        let active = true;
        loadD2Sprite(set).then(
            () => active && setSettled({ set, failed: false }),
            () => active && setSettled({ set, failed: true }),
        );
        return () => {
            active = false;
        };
    }, [set]);
    return { sprite: set ? (loaded.get(set) ?? null) : null, failed: settled?.set === set && Boolean(settled?.failed) };
}

/** Carrega várias coleções; `sets` precisa ser uma referência estável. */
export function useD2Sprites(sets: D2Set[]): { sprites: Partial<Record<D2Set, D2Sprite>>; loading: boolean; failed: boolean } {
    const read = () => Object.fromEntries(sets.flatMap((set) => (loaded.has(set) ? [[set, loaded.get(set)]] : []))) as Partial<Record<D2Set, D2Sprite>>;
    const [sprites, setSprites] = useState(read);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        let active = true;
        for (const set of sets) {
            loadD2Sprite(set).then(
                () => active && setSprites(read()),
                () => active && setFailed(true),
            );
        }
        return () => {
            active = false;
        };
    }, [sets]);
    return { sprites, failed, loading: !failed && sets.some((set) => !sprites[set]) };
}

export function D2Icon({ name, size = 24, color, strokeWidth, absoluteStrokeWidth, children, ...props }: LucideProps & { name: string }) {
    const parsed = parseD2Name(name);
    const { sprite } = useD2Sprite(parsed?.set ?? null);
    const symbol = parsed ? sprite?.get(parsed.id) : undefined;
    // O corpo vem só do sprite empacotado; o nome salvo serve apenas de chave.
    return <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox={symbol?.viewBox ?? "0 0 24 24"} color={color} aria-hidden="true" {...props} dangerouslySetInnerHTML={{ __html: symbol?.body ?? "" }} />;
}
