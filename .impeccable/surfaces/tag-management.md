---
version: 1
slug: tag-management
primary_target: app/src/main/kotlin/cn/super12138/todo/ui/components/TagManagementDialog.kt
related_targets: [app/src/main/kotlin/cn/super12138/todo/ui/components/TagManagementDialog.kt, app/src/main/kotlin/cn/super12138/todo/ui/components/TagColorPicker.kt, app/src/main/kotlin/cn/super12138/todo/ui/components/EditableTag.kt, app/src/main/kotlin/cn/super12138/todo/ui/components/TagChip.kt]
---

# Tag management

## Direction contract

THESIS: Maintain a shared tag wherever it appears, with its effect on all tasks made clear before saving or deleting.

OWN-WORLD: Use the app's native Material 3 Expressive theme, typography, rounded surfaces, and dialog controls. Tag colors identify tags; theme roles keep names, counts, actions, and errors legible in light and dark mode.

STORY: Use the Tags cloud’s long-press menu, or tap or long press an editable tag in View Task. Edit its name, colour, and icon independently in the shared dialog. The task editor's selectable cloud changes assignments to the current task. Global deletion opens a confirmation that states that tasks are retained and, for a tag in use, gives the affected task count.

FIRST VIEWPORT: The Tags cloud replaces the former standalone manager. Its menu opens the shared editor or the delete confirmation directly; the cloud contract lives in tag-cloud.md.

FORM: Use scrollable Material dialogs for creation, editing, and deletion, with native action buttons, the existing colour picker, and a labelled category icon grid.

## Editing and interaction

- Use the same scrollable Material dialog for creation and editing. Editing identifies the global scope before the name field. Save and Cancel stay in the dialog's action area; Delete tag is a separate error-colored action within the edit content.
- Offer the 34 shared category illustrations and the neutral outline-tag fallback. The Android grid has four columns of 52 dp targets with 36 dp artwork, localized names, and an exposed selected state. Keep icon choice in the dialog draft; Save commits name, colour, and icon together, and Cancel discards changes. Renaming preserves the icon; missing or unrecognised IDs display the neutral fallback.
- Offer a 180 dp hue-and-saturation wheel, a brightness slider with an accessible progress action, and a hexadecimal field with a live swatch. Keep precise text entry available alongside touch controls.
- Preserve the Material type hierarchy: body-medium dialog text and label-large tag names on task surfaces.
- Keep inline editable tags in View Task at least 48 dp in each touch-target dimension. Show category artwork, a small saved-colour dot, and the readable tag name. Both tap and long press open editing, and the accessibility action names the tag being edited.
- Use native filter chips in the task editor's selectable tag cloud. Shared category artwork identifies each tag and a checkmark identifies selection; tapping toggles assignment. Keep these assignment controls distinct from shared tag editing and deletion.
- Show duplicate-name and invalid-color feedback beside the relevant field, and disable Save until inputs are valid. Keep dialog controls disabled while saving to prevent repeated changes.
