# Job Wars

> **New here? Start with [docs/HANDOFF.md](docs/HANDOFF.md)**: architecture, game logic, balance, design system, infrastructure, security, testing and what's left to build.

Browser auto-battler where real-world jobs fight as chibi RPG heroes. Design: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md).

Current state: **M4 + full art**: all 30 jobs playable with real art (sprites, cutscene portraits, icons), seven painted
arenas and a painted props sheet (summons, thrown objects, special-move props, items, effects). Auto-balanced to
43–56% overall win rates. Character select with role filter, attribute bars and Simple/Detailed skill text.

## Run

```bash
npm install
npm run dev        # http://localhost:5173  (?seed=123 replays a fight; ?mode=tag&blue=chef,nurse&red=miner,pilot)
npm test           # sim determinism/combat tests + art pipeline test
npm run art        # process art/raw → public/art (see Art pipeline)
npm run simstats   # every matchup N times: win-rate matrix, fight length, per-fighter stats
npm run tagstats   # random 2v2 fights: errors, time-outs, fight length, per-job win rate
npm run tune:tag   # auto-balance the 2v2 layer (writes src/data/tagBalance.ts); 1v1 is untouched
npm run gachastats -- 2000 [tag]   # Gacha balance: match length, time-outs, job and card win rates
npm run tune:gacha # auto-balance the Gacha-only job layer (writes src/data/gachaBalance.ts)
npm run art:cards  # regenerate art/PROMPTS_CARDS.md (one ChatGPT prompt for every card icon)
npm run sfx -- --src <unzipped pack>   # cut the recorded sound effects into public/sfx
npm run tune       # auto-balance ATK/HP multipliers toward 50% (writes src/data/balance.ts)
```

Keys: `F` fighters · `R` rematch · `T` replay seed · `Space` pause · `S` speed · `J` juice on/off · `M` sound · `C` cutscenes (full/short/off) · `L` layout (auto / 9:16 / 16:9) · `Enter` fight (on the select screen).
Link a specific fight with `?blue=chef&red=fisher&seed=1234&arena=theatre`.
Add `?layout=portrait` to the URL to force the vertical layout, e.g. for recording Reels/TikTok on desktop.

## Art pipeline (M3)

1. Generate images in ChatGPT with the prompts in [art/PROMPTS.md](art/PROMPTS.md) (rules: [docs/ART_STYLE.md](docs/ART_STYLE.md)).
2. Put each job's images (any file names, sprite sheets OK) in a folder named after the job inside `art/inbox/`
   (or anywhere, then `npm run art -- --inbox "/that/folder"`). Put the props sheet in `Props` and each
   arena painting in `Arena - <id>` or name it by ID inside `Arena` (see [arena prompts](art/PROMPTS_ARENAS.md)).
3. `npm run art` cleans them into `public/art/` (background removal, trim, resize, manifest).
4. `npm run dev`, open `/rig.html`, align each arm with its shoulder or select an arena and align its floor, then **Save**.
5. Reload the game. Characters with art use it; the rest keep the placeholders.

## Deploy (Vercel)

Static Vite build, no server. Import the repo in Vercel and it picks up `vercel.json`
(`npm run build` → `dist/`). Or from the CLI: `npx vercel --prod`.

### Cloudflare WebSocket PvP

The room service uses SQLite-backed Durable Objects and hibernating WebSockets. It keeps one
room per invite code and a queue per game mode. The room owns picks, match clocks, reconnect
seats, and confirmed results. Browsers keep running the seeded combat locally. The room wakes
for choices and checkpoints, and replays the match if reports disagree or a result needs verification.

1. Run `npm install`, then `npm run pvp:dev` in one terminal.
2. Run `VITE_PVP_ROOM_URL=http://127.0.0.1:8787 npm run dev` in another terminal. Open
   `http://127.0.0.1:5173` twice to create and join an invite lobby.
3. For production, sign in with `npx wrangler login` and run `npm run pvp:deploy`. Use the
   HTTPS Worker URL printed by Wrangler. Add any custom frontend origin to `WEB_ORIGINS`
   in `wrangler.jsonc` before deployment.
4. Set `VITE_PVP_ROOM_URL` to that HTTPS Worker URL in Vercel's Production environment
   and redeploy the frontend. Test a Classic and a Gacha invite across Wi-Fi and cellular.
5. When simulator or room rules change, run `npm run pvp:version` and commit the generated file
   with the changes. Deploy the Worker and frontend from the same commit. The browser and Worker
   check the rules fingerprint before joining a room.

If `VITE_PVP_ROOM_URL` is unset, Job Wars uses its existing PeerJS transport.

### Manual Duel

Choose **Manual vs CPU** from the home screen for offline play, or **Player vs Player → Manual
Duel** for unranked quick matching and invite lobbies. Choose **Classic** for standard combat
or **Gacha** for an opening card pick and further drafts every 15 seconds of combat. Touch the left half of the arena and drag to steer, or use WASD /
arrow keys. Tap Attack or Space for a normal swing and hold for 600 ms to start charging.
The charge indicator counts down the windup. The blow releases automatically when the opponent
is in reach after the windup, so close the gap before the charged hit expires.
Use the other action icons or Q (Skill) and E (Special). Attacks and
skills aim at the other fighter. Specials require full rage and a completed charge timer.

Choose **Player vs Player → Manual Battle Royale** to host a 3–5 player free-for-all with
Classic or Gacha rules. Every player steers their own fighter and attacks target the nearest
rival. Eliminated players spectate while the survivors continue fighting and drafting.

Online manual modes require the Cloudflare room service. The room orders inputs, streams
accepted changes to both clients, and verifies the result by replaying those inputs. A connection-adjusted
playback delay absorbs delivery jitter, and held movement expires if updates stop. Manual
fights send more messages than Classic or Gacha. Measure room traffic before sizing the free
tier for concurrent manual matches.


### TURN relay for the PeerJS transport

Job Wars uses PeerJS Cloud for signaling. WebRTC connects directly when the players’ networks
allow it and falls back to a TURN relay when they don’t.

1. Create a Cloudflare Realtime TURN key.
2. In Vercel, rate-limit `POST /api/turn` by client IP with a Firewall rule before setting credentials.
   A starting limit is five requests per minute per IP.
3. Add `TURN_KEY_ID` and `TURN_KEY_API_TOKEN` as server-side Vercel variables and redeploy.
   The function issues short-lived browser credentials. The game reuses them within the same tab.
4. Verify from separate networks, or force relay-only WebRTC in a test browser and join a fresh lobby.

Without these variables, the game uses direct WebRTC with STUN.

## Layout

- `src/sim/` deterministic fixed-tick combat (seeded RNG, no DOM)
- `src/ai/` swing-or-charge choice (skill AI plugs in here in M2)
- `src/data/roster.ts` stats + Simple/Detailed skill text
- `src/sim/kits.ts` passive / active / special behaviour per job
- `src/render/` PixiJS scene, puppet rigs, particles, juice (hit-stop, shake, slow-mo)
- `src/audio/` procedural Web Audio SFX
- `src/ui/` DOM HUD, character select, results, special-move cutscene, placeholder SVG portraits

## Sound effects & credits

Recorded sound effects: **"Oculus Audio Pack 01" by Oculus VR, LLC**
(https://developers.meta.com/vr/downloads/package/oculus-audio-pack-1/), licensed under
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Taken from Meta's
[Meta-open-sound](https://github.com/facebookincubator/Meta-open-sound) release
`oculus-audio-pack-v1.0.0` (OGG bundle, checksums verified), then cut, loudness-levelled and
converted to MP3 by `tools/sfx/build.ts`. The licence and attribution ship with the game in
`public/sfx/`, and the credit is shown on the character-select screen.

- Which source clip becomes which sound: `tools/sfx/samples.ts`.
- Which sound plays for each job, skill, event, status and hazard: `src/audio/sfxmap.ts`.
- Fire, explosions, thunder, zaps, the charge hum and the heartbeat are procedural (`src/audio/sfx.ts`),
  as is the music (`src/audio/music.ts`). Anything not loaded falls back to procedural sound.

## Game modes

The game opens on a main menu with three modes:

- **Player vs Player**: Duel (1v1) and Tag Team (2v2) support Classic or Gacha, quick match
  and 5-character lobby codes. **Battle Royale Classic** and **Battle Royale Gacha** are
  invite-only and unranked. The host chooses the mode, shares the code, and starts once 3–5
  connected players lock in one fighter each. The last survivor wins. At the time limit, the
  greatest remaining HP percentage wins, with exact ties recorded as draws.
  In Royale Gacha, everyone drafts before the fight. Every 15 seconds of combat the surviving
  fighters draft again, with one shared rarity and two rerolls each. Eliminated players can
  watch the rest of the fight. Battle Royale requires the Cloudflare room service.
  Players simulate combat locally with a shared seed and verify outcomes through the room.
  Duel and Tag Team ratings are stored in the browser.
- **Story Mode**: a 24-level career across six Metro City districts (`src/modes/story.ts`). Start with the
  Chef, Firefighter and Nurse and recruit the other 27 jobs by beating them. Every level is a Gacha fight
  with a twist: classic rules, time attack, survival 1-vs-2, bosses with big HP and epic cards, power surges
  (a pick every 10 s), sudden death, lab accidents, tag teams and a finale. 1–3 stars per level.
- **CPU Battle**: everything unlocked. 1v1, Tag Team (with a **Gacha** toggle: you draft for Blue, the CPU
  drafts for Red at random) and Tournaments. The arena picker offers every arena and Auto, which uses
  the home arena of a fighter chosen by the match seed. Tournaments use the Job Fair Arena.

### Gacha (Chaos-style card draft)

Pick 1 of 3 cards before the fight and **every 15 s** of combat. All offers in a round share one
rarity across both teams and both rerolls. You get two rerolls each round and 12 seconds to pick
during combat. Odds shift toward rare and epic picks as the match goes on. **82 cards**
(`src/data/cards.ts`): 45 general (15 common, 15 rare, 15 epic), 7 class cards (one per role) and 30 job
cards, offered only to a team with that class or job. Gacha matches average about two minutes of combat (×4.5 HP, 2:30 limit).
From 1:40, **overtime** ramps up damage and cuts healing. The **Cards** button (B)
shows both sides' cards; each HUD ID card shows its card strip. Gacha has its own job-balance layer
(`src/data/gachaBalance.ts`).

### Special moves

Each fighter has a different charge time. More powerful specials take longer to charge. Rage builds as
fighters deal and take damage, with a small amount gained over time. A fighter can cast its special once
its countdown reaches zero and its rage bar is full. Casting starts a new countdown and spends its rage.
The first special of each fighter gets the full cutscene, and repeats get the short one.

### Card art

Paste the single prompt in `art/PROMPTS_CARDS.md` into ChatGPT (with the Chef master attached), save the
image in a folder called **Cards** in your assets folder, and run `npm run art -- --inbox "<that folder>"`.
It slices the 10 × 9 sheet into the 82 card icons and 8 card effects. Until then cards show an emoji.

### Title screen, menu and loader art

`art/PROMPTS_UI.md` holds three ChatGPT prompts: the landing poster (landscape and portrait) and a 5 × 4 UI emblem
sheet (menu mode emblems, the seven PvP rank insignia, the six Story district emblems, trophy, star, lock, loader
badge). Drop them in a `Poster` / `UI` folder, or all three in one folder such as `UI Assets` (they're told apart by
shape), and run `npm run art -- --inbox "<assets folder>"`. The boot loader is plain HTML in `index.html` so it
paints instantly; the title screen is `src/ui/title.ts`; the animated menu is `renderMenu` in `src/ui/menu.ts`.
Card sheets are de-fringed on import (generator halos removed, effect glows kept).

