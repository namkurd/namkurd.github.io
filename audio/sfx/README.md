# Soundboard calls

The "fastest two minutes" reel can lay a short call over a play. It looks for the files listed in `manifest.json`; a cue with an empty list plays nothing.

Put your own clips in this folder and list their file names under the cue. Several files under one cue are picked at random. One call plays per play, with a 2.5 s cooldown, and the theme music dips under it.

| cue | plays on |
| --- | --- |
| `fumble` | fumbles and forced fumbles |
| `pick` / `pickSix` | interceptions / interception TDs |
| `sack`, `safety` | sacks, safeties |
| `fg` / `fgLong` | field goals / 50+ yard field goals (a kick only ever gets a kicking call; calls start 2 s into the play) |
| `fgMiss` | missed field goals |
| `raiders` | a big play or TD by a Las Vegas player or in a Las Vegas game |
| `tdLong` | touchdowns of 40+ yards ("he could go all the way") |
| `tdRunMid` | rushing touchdowns of 5-20 yards ("rumble, stumble") |
| `tdRun` | other rushing touchdowns |
| `runEffort` | runs of 10+ yards that don't score |
| `td` / `whoop` | any other touchdown |
| `bigGain` | plays of 30+ yards (never "he could go all the way": that call is for touchdowns only) |
| `goodGuy` | plays the "great guy" clip, but ONLY for players listed in `goodguy.json` (`{"players":["<sleeper id or full name>"]}`), kept by hand (the league owner's list) |
| `defense` | sacks, safeties, interceptions (after their own cue) |
| `firstDown` | non-scoring runs/catches of 12-29 yards |
| `any` | fallback for any other play |

Example: `"tdLong": ["allthewayy.mp3"]`.
