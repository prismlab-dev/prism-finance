import { describe, expect, it } from "vitest";
import { getExpiredLinkPurpose, isExpiredAuthLink } from "./expiredLink";

describe("isExpiredAuthLink", () => {
    it("reconhece o link vencido ou usado no hash e na query", () => {
        expect(isExpiredAuthLink("https://app.test/#error=access_denied&error_code=otp_expired&error_description=x")).toBe(true);
        expect(isExpiredAuthLink("https://app.test/?error_code=otp_expired")).toBe(true);
    });

    it("ignora links válidos e outros erros", () => {
        expect(isExpiredAuthLink("https://app.test/home")).toBe(false);
        expect(isExpiredAuthLink("https://app.test/#access_token=x&type=recovery")).toBe(false);
        expect(isExpiredAuthLink("https://app.test/configuracoes#error_code=identity_already_exists")).toBe(false);
    });
});

describe("getExpiredLinkPurpose", () => {
    it("lê a finalidade gravada no redirect do e-mail", () => {
        expect(getExpiredLinkPurpose("https://app.test/?link=signup#error_code=otp_expired")).toBe("signup");
        expect(getExpiredLinkPurpose("https://app.test/?link=recovery#error_code=otp_expired")).toBe("recovery");
    });

    it("devolve null quando não dá para saber", () => {
        expect(getExpiredLinkPurpose("https://app.test/#error_code=otp_expired")).toBeNull();
        expect(getExpiredLinkPurpose("https://app.test/?link=outro#error_code=otp_expired")).toBeNull();
    });
});
