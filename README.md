# Rumble Hub (the DTF Club hub)

Rumble Hub is the home-screen app for the DTF Club fantasy football league, served at https://namkurd.github.io/.

It ties together the league's tools. Each tool lives in its own repo and is served on the same origin at `/<Repo>/`:

- Rumble Central
- Lifetime
- Trade Network
- FAB & Sit/Start
- Record Book
- Head-to-Head
- Auction Archive
- Rulebook

The plan and the contracts (`tools.json`, `summary.json`, `shell/nav.js`) are in **[docs/PLAN.md](docs/PLAN.md)**.

Icons: `shell/icons/` holds the split-flap "R" from the Rumble Central tool. Regenerate them with `tools/icons/` (see the header of `mklogo.py`).

## Home data

The Home screen reads three small files at the root. Nothing in the tool repos has to change for them.

| File | Built by | What it holds |
|---|---|---|
| `league.json` | `tools/build_feed.py` (hourly, `.github/workflows/feed.yml`) | Season, week and key dates (trade deadline, playoffs, championship) taken from the Sleeper league settings. `league_id` here is the one place to change at season rollover. |
| `feed.json` | `tools/build_feed.py` | Top 3 matchups, trades, waiver claims and free-agent pickups of the season, each linking into its tool. Reads the tools' public data (`rumbles_history.json`, `SleeperTradeNodes/data.json`, `FAB-Management/data.json`). |
| `slack.json` | `tools/build_slack.py` (every 8 hours, `.github/workflows/slack.yml`) | The three busiest conversations in the league Slack this week: a short neutral title, channel, message count and a link into Slack. |
| `podcast.json` | `tools/build_podcast.py` (with the Slack job, `.github/workflows/slack.yml`) | The latest YouTube link posted in the Slack **#podcast** channel (name in `tools/podcast_config.json`), shown as an embedded player on Home. Title from YouTube's oEmbed. Needs the same `SLACK_BOT_TOKEN`; the bot joins the channel itself. |
| `shotguns.json` | `tools/build_shotguns.py` (with the feed job) | This season's Shotguns by manager and player (a score of 0 or less from a non-defense starter who took the field and was not ruled out in the game: a starting QB whose backup's points the league credited, or any starter Sleeper marked Out/IR/PUP before the 2nd half of his game, from Rumble Central's QB-injury adjustments, its in-game injury log `live_injury_captures.json` and the hand-kept `injury_overrides.json`), read from the Record Book's weekly cache, so it moves on the Record Book's schedule (after each finished week). `data/shotguns_done.json` lists punishments served (`season-week-player id-roster id`); each Shotgun carries `done`, which Home does not show yet. |
| `champions/cards.json` | `tools/build_champion_cards.py --src /home/user` (run by hand) | Each champion's and sacko's finals-week Rumble card (team, logo, regular-season record, starters) shown in the expanded Champions & Sackos rows. Re-run after each season's playoffs or when a new row is added to `champions/data.json`. |

How the picks are made: **matchups** use Rumble Central's own best-matchups ranking (closeness, lead changes, late comebacks, one big swing, and a 1.25x boost for head-to-heads). That ranking lives in the page and rests on its win-probability model, so `tools/build_matchups.py` opens the real page in a headless browser, reads each finished week's scores (the page publishes them as `data-it`, `data-flips` and so on on every Best card) into `data/matchups.json`, and `build_feed.py` takes the season's top 3. Finished weeks never change, so only new weeks are scraped. **Trades** ranked by total value moved, with the winner taken from the Trade Network's own **Net** column (lineup gain for one side minus the other's; no lineup data yet shows Even); **waivers / free agents** by points above replacement (PAR) while started.

### Turning on the Slack topics

The seeded `slack.json` is a one-time snapshot. For it to update by itself:

1. Create a Slack app (api.slack.com/apps) in the DTF Club workspace with the bot scopes `channels:read` and `channels:history` (add `channels:join` only if you want it to join public channels by itself, and set `autoJoin` in `tools/slack_config.json`). Install it and copy the **Bot User OAuth Token**.
2. Add it to this repo as the Actions secret `SLACK_BOT_TOKEN` (Settings, Secrets and variables, Actions). Invite the bot to the channels it should read, or enable `autoJoin`.
3. Summaries need no setup: the job asks GitHub Models (with its own token) for a one-sentence summary of each conversation. Optionally add `ANTHROPIC_API_KEY` as a secret and a Claude model writes them instead. Either way the conversation text is sent to that service to write the sentence.

Each topic is a one-sentence summary of the conversation. The job writes it with Claude if `ANTHROPIC_API_KEY` is set (model `claude-haiku-5-5`, override with `SLACK_TOPIC_MODEL`), otherwise with GitHub Models (`openai/gpt-4.1-mini`, override with `GITHUB_MODELS_MODEL`; needs the workflow's `models: read` permission). If neither works, a conversation keeps whatever summary it already has, and a new one falls back to its first message.

Only **public** channels are read. This repo and site are public, so what ends up in `slack.json` is public: a short title, the channel name, counts and a link (the link needs a Slack login). Edit `tools/slack_config.json` to exclude channels. Delete `slack.json`'s topics (or the file) to hide the Slack tab.

### Who are you?

`managers.json` lists the people in this season's league (name as every tool spells it, roster, Sleeper user); `tools/build_feed.py` refreshes it with the feed. The picker (Home chip, or League menu > "You") stores your choice on your phone as `dtf.me` = `{"id": "ben", "name": "Ben"}`. Every tool on this site can read it: `DTF.me()` (id), `DTF.meName()`, `DTF.setMe(...)`, and a `dtf:me` event when it changes. Rumble Central uses it for its own Me tab and writes it back when you pick there, so you are asked once. On Home it marks the feed rows about you and shows your standing. Add `aliases` in `managers.json` for nicknames or former members.

### Other leagues

DTF Club is the default league. **League menu > League: ...** (or the league button beside the recap pill on Home) adds a Sleeper league by its league ID and switches between saved leagues. They are stored on the phone as `dtf.leagues` (`[{id, name, season, avatar}]`) and `dtf.league` (the active id; empty = DTF Club); `DTF.league()`, `DTF.leagues()`, `DTF.setLeague(id)`, `DTF.addLeague(id)`, `DTF.removeLeague(id)` and a `dtf:league` event expose them. Tools load their league when they open, so switching reloads the page. Only tools marked `"leagues": true` in `tools.json` (Rumble Central) appear for another league; the rest are DTF Club's own history. Rumble Central builds a saved league's standings from Sleeper, uses that league's own scoring, and has none of the DTF Club house rules (no QB-injury replacement anywhere).

## Matchup recap (`/recap/matchup/`)

One head-to-head, play by play: every scoring play of both starting lineups in the order it happened, with the running score, the game and game clock, and a margin chart (tap it to jump). **Big plays** (4+ points, touchdowns, turnovers) or **Every scoring play** (2+). Smaller plays are not shown but still count toward the score, so the score is always right, and it lands on Sleeper's official final (stat corrections and commissioner overrides included).

The page builds everything in the viewer's browser from files that already exist, so there is no job and nothing to run: Rumble Central's `wp_timeline/week_N.json` (the plays), `wp_clips/week_N.json` (the clips) and `epa_weekly.json` (player names), plus Sleeper's matchups, users and rosters. Weeks appear once Rumble Central's timeline has them (the day after the week's last game).

Video: a play plays its clip when one will play inside the page. STACKED film never embeds, so it is only a "Film of this play on YouTube" link. Clips that refuse to embed are skipped, and a clip that has not started after 4 seconds shows as the play's card, so the recap never stalls. Two YouTube players take turns, so the next clip loads while this one plays. What refuses to embed is remembered in `localStorage["rumbles.embed"]`, shared with `/recap` and Rumble Central. Nothing is downloaded or re-hosted.

Sound: with sound on (the speaker button), a clip plays its own sound and the music drops to 30% under it. A browser that won't start a clip with sound (Safari without a tap) plays it muted. On iPhone the music can't be turned down, only on and off.

Pixel replay: a big play with no clip (a touchdown, turnover, sack or 6+ points) is re-enacted 16-bit style in the video frame by `recap/matchup/retro.js`: a tilted, mowed field with both full lineups in the teams' colours (the defense in road whites), the ball in the air, a scoreboard strip with the game and clock. It is drawn on a 384×216 canvas from the play's label (kind and yards), labelled "Pixel replay · not real footage". Formation, routes and defenders are made up. Helmets are the league owner's helmet art for all 32 teams (`recap/matchup/helmets.png`: 46×31 for the banners, 19×13 for a player's head with the dark behind the mask cleared so his face shows; a hand-drawn helmet stands in until it loads). Players have a one-pixel ink outline, never round the helmet; the look takes its cue from JORDANTAS's football sprite sheets, credited small in the bottom-right corner. The ball stays in the carrier's hands (still, not spinning; up over his head on a leaping catch; down with him in a tackle), and pursuers take cut-off angles with a burst, limited turning and a breakdown as they close, facing the ball the whole way. The top bar is the broadcast bug, centred: the NFL score, then the clock, then down and distance (third and fourth down in red). On the field the chain crew stands on the far sideline (the down box at the line of scrimmage, the stakes and chain to the line to gain). An official on the goal line throws both arms up for a touchdown, and under the upright when a kick is good. Pylons mark all four corners of each end zone. The view is 528×297 and held steady across the field: sideline to sideline is always in view whatever the hash, with a strip of the far stands up top, and the camera only follows the ball along the field. The offense goes the way it really would: teams change ends every quarter, so the picture turns round (the camera on the other sideline) when the offense drives right to left. The data has no coin toss, so the home team is taken to go right in the 1st and 3rd quarters. Both end zones carry the home team's colours and name, as in the NFL. The caption tells the play only as it happens: the passer once he throws ("MAHOMES PASS..."), the receiver once he catches it ("MAHOMES TO KELCE"), the defender once he picks it off, the runner once he takes the handoff, the kicker once it is kicked. The full line and the points come only when the play is over. When a pixel replay ends, its card is drawn in the game itself, Tecmo style: the player's pixelated photo with his own sprite in its corner, the manager, the play, a flashing TD badge, who it was with, the points and his game total. Under a pixel replay the win probability stands alone. Video plays keep the card under the video, with the name, headshot and points hidden until the play is done. Every turnover is in your game's reel whatever it scored: picks thrown or made, fumbles lost or recovered, blocked kicks, safeties (one play shown once, the side with video first). Clips run 2.5 s longer so the play finishes on screen. The other side's plays get a red frame only. The snap is real: the ball lies under the center's hand (the middle lineman wherever the hash puts him) and goes straight into the QB's hands, under center or in shotgun. WR runs are jet sweeps, end-arounds or tosses. Every play is 11 on 11, field goals have a long snapper, holder and wings, catches behind the line are screens, and a speed cap keeps anyone from sliding across the field. Players speed up from a standstill, slow into cuts and burst out of them; legs turn over with the ground covered, and runners lean into acceleration. The ball carrier keeps the ball in the arm away from the nearest tackler, switching as he crosses, and covers it with both hands in traffic. Short throws are line drives and deep balls hang, with the arc set by real hang time. The QB takes a three-, five- or seven-step drop by the throw's depth and fakes the handoff on play action. Receivers catch in stride, reach over the shoulder on deep balls and stretch out on leaping catches. Cover men backpedal and mirror, then plant and drive on the throw. Plays are snapped from the real hash where FTN charted it (`hash` in `data/realplays/`: left, middle or right, at the NFL's 70 ft 9 in from each sideline), otherwise from a hash at random and now and then the middle. Field goals too. FTN's pistol, shotgun or under-centre and pre-snap motion set the formation when charted. Otherwise each offence leans on its own playbook (`TEAMBOOK` in `retro.js`: the Shanahan and McVay trees' bunches, stacks and fullback sets, Baltimore's pistol, the spread empty sets of Kansas City, Buffalo and Cincinnati, and each team's motion rate). A QB sneak by the Eagles is the Tush Push. Gear follows NFL 2K5's equipment slots (from the community save editor NFL2K5Tool): separate left and right gloves, wristbands and elbow pads, the QB's play-card wristband, neck rolls, turtlenecks and spats, beside visors, sleeves, towels and eye black. Long hair is a short flow over the back of the neck. Bodies are slim and tapered with low, modern shoulder pads. Weight goes into the body, not a stretch of the whole figure: bulk thickens the torso and pads, and linemen (or anyone 290+) carry a slight belly that pushes out the front, Retro Bowl style. Skill players stay sleek unless their real build is big, like a tight end. The helmet is centred over the shoulders, with only the facemask reaching forward. The real players fill the parts: the scorer, his quarterback or receiver, and the tacklers from `data/realplays/`. Each one has the same skin tone in every replay (`data/skin.json`, built by `tools/build_skin.py` from those plays too). Gear known for a player comes from `data/looks.json`: glove and cleat colours, a clear or tinted visor, a headband, an arm sleeve on one arm or both, and hair (long hair, or short multi-cord dreads). It is kept by hand, and an entry goes in only when a source backs it up (for example Kelce's yellow gloves and cleats, Barkley's black left sleeve, the clear visors of Jefferson, Chase, Hill and Allen). Anything not in it is made up per player but stays the same from replay to replay.

Links: `?week=14&m=<matchup id>&mode=all`. With no `m`, it opens the matchup of "You" (`dtf.me`). The weekly recap's start card links here. DTF Club only for now, because the timeline and clips are built for this league's lineups.

In the weekly recap (`/recap`) this page plays as one segment. It starts with the selected manager's own game, both sides: every play worth more than 3 points; field goals only from 50+ yards, made or missed; and any play that swung the win chance by 8 points or more, whatever it scored (a costly pick or fumble included). A pass and its catch on the same side count as one play. Fewer than 20 plays and the next biggest fill it to 20. They run in order, each paced to fit about 3 minutes (5 to 10 seconds a play, so a busy game runs a little longer). A play with a clip plays the clip, with its pixel replay looping in the bottom-right corner, picture-in-picture. The opponent's plays get a pulsing red frame and an "Opponent · name" tag. The game line above the video is hidden there, since the replay's top bar already shows the NFL game. Then comes that game's card, then the week's top 10 plays from the other games that have video. After it come the scores around the league, then the league chat, the podcast (its card runs 5 seconds shorter) and the rest.

## Champions & Sackos (`/champions/`)

`champions/data.json` has one entry per season (champion + team name, sacko). Add the new season at the top each year. Photos go in `champions/photos/` and are listed under `champion.photos` / `sacko.photos` as `{"src": "/champions/photos/2025-champion.jpg", "caption": "..."}`; the first one is the big photo, and a year with photos expands to show them all. The Home screen shows a wide tile with the latest champion and sacko. Sacko years before 2013 are not recorded.

## IR eligibility on Home

The hourly feed job checks out `namkurd/FAB-Management`, runs its `ir_check.py --json` (Sleeper API only) and `tools/build_feed.py` stores the result as `ir` in `feed.json`. Home shows a one-line status (✅ nobody on IR illegally; ⛔ red = a player is in the IR slot who isn't eligible; 🟡 yellow = a hurt player added this week who isn't IR-eligible until next week, only a heads-up while he's on the bench); tap it to expand the names. Outside the regular season the check can't run and the last status is kept.

## Weekly backup

`.github/workflows/backup.yml` runs every **Wednesday** (after the Tuesday refreshes) and on demand (**Actions > Weekly data backup > Run workflow**). It checks out every tool's repository, zips the data files listed in `tools/backup_manifest.json` (records, standings and lineups by season, trades, FAB, auction picks, rules, lifetime, Head-to-Head, this hub's feeds and Champions photos; about 2 MB zipped; no code, win-probability timelines or highlight clips, which can be rebuilt) with `tools/build_backup.py`, e-mails the zip, and keeps it as the run's `backup` artifact for 30 days (so it is there even before e-mail is set up).

To get the e-mail, add these in **Settings > Secrets and variables > Actions > New repository secret**:

| Secret | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` (or your provider's SMTP server) |
| `SMTP_USER` | the address it sends from, e.g. your Gmail |
| `SMTP_PASSWORD` | for Gmail a 16-character **app password** (Google Account > Security > 2-Step Verification > App passwords), not your login password |
| `BACKUP_EMAIL_TO` | where the backup goes (your address; a secret so it is not in this public repo) |
| `SMTP_PORT`, `SMTP_FROM` | optional: 465 (SSL) is the default, 587 uses STARTTLS |

Then run the workflow once by hand to test. A zip over 20 MB is not attached; the e-mail points to the run's artifact instead. To change what is backed up, edit the globs in `tools/backup_manifest.json`.

## Credits

The Rulebook logo is the "whistle" icon from [Material Design Icons](https://pictogrammers.com/library/mdi/) (Pictogrammers, Apache License 2.0), recolored.
