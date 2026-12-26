import { MonthPickerControl } from "../common/MonthPickerControl";
import { PlanningMonthBoard } from "./planning/PlanningMonthBoard";
import { PlanningPageHeader } from "./planning/PlanningPageHeader";
import { PlanningTimelineToolbar } from "./planning/PlanningTimelineToolbar";
import { usePlanningPage } from "./planning/usePlanningPage";
import { formatMonthLabel, getCurrentMonthKey, shiftMonth } from "./statement/statementPageShared";

export function PlanningPage() {
    const planning = usePlanningPage();

    return (
        <div className="flex flex-col min-h-full gap-3">
            <PlanningMonthBoard
                planning={planning}
                toolbar={
                    <PlanningPageHeader
                        toolbar={
                    <>
                    {planning.selectedMonth ? (
                        <div className="mr-auto min-w-56 flex-1 sm:flex-none">
                            <MonthPickerControl
                                selectedMonth={planning.selectedMonth.monthKey}
                                onMonthChange={planning.handleSelectMonth}
                                formatMonthLabel={formatMonthLabel}
                                shiftMonth={shiftMonth}
                                shortcutMonth={getCurrentMonthKey()}
                                shortcutLabel="Ir para o mês atual"
                            />
                        </div>
                    ) : null}
                    <PlanningTimelineToolbar
                        timelineMonthCount={planning.timelineMonthCount}
                        wallets={planning.wallets}
                        creditCards={planning.creditCards}
                        selectedWalletIds={planning.timelineSelectedWalletIds}
                        selectedCreditCardIds={planning.timelineSelectedCreditCardIds}
                        onSelectedCreditCardIdsChange={planning.handleTimelineCreditCardIdsChange}
                        onSelectedWalletIdsChange={planning.handleTimelineWalletIdsChange}
                        onTimelineMonthCountChange={planning.handleTimelineMonthCountChange}
                    />
                    </>
                        }
                    />
                }
            />
        </div>
    );
}
