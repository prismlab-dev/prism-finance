import { Link } from "react-router-dom";

export function NotFoundPage() {
    return (
        <div className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-3 px-4 text-center">
            <p className="text-sm font-medium text-neutral-500">Erro 404</p>
            <h1 className="text-2xl font-semibold tracking-tight text-white">Página não encontrada</h1>
            <p className="text-sm text-neutral-400">O endereço não existe ou foi movido. Confira o link ou volte para o início.</p>
            <Link
                to="/home"
                className="mt-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-canvas transition hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
                Ir para o início
            </Link>
        </div>
    );
}
