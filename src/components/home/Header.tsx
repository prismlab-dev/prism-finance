import { Menu } from "lucide-react";
import { useEffect, useRef } from "react";
import { useFinanceSession } from "../../context/FinanceContext";
import { usePage } from "../../context/PageContext";
import { resolveUserDisplayName } from "../../lib/userProfile";
import { signOutSupabase } from "../../supabase/auth/authService";
import type { LayoutId } from "../../lib/appearance";
import { AppBrand } from "../layout/AppBrand";
import { HeaderMetricsRow } from "./header/HeaderMetricsRow";
import { HeaderNotifications } from "./header/HeaderNotifications";
import { HeaderProfileMenu } from "./header/HeaderProfileMenu";
import { HeaderSearchTrigger } from "./header/HeaderSearchTrigger";
import { useHeaderAmounts } from "./header/useHeaderAmounts";
import { IconButton } from "../ui/IconButton";

interface HeaderProps {
    onOpenSidebar?: () => void;
    layout?: LayoutId;
}

export function Header({ onOpenSidebar, layout = "classic" }: HeaderProps) {
    const { user, profile } = useFinanceSession();
    const { goToPage } = usePage();

    const metricAmounts = useHeaderAmounts();
    const headerRef = useRef<HTMLElement | null>(null);

    // Publica até onde o header fixo cobre a tela, para outros elementos sticky ficarem abaixo dele.
    useEffect(() => {
        const header = headerRef.current;
        if (!header) {
            return;
        }

        const root = document.documentElement;
        const observer = new ResizeObserver(() => {
            const { top, marginBottom } = window.getComputedStyle(header);
            const offset = `${parseFloat(top) + header.offsetHeight + parseFloat(marginBottom)}px`;
            root.style.setProperty("--app-header-offset", offset);
            // No Lumen o `main` zera o offset (o header fica fora dele); a altura continua disponível aqui.
            root.style.setProperty("--app-header-height", offset);
        });
        observer.observe(header);
        return () => {
            observer.disconnect();
            root.style.removeProperty("--app-header-offset");
            root.style.removeProperty("--app-header-height");
        };
    }, []);

    const userName = profile?.displayName ?? resolveUserDisplayName(user);
    const userPhotoUrl = profile ? profile.photoURL : user?.photoURL?.trim() ? user.photoURL : null;

    function handleOpenSettings() {
        goToPage("settings");
    }

    async function handleSwitchAccount() {
        try {
            await signOutSupabase();
        } catch (error) {
            console.error("Falha ao trocar de conta:", error);
        }
    }

    const isLumen = layout === "lumen";

    return (
        <header ref={headerRef} className={isLumen ? "sticky top-0 z-20" : "pointer-events-none sticky top-2.5 z-20 mx-2 mb-2.5"}>
            <div
                className={
                    isLumen
                        ? "flex items-center bg-zinc-950 py-2 pr-3"
                        : "pointer-events-auto rounded-[18px] border border-white/[0.08] px-3 py-2 bg-zinc-950/70"
                }
                style={{
                    backdropFilter: "blur(20px) saturate(180%)",
                    WebkitBackdropFilter: "blur(20px) saturate(180%)",
                }}
            >
                {isLumen ? (
                    // Marca alinhada à sidebar; no desktop os indicadores vêm logo em seguida.
                    <div className="hidden shrink-0 items-center font-medium text-white laptop:flex laptop:w-[72px] laptop:justify-center desktop:w-auto desktop:justify-start desktop:pl-[18px] desktop:pr-6">
                        <AppBrand compactAtLaptop showVersion={false} />
                    </div>
                ) : null}
                {isLumen ? <div aria-hidden className="hidden h-5 w-px shrink-0 bg-white/[0.06] laptop:block" /> : null}
                <div className={`flex items-center justify-between gap-2 sm:gap-3 ${isLumen ? "min-w-0 flex-1 pl-3 desktop:pl-5" : ""}`}>
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <IconButton variant="outline" size="lg" shape="square" className="laptop:hidden" type="button" onClick={onOpenSidebar} aria-label="Abrir menu lateral">
                            <Menu size={18} />
                        </IconButton>
                        <div className="elegant-scrollbar min-w-0 flex-1 overflow-x-auto pb-0.5">
                            <HeaderMetricsRow amounts={metricAmounts} />
                        </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2 sm:gap-3">
                        <HeaderNotifications />
                        <HeaderSearchTrigger />
                        <HeaderProfileMenu onOpenSettings={handleOpenSettings} onSignOut={handleSwitchAccount} userName={userName} userPhotoUrl={userPhotoUrl} />
                    </div>
                </div>
            </div>
        </header>
    );
}
