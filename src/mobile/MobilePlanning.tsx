import { HiddenAmountsContext } from "../components/pages/planning/hiddenAmountsContext";
import { PlanningMonthBoard } from "../components/pages/planning/PlanningMonthBoard";
import { usePlanningPage } from "../components/pages/planning/usePlanningPage";
import { MobileAccountCombobox } from "./MobileAccountCombobox";
import { useHiddenAmounts } from "./useHiddenAmounts";

export function MobilePlanning() {
    const planning = usePlanningPage();
    const hidden = useHiddenAmounts();

    return (
        <div className="space-y-4 pb-4">
            <div className="grid grid-cols-2 gap-2">
                <MobileAccountCombobox
                    label="Carteiras"
                    placeholder="Carteiras"
                    emptyMessage="Nenhuma carteira encontrada."
                    accounts={planning.wallets}
                    values={planning.timelineSelectedWalletIds}
                    onChange={planning.handleTimelineWalletIdsChange}
                />
                <MobileAccountCombobox
                    label="Cartões"
                    placeholder="Cartões"
                    emptyMessage="Nenhum cartão encontrado."
                    accounts={planning.creditCards}
                    values={planning.timelineSelectedCreditCardIds}
                    onChange={planning.handleTimelineCreditCardIdsChange}
                />
            </div>
            <HiddenAmountsContext.Provider value={hidden}>
                <PlanningMonthBoard planning={planning} />
            </HiddenAmountsContext.Provider>
        </div>
    );
}
