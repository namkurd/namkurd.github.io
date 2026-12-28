# Rumble Hub design principles

What we keep deciding, written down once. Use it at the start of anything new, when adding an element, and when two options look equal. In your reply or PR, name the principle that settled it. If a principle is wrong or missing, say so and change this file; don't work around it.

Built from Ben's feedback across the whole project: the matchup tile and win bar, Rum Bowl, the player card, replays, the weekly recap, the leaderboard, league moves, and the desktop and other-league views.

---

## A. Space and structure

**1. Phone first, everything on the first screen.**
The target is a portrait phone (about 414×830). The important things fit without scrolling: all six matchup cards collapsed, every starter in an open card, the whole replay inside landscape. Shrink, merge or cut before letting something scroll.
*Seen in:* six collapsed cards on one screen; "I want to see the whole starting lineup"; the replay player "much larger", contained in landscape.

**2. Spend space where it earns something.**
Drop what has stopped being useful: once a player has played, his team and projection go and the stat line says it all. Bench players show their position in place of "BN" and lose the extra line. Labels get shorter ("Out", not "Out wks"). Merge repeated bars into one line with one label.
*Seen in:* removing the team and projection after a game; BN → position; merging the gold bars; "this just takes up another line".

**3. Desktop is not a stretched phone.**
Phone is the design target, but a wide screen gets the room: one matchup per line, bigger player cards, a larger replay. Don't leave it narrow without a reason.
*Seen in:* "everything on desktop seems pretty narrow… plenty of room to expand"; larger player cards on desktop.

**4. One build, one look.**
If something shows up in two places it is one component: the matchup tile (Home, My Team, Rumble Central), the win bar, the player card (opened from anywhere), the rumble replay. Standardise instead of adding variants, and fill in what's missing everywhere at once (bio info, college, jersey season number).
*Seen in:* "standardize the player card"; "so it's standardized with the home page tile"; shared `wpbar`/`home-matchup`.

**4b. Everything links to everything it names.**
A name, sprite, score or tile should take you to where more of it lives: a player opens the player card from any page, a matchup opens its card or recap, a recap play opens its replay, a number that has a breakdown opens it. When adding an element, ask what it names and whether tapping it goes somewhere; when two pages show the same thing, each should lead to the other. Links must not fight an existing tap (a header that toggles a card stays a toggle).

**4c. A player's weekly points and a game's score open the game summary.**
Wherever a player's points for a week or an NFL game's final score appears (matchup rows, My Team, Rumble Central, the player card's game log), tapping it opens the same game summary: the scoring plays newest first, then every fantasy scorer by position, both teams mirrored. It is one component (`shell/game-summary.js`); a page only marks the element with `data-gs="TEAM" data-gw="WEEK"` (core.js loads it on first tap). Don't build a second version.
*Seen in:* "make it consistent across screens and tools"; the Dec 2026 game summary.

## B. Information

**5. The big thing is the important thing.**
Rank every piece of information and size it by rank. The actual score is the big number; projection, records and stats are smaller and quieter. Within a line, the priority piece is always shown and the lowest-priority piece gives way first (implied score over spread). Never clip the top item to fit the bottom one.
*Seen in:* "the priority is on the implied score"; "no actual score yet, so why large points? Just the projected is enough".

**6. Tell the truth about the moment.**
Before games the actual score is 0.00, not the projection. Actual and projected are separate and labelled. A finished week shows final results. Nothing implies a state that isn't real. Fantasy points are always two decimals unless Ben asked for whole numbers.
*Seen in:* zeros before games; "show all FPTS to 2 decimal places"; "clinched" wording dropped where it could mislead (defenses).

**7. Less chrome: plain beats decorated.**
Plain text over chips; no captions that add nothing; no duplicate icons; no footnotes; no summary tiles that feel "corny and redundant"; no bold "W" that feels out of place. Before adding an element ask what it tells the user that isn't already on screen. If the answer is nothing, don't add it.
*Seen in:* "what is this mess with all the chips"; "most of the captions are bad, remove them"; remove the footnotes, form column, rank column; no weather icons when the sprite shows them.

**8. Priority order for the matchup.**
Names and who's who first (YOU/OPP right beside the name), then the actual score big, then projection beside the "vs", then records and stats, then the win bar. Rumbles are gold, head-to-head is blue.

## C. Visual language

**9. Colour carries meaning, and only one meaning each.**
Green / yellow / red mean good / middling / bad everywhere. Each manager keeps their colour. Recency of news is orange. The line of scrimmage is blue and glows. Winners glow. Don't add a colour that doesn't mean anything.
*Seen in:* "make the news recency orange, consistent with Rumble Hub styling"; "highlight what's been changed"; coloured chips for Rumbles vs H2H.

**10. Mirror, align, centre.**
The two sides of a matchup are mirror images: left side left-aligned, right side right-aligned, scores and slots centred on the sprites, tags beside their names, columns keeping their alignment (WR, flex, QB, K all line up). Check both sides every time. Jank in text alignment is the first thing Ben sees.
Mirror is a general rule, not a matchup rule: anywhere two sides face each other (a matchup, a trade, a head-to-head, an opponent lineup, a replay scoreboard, a recap headline) the two sides are built the same, flipped, with the shared numbers meeting in the middle. In the collapsed matchup card the two big scores sit side by side at the centre and the stat lines sit at the outer edges.
Anything that sits between two elements (a sprite between a name and a score, a score between a sprite and a position badge) is centred between them by measuring the two gaps, not by hugging one side. Leftover room is trimmed from the empty column, not left as a lopsided gap, and the shared column keeps sprites and scores lined up down the page.
*Seen in:* "should be right aligned there"; "center and align the scores better relative to the sprites"; "keep them centred within the column"; "the scores sit together in the middle... applies the mirror principle".

**11. Readable before pretty.**
Check size, weight, contrast and spacing on a real phone render. Text that has to stay whole shrinks to fit rather than clipping or wrapping. Where Sleeper's text and formatting is the better model, copy its alignment, font and rhythm.
*Seen in:* "I like Sleeper's text and formatting… better replicate it"; the info line that must always show the implied score.

**12. One metaphor, unadorned: the football field.**
The win bar is a field: strip, yard numbers, a blue line of scrimmage, a runner. Pylons small and orange, no goal posts, a spinning coin for a toss-up. It is information first, so it stays subtle: the percentage sits at the edge, the player is in the foreground. A new element fits the metaphor or it stays out.
*Seen in:* "player should be foregrounded"; "remove the goal posts again because it's not standardized"; "just have the coin".

## D. Motion and sprites

**13. Sprites tell the truth, in football terms.**
What a pixel player does matches the data and real football. A big day is a celebration; a small one is a short gain; zero means he's down. Real play data drives the replay: real numbers on jerseys, approximate real skin tone and hair, the real home stadium, real down and distance, tackles that are tackles. The Retro Bowl look: simple, sleek, realistic proportions, a consistent facemask, boxy shoulders over pads.
*Seen in:* "show players get tackled, not just randomly fall"; "use the Retro Bowl sprites"; "dreads"; the 90° back knee; "at least a little grass beneath the kneeling player".

**13b. Sprite days use the player card's bars.**
Green / yellow / red for a player's score is one definition: the player card's per-position bars for this league (`DTFLog.bars`). Past-week sprites use them: zero is down, red shakes his head, yellow a short play, green a long play, well past green a touchdown. Don't invent a second scale.

**14. One thing moves at a time, in order of cause.**
The roster player acts first, then the win bar's line moves, then the runner follows. Don't pile up simultaneous effects. Animation is information, never decoration, and a replay plays at a pace you can follow (default speed 1.25x).
*Seen in:* "so it's not overwhelming, like multiple things happening at once"; "the runner waits, then acts".

**14b. Every animation has three moments: anticipation, execution, recovery.**
The wind-up, the thing itself, and the settle. A tackler breaks down before he lunges; a blocker sets before he drives; a safety signals before he rotates; after the whistle men get up. An animation that skips the first or last moment reads as a snap, not as a person.
*Seen in:* Ben's rule for all animations (Dec 2026).

**14c. Big moments leave a mark in three places: the subject, the light, and the ground.**
The subject changes (pose, burst, shake), the light flares on the turf for a beat, and the ground keeps a scar (torn turf, a scuff) for the rest of the play. A big hit with only one of the three feels weightless.
*Seen in:* Ben's rule for all animations (Dec 2026).

**15. Details are the product.**
Small stuff counts: the first-down marker glows only on a close one, the "switching sides" text is clear, mirrored helmet letters get fixed, one extra pixel of grass keeps the immersion. When Ben points at a pixel, he's pointing at a standard.

## E. Behaviour

**16. Keep the screen still.**
No jumping, bouncing, floating bars or scroll shifts when something changes. Changes are highlighted where they happen, not by moving the page (the scoring editor, switching matchups, opening a player card on top). Replays stay fixed inside their frame.
*Seen in:* "the screen moves after a scoring change… very disorienting"; "the screen still bounces around from play to play".

**17. Open where he'd go; remember what he chose.**
Sensible defaults, persisted choices: opens to Matchups when games are live, Players opens on Leaderboard with ALL, other leagues' matchups collapsed so they can all be seen, replay speed set once for everyone, a player card's history opens on a tab that has content. Defaults should be what the next person would pick.

**18. Sound is subtle and opt-in.**
Music only after a tap to unmute, quiet, looping; embedded video is muted by default so the music track is the only sound. Segment timing is short (recap cards roughly 10–15 seconds).

**19. Fits every league, not just ours.**
Anything DTF-specific (Slack, podcast, club references) is hidden for other leagues, which use their own Sleeper settings for playoffs and size. Other managers' lineups and news are viewable, not only mine.

## F. How we work

**20. Toggles add; they don't change the baseline.**
Rum Bowl off is the approved base layout. Rum Bowl on adds sprites and may rearrange rows to fit them, but nothing in the off layout changes unless Ben asks. When changing a shared piece, re-check the off and on versions side by side.
*Seen in:* "the Rumble off was actually pretty good… revert to how it looked".

**21. Verify, don't break, ship small.**
Render at phone size and look before saying done. Performance and clean-ups must not cost any functionality. Small PRs, merged when checks pass; say plainly what wasn't verified. If I notice something off beyond the request (a collision, a leftover), flag or fix it, and don't hide it.

**22. Use judgement; ask for hard calls.**
Ben often asks for a critical pass ("what's useful, what's not, what else should be here"). Make the call, explain it in one line and move on. Ask only when the choice is Ben's taste and I can't decide it from these principles.

---

## Quick checklist before shipping a UI change

1. Does it fit one phone screen, and does desktop use its room? (1, 3)
2. Is it the shared component, and did I update every place that uses it? (4)
3. Is the most important thing the biggest, and does the least important yield first? (5)
4. Is every number true for this moment and formatted (two decimals)? (6)
5. Did I remove anything redundant instead of adding more? (2, 7)
6. Colour used only for its meaning? Both sides mirrored and aligned? (9, 10)
7. Does it fit the field metaphor and stay subtle? (12)
8. Does motion happen one thing at a time and match the data? (13, 14)
9. Does anything move or jump on screen when state changes? (16)
10. Is the Rum Bowl-off layout untouched? (20)
11. Did I look at the render, on both sides, and report what I didn't check? (21)

## Things we have already rejected

Chips with several coloured labels per row. Goal posts on the win bar. A first-down marker beside the line of scrimmage. Large percentage text that overpowers the sprite. Weather icons beside a sprite that shows the weather. Captions and footnotes that restate the obvious. A bold "W" for winners. Corny summary tiles. Shrinking the spread and the implied score alike (the implied score wins). Past-week sprites that just kneel. A week picker out of order. A sprite with a yellow thing sticking out of the helmet.

## Not yet decided

- A second readability pass on the win bar and the home tile.
