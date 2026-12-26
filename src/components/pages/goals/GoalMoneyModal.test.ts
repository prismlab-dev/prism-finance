import { describe, expect, it } from "vitest";
import { goalMovementAmount } from "./GoalMoneyModal";

describe("goalMovementAmount", () => {
    it("adiciona até o livre da carteira e devolve até o reservado nela", () => {
        expect(goalMovementAmount(50.1, "save", 60)).toBe(50.1);
        expect(goalMovementAmount(61, "save", 60)).toBeNull();
        expect(goalMovementAmount(100, "withdraw", 100)).toBe(-100);
        expect(goalMovementAmount(100.01, "withdraw", 100)).toBeNull();
        expect(goalMovementAmount(0, "save", 999)).toBeNull();
    });
});
