import type { PlanningRowRing } from "./planningBoard";

const RADIUS = 18;
const LENGTH = 2 * Math.PI * RADIUS;
/** Acima disso as parcelas viram pontilhado; o anel fica contínuo. */
const MAX_SEGMENTS = 36;

function Arc({ color, length, offset = 0 }: { color: string; length: number; offset?: number }) {
    return <circle cx="20" cy="20" r={RADIUS} strokeWidth="2.5" style={{ stroke: color }} strokeDasharray={`${length} ${LENGTH - length}`} strokeDashoffset={-offset} />;
}

/** Progresso em volta do ícone da linha. */
export function PlanningRing({ ring, active }: { ring: PlanningRowRing; active: boolean }) {
    const { done, total } = ring;
    const color = active ? ring.color : "color-mix(in srgb, var(--color-white) 30%, transparent)";
    const track = "color-mix(in srgb, var(--color-white) 10%, transparent)";
    const segmented = ring.segmented && total > 1 && total <= MAX_SEGMENTS;
    const step = LENGTH / total;

    return (
        <svg className="pointer-events-none absolute -left-1 -top-1 h-10 w-10 -rotate-90 fill-none" viewBox="0 0 40 40" aria-hidden>
            {segmented ? (
                Array.from({ length: total }, (_, index) => <Arc key={index} color={index < done ? color : track} length={step - 2.4} offset={index * step} />)
            ) : (
                <>
                    <Arc color={track} length={LENGTH} />
                    {done > 0 && total > 0 ? <Arc color={color} length={LENGTH * Math.min(1, done / total)} /> : null}
                </>
            )}
        </svg>
    );
}
