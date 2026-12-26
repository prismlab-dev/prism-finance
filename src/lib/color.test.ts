import { describe, expect, it } from "vitest";
import { hexToHsv, hsvToHex, parseHexColor } from "./color";

describe("color", () => {
    it("normaliza o código hexadecimal", () => {
        expect(parseHexColor("abc")).toBe("#AABBCC");
        expect(parseHexColor(" #3dd6c3 ")).toBe("#3DD6C3");
        expect(parseHexColor("#12")).toBeNull();
        expect(parseHexColor("verde")).toBeNull();
    });
    it("vai e volta entre hex e HSV", () => {
        for (const hex of ["#3DD6C3", "#EF4444", "#64748B", "#000000", "#FFFFFF", "#F472B6"]) {
            expect(hsvToHex(hexToHsv(hex))).toBe(hex);
        }
    });
});
