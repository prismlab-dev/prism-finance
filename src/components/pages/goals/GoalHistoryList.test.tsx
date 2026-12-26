import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { normalizeWishItem } from "../../../context/finance/financeCore";
import { GoalHistoryList } from "./GoalHistoryList";

describe("GoalHistoryList", () => {
    it("continua mostrando a meta quando a data de conclusão do backup é inválida", () => {
        const goal = normalizeWishItem({
            id: "viagem",
            description: "Viagem concluída",
            value: 300,
            status: "completed",
            completedAt: "data inválida",
        });

        expect(renderToStaticMarkup(<GoalHistoryList goals={[goal]} />)).toContain("Viagem concluída");
    });
});
