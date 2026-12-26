import { afterEach, describe, expect, it, vi } from "vitest";
import { copyImageAndMessage } from "./shareTransactionImage";

afterEach(() => vi.unstubAllGlobals());

describe("copyImageAndMessage", () => {
    it("copia o texto quando os formatos são rejeitados antes de a imagem falhar", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", { clipboard: { write: vi.fn(), writeText } });
        vi.stubGlobal("ClipboardItem", class {
            constructor() {
                throw new Error("Formato indisponível");
            }
        });

        const image = Promise.resolve().then(() => {
            throw new Error("Falha ao renderizar");
        });

        await expect(copyImageAndMessage(image, "Abrir no Silus")).resolves.toBe("text");
        expect(writeText).toHaveBeenCalledWith("Abrir no Silus");
    });

    it("copia o texto quando o FileReader falha ao gerar o HTML", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined);
        vi.stubGlobal("navigator", {
            clipboard: {
                write: async ([item]: { formats: Record<string, Promise<Blob>> }[]) => {
                    await item.formats["text/html"];
                },
                writeText,
            },
        });
        vi.stubGlobal("ClipboardItem", class {
            constructor(readonly formats: Record<string, Promise<Blob>>) {}
        });
        vi.stubGlobal("FileReader", class {
            error = new Error("Falha ao ler a imagem");
            onerror?: () => void;

            readAsDataURL() {
                this.onerror?.();
            }
        });

        await expect(copyImageAndMessage(Promise.resolve(new Blob()), "Abrir no Silus")).resolves.toBe("text");
        expect(writeText).toHaveBeenCalledWith("Abrir no Silus");
    });
});
