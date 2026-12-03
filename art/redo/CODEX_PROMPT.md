# Codex prompt: generate the hero sprite redo

Paste everything inside the block below into Codex, opened on this repository.

```
You are generating the sprite art for the hero redo of the game in this repository. Work only inside `art/redo/`. Do not change any other file, do not commit, do not push.

STEP 0 — DISCARD THE OLD RUN (only once)
- If the file `art/redo/.run-v3` exists, skip this step entirely: you are resuming the current run, keep every image.
- Otherwise: the character designs changed (every hero has a brand-new look) and 10 new SSR heroes were added. Delete every image generated before: all `*.png` files inside `art/redo/<hero-id>/` folders, and `art/redo/PROGRESS.md`. Keep every `PROMPTS.md`, `art/redo/INDEX.md`, `art/redo/CODEX_PROMPT.md` and the `art/redo/_references/` folder. Then create the empty file `art/redo/.run-v3`.
- Do not reuse anything from deleted images.

READ FIRST
1. `art/REDO_PROMPTS.md` — the workflow and the reference images (sections 1, 2 and 5).
2. `art/redo/INDEX.md` — all 75 heroes, in order, with their image counts (405 images). The last 10, marked "SSR (new)", are brand-new heroes with no existing art.
3. For each hero, `art/redo/<hero-id>/PROMPTS.md` — "Message 1" (style + the hero's new identity card) and one prompt per image, plus a checklist of file names.

IMAGE GENERATION RULES
- Use your built-in image generation only. Do NOT use an API key, the OpenAI API, or any paid or external service. If you cannot generate images with a built-in tool, stop immediately and tell me.
- Every image must be exactly 1536 × 1024 px, transparent background (or one flat uniform colour if transparency is impossible), in the grid its prompt states. Never crop, resize or edit an image afterwards; regenerate instead.
- Each image's prompt = that hero's "Message 1" text + a blank line + that image's prompt text, exactly as written in PROMPTS.md.
- Reference images (3 at most per request):
  a) `art/redo/_references/style-sheets.jpg` (style only),
  b) `art/redo/_references/style-busts.jpg` (style only),
  c) the hero's own `art/redo/<hero-id>/01-body.png`, for every image after it exists.
  Never attach the hero's current art from `public/art/` or `art/raw/`: every hero except the five style-reference heroes is a brand-new design.

PARALLEL WAVES (run 2–3 generations at once, but respect the order)
For each hero, generate in these waves. A wave starts only when every image of the previous wave is saved, because later images use earlier ones as references.
- Wave 1 (alone): `01-body.png`. This is the identity anchor for the hero.
- Wave 2 (in parallel, 2–3 at once): `02-skills.png`, `04-bust.png`, and the first `m-<form>-1.png` if the hero has morphs. Each uses `01-body.png` as reference c.
- Wave 3 (in parallel, 2–3 at once): `03-effects.png`, every `05-kit*.png`, and every `m-<form>-2.png` (each after its own `m-<form>-1.png`, which it uses as a reference in place of reference b). Then any remaining `m-<form>-1.png` / `m-<form>-2.png` pairs, in that order.
Across heroes: while a hero is in wave 3, you may start the next hero's wave 1 in parallel, so at most 3 generations run at any time. Never start a hero's wave 2 before its own `01-body.png` is saved.

ORDER
- Heroes in the order of INDEX.md, starting with chef, firefighter, nurse, then the rest, ending with the 10 new SSR heroes.
- Skip any image file that already exists after step 0 (so you can resume after an interruption).

SAVING
- Save each image as PNG to `art/redo/<hero-id>/<exact file name from the checklist>`.
- After each image, check only its pixel size (a file check, no visual review). If it isn't 1536 × 1024, delete it and regenerate (up to 3 tries).
- Do NOT look at or judge the images' content; the art is reviewed later, outside this run.
- Append one line per image to `art/redo/PROGRESS.md`: `<hero-id> | <file> | ok` or `<hero-id> | <file> | issue: <short description>` (size failures and generation errors only).

WHEN TO STOP
- Stop if you hit an image-generation limit or error you can't resolve, and report the last hero and file completed.
- Otherwise continue until every checklist in INDEX.md is done, then report the totals and every line marked "issue".
- Keep your messages short: no commentary between images.
```
