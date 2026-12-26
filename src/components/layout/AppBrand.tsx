import { Hexagon } from "lucide-react";
import { version } from "../../../package.json";

interface AppBrandProps {
    /** Recolhe para só o ícone na faixa laptop, acompanhando a sidebar compacta. */
    compactAtLaptop?: boolean;
    showVersion?: boolean;
}

export function AppBrand({ compactAtLaptop = false, showVersion = true }: AppBrandProps) {
    return (
        <div
            className={[
                "relative flex min-w-0 flex-1 items-center gap-2 transition-[gap] duration-300 ease-out",
                compactAtLaptop ? "laptop:flex-none laptop:gap-0 desktop:flex-1 desktop:gap-2" : "",
            ].join(" ")}
        >
            {/* Brilho do Silus: halo atrás do canto da marca + leve glow no ícone. */}
            <span aria-hidden className="pointer-events-none absolute -left-8 -top-8 size-24 rounded-full bg-accent/15 blur-2xl" />
            <Hexagon className="relative shrink-0 text-accent drop-shadow-[0_0_6px_color-mix(in_oklab,var(--color-accent)_60%,transparent)]" size={25} />
            <h1
                className={[
                    "relative flex max-w-full flex-1 items-baseline justify-between overflow-hidden whitespace-nowrap uppercase leading-none opacity-100 transition-[max-width,opacity] duration-300 ease-out text-xl",
                    compactAtLaptop ? "laptop:max-w-0 laptop:opacity-0 desktop:max-w-full desktop:opacity-100" : "",
                ].join(" ")}
            >
                Silus
                {showVersion ? <span className="text-[11px] leading-none font-normal normal-case text-white/35 tabular-nums">v{version}</span> : null}
            </h1>
        </div>
    );
}
