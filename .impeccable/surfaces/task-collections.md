---
version: 1
slug: task-collections
primary_target: app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/TaskCollectionPage.kt
related_targets: [app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/TaskViewOptions.kt, app/src/main/kotlin/cn/super12138/todo/logic/model/TaskView.kt, app/src/main/kotlin/cn/super12138/todo/logic/TaskViewsRepository.kt, app/src/main/kotlin/cn/super12138/todo/ui/widget/upcoming/UpcomingTaskWidget.kt, app/src/main/kotlin/cn/super12138/todo/ui/widget/upcoming/UpcomingWidgetConfigurationActivity.kt, app/src/main/kotlin/cn/super12138/todo/ui/navigation/VerveDoDestinations.kt]
---

# Agenda, Tags, and configurable collection widgets

Mode: Operate. Direction: Quieter.

## Direction contract

THESIS: Make the task itself the primary unit of attention. Two destinations answer when to act and which area the work belongs to, with the same collection model available in independently configured widgets.

OWN-WORLD: Use VerveTwoDo's native Material 3 Expressive foundation and the Quieter collection system in `DESIGN.md`. Keep system type, dynamic color, dark theme, pale group tints, fine dividers, small counted headings, and equal category segments with Groceries-style artwork. Other app surfaces retain their established Material components.

STORY: Open Agenda to review overdue work and the configured date horizon, or Tags to review work under every assigned tag. Expand a group, read a task, open its details, or complete it through a separate control. Reveal filters and sorting only when needed. Tune each launcher widget for its own scope, then open that same configured collection from its title.

FIRST VIEWPORT: Agenda or Tags titles lead into a compact status/tag/sort summary. Small counted group headings and task rows fill the reading area. Select, Search, and overflow are available in the app bar; one add action sits above the navigation. Phone layouts use bottom navigation, and wider windows use a rail.

FORM: Use a single centered column bounded to 840 dp in the app. Continuous faint bands join tasks within each group; individual tasks have no rounded card shell. Group headings and action targets are at least 48 dp, and app task rows are at least 56 dp. The title and metadata lead, with a segmented completion circle beside them and category illustrations to their right. The widget reuses the same hierarchy inside its rounded launcher container.

SELECTED DIRECTION: Segmented completion circle + icons. Each assigned category occupies an equal share of the unfinished task’s ring, in assignment order, beginning at the top. These segments express membership, never progress. Keep the first two category illustrations to the right of the title and metadata, then a tonal filled +N pill to open the full task and all named categories. An untagged task has a neutral ring. Completed Android tasks show the filled checked circle while retaining their illustrations; selection substitutes its checkbox. Preserve the existing Material surfaces, hierarchy, and separate completion target.

## Agenda

- Default to Open tasks, soonest first, three individual days including today, both weekly groups enabled, other empty days hidden, controls collapsed, and quiet headers.
- Allow one to seven individual days beginning today. Today remains present when empty. The optional empty-day setting applies to the other daily groups.
- Put unfinished past-due tasks in Overdue before the daily groups. Completed past tasks belong to Earlier when the selected status includes them.
- Rest of this week covers the dates after the last individual day through the end of the current calendar week. Next week uses the next calendar week. Honor the locale's first day of the week, exclude dates already covered by individual days, and omit empty weekly groups.
- Remaining future dates belong to Later when both weekly groups are enabled, or Other dates when either is disabled. No date contains undated tasks. Every matching task has exactly one Agenda home.
- Keep date groups chronological regardless of the task sort. Collapsing a group hides its rows while retaining its label, count, and accessible state.

## Tags

- Show a task under every assigned tag. A task with several tags repeats visually while retaining one task identity and completion state.
- Include matching untagged tasks in the No tag group. Saved tags without matching tasks do not create empty groups in the collection.
- Allow tag filtering and explicit tag-group ordering. Unordered tags follow alphabetically; the untagged group follows tagged groups. Task sort applies within each group.
- Render up to two 28 dp category illustrations and a tonal filled +N overflow pill to the right of the title and metadata, with 4 dp spacing in app rows. Vertically center the strip in a minimum 48 dp-high task-opening target; it never creates a separate category-only line. App text retains 8 dp padding above and below. Use a 24 dp segmented ring inside the separate completion target. Include the task title, metadata, and full names of every assigned category in the accessible task-row label. Artwork and overflow belong to task content and open the task rather than category editing.
- Use the Tags tab for tag management; do not offer a separate Manage tags screen in collection overflow menus. View Task retains the shared name/colour/icon editor. The task editor uses selectable chips to toggle assignments.

## Opened tag

- Opening a tag from the browser fixes the collection to that tag, including the No tag shortcut. Show its name in a coloured header pill with a contrasting foreground; allow two title lines and retain the full accessible name. No tag uses the native secondary-container role.
- Put status, sort, and the matching task count directly above the list. Omit the generic scope summary, repeated tag-group heading, and group or tag-filter options in this view. Keep the collection’s existing task rows, completion, Undo, search, and selection actions.
- Reset filters clears search and restores All status without leaving the chosen tag. A tag with no tasks has a concise empty state and the existing add action, without an irrelevant reset action.
- Creating a task from an opened tag preselects it in the full editor. The owner can still change its assigned tags before saving.
- General collections opened from widgets retain their independent, configurable grouping and tag filters.
- Navigate between opened tags with content swipes or visible Previous tag/Next tag controls, following favourites, alphabetical tags, then No tag. Stop at the ends and preserve system edge Back gestures. Swiping is disabled during search and selection.

## Configuration and order

- Share Open, Completed, and All status between the primary app destinations. Persist each mode's remaining applicable configuration separately: task sorting, tag filters, grouping, tag order, collapse, control disclosure, and header emphasis.
- Use a compact scope summary to disclose quick status and sort controls. View options opens a scrollable sheet with the mode's full options. Apply in-app options immediately.
- Offer soonest, latest, newest, oldest, priority, and alphabetical task sorting through the shared comparator. Open tasks precede completed tasks when both are visible.
- Default to due day, explicit due time, descending priority, then stable creation order and ID. Place undated tasks after dated tasks in due-date sorts. Preserve stable ordering for imported tasks without a creation timestamp.
- Keep date-group order independent of task sorting. Tag-group move controls change group order without changing the tasks.

## Task actions and states

- Tapping a row opens View Task. Long press opens editing outside selection mode. Completion has its own circular control and offers Undo; completed titles use strikethrough.
- Place due information, priority, and checklist progress below the title when present. A daily group already supplies the due date, so its metadata omits that repetition. When no metadata is present, omit the line; do not substitute tag names. Category artwork and overflow remain beside the text.
- Search title, details, tag names, and date text within the active status/tag scope. Search results contain distinct task identities and ignore group collapse while the query is active.
- Select beside Search enters bulk selection, including during search. Show selection checkboxes in place of completion controls. Select all, Edit, and confirmed deletion operate on distinct IDs, even when Tags repeats rows. Keep selection active until Close or Back.
- Bulk Edit opens a scrollable sheet with persistent Cancel and Apply actions. Opt in separately to tags, priority, and due date/time. Tags support Add, Remove, and Replace; empty Replace clears assignments. Preserve all unchecked fields.
- Preserve loading feedback, an empty-state message with Clear filters, and save/action failure feedback. Retain the single add action outside selection mode.
- View Task and the editor retain full details and ordered checklists. Checklist completion does not automatically complete the parent; checklist items do not become independent collection or widget rows.

## Widget

- Each configurable Upcoming widget stores its own Agenda or Tags mode, status, sort, grouping, filters, tag order, collapse, control disclosure, and header emphasis. Share task data and task actions with the app while keeping view preferences independent.
- Use the full 48 dp title target to open a standalone collection with the widget's current configuration. That view has back navigation; changing its options affects the standalone view, not saved primary-app or widget preferences.
- Tuning opens configuration with a mode selector and the shared option controls. Save commits that widget's configuration; Cancel discards the draft. Keep Save and Cancel available below the scrollable options.
- Control disclosure exposes quick status and sort access. The collapsed summary is informational, and may be omitted in short widgets. Group headings remain actionable whether quick controls are shown or hidden.
- Task content opens View Task above the widget's configured collection, keeping that scope available through Back. Its separate completion target completes or restores the task. Completing offers Undo. The add action opens task creation, preselecting a tag when exactly one tag filter is active.
- Android widgets use the same 24 dp equal-segment ring and 28 dp illustrations, with the first two icons and a tonal filled +N pill to the right of the title and metadata, inside the task-opening target. Retain Glance’s 6 dp icon spacers and the configurable widget’s 10 dp vertical text padding; category identity does not create another line. Include the task title, metadata, and full names of every assigned category in the accessible task-row label.
- Keep the list independently scrollable below the toolbar, place the add action in the toolbar without overlapping the list, and adapt task-title line count to the available widget dimensions.

## Visual and accessibility constraints

- Use native theme foreground roles for readable text. Group colors create faint bands; tag colors supply equal ring segments. Error color is reserved for overdue labeling and unfinished overdue metadata.
- Keep a separate target for completion and task content. Label actions with task names, disclose group state and counts, and preserve accessible tag names.
- Let text wrap before truncation where supported. Maintain a readable single column on wide screens and allow row/header height to grow with font scaling.
- Keep controls native, localizable, and compatible with right-to-left layouts. Labels use Android string resources and the existing English fallback convention.
- This surface brief governs primary collection and configurable-widget behavior. Detail, editor, tag-management, and Settings patterns continue to follow their own surface guidance where they do not overlap these collection interactions.

Task-row category artwork uses a 36 dp circular frame around the unchanged 28 dp illustration: a 2 dp ring in that category’s saved colour, a 0.5 dp native outline outer edge, and clear space separating the rim from the artwork. Each icon carries its own category colour, including on multi-tag tasks. Android widgets use the same geometry; names and illustrations retain non-colour identification.
