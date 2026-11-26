import { afterEach, describe, expect, it, vi } from "vitest";
import { getFinanceClientId, publishFinanceRevisionToTabs, subscribeToFinanceRevisionMessages } from "./crossTabSync";

function createTab(sessionEntries: Map<string, string>) {
    return Object.assign(new EventTarget(), {
        sessionStorage: {
            getItem: (key: string) => sessionEntries.get(key) ?? null,
            setItem: (key: string, value: string) => sessionEntries.set(key, value),
        },
    });
}

afterEach(() => vi.unstubAllGlobals());

describe("sincronização financeira entre abas", () => {
    it("entrega a revisão à aba aberta com uma cópia do sessionStorage da origem", () => {
        const openerSession = new Map<string, string>();
        const opener = createTab(openerSession);
        vi.stubGlobal("window", opener);
        const openerClientId = getFinanceClientId();

        // A new top-level context with an opener starts with a copy of its storage.
        const child = createTab(new Map(openerSession));
        vi.stubGlobal("window", child);
        const onMessage = vi.fn();
        const unsubscribe = subscribeToFinanceRevisionMessages("user", onMessage);
        try {
            vi.stubGlobal("window", opener);
            const message = publishFinanceRevisionToTabs("user", 8, openerClientId);
            child.dispatchEvent(Object.assign(new Event("storage"), {
                key: "prism.finance.cross-tab.revision.user",
                newValue: JSON.stringify(message),
            }));

            expect(onMessage).toHaveBeenCalledWith(expect.objectContaining({ revision: 8 }));
        } finally {
            vi.stubGlobal("window", child);
            unsubscribe();
        }
    });
});
