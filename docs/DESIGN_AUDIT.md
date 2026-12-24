# Design audit against the principles

Run on 2026-12-24 by rendering every tool at phone (414×830) and desktop (1280×800) and reading the code. Principle numbers refer to `DESIGN_PRINCIPLES.md`.

**Not covered:** the sandbox has no saved team and can't reach Sleeper's stats host, so My Team, Mine and the live parts of Rumble Central were seen only as empty states or from code. Player-card behaviour, screen jumps (16) and live animation (14) need a look on a real phone. Items marked *verify* are my read of a screenshot, not a measurement.

## What is working

- No tool scrolls sideways on a phone. All 20 page views at both sizes fit the screen width.
- Home, My Team and Rumble Central share the matchup tile and win bar (4).
- The bottom nav is the same on every tool (4).
- Fantasy points in the Players leaderboard, the game log and the matchup rows are two decimals (6).

## Fix next (clear violations, small)

1. **Points shown to one decimal (6).** My Team lineup (`myteam/index.html:80` `f1`, used at `:236`), the Home news line (`index.html:802`), the Rumble Central live playoff line (`rumbles.html:8102`), the rank bar projection (`rumbles.html:12297`) and the "projected to win by" line (`rumbles.html:10690`). Switch to two decimals.
2. **Footnotes and explainer text (7).** The principle says no footnotes; there are still dozens of footnote-style lines, mostly in Rulebook (11), Managers (11), FAB (5 to 7 per tab), Players (5), plus "* 2026 is in progress…" and "FLEX = RB, WR, TE…" under FAB tables, "Clear misses only…" on Sit/Start, and the long Lifetime caption. Cut each one or fold it into a tooltip.
3. **Three stale copies of Rumble Central (4).** `Sleeper-Head-to-Head/rumbles.html` (15 KB), `SleeperTradeNodes/rumbles.html` (25 KB) and `sleepersheet/rumbles.html` (146 KB) are old versions of the 954 KB `SleeperLiveRumbles/rumbles.html`. If anything still links to them, redirect it to Rumble Central; if not, delete them.
4. **Rainbow filter chips in the Rulebook (7, 9).** Ten category chips each get their own colour, and the colour doesn't mean anything beyond the label. Make them one neutral style with a single selected colour, and keep colour for the rule type pill if it must stay.

## Fix soon (bigger, real impact)

5. **One shell for the sibling tools (4).** FAB, Recordbook, Rulebook, Sleeper-Head-to-Head, Trade Nodes and Sleeper Sheet don't load `shell/tokens.css`, and each defines its own accent: teal (`#0E9F8A`, `#3CCBB0`, `#4fd1c5`), blue (`#7aa2ff`) and orange (`#ff8a3d`). Fonts differ too (system-ui vs `--font-body`). Move them to the shared tokens, keep orange as the one interactive accent, and use the other colours only as data colours (9).
6. **Controls above the content on phone (1, 2).** Players, FAB and Sit/Start open with three or four rows of tabs, filters, a season slider and toggles before the first data row. Collapse them into one filter bar that opens on tap, and keep the table in the first screen.
7. **Long single-column pages on phone (1).** Shotguns (≈9,900 px tall), Recordbook (≈9,000), Rulebook (≈8,600) and Scoring (≈5,800). Reference pages can be long, but each should get sticky section jumps or collapsed sections so the key rows are reachable.
8. **Desktop leaves room unused (3).** Managers, Install, Mine, My Team and League empty states are narrow centred columns on a 1280 screen. Managers could be a grid of cards, with the list at full width and a side panel.
9. **Manager colours (9), *verify*.** Rumble Central gives each manager one colour (Jake pink, Joe teal, Aidan purple…). FAB and Shotguns use different dot colours and several managers share orange or blue. Use the one manager palette everywhere.

## Where else the mirror principle (10) applies

These are the places with two sides facing each other, built differently today or not mirrored:

- **My Team, Opponent tab.** Show my lineup and the opponent's side by side on desktop and in the same row order on phone, with the scores meeting in the middle, as in a Rumble Central card.
- **Trade Network and trade feed.** A trade has two sides; make each side a mirrored half with the value exchanged in the middle.
- **Head-to-head pages and Lifetime & H2H.** The H2H card between two managers: two avatars and colours, record and points meeting in the middle.
- **Replay scoreboard and lower third.** Home and away blocks flipped, with score and clock centred.
- **Recap headlines** ("Jake beats Haan by 13.8"). Winner/loser always in the same positions, with the margin centred.
- **Score feed and Live players rows** in Rumble Central: make player and manager sides line up with the card above.
- **League Moves.** A trade row can show both sides of the deal mirrored.

## Needs a real-phone check

- Layout jumps (16): the scoring editor, switching matchups, opening a player card on top, and the replay frame between plays.
- Player-card consistency (4): open it from Rumble Central, My Team, Players, and a trade; compare bio, tabs and close behaviour.
- The Rum Bowl past-week sprites with real team colours and real green/yellow bars.
- The live-score choreography (player acts, line moves, runner follows) during a live game.

## Status (updated after the first fix pass)

Done:
- **Item 1, decimals:** My Team, Home news line, recap top plays, replay points and Rumble Central now show two decimals. Spoken commentary lines still say one decimal.
- **Item 3, stale copies:** the three old Rumble Central pages now redirect to the live one.
- **Item 4, Rulebook chips:** neutral chips with a category dot.
- **Item 5, accent (part):** FAB and the Record Book use the Hub orange. Sleeper Sheet, Trade Nodes and Head-to-Head still carry their own styles and fonts, and none of the sibling tools load `shell/tokens.css`.
- **Item 8, desktop (part):** Managers is two columns on a wide screen. Install, Mine, My Team and League empty states are unchanged.

Not done, needs Ben's call or a bigger design pass:
- **Item 2, footnotes:** the notes I read are mostly data-coverage notes ("auction goes back to 2012") or legends ("dashed = provisional"). They carry information, so deleting them loses it. Decide which to cut, or move them behind an info tap.
- **Item 6, controls above content on phone**, and **item 7, long pages:** these are redesigns, not fixes.
- **Record Book** still has coloured filter chips like the Rulebook's old ones.

Correction to item 9: Rumble Central colours managers by matchup pair for the week, not one fixed colour per manager, so there is no single manager palette to match. FAB uses a fixed per-manager palette. If you want one fixed colour per manager across tools, that is a new decision.
