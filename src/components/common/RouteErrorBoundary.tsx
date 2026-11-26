import { Component, type ErrorInfo, type ReactNode } from "react";
import { RefreshCw } from "lucide-react";

type RouteErrorBoundaryProps = {
    children: ReactNode;
    /** Muda a cada navegação; limpa o erro para a próxima rota tentar de novo. */
    resetKey: string;
};

type RouteErrorBoundaryState = { failed: boolean };

/** Segura falhas de import dinâmico (deploy novo, rede) e erros de render de uma rota sem derrubar o shell. */
export class RouteErrorBoundary extends Component<RouteErrorBoundaryProps, RouteErrorBoundaryState> {
    state: RouteErrorBoundaryState = { failed: false };

    static getDerivedStateFromError(): RouteErrorBoundaryState {
        return { failed: true };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error("Falha ao carregar a página:", error, info.componentStack);
    }

    componentDidUpdate(previous: RouteErrorBoundaryProps) {
        if (this.state.failed && previous.resetKey !== this.props.resetKey) {
            this.setState({ failed: false });
        }
    }

    render() {
        if (!this.state.failed) {
            return this.props.children;
        }

        return (
            <div role="alert" className="mx-auto flex min-h-[60vh] w-full max-w-sm flex-col items-center justify-center gap-3 px-4 text-center">
                <h1 className="text-2xl font-semibold tracking-tight text-white">Não foi possível carregar esta página</h1>
                <p className="text-sm text-neutral-400">Pode ter saído uma versão nova do app ou a conexão falhou. Recarregue para tentar de novo.</p>
                <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="mt-2 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-canvas transition hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                    <RefreshCw size={16} aria-hidden />
                    Recarregar
                </button>
            </div>
        );
    }
}
