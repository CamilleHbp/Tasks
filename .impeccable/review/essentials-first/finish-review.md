## verdict

1. Resolved — the 360 dp French 1.3× top capture (12:30) and keyboard capture (12:31) show the full “Terminer la tâche” label centered on two lines, with completion and Save sharing equal widths and heights. The normal English keyboard capture (12:31) retains its compact single-line footer. All three recaptures are valid; the composer and both actions remain visible above the IME. Source: TaskEditorPage.kt:188–207.

Regressions introduced by this fix: none observed in the supplied recaptures.

## remaining

Clear. Ship covers the single scored footer fix, not a new whole-surface review.

disposition: ship
