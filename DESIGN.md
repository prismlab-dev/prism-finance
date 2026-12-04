# DESIGN.md · Silus

> If this file and the code disagree, the code wins until the person decides. Note the conflict under Open questions.

## Product
Silus: personal finance web app (transactions, wallets, cards and invoices, planning, reports, goals, family sharing).
Used on desktop and phone. Main job: see where the money stands and record movements quickly.

## Audience and voice
Advanced users: people who already control their money in a spreadsheet and want detail and fine control.
Direct, short, technical-but-plain. Portuguese (Brazil); dates 14/11, money R$ 1.450,00.

## Mood
Words: calm, editorial, sober. Never like: a raw spreadsheet (a dense grid with no breathing room, only numbers).

## Brand
Design system source: `src/index.css` + `src/styles/themes.css` (tokens; themes dark default, light, lead, graphite, silver, mist),
`src/components/ui/` (Alert, Badge, Button, ContextMenu, EmptyState, IconButton, SegmentedControl, Surface, Switch), Storybook (`Tokens/`, `Componentes/`).
Accent (Silus color): `--color-accent` #3dd6c3 fill, `--color-accent-bright` #7eeadb teal text/icons, `--color-accent-deep` #1f9f90 hover/pressed (light themes: #0e8a7c / #0b7a6e / #0a6c61), text on fill `--color-accent-fg`.
Fonts: Spline Sans (UI), Spline Sans Mono / Azeret Mono / DM Mono (numbers). Dark surfaces (canvas #0e0e10).

## References
- Stripe Dashboard — take: sobriety and spacing; avoid: flashy charts and gradients.
- Copilot Money — take: sobriety and spacing; avoid: flashy charts and gradients.

## Constraints
Responsive desktop and mobile, no fixed widths. Every theme must work. Custom inputs instead of native controls.
New components need a Storybook story.

## Decisions log
- 2026-12-02 — Brief written via craft-setup — first craft task (Goals page redesign).
- 2026-12-02 — Goals page mirrors Budgets: overview panel + cards that open a per-goal page — the user asked for it; one pattern to learn.
- 2026-12-02 — Saving to a goal happens only on the goal's page (Guardar/Retirar), as a transfer tagged with the goal — removed from expense creation; money for a goal is a move, not a spending.
- 2026-12-02 — Goal page shows "where it should be today" and "at the current pace you arrive in <month>" — advanced users want the projection, not just a %.
- 2026-12-02 — In code, Guardar/Retirar open the existing transfer form prefilled with the goal (not the custom panel 03) — reuses validated transfer logic; the custom panel is a later polish.
- 2026-12-02 — GoalCard shows the wish's photo as a 128px top strip fading into the surface; goals without a photo get the same strip tinted with the goal color — the user asked for photos; equal strip keeps grid rows even.
- 2026-12-02 — Guardar has two modes: "Reservar na carteira" (wish_items.reserved_amount, no transaction; counts as goal money in refresh_goal_balances) and "Mover" (the tagged transfer) — the user keeps money in the same bank but wants it treated as already destined; a dedicated savings wallet still works by moving.
- 2026-12-02 — "Suas carteiras" panel under the Goals summary: per wallet, goal colors vs free — shows the real free balance at a glance.
- 2026-12-02 — Designs live on Doop canvas XjrHMa7nCl (tokens mirror src/index.css; components Button, GoalCard, GoalRow).

- 2026-12-03 — Goal page gets a details sidebar (right column, 300px; stacks under the content on mobile): photo, category, created date, link, planned month, wallet, priority, header-balance rule — the page was thin; only fields that exist on WishItem. Priority colors became tokens (--color-priority-*) from WISH_ITEM_PRIORITY_OPTIONS.
- 2026-12-03 — Goals become envelopes of per-wallet reservations: Adicionar picks a wallet, Tirar lists where the goal's money is and gives back per wallet; transfers no longer carry a goal and goals have no single wallet — the user wants to manage goal money directly, not through tagged transfers.
- 2026-12-03 — Budgets overview redesign: two directions on Doop page "Orçamentos · Visão geral A vs B" (A = cards + summary strip; B = hero "ainda pode gastar" with month-pace marker + dense rows split "Pedem atenção" / "Dentro do ritmo"); pending pick. Budget status colors became tokens (--color-status-*) from BUDGET_STATUS_STYLES; new components BudgetCard, BudgetRow.
- 2026-12-03 — Both directions drop the top strip/hero; the side summary (new component BudgetsSummary, evolves BudgetsOverviewPanel) carries the month: remaining + per-day, cumulative pace chart vs. ideal, income→caps→free bar, status counts — the user liked the side card and wanted it richer instead of a header band.
- 2026-12-03 — BudgetsSummary drops the pace chart; "Receitas do mês" becomes "Como fecha o mês": Receitas − despesas feitas − previstas − a gastar nos tetos = sobra prevista (all expenses, not only budgeted) — the user wants a slice of the month's planning in the card.
- 2026-12-03 — Direction A picked and implemented (cards + BudgetsSummary side panel, no top strip). The per-budget list left the side panel (the cards already show it).
- 2026-12-04 — Silus accent #3dd6c3 becomes a token, used sparingly: Button `primary` (main CTA), active nav icon/subitem bar, Switch on, focus rings, text selection/caret/accent-color. Not for money values (green/red keep meaning). Google sign-in stays `solid` (white) — the user wanted the product less black-and-white.
- 2026-12-04 — Accent direction A "Assinatura" picked (Doop page "Explorações · Cor Silus", over B "Seleção" and C "Atmosfera"): teal only for the brand hexagon (wordmark stays white), primary CTA, active nav icon + subitem bar, Switch on, focus — keeps the calm brief; teal stays a rare signal.

## Open questions
- Budgets overview: A or B? Are budgets ever shared with family?
- Lucide is the icon set (assumed, from code).
- Accessibility target, e.g. WCAG AA (assumed).
