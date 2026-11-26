type Cleanup = void | (() => void);
type DependencyList = readonly unknown[];

type HookSlot =
    | { kind: "value"; value: unknown }
    | { kind: "memo"; value: unknown; deps: DependencyList }
    | { kind: "effect"; cleanup: Cleanup; deps: DependencyList | undefined };

function createFinanceSyncHookTestHarness() {
    let cursor = 0;
    const slots: HookSlot[] = [];
    const effects: Array<() => void> = [];

    function sameDependencies(previous: DependencyList | undefined, next: DependencyList | undefined) {
        return previous !== undefined && next !== undefined
            && previous.length === next.length && previous.every((value, index) => Object.is(value, next[index]));
    }

    function valueSlot<T>(initialize: () => T) {
        const index = cursor++;
        slots[index] ??= { kind: "value", value: initialize() };
        return slots[index] as { value: T };
    }

    function useMemo<T>(factory: () => T, deps: DependencyList): T {
        const index = cursor++;
        const previous = slots[index];
        if (previous?.kind === "memo" && sameDependencies(previous.deps, deps)) {
            return previous.value as T;
        }
        const value = factory();
        slots[index] = { kind: "memo", value, deps };
        return value;
    }

    return {
        hooks: {
            useState<T>(initial: T | (() => T)) {
                const { value: state } = valueSlot(() => {
                    const state = {
                        value: typeof initial === "function" ? (initial as () => T)() : initial,
                        set(update: T | ((current: T) => T)) {
                            state.value = typeof update === "function" ? (update as (current: T) => T)(state.value) : update;
                        },
                    };
                    return state;
                });
                return [state.value, state.set] as const;
            },
            useRef<T>(initial: T) {
                return valueSlot(() => ({ current: initial })).value;
            },
            useMemo,
            useCallback<T>(callback: T, deps: DependencyList) {
                return useMemo(() => callback, deps);
            },
            useEffect(effect: () => Cleanup, deps?: DependencyList) {
                const index = cursor++;
                const previous = slots[index];
                if (previous?.kind === "effect" && sameDependencies(previous.deps, deps)) return;
                effects.push(() => {
                    if (previous?.kind === "effect") previous.cleanup?.();
                    slots[index] = { kind: "effect", cleanup: effect(), deps };
                });
            },
        },
        render<T>(hook: () => T) {
            cursor = 0;
            const value = hook();
            effects.splice(0).forEach((run) => run());
            return value;
        },
        unmount() {
            slots.splice(0).forEach((slot) => {
                if (slot.kind === "effect") slot.cleanup?.();
            });
        },
    };
}

export const financeSyncHookHarness = createFinanceSyncHookTestHarness();

export function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>((resolvePromise) => {
        resolve = resolvePromise;
    });
    return { promise, resolve };
}
