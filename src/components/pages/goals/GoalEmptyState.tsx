import { Button } from "../../ui/Button";
import { EmptyState } from "../../ui/EmptyState";

/** Estado vazio dos modais de meta, com a saída em um botão. */
export function GoalEmptyState({ title, description, actionLabel, onAction }: { title: string; description: string; actionLabel: string; onAction: () => void }) {
    return (
        <EmptyState
            variant="dashed"
            size="lg"
            description={
                <>
                    {description}
                    <span className="mt-4 block">
                        <Button variant="secondary" size="sm" onClick={onAction}>{actionLabel}</Button>
                    </span>
                </>
            }
        >
            {title}
        </EmptyState>
    );
}
