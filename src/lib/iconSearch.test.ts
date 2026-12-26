import { describe, expect, it } from "vitest";
import { searchIcons } from "./iconSearch";

const icon = (name: string, ...tags: string[]) => ({ id: name, name, tags });
const ICONS = [icon("shopping-cart", "trolley", "buy"), icon("car", "vehicle", "drive"), icon("credit-card", "payment"), icon("wallet", "money", "finance"), icon("house", "home", "living")];

describe("searchIcons", () => {
    it("prioriza o nome exato", () => {
        expect(searchIcons(ICONS, "car")[0]).toBe("car");
    });
    it("busca por etiqueta", () => {
        expect(searchIcons(ICONS, "home")).toEqual(["house"]);
    });
    it("traduz do português e ignora acento", () => {
        expect(searchIcons(ICONS, "mercado")[0]).toBe("shopping-cart");
        expect(searchIcons(ICONS, "cartão")[0]).toBe("credit-card");
    });
    it("tolera um erro de digitação", () => {
        expect(searchIcons(ICONS, "walet")).toEqual(["wallet"]);
    });
    it("exige todas as palavras", () => {
        expect(searchIcons(ICONS, "credit house")).toEqual([]);
    });
});
