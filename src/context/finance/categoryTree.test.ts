import { describe, expect, it } from "vitest";
import type { Category } from "./domainTypes";
import { groupCategoriesByRoot, selectableParentCategories } from "./categoryTree";

const cat = (id: string, parentId: string | null, patch: Partial<Category> = {}) => ({ id, parentId, name: id, type: "expense", isActive: true, ...patch }) as Category;
const casa = cat("casa", null);
const contas = cat("contas", "casa");
const internet = cat("internet", "contas");
const lazer = cat("lazer", null);

describe("groupCategoriesByRoot", () => {
    it("mantém a subcategoria de 3º nível acessível sob a raiz, depois das diretas", () => {
        const all = [casa, internet, contas, lazer];
        expect(groupCategoriesByRoot(all, all).get("casa")?.map((item) => item.id)).toEqual(["contas", "internet"]);
    });
});

describe("selectableParentCategories", () => {
    const all = [casa, contas, internet, lazer];
    it("oferece só categorias raiz para novos registros", () => {
        expect(selectableParentCategories(all, "expense", null, false).map((item) => item.id)).toEqual(["casa", "lazer"]);
    });
    it("mantém o pai atual de um registro antigo e não oferece categoria com filhos como subcategoria", () => {
        expect(selectableParentCategories(all, "expense", internet, false).map((item) => item.id)).toEqual(["casa", "contas", "lazer"]);
        expect(selectableParentCategories(all, "expense", casa, true)).toEqual([]);
    });
});
