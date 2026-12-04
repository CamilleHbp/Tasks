---
version: 1
slug: task-editing
primary_target: app/src/main/kotlin/cn/super12138/todo/ui/pages/editor/TaskEditorPage.kt
related_targets: [app/src/main/kotlin/cn/super12138/todo/ui/pages/editor/components/VisibleEditorMetadata.kt, app/src/main/kotlin/cn/super12138/todo/ui/pages/editor/EditorViewModel.kt, app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/BulkTaskEditor.kt, app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/TaskCollectionPage.kt]
---

# Task editing and scheduling

Mode: Operate. Extend the existing Android Material 3 Expressive system.

## Direction contract

THESIS: Make task content and its checklist immediate, with scheduling, tags, and priority directly visible below them.

OWN-WORLD: Preserve system typography, semantic Material roles, dynamic color, native controls, and the quiet collection hierarchy. Support the owner's light and dark preferences and scaled text.

STORY: Edit the title and notes, write steps continuously with Enter/Next, then choose a quick date, adjust date/time or recurrence, toggle tags, and set priority. Keep explicit Save and draft protection, and make subtask removal recoverable.

FIRST VIEWPORT: A compact native app bar has Back and, for existing tasks, More. A readable column contains the title, optional notes, checklist, and its composer before scheduling. The Due date header carries the selected date/time and clear action; below it, a calendar icon stays beside the wrapping date shortcuts. Recurrence, the two-row tag preview, and the priority slider follow. A single full-width filled Save action sits above keyboard and system insets for both new and existing tasks. Delete lives in More.

FORM: Extend the established native Material world. Center the editor in a column at most 680 dp wide with 20 dp horizontal gutters. Preserve wrapping, dynamic color, dark mode, font scaling, and native 48 dp interaction targets.

## Editor

- Keep title, notes, and the checklist before scheduling, tags, and priority. Save validates and saves the draft while preserving parent completion status. Empty notes start as Add details; long notes can expand. Back protects every draft field, including pending subtask text.
- Enter/Next commits a nonblank subtask and retains composer focus. Multiline paste creates individual steps with Undo. Save includes unsubmitted composer text. Rows support full text editing, completion, and removal with Undo.
- Tags initially shows at most two measured rows of available and assigned tags, with selected tags first and alphabetical ordering within each group. Selected chips show checkmarks and shared category artwork. Preserve 48 dp targets and 8 dp chip gaps. A +N action expands every tag inline until the editor closes; expansion survives scrolling, picker use, and configuration changes. A separate search icon opens the full searchable tag sheet with an explicit add action.
- Priority is one five-position slider with its five icons inside a rounded, 48 dp-high tonal track. The selected icon has a filled primary circle. The native slider owns tap, drag, keyboard, focus, and accessibility; there is no separate icon-button row. Show the current name during slider drag, press, or focus and for 1.5 seconds after a selection change. Keep its localized numeric/name value available to accessibility at rest. Bulk Edit retains its own slider with a persistent visible value.
- Always offer Today, Tomorrow, and Next week, where Next week selects the first day of the following week using the saved week start. Reserve a 48 dp outlined calendar icon beside the weighted, wrapping chip group, aligned with its first line; the calendar never drops into a separate row. Put the selected date/time in a quiet, wrapping, end-aligned summary beside Due date, with the clear-date icon in that header. Recurrence stays below the shortcut row.
- The calendar icon opens one Material sheet initialized to the selected date and month, or today for an undated task. Confirm commits date and optional time together; Cancel or dismissal preserves the draft schedule. New dates start with the configured default time, and the time can be omitted. Removing the date also removes its time and recurrence.
- In the date/time sheet, follow the app language and the saved week start, and initialize the date mode from the saved preference. Calendar is the initial default. Below 360 dp of actual sheet width, use native date input and hide the calendar-mode toggle. Wider sheets allow switching between calendar and input while retaining the selected date. Keep Confirm and Cancel below the scrollable content.
- Optional time opens in the saved mode, with the native 24-hour dial as the initial default. A localized clock/pencil toggle beside the optional-time switch changes between the dial and precise Hour and Minute entry, preserving the selected time and avoiding automatic field focus. Switching to the dial hides the keyboard and brings it into view. Typed hours must be 00–23 and minutes 00–59; invalid input must be corrected before switching to the dial. One common Confirm commits date and time from either mode, while Cancel or dismissal discards the sheet's changes.
- Settings → Interface and interaction → Dates and times persists Clock or Keyboard for time, Calendar or Keyboard for dates, and Follow app language or a specific weekday for week start. Picker toggles affect the open sheet without changing those defaults. The chosen week start governs month grids, Next week shortcuts, weekly task groups, and the Upcoming widget. Monthly and yearly recurrence anchors retain their existing behavior.
- Keep a compact repeat icon and summary visible. Its modal offers no recurrence or a directly entered interval from 1 to 999 and a days, weeks, months, or years menu. The French repeat option is Répéter. A repeat rule requires a due date; an undated task can choose one through the combined date/time sheet and return to recurrence.
- Beside the existing repeat text, keep a separate 48 dp carry-forward icon toggle with a localized tooltip and accessibility label. Cross out this icon when carry forward is off; cross out the repeat icon only when no recurrence is set. Keep the existing recurrence dialog and summary behavior.
- Settings → Interface and interaction → Dates and times includes Carry unfinished tasks forward, initially off. Apply this default only when creating a task; the editor can override it for each task. Carry forward moves incomplete opted-in tasks from a past due day to the current day while preserving their time, identity, and checklist; completed, future, and undated tasks are unchanged. Preserve the Android-local task option through sync refresh and ZIP backup/restore without synchronizing it across platforms.
- Keep the completed occurrence and create the next open task from its scheduled date and time, with an unchecked checklist. Monthly/yearly dates clamp to the end of short months and return to the original calendar day when possible. Confirming the same date or frequency preserves the anchor; an actual date or frequency change establishes a new one. Bulk date edits follow the same date rule.
- The fixed footer contains only Save, labeled Enregistrer in French, with the dimensions and alignment in DESIGN.md. Parent completion is available in View Task through the whole labeled checkbox row before the date, showing To do or Completed (À faire or Terminée in French), and applies there immediately.

## Bulk editing

- Select is visible beside Search in the collection toolbar. Selection replaces completion controls with checkboxes and exposes Select all, Edit, Delete, and Close.
- Edit opens a fully expanded Material sheet. Keep Cancel and Apply above the independently scrolling fields and disable repeated submission while saving.
- Require a field's full-row checkbox before changing it. Tags support Add, Remove, and Replace using the shared selection cloud; empty Replace clears all tags. Priority retains its stepped slider with a persistent value, and due date/time retains its separate shared controls. Fields left unchecked keep each task's existing value.
- Bulk date controls honor the saved date-picker mode and week start; Next week selects the first day of the following week. The separate time dialog honors the saved time-picker mode and allows switching between clock and keyboard while retaining the selected time.
- Explain date clearing and empty tag replacement inline. Preserve selection after editing, and apply changes once per distinct task ID.

## Navigation and category identity

- Opened tag collections expose Previous tag and Next tag controls as alternatives to swiping. Traverse favourites in saved order, remaining tags alphabetically, then No tag; stop at the ends.
- Use content-origin horizontal swipes, leaving the outer 24 dp on each side for system gestures. Respect right-to-left direction and disable swipe navigation while searching or selecting.
- Opening a task from a configurable widget retains its originating configured collection beneath View Task. Edit returns to the same detail; Back returns to that collection.
- With the segmented completion circle and two-icon strip, include the task title, metadata, and full names of every assigned category in the accessible task-row label. Artwork and +N overflow remain part of task content and open the full task; category identity persists when completion or selection controls change.
