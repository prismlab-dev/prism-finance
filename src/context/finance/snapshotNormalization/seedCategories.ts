import { DEFAULT_EXPENSE_CATEGORY_ID, DEFAULT_INCOME_CATEGORY_ID, SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID } from "../domainConstants";
import type { Category, CategoryType } from "../domainTypes";
import { normalizeCategory } from "../entityNormalization/registryNormalizers";

interface SystemCategorySeed {
    id: string;
    parentId: string | null;
    name: string;
    type: CategoryType;
    icon: string;
    color: string | null;
}

const SYSTEM_CATEGORY_SEED: SystemCategorySeed[] = [
    { id: "system-category-expense-food", parentId: null, name: "Alimentação", type: "expense", icon: "utensils", color: "#EF4444" },
    { id: "system-category-expense-housing", parentId: null, name: "Moradia", type: "expense", icon: "house", color: "#F59E0B" },
    { id: "system-category-expense-transport", parentId: null, name: "Transporte", type: "expense", icon: "car", color: "#3B82F6" },
    { id: "system-category-expense-health", parentId: null, name: "Saúde", type: "expense", icon: "heart", color: "#10B981" },
    { id: "system-category-expense-leisure", parentId: null, name: "Lazer", type: "expense", icon: "music", color: "#8B5CF6" },
    { id: SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, parentId: null, name: "Fatura do Cartão", type: "expense", icon: "credit-card", color: "#06B6D4" },
    { id: DEFAULT_EXPENSE_CATEGORY_ID, parentId: null, name: "Sem categoria", type: "expense", icon: "tag", color: "#6B7280" },
    { id: "system-category-expense-food-restaurants", parentId: "system-category-expense-food", name: "Restaurantes", type: "expense", icon: "utensils-crossed", color: "#FB7185" },
    { id: "system-category-expense-food-market", parentId: "system-category-expense-food", name: "Supermercado", type: "expense", icon: "shopping-cart", color: "#F97316" },
    { id: "system-category-expense-food-delivery", parentId: "system-category-expense-food", name: "Delivery", type: "expense", icon: "bike", color: "#22C55E" },
    { id: "system-category-income-salary", parentId: null, name: "Salário", type: "income", icon: "briefcase", color: "#0EA5E9" },
    { id: "system-category-income-investments", parentId: null, name: "Investimentos", type: "income", icon: "chart-line", color: "#14B8A6" },
    { id: DEFAULT_INCOME_CATEGORY_ID, parentId: null, name: "Outras receitas", type: "income", icon: "coins", color: "#22C55E" },
];

export type CategorySeedKind = "personal" | "team";

// Equipes costumam ser empresas: plano de contas enxuto de receitas e despesas operacionais.
// Fatura do cartão, "Sem categoria" e "Outras receitas" mantêm os ids de sistema.
const TEAM_CATEGORY_SEED: SystemCategorySeed[] = [
    { id: "team-category-expense-payroll", parentId: null, name: "Folha de pagamento", type: "expense", icon: "users", color: "#3B82F6" },
    { id: "team-category-expense-payroll-salaries", parentId: "team-category-expense-payroll", name: "Salários e pró-labore", type: "expense", icon: "banknote", color: "#60A5FA" },
    { id: "team-category-expense-payroll-benefits", parentId: "team-category-expense-payroll", name: "Benefícios", type: "expense", icon: "heart-handshake", color: "#93C5FD" },
    { id: "team-category-expense-payroll-charges", parentId: "team-category-expense-payroll", name: "Encargos trabalhistas", type: "expense", icon: "file-text", color: "#2563EB" },
    { id: "team-category-expense-taxes", parentId: null, name: "Impostos e taxas", type: "expense", icon: "landmark", color: "#EF4444" },
    { id: "team-category-expense-office", parentId: null, name: "Estrutura e escritório", type: "expense", icon: "building-2", color: "#F59E0B" },
    { id: "team-category-expense-office-rent", parentId: "team-category-expense-office", name: "Aluguel e condomínio", type: "expense", icon: "house", color: "#FBBF24" },
    { id: "team-category-expense-office-utilities", parentId: "team-category-expense-office", name: "Energia, água e internet", type: "expense", icon: "zap", color: "#FCD34D" },
    { id: "team-category-expense-office-supplies", parentId: "team-category-expense-office", name: "Material de escritório", type: "expense", icon: "paperclip", color: "#D97706" },
    { id: "team-category-expense-software", parentId: null, name: "Software e tecnologia", type: "expense", icon: "laptop", color: "#8B5CF6" },
    { id: "team-category-expense-marketing", parentId: null, name: "Marketing e vendas", type: "expense", icon: "megaphone", color: "#EC4899" },
    { id: "team-category-expense-services", parentId: null, name: "Serviços de terceiros", type: "expense", icon: "handshake", color: "#14B8A6" },
    { id: "team-category-expense-services-accounting", parentId: "team-category-expense-services", name: "Contabilidade e jurídico", type: "expense", icon: "scale", color: "#2DD4BF" },
    { id: "team-category-expense-suppliers", parentId: null, name: "Fornecedores e estoque", type: "expense", icon: "package", color: "#F97316" },
    { id: "team-category-expense-logistics", parentId: null, name: "Logística e frete", type: "expense", icon: "truck", color: "#84CC16" },
    { id: "team-category-expense-travel", parentId: null, name: "Viagens e deslocamento", type: "expense", icon: "plane", color: "#0EA5E9" },
    { id: "team-category-expense-bank-fees", parentId: null, name: "Tarifas bancárias e juros", type: "expense", icon: "percent", color: "#64748B" },
    { id: "team-category-expense-training", parentId: null, name: "Treinamento", type: "expense", icon: "graduation-cap", color: "#A855F7" },
    { id: SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, parentId: null, name: "Fatura do Cartão", type: "expense", icon: "credit-card", color: "#06B6D4" },
    { id: DEFAULT_EXPENSE_CATEGORY_ID, parentId: null, name: "Sem categoria", type: "expense", icon: "tag", color: "#6B7280" },
    { id: "team-category-income-sales", parentId: null, name: "Vendas de produtos", type: "income", icon: "shopping-bag", color: "#22C55E" },
    { id: "team-category-income-services", parentId: null, name: "Prestação de serviços", type: "income", icon: "briefcase", color: "#0EA5E9" },
    { id: "team-category-income-recurring", parentId: null, name: "Assinaturas e contratos", type: "income", icon: "repeat", color: "#8B5CF6" },
    { id: "team-category-income-financial", parentId: null, name: "Rendimentos financeiros", type: "income", icon: "chart-line", color: "#14B8A6" },
    { id: "team-category-income-capital", parentId: null, name: "Aporte de sócios", type: "income", icon: "piggy-bank", color: "#F59E0B" },
    { id: DEFAULT_INCOME_CATEGORY_ID, parentId: null, name: "Outras receitas", type: "income", icon: "coins", color: "#22C55E" },
];

const INVOICE_PAYMENT_CATEGORY_SEED = SYSTEM_CATEGORY_SEED.find((item) => item.id === SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID) as SystemCategorySeed;

function buildSeedCategory(seed: SystemCategorySeed, sortOrder: number, now: string): Category {
    return normalizeCategory({ ...seed, userId: null, isActive: true, isSystem: false, sortOrder, createdAt: now });
}

/**
 * Usuário sem categorias recebe as sementes. Categorias semente ficam editáveis (`isSystem: false`),
 * e a categoria de fatura é garantida como raiz de despesa ativa.
 */
export function ensureSeedCategories(categoriesById: Map<string, Category>, now: string, seedKind: CategorySeedKind = "personal"): boolean {
    if (categoriesById.size === 0) {
        (seedKind === "team" ? TEAM_CATEGORY_SEED : SYSTEM_CATEGORY_SEED).forEach((seed, index) => {
            const category = buildSeedCategory(seed, index, now);
            categoriesById.set(category.id, category);
        });
        return true;
    }

    let changed = false;
    categoriesById.forEach((category) => {
        if (!category.isSystem) {
            return;
        }
        categoriesById.set(category.id, { ...category, isSystem: false });
        changed = true;
    });

    const invoicePaymentCategory = categoriesById.get(SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID);
    if (!invoicePaymentCategory) {
        categoriesById.set(SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, buildSeedCategory(INVOICE_PAYMENT_CATEGORY_SEED, 0, now));
        return true;
    }

    const needsInvoiceRepair =
        invoicePaymentCategory.type !== "expense" || invoicePaymentCategory.parentId !== null || !invoicePaymentCategory.isActive || invoicePaymentCategory.isSystem;

    if (needsInvoiceRepair) {
        categoriesById.set(SYSTEM_EXPENSE_CARD_INVOICE_CATEGORY_ID, {
            ...invoicePaymentCategory,
            type: "expense",
            parentId: null,
            isActive: true,
            isSystem: false,
        });
        changed = true;
    }

    return changed;
}
