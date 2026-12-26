export interface SearchableIcon {
    id: string;
    name: string;
    tags: string[];
}

// Português → termos dos nomes e etiquetas (em inglês) dos ícones; o primeiro é o mais usual.
const PORTUGUESE: Record<string, string> = {
    mercado: "shopping cart store basket", supermercado: "shopping cart basket", compras: "shopping bag cart", loja: "store shop",
    restaurante: "utensils restaurant food", comida: "food utensils", almoco: "utensils food", jantar: "utensils food", lanche: "sandwich pizza burger", cafe: "coffee cup", padaria: "croissant bread", bebida: "drink wine beer",
    carro: "car", veiculo: "car truck", transporte: "bus car train", combustivel: "fuel gas", gasolina: "fuel gas", onibus: "bus", metro: "train tram", bicicleta: "bike bicycle", moto: "motorcycle bike", estacionamento: "parking",
    viagem: "plane luggage map", aviao: "plane", hotel: "hotel bed",
    casa: "house home", moradia: "house home", aluguel: "house key", luz: "zap lightbulb bolt", energia: "zap bolt plug", agua: "droplet water", gas: "flame fire", internet: "wifi globe", celular: "smartphone phone", telefone: "phone", manutencao: "wrench hammer tool", reforma: "hammer paint wrench", limpeza: "broom sparkles spray", moveis: "sofa armchair lamp",
    saude: "heart health medical", medico: "stethoscope doctor medical", farmacia: "pill medicine", remedio: "pill medicine", dentista: "tooth", academia: "dumbbell gym", esporte: "ball trophy dumbbell",
    educacao: "graduation book school", escola: "school graduation", faculdade: "graduation university", curso: "book graduation", livro: "book",
    filho: "baby child", crianca: "baby child toy", pet: "paw dog cat", cachorro: "dog paw", gato: "cat paw",
    roupa: "shirt clothes hanger", beleza: "scissors sparkles makeup", cabelo: "scissors", presente: "gift", doacao: "gift heart hand",
    lazer: "gamepad party music", jogo: "gamepad game dice", cinema: "clapperboard film movie", filme: "film clapperboard", musica: "music headphones", festa: "party balloon", assinatura: "repeat tv card",
    conta: "receipt bill", boleto: "receipt barcode", imposto: "landmark percent receipt", banco: "landmark bank", cartao: "card", fatura: "receipt card", carteira: "wallet", dinheiro: "money banknote cash dollar", salario: "briefcase money banknote", trabalho: "briefcase work", renda: "coins money hand", investimento: "trending chart growth", poupanca: "piggy bank safe", economia: "piggy bank", juros: "percent", desconto: "percent tag", seguro: "shield", emprestimo: "coins hand", transferencia: "transfer arrow",
    estrela: "star", coracao: "heart", calendario: "calendar", usuario: "user", pessoa: "user person", familia: "users",
};

export function normalizeIconQuery(value: string): string {
    return value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

/** Aceita uma letra trocada, sobrando ou faltando. */
function isOneTypoAway(a: string, b: string): boolean {
    if (Math.abs(a.length - b.length) > 1) return false;
    let start = 0;
    while (start < a.length && a[start] === b[start]) start += 1;
    let end = 0;
    while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end += 1;
    return Math.max(a.length, b.length) - start - end <= 1;
}

function scoreTerm(icon: SearchableIcon, words: string[], term: string): number {
    if (icon.name === term) return 100;
    if (words.includes(term)) return 80;
    if (words.some((word) => word.startsWith(term))) return 60;
    if (icon.tags.includes(term)) return 50;
    if (icon.tags.some((tag) => tag.startsWith(term))) return 35;
    if (term.length < 3) return 0;
    if (icon.name.includes(term)) return 20;
    if (icon.tags.some((tag) => tag.includes(term))) return 10;
    return 0;
}

/** Ids dos ícones que casam com todas as palavras da busca, do mais provável ao menos. */
export function searchIcons(icons: SearchableIcon[], query: string): string[] {
    const tokens = normalizeIconQuery(query).split(/[\s-]+/).filter(Boolean);
    const terms = tokens.map((token) => {
        const translated = token.length < 3 ? [] : Object.entries(PORTUGUESE).filter(([word]) => word.startsWith(token) || `${word}s` === token).flatMap(([, english]) => english.split(" "));
        return { token, translated };
    });

    const ranked: { icon: SearchableIcon; score: number }[] = [];
    for (const icon of icons) {
        const words = icon.name.split("-");
        let total = 0;
        const matched = terms.every(({ token, translated }) => {
            let best = scoreTerm(icon, words, token);
            translated.forEach((term, index) => {
                best = Math.max(best, scoreTerm(icon, words, term) * (0.9 - index * 0.02));
            });
            if (!best && token.length >= 4 && words.some((word) => isOneTypoAway(word, token))) best = 8;
            total += best;
            return best > 0;
        });
        if (matched) ranked.push({ icon, score: total });
    }
    return ranked.sort((a, b) => b.score - a.score || a.icon.name.length - b.icon.name.length || a.icon.name.localeCompare(b.icon.name)).map(({ icon }) => icon.id);
}
