# UI Audit and Revision Plan

_2026-12-01. Scope: every screen at 360×740, 390×844, 844×390, 768×1024, 1024×768, 1366×768 and 1920×1080._

Screens covered: title, menu, settings, all heroes, CPU select (1v1, Tag Team, Tournament), Manual vs CPU,
PvP lobby, Story map, Story level, tournament bracket, fight HUD (1v1, Tag Team, Gacha), card draft and match
report.

## 1. Systemic findings

| # | Finding | Where | Severity |
|---|---|---|---|
| S1 | Every menu screen is drawn inside the 16:9 or 9:16 game stage, so tablets, landscape phones and wide desktops show thick black bars and the UI uses only ~70% of the screen. | All DOM screens at 844×390, 768×1024, 1024×768 | High |
| S2 | Screen headers are inconsistent: `‹ Menu` vs `Menu`, title colours differ (yellow vs paper), Tournament has no header or back action, button heights vary from 34 to 44 px. | All screens | High |
| S3 | Programmatically focused headings show a heavy yellow focus box ("Settings", "Choose your first card"), which overlaps the subtitle in the draft. | Settings, draft | High |
| S4 | Internal seeds are still visible in the fight HUD ("Seed 7525") and bracket header, against the match-report rule. | Fight HUD, bracket | Medium |
| S5 | Three different selected-state treatments (yellow fill, green fill, yellow outline) and three tab styles (select mode tabs, PvP views, settings selects). | Select, PvP, settings | Medium |
| S6 | Text-only utility buttons ("All heroes", "Manual vs CPU", "Settings") have no icons and compete visually with the primary modes. | Menu | Medium |
| S7 | The sound credit line repeats on the select screen and title footer, adding clutter to the busiest screen. | Select | Low |
| S8 | Copy is out of date: the title tagline says "30 real jobs"; the roster has 50. | Title | Low |

## 2. Screen findings

**Menu.** On phones and tablet portrait the rotating featured hero fills ~65% of the height and the three
modes are squeezed into the bottom quarter with no descriptions. The primary choice (which mode to play) has
the least visual weight. The tool row uses three unequal text buttons.

**Settings.** Floats in the middle of the poster with large empty areas. Every option is a native `<select>`
even for two-state toggles, which costs two taps and hides the current choice. No grouping, no about/credits.

**Character select (CPU, Manual, Story level, PvP pick, hero library).** The three-part layout exists but:
the footer wraps into two rows of large buttons on phones; "Gacha off" reads as an action rather than a state;
the credits line steals a row; at 360 px only ~2 roster rows are visible; at 844×390 the roster shows 1½ rows
while the spotlight leaves empty space below; long job names break mid-word ("Programme r"). The hero library
filter is labelled "Roster" while the select screen says "Role". The Story level puts the match briefing inside
the roster panel.

**PvP.** Clear but loose: large empty area below the sheet on tall screens, the rating card hides the record
on phones, and Play/Match history are styled differently from every other tab group.

**Story map.** Six district buttons take half the phone screen and wrap mid-word ("Constructio n Site"),
pushing levels below the fold.

**Tournament bracket.** No header bar or back button; seed shown; Final column clipped at 360 px; on phones the
board is mostly empty space; five equal-weight buttons ("Quit" first) with an uneven wrap.

**Fight HUD.** In portrait the arena sits in the middle with dead bands above and below. Tag Team portrait
banners overlap each other's skill row. The control bar offers "Rematch" during a live fight next to "Menu".
Landscape: the timer overlaps the top of the arena art.

**Card draft.** Focus box on the heading; card descriptions render at ~7 px in landscape phones; the panel is
a thin band in the middle of a tall screen.

**Match report.** Solid. The fight control bar remains visible underneath, duplicating Rematch.

## 3. Revision plan

1. **Full-viewport menus (S1).** Menu screens escape the stage aspect box and use the whole viewport; the
   canvas keeps its aspect ratio for combat only.
2. **One screen frame (S2, S5).** Shared header (icon back button, title, right-side slot), shared tab/segmented
   control, shared button scale (40 px default, 34 px compact, one primary per screen).
3. **Focus and seed hygiene (S3, S4).** No focus ring for programmatic focus on headings; seeds removed from the
   HUD and bracket (still used internally for replays and share links).
4. **Menu.** Modes become the hero of the screen: large mode cards with art, description and progress; featured
   fighter reduced to a backdrop accent; icon tool buttons.
5. **Settings.** Segmented toggles, grouped into Audio & Video / Gameplay, plus an About row holding the credits.
6. **Character select family.** One-row footer (`Random · Swap · Gacha switch · Arena · Fight!`), credits removed,
   tighter tiles so phones show 3+ rows, no mid-word breaks, consistent "Role" filter, briefing moved beside
   the lineup in Story levels.
7. **Story map.** Districts become a compact scrollable chip strip; levels visible without scrolling.
8. **Bracket.** Shared header with Quit as the back action, seed removed, board scrolls horizontally with fixed
   column widths, actions reduced to Watch match (primary), Skip match, and a Skip menu.
9. **Fight HUD.** Portrait arena anchored under the HUD; Tag Team portrait banners stop overlapping; Rematch moved
   into More during a live fight; report hides the control bar.
10. **Draft.** Heading fix, readable descriptions in landscape.
11. **Icons.** A small ink-and-paper SVG icon set (back, settings, heroes, manual, sound, effects, cutscene,
    layout, details, pause, speed, more) matching the badge UI, with ChatGPT prompts in `art/PROMPTS_UI.md`
    for painted replacements.

## 4. Implementation status

| Plan item | Status | Where |
|---|---|---|
| 1. Full-viewport menus | Done. Menu screens are fixed to the viewport and are their own size container. | `system.css` §1 |
| 2. One screen frame | Done. Shared `backButton()`, header, `.seg-control`, 40/34 px buttons. | `system.css` §3–4, `menu.ts`, `screens.ts`, `bracket.ts` |
| 3. Focus and seed hygiene | Done. Heading focus ring removed; HUD and bracket seeds hidden. | `system.css` §2, `hud.ts`, `bracket.ts` |
| 4. Menu | Done. Profile chip and settings icon on top, larger mode cards with progress chips, icon tool buttons. | `menu.ts`, `system.css` §6 |
| 5. Settings | Done. Segmented options in two groups, credits in an About row. | `menu.ts`, `main.ts`, `system.css` §7 |
| 6. Character select family | Done. Role chips, one-row footer with icon tools and a Gacha switch, no mid-word breaks, credits removed, briefing above the roster in Story levels, side-by-side picker on portrait tablets. | `screens.ts`, `menu.ts`, `system.css` §8 |
| 7. Story map | Done. Scrolling district strip. | `system.css` §10 |
| 8. Bracket | Done. Shared header with Quit, next-match summary, grouped skips, horizontal scroll. | `bracket.ts`, `system.css` §11 |
| 9. Fight HUD | Done. Portrait arena anchored under the HUD with controls below it; landscape arena clears the clock; Tag Team portrait cards no longer overlap; Rematch moved into More; control bar hidden behind the report. | `scene.ts`, `index.html`, `system.css` §12 |
| 10. Draft | Done. No heading ring; minimum text sizes in landscape. | `system.css` §13 |
| 11. Icons | 16 painted utility icons shipped with manifest mapping and SVG fallbacks. | `icons.ts`, `system.css`, `tools/art/process.ts` |

Not changed: the stage itself still letterboxes the combat canvas (by design, to keep the arena aspect), and
the FIRST BLOOD / PARRY callouts can still overlap in busy moments.
