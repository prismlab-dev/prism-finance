import { describe, expect, it } from "vitest";
import { fromSharedWishlistRow } from "./familyService";

const baseItem = {
    id: "g1",
    description: "Viagem",
    value: "1500",
    priority: 2,
    link: null,
    image_url: null,
    created_at: "2026-01-01T00:00:00Z",
    is_active: true,
    category_label: "Lazer",
    category_icon: "star",
    category_color: null,
};

const row = (items: Array<typeof baseItem & { status?: string }>) => ({ owner: { uid: "u1", name: "Ana", is_current_user: false }, items, updated_at: "" });

describe("fromSharedWishlistRow", () => {
    it("mantém a meta concluída como concluída", () => {
        expect(fromSharedWishlistRow(row([{ ...baseItem, status: "completed" }])).items[0].status).toBe("completed");
    });

    it("trata meta sem status (servidor antigo) como ativa", () => {
        expect(fromSharedWishlistRow(row([baseItem])).items[0].status).toBe("active");
    });
});
