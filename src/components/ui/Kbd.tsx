/** Atalho de teclado numa tecla só (ex.: ⌘ Enter). Herda a cor do texto, então combina com qualquer variante de botão. */
export function Kbd({ keys, className = "" }: { keys: string[]; className?: string }) {
    return (
        <kbd className={`inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-[5px] border border-current/25 bg-current/[0.08] px-1.5 font-sans text-[11px] leading-none font-medium opacity-75 ${className}`.trim()}>
            {keys.map((key) => (
                <span key={key}>{key}</span>
            ))}
        </kbd>
    );
}
