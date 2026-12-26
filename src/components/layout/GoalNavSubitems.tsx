import { type ComponentProps, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { useFinanceCategories } from "../../context/finance/hooks";
import { goalColor } from "../pages/goals/goalFormat";
import { useGoalsPage } from "../pages/goals/useGoalsPage";
import { getCurrentMonthKey } from "../pages/planning/planningTimelineUtils";
import { BudgetUsageRing } from "./BudgetNavSubitems";
import { NavSubitems } from "./NavSubitems";

type GoalNavSubitemsProps = Omit<ComponentProps<typeof NavSubitems>, "items" | "activeId">;

/** Metas em andamento no sidebar (as da Lista de Desejos ficam de fora), com a cor e o progresso do card. */
export function GoalNavSubitems(props: GoalNavSubitemsProps) {
    const { saving, wishes } = useGoalsPage("", "price");
    const categories = useFinanceCategories();
    const { pathname } = useLocation();
    const basePath = pathname.startsWith("/goals") ? "/goals" : "/metas";

    const items = useMemo(() => {
        const byId = new Map(categories.map((category) => [category.id, category]));
        const currentMonthKey = getCurrentMonthKey();
        // Mesma ordem e regra de cor da página de metas, para a cor da paleta bater com o card.
        return [...saving, ...wishes]
            .map((view, index) => {
                const category = byId.get(view.goal.categoryId);
                const parent = category?.parentId ? byId.get(category.parentId) : undefined;
                return { view, color: category?.color ?? parent?.color ?? goalColor(index) };
            })
            .filter(({ view }) => view.goal.targetMonth != null && view.goal.targetMonth >= currentMonthKey)
            .map(({ view, color }) => ({
                id: view.goal.id,
                label: view.goal.description,
                path: `${basePath}/${view.goal.id}`,
                marker: (
                    <span style={{ color }}>
                        <BudgetUsageRing percent={view.goal.value > 0 ? Math.min(100, (view.balance / view.goal.value) * 100) : 0} title="guardado" />
                    </span>
                ),
            }));
    }, [basePath, categories, saving, wishes]);

    const activeId = items.find((item) => item.path === pathname)?.id ?? null;

    return <NavSubitems {...props} items={items} activeId={activeId} />;
}
