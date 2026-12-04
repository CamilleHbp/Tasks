---
version: 1
slug: tag-cloud
primary_target: app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/TagCloudPage.kt
related_targets: [app/src/main/kotlin/cn/super12138/todo/ui/pages/collections/TagCloudViewModel.kt]
---

# Tags browser

Mode: Operate. A local extension of VerveTwoDo’s native Material system; the user specified the cloud, long-press actions, and reorderable favourites at the front.

## Direction contract

THESIS: Make tags easy to scan and open, with frequently used tags immediately reachable.

OWN-WORLD: Inherit system typography, Material surfaces, native menus, dynamic theming, and the shared saved tag palette. The user-requested filled tag pills belong to the browser; task rows use segmented completion circles and category illustrations.

STORY: Open Tags, choose a favourite or find a name in the alphabetical cloud, then tap to see its tasks. Long press a pill to favourite, edit, or delete its shared identity. Search is available for larger tag collections.

FIRST VIEWPORT: The Tags title, search, and overflow sit above the cloud. A brief dismissible gesture notice appears until dismissed once. One cloud starts with starred favourites in the owner’s chosen order, followed by non-favourites alphabetically. Each tag appears exactly once, with no separate favourite category or section heading. One New tag action sits at the bottom. No task sort or status controls appear in this browser.

FORM: A wrapping cloud within the app’s centered 840 dp column, 16 dp gutters, 8 dp pill gaps, 20 dp after the notice while it is visible, and native system type. Pills have at least 48 dp touch height and grow to accommodate long names and enlarged text. Native pressed/ripple feedback and an anchored long-press menu carry the interaction. Holding and dragging a favourite lifts the pill; an outline marks the destination, and dropping commits its new place. Native gestures have no decorative motion. This precisely specified local extension does not require a concept roll or generated comp.

## Behaviour

- Put favourites first in their saved order, then use the active language’s collation for the remaining tags.
- Show shared category artwork before the tag name and total task count, including completed tasks and zero for saved unused tags.
- Filled stars identify favourites in the single cloud. Never duplicate them or add a favourite category.
- Store favourites and their order in DataStore; renaming preserves position and deleting removes the entry. Favouriting also saves the tag identity so deleting the last task does not erase it.
- Tap opens a collection scoped to the chosen tag, initially showing all statuses to match the count. Its header uses the saved tag colour and name; direct status and sort controls replace the generic scope summary, and the list has no duplicate tag heading. Resetting filters stays within the tag. Add task preselects that tag. Back returns to the browser.
- Within an opened collection, content swipes and Previous tag/Next tag controls move through favourites in saved order, remaining tags alphabetically, and No tag. Navigation stops at either end, respects right-to-left layouts, and preserves system edge Back gestures. Swiping pauses during search and task selection.
- Long press and release opens Add to favourites or Remove from favourites and Edit tag, with a separated Delete tag action. Delete opens the shared confirmation and retains tasks. Hold and drag a starred pill to reorder favourites; the nearest favourite marks its destination. Move earlier/later menu actions provide an alternative to dragging. Editing reuses the existing global name/colour/icon/delete dialog.
- Dismissing the gesture notice removes it and its spacing immediately; DataStore remembers the dismissal across navigation and app restarts. Show it only when tags are available.
- New tag opens tag creation. Overflow offers Settings. The cloud replaces the separate Manage tags screen and its navigation entries.
- Search matches tag names while preserving the favourite-first order. Preserve the query across recreation and provide a clear-search empty state.
- Keep a separate No tag shortcut when untagged tasks exist. It has no favourite or tag-edit action.
- Loading, no-tags, no-matches, and save-failure feedback use native components and localized copy.

## Accessibility and adaptation

- Choose black or white foreground from each opaque custom tag colour’s luminance, maintaining at least 4.5:1 contrast.
- Announce the complete name and localized task count, with favourite state and labelled click/long-click actions. Expose favourite, edit, delete, and applicable Move earlier/later as direct accessibility actions too.
- Allow names to wrap without clipping the count or shrinking type. The cloud reflows on phones, tablets, and larger font scales.
- English and French resources cover all new text. Preserve other languages’ existing resources and English fallback.
- This browser supersedes the primary Tags-tab presentation in the older task-collections brief. Agenda, scoped task collections, and configurable widgets continue to use that brief.
