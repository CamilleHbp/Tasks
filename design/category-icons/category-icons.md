# Category icons for VerveTwoDo

## Alternative: named icons below the task title

Keep the completion circle neutral. Place up to two category illustrations with their names below the task title and scheduling metadata. Follow them with **+N** for remaining categories. Opening that count reveals every assigned category. Preserve the task title’s full available width and allow rows to grow for larger text.

Use a stable saved category order across Agenda, widgets, and desktop. Renaming a category must not change its icon or colour. The task detail displays all assigned categories with names. In a collection already scoped to one category, show that category in the header and prioritise other assigned categories in the row.

Each icon sits on a faint category-coloured disc with a small solid colour dot. The illustration retains its own palette. Names and silhouettes identify categories independently of colour. Completed tasks retain their category illustrations; only the title receives strikethrough. Selection replaces the completion circle with a selection checkbox and leaves category identity intact.

## Selected direction: segmented completion circle

Divide the circumference equally among the task’s categories: one category occupies 100%, two 50% each, three approximately 33% each. These are category memberships, never completion percentages. Display the first two icons beneath the title and **+N** for the rest. An untagged task uses the neutral circle. Completion changes the ring to one filled checked control; category icons remain visible.

The circle is less reliable for identifying many categories and can resemble a progress indicator. Names remain available in task detail and accessibility descriptions. Avoid animating individual segments as progress.

## Alternative: icons beside completion

Replace the existing bars with a compact, fixed-width area containing up to two icons and an overflow count. Keep that area separate from the 48 dp completion target. This retains the current row structure but leaves less width for task titles, especially with larger text.

## Across surfaces

The selected direction uses the segmented circle with up to two icon-only illustrations. Named icons below the title remain an alternative; the name-wrapping rules below apply to that alternative.

- **Android:** preserve the existing Material hierarchy, faint group bands, separate completion action, Agenda/Tags navigation, and single add action. Category names wrap rather than reducing task-title width.
- **Widgets:** use 24–28 dp illustrations, up to two icons plus overflow, and omit inline category names when space is tight. Expose complete category names through accessible row descriptions and View Task. Keep a distinct completion target.
- **Desktop:** retain the sidebar and task/detail arrangement. Show two icon-only illustrations in each row, with +N opening all categories in task detail. Accessible row descriptions include every category name.
- **Tags:** add an illustration before each existing name and count. Keep existing category colours, favourites, ordering, and management actions.
- **Category editor:** edit the name, icon, and colour independently. Show an immediate preview, a labelled icon grid, colour choices, and the existing custom-colour control. Save commits all three together; Cancel discards changes. Existing categories receive the app’s neutral outline-tag symbol until explicitly assigned.

## Illustration family

Use bold aubergine outlines, rounded silhouettes, and restrained sage, coral, apricot, and cream fills, following the Groceries category illustrations. Prefer one recognisable object and very few interior details. Keep the same silhouette in light and dark themes, with a light backing when needed to preserve the outline.

| English | Français | Symbol |
| --- | --- | --- |
| Cinema | Cinéma | Clapperboard |
| Personal | Personnel | Heart and leaf |
| Work | Travail | Briefcase |
| Home | Maison | House |
| Chores | Ménage | Cleaning bottle and sponge |
| Building | Bâtiment | Apartment building |
| Computer | Ordinateur | Laptop |
| Web | Web | Globe and pointer |
| Travel | Voyage | Suitcase |
| Health | Santé | Medical bag |
| Learning | Apprentissage | Open book |
| Finance | Finances | Wallet |
| Music | Musique | Headphones |
| Shopping | Achats | Shopping bag |
| Cooking | Cuisine | Spice jar and chilli |
| Groceries | Courses | Shopping basket |

Completion, task opening, and category management remain distinct actions. Category artwork is decorative when a visible name is present; icon-only representations expose the category name. Every interactive target remains at least 48 dp on Android. The same names and behaviours are available in English and French.
