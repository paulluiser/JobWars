import { defineConfig, type Plugin } from 'vite';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

/**
 * Build version shown on the loading screen and in Settings: <build>.<MMDDYYYY>.<HHMM>, where build is
 * the number of commits on the built commit and the date/time is that commit's, in its author's zone.
 * Vercel clones shallowly, so the history is fetched (or counted through GitHub) before counting.
 */
async function buildVersion(): Promise<string> {
  const git = (cmd: string) => execSync(`git ${cmd}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  try {
    const stamp = git('log -1 --format=%cd --date=format:%m%d%Y.%H%M');
    let count = '';
    try {
      if (git('rev-parse --is-shallow-repository') === 'true') git('fetch --unshallow --quiet');
      if (git('rev-parse --is-shallow-repository') !== 'true') count = git('rev-list --count HEAD');
    } catch { /* fall through to GitHub */ }
    const owner = process.env.VERCEL_GIT_REPO_OWNER, repo = process.env.VERCEL_GIT_REPO_SLUG;
    if (!count && owner && repo) {
      const sha = git('rev-parse HEAD');
      const res = await fetch(`https://api.github.com/repos/${owner}/${repo}/commits?sha=${sha}&per_page=1`);
      const last = res.headers.get('link')?.match(/[?&]page=(\d+)>; rel="last"/);
      if (res.ok) count = last ? last[1] : '1';
    }
    return `${count || '0'}.${stamp}`;
  } catch {
    return 'dev';
  }
}
process.env.VITE_BUILD_VERSION ||= await buildVersion();
process.env.VITE_ART_RELEASE ||= process.env.VERCEL_GIT_COMMIT_SHA ?? '';

/**
 * Dev-only: POST /__rig from /rig.html saves art/rig.json and patches the rig values into
 * public/art/manifest.json (no image reprocessing needed). Never part of the production build.
 */
function rigSaver(): Plugin {
  return {
    name: 'rig-saver',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__rig', async (req, res) => {
        res.setHeader('content-type', 'application/json');
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.end(JSON.stringify({ ok: false, error: 'POST only' }));
          return;
        }
        let body = '';
        for await (const chunk of req) body += chunk;
        try {
          const rig = JSON.parse(body);
          const rigPath = 'art/rig.json';
          if (existsSync(rigPath)) {
            const saved = JSON.parse(readFileSync(rigPath, 'utf8'));
            if (saved.arenas) rig.arenas = { ...saved.arenas, ...rig.arenas };
          }
          writeFileSync(rigPath, JSON.stringify(rig, null, 2) + '\n');
          const mPath = 'public/art/manifest.json';
          if (existsSync(mPath)) {
            const m = JSON.parse(readFileSync(mPath, 'utf8'));
            for (const [id, r] of Object.entries(rig)) if (id !== 'arenas' && m.characters?.[id]) m.characters[id].rig = r;
            for (const [name, a] of Object.entries((rig.arenas ?? {}) as Record<string, { floor: unknown }>)) if (m.arenas?.[name]) m.arenas[name].floor = a.floor;
            writeFileSync(mPath, JSON.stringify(m, null, 2));
          }
          res.end(JSON.stringify({ ok: true }));
        } catch (e) {
          res.statusCode = 500;
          res.end(JSON.stringify({ ok: false, error: String(e) }));
        }
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [rigSaver()],
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
} as any);
