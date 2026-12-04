import { Hexagon } from "lucide-react";

type FinanceLoadErrorProps = {
    message: string;
    onRetry: () => void;
};

export function FinanceLoadError({ message, onRetry }: FinanceLoadErrorProps) {
    return (
        <main className="flex min-h-screen flex-col bg-canvas px-4 py-8 text-white sm:px-8">
            <div className="flex items-center gap-2 font-medium">
                <Hexagon size={25} aria-hidden className="text-accent" />
                <span className="uppercase">Silus</span>
            </div>

            <div role="alert" className="mx-auto my-auto w-full max-w-sm py-10">
                <h1 className="text-[2rem] font-semibold leading-tight tracking-[-0.025em]">Não foi possível carregar seus dados</h1>
                <p className="mt-2 text-sm leading-relaxed text-neutral-400">{message}</p>
                <button
                    type="button"
                    onClick={onRetry}
                    className="mt-6 w-full rounded-lg bg-white px-4 py-2.5 text-sm font-medium text-black transition hover:bg-neutral-200"
                >
                    Tentar novamente
                </button>
            </div>
        </main>
    );
}
