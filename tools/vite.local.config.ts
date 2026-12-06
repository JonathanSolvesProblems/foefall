// Local preview: the real client pages, the real game logic (src/shared/game.ts) over an in-memory store, and stand-ins
// for the Devvit client SDK. Page query parameters pick the player and day: game.html?user=ana&day=4&new=1
//   user  the username (omit for a logged-out player)
//   day   which season day this "post" shows (default: today)
//   new=1 forget this player first, so the warm-up shows
//   gday  (gauntlet.html) which day's Gauntlet run to show (default: today)
//   vday  (vigil.html) which night's Vigil to show (default: today)
// LOCAL_SUB names the stand-in subreddit (default forewarned_dev, the test subreddit).
import { readFileSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolve } from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin, type ViteDevServer } from 'vite';

const SUB = process.env.LOCAL_SUB ?? 'forewarned_dev';

function mockApi(): Plugin {
  let kv: unknown = null;
  let kvFrom: unknown = null;
  return {
    name: 'forewarned-mock-api',
    configureServer(server: ViteDevServer) {
      server.middlewares.use(async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
        if (!req.url?.startsWith('/api/')) return next();
        const game = (await server.ssrLoadModule(resolve('src/shared/game.ts'))) as typeof import('../src/shared/game');
        const gen = (await server.ssrLoadModule(resolve('src/shared/engine/generator.ts'))) as typeof import('../src/shared/engine/generator');
        const season = JSON.parse(readFileSync(resolve('src/server/season.json'), 'utf8'));
        // A hot-reloaded game module gets a fresh store, so old store objects never meet new code.
        if (kvFrom !== game) {
          kv = game.memoryKV();
          kvFrom = game;
        }
        const store = kv as ReturnType<typeof game.memoryKV>;
        const ref = new URL(req.headers.referer ?? 'http://x/');
        const user = ref.searchParams.get('user');
        const today = gen.dayNumber(Date.now());
        const day = Number(ref.searchParams.get('day') ?? today);
        const who = user ? { userId: `t2_${user}`, username: user, avatar: undefined } : { userId: undefined, username: undefined, avatar: undefined };
        const forgeId = Number(ref.searchParams.get('forge') ?? 0);
        const forge = forgeId > 0 ? ((await game.loadForge(store, forgeId)) ?? undefined) : undefined;
        const forgeMod = (await server.ssrLoadModule(resolve('src/shared/forge.ts'))) as typeof import('../src/shared/forge');
        let body: Record<string, unknown> = {};
        if (req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const c of req) chunks.push(c as Buffer);
          try {
            body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
          } catch {
            body = {};
          }
        }
        const send = (status: number, data: unknown) => {
          res.statusCode = status;
          res.setHeader('content-type', 'application/json');
          res.end(JSON.stringify(data));
        };
        const path = req.url.split('?')[0];
        try {
        if (path.startsWith('/api/telemetry/')) return send(200, { receipt: { status: 'LOCAL', message: 'local' } });
        if (path === '/api/init') {
          if (ref.searchParams.get('new') === '1' && who.userId) await store.hSet(`fw:u:${who.userId}`, { seen: '0' });
          const res = await game.loadInit(store, season, { day, today, who, forge, subreddit: SUB, postId: 'local' });
          if (res.forge && ref.searchParams.get('pick') === '1') res.forge = { ...res.forge, pick: true };
          if (!res.isToday) res.todayUrl = `/splash.html?user=${encodeURIComponent(ref.searchParams.get('user') ?? '')}&day=${today}`;
          return send(200, res);
        }
        if (path === '/api/attempt') {
          const r = await game.recordAttempt(store, season, { day, today, who, forge, actions: body.actions as never, nowMs: Date.now(), postId: 'local' });
          return send(r.type === 'error' ? 400 : 200, r);
        }
        if (path === '/api/nation' && who.userId) {
          await game.setNation(store, who.userId, body.nation as never);
          return send(200, await game.loadInit(store, season, { day, today, who, forge, subreddit: SUB, postId: 'local' }));
        }
        if (path === '/api/seen' && who.userId) {
          await game.markSeen(store, who.userId);
          return send(200, { type: 'ok', message: 'seen' });
        }
        if (path === '/api/forge') {
          if (!who.userId || !who.username) return send(401, { type: 'error', message: 'Log in to forge a trial.' });
          const v = forgeMod.verifyForge(body.puzzle, body.proof);
          if ('error' in v) return send(400, { type: 'error', message: v.error });
          if (!v.check.ok) return send(400, { type: 'error', message: v.check.reason });
          const id = await game.saveForge(store, { title: forgeMod.cleanTitle(body.title), author: who.username, puzzle: v.puzzle, wayKeys: v.check.wayKeys });
          return send(200, { type: 'forge', id, postId: `t3_local${id}`, url: `/splash.html?user=${user}&forge=${id}` });
        }
        if (path === '/api/chalk') {
          // Same rule as the server: one chalk mark per trial, and one more per newly found way. No comment is posted.
          if (!who.userId) return send(401, { type: 'error', message: 'Log in to leave a chalk mark.' });
          const init = await game.loadInit(store, season, { day, today, who, forge, subreddit: SUB, postId: 'local' });
          if (!init.me.solved) return send(400, { type: 'error', message: 'Clear the trial first.' });
          const taken = { type: 'error', message: 'Your chalk mark is already in the thread. Find another way to leave a new one.' };
          if (init.me.chalked >= init.me.ways.length) return send(409, taken);
          if (!(await game.claimChalk(store, init.day, who.userId, 'local', init.me.ways.length))) return send(409, taken);
          return send(200, { type: 'ok', message: 'Chalk mark left in the comments.' });
        }
        if (path.startsWith('/api/gauntlet')) {
          const gm = (await server.ssrLoadModule(resolve('src/shared/gauntlet.ts'))) as typeof import('../src/shared/gauntlet');
          const all = JSON.parse(readFileSync(resolve('src/server/gauntlet.json'), 'utf8'));
          // gday picks a past day's run (for footage that spoils nothing current); the default is today, as on Reddit.
          const gday = Number(ref.searchParams.get('gday') ?? today);
          if (path === '/api/gauntlet') return send(200, await gm.loadGauntlet(store, all, { day: gday, who }));
          if (path === '/api/gauntlet/strike') {
            const r = await gm.recordGauntletStrike(store, all, {
              day: gday,
              who,
              actions: body.actions as never,
              floor: Number(body.floor),
              guest: body.guest as never,
              nowMs: Date.now(),
            });
            return send(r.type === 'error' ? 400 : 200, r);
          }
          if (path === '/api/gauntlet/chalk') {
            // Same rule as the server, one per player per day; no comment is posted.
            if (!who.userId) return send(401, { type: 'error', message: 'Log in to leave a chalk mark.' });
            const run = await gm.loadGauntlet(store, all, { day: gday, who });
            if (!run.over) return send(400, { type: 'error', message: 'Finish the run first.' });
            if (!(await store.hSetNX(`fg:${gday}:chalk`, who.userId, '1'))) return send(409, { type: 'error', message: 'Your run is already in the thread.' });
            return send(200, { type: 'ok', message: 'Your run is in today’s thread.' });
          }
        }
        if (path.startsWith('/api/vigil')) {
          const vm = (await server.ssrLoadModule(resolve('src/shared/vigil.ts'))) as typeof import('../src/shared/vigil');
          // vday picks another night (for footage that spoils nothing current); the default is today, as on Reddit.
          const vday = Number(ref.searchParams.get('vday') ?? today);
          if (path === '/api/vigil') return send(200, await vm.loadVigil(store, { day: vday, who }));
          if (path === '/api/vigil/strike') {
            const r = await vm.recordVigilStrike(store, { day: vday, who, actions: body.actions as never, wave: Number(body.wave), nowMs: Date.now() });
            return send(r.type === 'error' ? 400 : 200, r);
          }
          if (path === '/api/vigil/chalk') {
            // Same rule as the server, one per player per night; no comment is posted.
            if (!who.userId) return send(401, { type: 'error', message: 'Log in to leave a chalk mark.' });
            const { run } = await vm.loadVigil(store, { day: vday, who });
            if (!run.over) return send(400, { type: 'error', message: 'Finish the vigil first.' });
            if (!(await store.hSetNX(vm.vigilKeys.chalk(vday), who.userId, '1'))) return send(409, { type: 'error', message: 'Your vigil is already in the thread.' });
            return send(200, { type: 'ok', message: 'Your vigil is in today’s thread.' });
          }
        }
        if (path === '/api/subscribe') return send(200, { type: 'ok', message: `Joined r/${SUB}.` });
        return send(404, { type: 'error', message: 'not found' });
        } catch (e) {
          console.error('[mock api]', e);
          return send(500, { type: 'error', message: (e as Error).message });
        }
      });
    },
  };
}

export default defineConfig({
  root: resolve('src/client'),
  plugins: [react(), mockApi()],
  resolve: {
    alias: {
      '@devvit/web/client': resolve('tools/local/devvit-client.ts'),
      '@devvit/analytics/client/reddit': resolve('tools/local/analytics.ts'),
    },
  },
  server: { host: '127.0.0.1', port: 5199, strictPort: true },
});
