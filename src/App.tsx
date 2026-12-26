import { Suspense, lazy, useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { getExpiredLinkPurpose, isExpiredAuthLink } from "./auth/expiredLink";
import { consumePostLoginPath } from "./auth/postLoginRedirect";
import { usePasswordRecoveryPending } from "./auth/passwordRecovery";
import { RouteErrorBoundary } from "./components/common/RouteErrorBoundary";
import { AuthShell } from "./components/layout/AuthShell";
import { FinanceLoadError } from "./components/pages/FinanceLoadError";
import { LoadingPage, PageSkeletonScreen } from "./components/pages/Loading";
import { FinanceProvider, useFinanceSession, useFinanceSync } from "./context/FinanceContext";
import { ModalProvider } from "./context/ModalContext";
import { AppPage, PageProvider, usePage } from "./context/PageContext";
import { TeamProvider } from "./context/team/TeamContext";
import "./lib/chart";
import { initAppearance } from "./lib/appearance";
import { initDemoMode } from "./lib/demoMode";
import { useIsMobile } from "./mobile/useIsMobile";

initAppearance();
initDemoMode();

// Lido antes do roteador, que descarta o hash ao redirecionar.
const openedWithExpiredLink = isExpiredAuthLink(window.location.href);
const expiredLinkPurpose = getExpiredLinkPurpose(window.location.href);

const LoginPage = lazy(() => import("./components/pages/Login").then((module) => ({ default: module.LoginPage })));
const ExpiredLinkPage = lazy(() => import("./components/pages/ExpiredLink").then((module) => ({ default: module.ExpiredLinkPage })));
const ResetPasswordPage = lazy(() => import("./components/pages/ResetPassword").then((module) => ({ default: module.ResetPasswordPage })));
const HomePage = lazy(() => import("./components/pages/Home").then((module) => ({ default: module.HomePage })));
const PlanningPage = lazy(() => import("./components/pages/Analysis").then((module) => ({ default: module.PlanningPage })));
const ReportsPage = lazy(() => import("./components/pages/Reports").then((module) => ({ default: module.ReportsPage })));
const BudgetsPage = lazy(() => import("./components/pages/Budgets").then((module) => ({ default: module.BudgetsPage })));
const StatementPage = lazy(() => import("./components/pages/Statement").then((module) => ({ default: module.StatementPage })));
const RegistryPage = lazy(() => import("./components/pages/Registry").then((module) => ({ default: module.RegistryPage })));
const SettingsPage = lazy(() => import("./components/pages/Settings").then((module) => ({ default: module.SettingsPage })));
const TransactionsPage = lazy(() => import("./components/pages/TransactionsPage").then((module) => ({ default: module.TransactionsPage })));
const MobileApp = lazy(() => import("./mobile/MobileApp").then((module) => ({ default: module.MobileApp })));
const TeamPage = lazy(() => import("./components/pages/Team").then((module) => ({ default: module.TeamPage })));
const NotFoundPage = lazy(() => import("./components/pages/NotFound").then((module) => ({ default: module.NotFoundPage })));
const GoalsPage = lazy(() => import("./components/pages/Goals").then((module) => ({ default: module.GoalsPage })));

// Shared by the desktop shell and the mobile app (which overrides some paths with its own pages).
const pageRoutes = (
    <>
        <Route path="/" element={<Navigate to="/home" replace />} />
        <Route path="/home" element={<HomePage />} />
        <Route path="/transactions" element={<TransactionsPage />} />
        <Route path="/transactions/receitas" element={<TransactionsPage />} />
        <Route path="/transactions/income" element={<TransactionsPage />} />
        <Route path="/transactions/despesas" element={<TransactionsPage />} />
        <Route path="/transactions/spending" element={<TransactionsPage />} />
        <Route path="/transactions/transferencias" element={<TransactionsPage />} />
        <Route path="/transactions/transfer" element={<TransactionsPage />} />
        <Route path="/transactions/transfers" element={<TransactionsPage />} />
        <Route path="/statement" element={<StatementPage />} />
        <Route path="/fatura" element={<StatementPage />} />
        <Route path="/planning" element={<PlanningPage />} />
        <Route path="/planejamento" element={<PlanningPage />} />
        <Route path="/analises" element={<PlanningPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/relatorios" element={<ReportsPage />} />
        <Route path="/budgets" element={<BudgetsPage />} />
        <Route path="/orcamentos" element={<BudgetsPage />} />
        <Route path="/budgets/:budgetId" element={<BudgetsPage />} />
        <Route path="/orcamentos/:budgetId" element={<BudgetsPage />} />
        <Route path="/metas" element={<GoalsPage />} />
        <Route path="/goals" element={<GoalsPage />} />
        <Route path="/metas/:goalId" element={<GoalsPage />} />
        <Route path="/goals/:goalId" element={<GoalsPage />} />
        <Route path="/wishlist" element={<Navigate to="/metas" replace />} />
        <Route path="/lista-de-desejos" element={<Navigate to="/metas" replace />} />
        <Route path="/registry" element={<RegistryPage />} />
        <Route path="/registry/carteiras" element={<RegistryPage />} />
        <Route path="/registry/wallets" element={<RegistryPage />} />
        <Route path="/registry/cartoes" element={<RegistryPage />} />
        <Route path="/registry/credit-cards" element={<RegistryPage />} />
        <Route path="/registry/creditcards" element={<RegistryPage />} />
        <Route path="/registry/categorias" element={<RegistryPage />} />
        <Route path="/registry/categories" element={<RegistryPage />} />
        <Route path="/registry/beneficiarios" element={<RegistryPage />} />
        <Route path="/registry/beneficiaries" element={<RegistryPage />} />
        <Route path="/registry/tags" element={<RegistryPage />} />
        <Route path="/equipe" element={<TeamPage />} />
        <Route path="/team" element={<TeamPage />} />
        {["/equipe/transacoes", "/equipe/orcamentos", "/equipe/membros", "/team/transactions", "/team/budgets", "/team/members"].map((path) => (
            <Route key={path} path={path} element={<TeamPage />} />
        ))}
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/configuracoes" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
    </>
);

function App() {
    return (
        <BrowserRouter>
            <FinanceProvider>
                <TeamProvider>
                    <PageProvider>
                        <ModalProvider>
                            <MainApp />
                        </ModalProvider>
                    </PageProvider>
                </TeamProvider>
            </FinanceProvider>
        </BrowserRouter>
    );
}

const PAGE_TITLES: Record<AppPage, string> = {
    home: "Início",
    spending: "Despesas",
    income: "Receitas",
    transfer: "Transferências",
    transactions: "Transações",
    planning: "Planejamento",
    reports: "Relatórios",
    budgets: "Orçamentos",
    settings: "Configurações",
    wallets: "Carteiras",
    creditCards: "Cartões",
    beneficiaries: "Beneficiários",
    categories: "Categorias",
    tags: "Tags",
    statement: "Fatura",
    registry: "Cadastros",
    goals: "Metas",
    team: "Equipe",
    teamTransactions: "Transações da equipe",
    teamBudgets: "Orçamentos da equipe",
    teamMembers: "Membros da equipe",
};

function MainApp() {
    const { user, loading } = useFinanceSession();
    const { loadError, retryLoad } = useFinanceSync();
    const { currentPage } = usePage();
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const [showExpiredLink, setShowExpiredLink] = useState(openedWithExpiredLink);
    const mustResetPassword = usePasswordRecoveryPending(user?.uid);

    useEffect(() => {
        if (showExpiredLink) {
            document.title = "Silus ・ Link expirado";
            return;
        }

        if (mustResetPassword) {
            document.title = "Silus ・ Redefinir senha";
            return;
        }

        document.title = user ? `Silus ・ ${PAGE_TITLES[currentPage]}` : "Silus ・ Entrar";
    }, [user, currentPage, mustResetPassword, showExpiredLink]);

    const signedInUid = user?.uid;
    useEffect(() => {
        if (!signedInUid) return;
        // Retoma o destino guardado antes do login com Google (o OAuth volta à raiz).
        const destination = consumePostLoginPath();
        if (destination) navigate(destination, { replace: true });
    }, [signedInUid, navigate]);

    if (showExpiredLink) {
        return (
            <Suspense fallback={<LoadingPage />}>
                <ExpiredLinkPage
                    purpose={expiredLinkPurpose}
                    isSignedIn={user !== null}
                    onLeave={() => {
                        navigate("/home", { replace: true });
                        setShowExpiredLink(false);
                    }}
                />
            </Suspense>
        );
    }

    if (user && mustResetPassword) {
        return (
            <Suspense fallback={<LoadingPage />}>
                <ResetPasswordPage email={user.email} />
            </Suspense>
        );
    }

    if (loading) return <LoadingPage />;

    if (!user) {
        return (
            <Suspense fallback={<LoadingPage />}>
                <LoginPage />
            </Suspense>
        );
    }

    if (loadError) return <FinanceLoadError message={loadError} onRetry={retryLoad} />;

    if (isMobile) {
        return (
            <RouteErrorBoundary resetKey={pathname}>
                <Suspense fallback={<LoadingPage />}>
                    <MobileApp routes={pageRoutes} />
                </Suspense>
            </RouteErrorBoundary>
        );
    }

    return (
        <AuthShell mainClassName="text-white">
            <RouteErrorBoundary resetKey={pathname}>
                <Suspense fallback={<PageSkeletonScreen page={currentPage} />}>
                    <Routes>{pageRoutes}</Routes>
                </Suspense>
            </RouteErrorBoundary>
        </AuthShell>
    );
}

export default App;
