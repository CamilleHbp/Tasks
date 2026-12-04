---
version: 1
slug: task-detail
primary_target: app/src/main/kotlin/cn/super12138/todo/ui/pages/detail/TaskDetailPage.kt
related_targets: [app/src/main/kotlin/cn/super12138/todo/ui/pages/editor/TaskEditorPage.kt, app/src/main/kotlin/cn/super12138/todo/ui/pages/tasks/TasksPage.kt]
---

# Task detail and checklist

Mode: Operate. Extend the existing Android Material 3 Expressive world.

## Direction contract

THESIS: Read the whole task and act on its checklist without entering a form. The user chose simple checklist items and a dedicated View Task screen.

OWN-WORLD: Inherit Material theme roles, system typography, rounded surfaces, and existing back navigation. Restrained color supports state and actions. Respect the owner's light/dark preference in everyday indoor and outdoor use.

STORY: Tap a task to read it, tick steps directly, and explicitly complete the parent. An Edit pencil sits beside the title; long press edits from task lists. Select beside Search opens the existing bulk action toolbar.

FIRST VIEWPORT: Back and the Edit pencil frame one full wrapping, selectable task title. The whole header scrolls with the content. A labeled completion checkbox sits before the calendar and date in a row that wraps naturally. Recurrence follows when present, with nondefault priority beside tags, then full details and a checklist with a completed/total count. On wide screens the reading column stays bounded. Empty checklists offer Add subtasks.

FORM: A precisely requested detail screen inside the incumbent system; no concept tournament. Ordered checklist rows retain their position when checked. Editing supports adding, renaming, removing, and checking items. Widgets display parent tasks only.

Use the task title as the only heading, without a generic View Task heading. Its `headlineSmall` text is fully wrapping and selectable, with 8 dp top padding. Top-align Back and the icon-only pencil in 48 dp targets with 8 dp gaps. The pencil uses the primary role and has a localized Edit task tooltip and accessibility label (Modifier la tâche in French). Keep the header inside the scrolling column, bounded to 720 dp with 8 dp horizontal and vertical content padding and 8 dp item spacing.

The whole parent status row toggles completion. Use a native 24 dp checkbox, an 8 dp label gap, a minimum 48 dp row height, and 8 dp horizontal/12 dp vertical padding. Clip native interaction feedback to the small Material shape. Show To do when open and Completed when checked; the French labels are À faire and Terminée. Expose checked state, the visible status, and the localized complete/restore action naming the task to accessibility services. Completion applies immediately and stays independent of subtasks. The editor's single Save action preserves parent completion status.

Place status before the calendar/date item in a FlowRow with a 16 dp horizontal gap and natural wrapping. The date uses the active locale, optional time, and an explicit year for dates outside the current year. Overdue tasks combine localized overdue words with the error color; accessibility provides the full date. Undated tasks show No date. Keep recurrence below this row. Show a nondefault priority as a separate icon and name beside wrapping tags, and hide the default priority.

Show every assigned category with its illustration, readable name, and small saved-colour dot. Keep category editing separate from completion; tap or long press an editable tag to open the shared name/colour/icon dialog.

Tasks opened from a configurable widget keep that widget's configured collection beneath the detail screen. Edit returns to the same task, and Back returns to its originating collection scope.
