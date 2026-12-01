# Job Wars: notes for agents

- Project overview, architecture and rules: `docs/HANDOFF.md`.
- **Any art work** (new characters, revised sprites, icons, effects, cards): follow `art/STYLE_GUIDE.md`. The latest SR
  heroes are the style reference, and every new character ships the complete SR2 package listed there.
- Sim, data or AI changes alter online rules: run `npm run pvp:version`, and the Cloudflare Worker must be redeployed
  together with the frontend.
