# Soundboard calls

The "fastest two minutes" reel can lay a short call over a play. It looks for the files listed in `manifest.json`; a cue with an empty list plays nothing.

Put your own clips in this folder and list their file names under the cue. Several files under one cue are picked at random. One call plays per play, with a 2.5 s cooldown, and the theme music dips under it.

| cue | plays on |
| --- | --- |
| `fumble` | fumbles and forced fumbles |
| `pick` / `pickSix` | interceptions / interception TDs |
| `sack`, `safety` | sacks, safeties |
| `fg` / `fgLong` | field goals / 50+ yard field goals |
| `raiders` | a big play or TD by a Las Vegas player or in a Las Vegas game |
| `tdLong` | touchdowns of 40+ yards ("he could go all the way") |
| `tdRun` | rushing touchdowns |
| `td` / `whoop` | any other touchdown |
| `bigGain` | plays of 30+ yards |
| `goodGuy` | plays the "great guy" clip, but ONLY for players listed in `goodguy.json` (`{"players":["<sleeper id or full name>"]}`), which you maintain by hand |
| `defense` | sacks, safeties, interceptions (after their own cue) |
| `firstDown` | non-scoring runs/catches of 12-29 yards |
| `any` | fallback for any other play |

Example: `"tdLong": ["allthewayy.mp3"]`.
