const LINK_PATTERN = /(https?:\/\/\S+)/;

/** O texto que o copiar leva junto com a imagem, com o link destacado. */
export function ShareMessagePreview({ message, canShare }: { message: string; canShare: boolean }) {
    return (
        <>
            {/* O compartilhar manda só o arquivo da imagem (ver shareImage). */}
            <p className="text-[13px] leading-normal text-white/55">Ao copiar, vão a imagem e este texto.{canShare ? " Compartilhar envia só a imagem." : ""}</p>
            <p className="whitespace-pre-line rounded-xl border border-white/[0.08] bg-black/20 p-3.5 text-[13px] leading-[1.55] [overflow-wrap:anywhere]">
                {message.split(LINK_PATTERN).map((part, index) =>
                    index % 2 ? (
                        <span key={index} className="text-accent-bright">
                            {part}
                        </span>
                    ) : (
                        part
                    ),
                )}
            </p>
        </>
    );
}
