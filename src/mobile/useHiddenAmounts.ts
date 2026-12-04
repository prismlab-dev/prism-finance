import { useSyncExternalStore } from "react";

// Per-device preference: hides money amounts on the mobile views (eye button in MobileHeader).
export const HIDDEN_AMOUNT = "R$ ••••";
const STORAGE_KEY = "silus:mobile-hide-amounts";
const listeners = new Set<() => void>();

function read() {
    try {
        return localStorage.getItem(STORAGE_KEY) === "1";
    } catch {
        return false;
    }
}

let hidden = read();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export function toggleHiddenAmounts() {
    hidden = !hidden;
    try {
        localStorage.setItem(STORAGE_KEY, hidden ? "1" : "0");
    } catch {
        // Storage blocked: keep the in-memory value.
    }
    listeners.forEach((listener) => listener());
}

export function useHiddenAmounts() {
    return useSyncExternalStore(subscribe, () => hidden);
}
