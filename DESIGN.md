---
name: Tasks
description: Task collections, editing controls and category artwork for Android and the desktop PWA.
colors:
  android-seed: "#0061A4"
  category-backing: "#F4E6C8"
  web-primary: "#245c86"
  web-surface: "#fff"
  web-selected: "#e2edf6"
  web-band: "#f6f8fb"
  web-line: "#e2e5eb"
  web-sidebar: "#f5f6f8"
  web-ink: "#252b36"
typography:
  web-heading:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "30px"
    fontWeight: 650
    letterSpacing: "-0.7px"
  web-task:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "15px"
    lineHeight: 1.4
rounded:
  web-button: "8px"
  web-field: "7px"
  web-dialog: "16px"
spacing:
  android-gutter: "16dp"
  web-control-gap: "8px"
components:
  android-collection:
    width: "840dp"
  android-completion:
    size: "48dp"
  web-button-primary:
    backgroundColor: "{colors.web-primary}"
    textColor: "#fff"
    rounded: "{rounded.web-button}"
    padding: "9px 14px"
  web-button-secondary:
    backgroundColor: "{colors.web-surface}"
    textColor: "{colors.web-ink}"
    rounded: "{rounded.web-button}"
    padding: "9px 14px"
  web-search:
    backgroundColor: "{colors.web-sidebar}"
    rounded: "{rounded.web-field}"
    padding: "10px 12px 10px 38px"
  web-navigation-active:
    backgroundColor: "{colors.web-selected}"
    textColor: "{colors.web-primary}"
    padding: "10px 12px"
  web-tag-chip:
    padding: "6px 10px"
    rounded: "20px"
  web-task-row:
    typography: "{typography.web-task}"
    padding: "7px 12px"
---

# Design System: Tasks

<!-- impeccable:design-map -->
Name: Tasks
Colors: primary: android-seed #0061A4; secondary: web-selected #e2edf6; neutral: category-backing #F4E6C8; primary: web-primary #245c86; neutral: web-surface #fff; neutral: web-band #f6f8fb (+3 more in the sidecar)
Fonts: -apple-system (web-heading, web-task)
Type sizes: web-heading 30px, web-task 15px
Spacing: android-gutter 16dp, web-control-gap 8px
Radius: web-button 8px, web-field 7px, web-dialog 16px
North Star: "Quieter"
Rules:
- The Named Color Rule. Each assigned tag gets an equal arc in the completion ring.
Don't:
- Don't use the ring segments to show checklist progress.
- Don't give individual Agenda tasks elevated cards.
- Don't carry Android dimensions into browser CSS.
Do:
- Do give completion, opening and selection distinct accessible actions.
- Do keep overdue words, checked states and tag names readable in both themes.
- Do keep Save reachable when the keyboard is open or the dialog content scrolls.
Components (10): Collection row, Android editor and detail, PWA task dialog, Tags, Android collection widget, Filled action, Secondary action, Task search, Current destination, Tag choice
Map: pwa/src/style.css, app/src/main/res/values/colors.xml, app/src/main/kotlin/cn/super12138/todo/logic/model/AppearanceSettings.kt
Full: .impeccable/design-full.md (read a section when you need its detail)
