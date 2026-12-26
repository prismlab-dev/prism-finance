function nextOccurrence(day: number, from: Date): Date {
    const inMonth = (offset: number) => {
        const lastDay = new Date(from.getFullYear(), from.getMonth() + offset + 1, 0).getDate();
        return new Date(from.getFullYear(), from.getMonth() + offset, Math.min(day, lastDay));
    };
    const current = inMonth(0);
    return current >= from ? current : inMonth(1);
}

/** Próximo fechamento e o vencimento que vem depois dele, em dd/mm (só para a prévia do cadastro). */
export function getNextCardDates(closingDay: number, dueDay: number, today = new Date()): { closing: string; due: string } {
    const closing = nextOccurrence(closingDay, new Date(today.getFullYear(), today.getMonth(), today.getDate()));
    const due = nextOccurrence(dueDay, new Date(closing.getFullYear(), closing.getMonth(), closing.getDate() + 1));
    const format = (date: Date) => date.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return { closing: format(closing), due: format(due) };
}
