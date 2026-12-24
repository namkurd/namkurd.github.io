# Rumble Hub design principles

The themes behind the decisions we keep making. Check them when starting something, adding an element, or choosing between options. When you answer or open a PR, name the principle that decided it.

## The principles

1. **Phone first.** The target is a portrait phone (about 414×830). Key information fits on one screen without scrolling: all six matchup cards collapsed, every starter in an open card. If something doesn't fit, shrink or cut it before letting it scroll.

2. **One look everywhere.** Home, My Team and Rumble Central share components (the matchup tile, the win bar). If it appears twice, it is built once and looks the same. Don't invent a one-off variant.

3. **The biggest thing is the most important thing.** Actual score is the big number. Projections, records and stats are smaller and dimmer. Within a line, rank the pieces (the implied score beats the spread) and let the lowest priority give way first. Never truncate the top one.

4. **Show the truth about the moment.** Before games it is 0.00, not the projection. Actual and projected stay separate and labelled. A finished game shows its result. Nothing implies a state that isn't real.

5. **Colour means one thing.** Green, yellow, red = good, middling, bad, everywhere. Each manager keeps their colour. Rumbles are gold, head-to-head is blue, the line of scrimmage is blue. Add a colour only when it carries meaning.

6. **Mirror and align.** The two sides of a matchup are mirror images: left side left-aligned, right side right-aligned, scores centred on the sprites, tags beside the names they belong to. Check both sides, every time.

7. **Less chrome.** Plain text beats chips. Cut duplicate labels, icons and headers (no weather icons when the sprite shows the weather; no "first down" markers on top of the line of scrimmage). If an element isn't pulling its weight, remove it.

8. **One field metaphor.** The win bar is a football field: strip, yard numbers, line of scrimmage, a runner. Keep it consistent and unadorned: no goal posts, small pylons, the coin for a toss-up. New elements should fit the metaphor or stay out.

9. **Sprites tell the story.** What a pixel player does matches what the data says: celebrate and score for big days, a short play for small ones, down at zero. Order of events: the player acts first, then the win bar moves, then the runner follows. Animation is information, not decoration.

10. **Toggles add, they don't change.** Rum Bowl off is the baseline and stays as approved. Rum Bowl on adds sprites and may rearrange rows for them, but nothing in the off layout changes without being asked.

11. **Readable first.** Check font size, weight, contrast and spacing on the phone before anything is done. Numbers use tabular figures. Text that must stay legible shrinks to fit rather than clipping.

12. **Verify, ship small.** Render at phone size and look before calling something done. Small PRs, merged when checks pass, with the one thing not verified said plainly.

## How we use these

- **Starting something new:** read the list, say which principles apply, then build.
- **Two options:** pick the one that satisfies more principles; if still tied, ask Ben one short question.
- **Adding an element:** ask whether it earns its place (7), reuses what exists (2), and fits on one phone screen (1).
- **Changing approved work:** only when Ben asks (10). Otherwise leave it as it is.
- **When these conflict or a principle is wrong:** say so and propose the change to this file. Don't work around it quietly.
