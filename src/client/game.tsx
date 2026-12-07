import './styles.css';

import { StrictMode, useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { type AttemptResponse, type InitResponse, type Nation, NATIONS } from '../shared/api';
import { navigateTo } from '@devvit/web/client';
import { type Action, CLASSES, type Outcome, playTurn, type Puzzle, type State } from '../shared/engine/rules';
import { findNudge, type Nudge } from '../shared/nudge';
import { WARMUP } from '../shared/trials/warmup';
import { Board } from './components/Board';
import { EMPTY_FORGE, ForgeEditor } from './components/ForgeEditor';
import { CLASS_ICON, IconBadge, Moon } from './components/art';
import { HelpSheet, ResultSheet } from './components/Sheets';
import { GauntletIntro, GauntletSheet, GauntletSummary } from './components/Gauntlet';
import type { GauntletStrikeResponse, GauntletView } from '../shared/gauntlet';
import { VigilIntro, VigilSheet, VigilSummary } from './components/Vigil';
import { type VigilStrikeResponse, type VigilView, vigilStrike } from '../shared/vigil';
import { api } from './lib/api';
import { inspectTile } from './lib/inspect';
import { previewAction } from './lib/preview';
import { journey } from './lib/journey';
import { sfx } from './lib/sfx';
import { useTrial } from './lib/useTrial';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// A mouse can hover to preview as well as hold, so the hint says both there (u/Same_Wave_2593, 7 December).
const CAN_HOVER = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;

function useToast() {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  return { msg, show };
}

type Mode = 'warmup' | 'daily' | 'proof' | 'gauntlet' | 'vigil';

/** What the Gauntlet's board needs from the run around it (see GauntletRun). */
type GauntletHooks = {
  view: GauntletView;
  onStrike: (actions: Action[]) => Promise<GauntletStrikeResponse | null>;
  onView: (v: GauntletView) => void;
  onReload: () => void;
};

/** What the Vigil's board needs from the night around it (see VigilRun). */
type VigilHooks = {
  view: VigilView;
  onStrike: (actions: Action[]) => Promise<VigilStrikeResponse | null>;
  onView: (v: VigilView) => void;
  onReload: () => void;
};

function Play(props: {
  data: InitResponse | null;
  puzzle: Puzzle;
  mode: Mode;
  onData: (d: Partial<Pick<InitResponse, 'me' | 'community'>>) => void;
  onBeginDaily: () => void;
  toast: (m: string) => void;
  onForge?: (() => void) | undefined;
  onPublish?: ((actions: Action[], title: string) => Promise<void>) | undefined;
  onBackToForge?: (() => void) | undefined;
  proofWays?: number | undefined;
  onGauntlet?: (() => void) | undefined;
  onVigil?: (() => void) | undefined;
  gauntlet?: GauntletHooks | undefined;
  vigil?: VigilHooks | undefined;
}) {
  const { puzzle, mode, data } = props;
  const t = useTrial(puzzle);
  const [phase, setPhase] = useState<'plan' | 'striking' | 'result'>('plan');
  const [endState, setEndState] = useState<State | null>(null);
  const [result, setResult] = useState<{
    outcome: Outcome;
    server: AttemptResponse | null;
    gauntlet?: GauntletStrikeResponse | null;
    vigil?: VigilStrikeResponse | null;
  } | null>(null);
  const [help, setHelp] = useState(false);
  const [busy, setBusy] = useState(false);
  // Ways found when the player last left a chalk mark here (null: use the server's count), and whether they joined.
  const [chalkedAt, setChalkedAt] = useState<number | null>(null);
  const [joined, setJoined] = useState(false);
  // Failed strikes this session, and the first step shown to a stuck player (see shared/nudge.ts).
  const [fails, setFails] = useState(0);
  const [nudge, setNudge] = useState<Nudge | null>(null);
  const [nudging, setNudging] = useState(false);
  const [muted, setMuted] = useState(sfx.isMuted());
  // A player who has not tried this trial yet hears about the hunt once, until their first tap.
  const [intro, setIntro] = useState((mode === 'daily' && !!data && data.me.tries === 0 && !data.me.solved) || (mode === 'vigil' && props.vigil?.view.run.wave === 1));
  const [fx, setFx] = useState<{
    attacking: Set<string>;
    hitting: Set<string>;
    bursts: { id: string; x: number; y: number; hero: boolean }[];
  } | null>(null);

  useEffect(() => {
    t.setSelected(puzzle.heroes[0]?.id ?? null);
    // Selecting the first hero on load is part of onboarding: the walkable tiles are visible before the first tap.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [puzzle]);

  const strike = async () => {
    if (phase !== 'plan') return;
    // The turn the forecast shows, including a hero who walked but did not end its turn.
    const actions = t.turn;
    const played = playTurn(puzzle, actions);
    if (!played) return;
    t.commitTurn();
    journey.start();
    journey.interaction('strike', `${actions.length}`);
    setIntro(false); // the opening line has done its job once a turn is played
    setFx({
      attacking: new Set(played.events.map((e) => e.attacker)),
      hitting: new Set(played.events.flatMap((e) => e.hits)),
      bursts: [],
    });
    setPhase('striking');
    sfx.strike();
    const req = mode === 'daily' ? api.attempt(actions).catch((e: Error) => (props.toast(e.message), null)) : Promise.resolve(null);
    const greq = mode === 'gauntlet' && props.gauntlet ? props.gauntlet.onStrike(actions) : Promise.resolve(null);
    const vreq = mode === 'vigil' && props.vigil ? props.vigil.onStrike(actions) : Promise.resolve(null);
    await sleep(820);
    const before = new Set([...t.committed.fallen.map((f) => f.id), ...t.committed.lost.map((l) => l.id)]);
    setFx({
      attacking: new Set(),
      hitting: new Set(),
      bursts: [
        ...played.end.fallen.filter((f) => !before.has(f.id)).map((f) => ({ id: f.id, x: f.x, y: f.y, hero: false })),
        ...played.end.lost.filter((l) => !before.has(l.id)).map((l) => ({ id: l.id, x: l.x, y: l.y, hero: true })),
      ],
    });
    setEndState(played.end);
    played.end.fallen.filter((f) => !before.has(f.id)).forEach((_, i) => sfx.fall(i));
    const server = await req;
    const gres = await greq;
    const vres = await vreq;
    if (server) props.onData({ me: server.me, community: server.community });
    await sleep(720);
    setResult({ outcome: played.outcome, server, gauntlet: gres, vigil: vres });
    setPhase('result');
    if (played.outcome.win) setNudge(null);
    else setFails((f) => f + 1);
    // In the Vigil a wave that keeps every hero standing is held, even if monsters are left standing.
    const held = mode === 'vigil' ? played.end.lost.length === 0 && played.end.lamps.some((l) => l.lit) : played.outcome.win;
    if (held) sfx.win();
    else sfx.lose();
    if (mode === 'vigil') journey.interaction(held ? 'vigil_wave' : 'vigil_end', `${props.vigil?.view.run.wave ?? 0}`);
    else if (mode === 'gauntlet') journey.interaction(played.outcome.win ? 'gauntlet_floor' : 'gauntlet_life', `${props.gauntlet?.view.floor ?? 0}`);
    else if (played.outcome.win && mode !== 'proof') journey.end(true, server?.me.tries ?? 1);
  };

  const backToPlan = (keepMoves: boolean) => {
    setResult(null);
    setEndState(null);
    setFx(null);
    setPhase('plan');
    if (!keepMoves) t.reset();
  };

  // Solving can take a second on a phone for the hardest days, so paint "Finding…" first, then start over with the
  // first step marked on the board.
  const askNudge = () => {
    setNudging(true);
    window.setTimeout(() => {
      const n = findNudge(puzzle, data?.me.ways ?? []);
      setNudging(false);
      if (!n) return props.toast('No first step to show for this trial.');
      setNudge(n);
      journey.interaction('nudge');
      backToPlan(false);
      t.setSelected(n.hero);
    }, 40);
  };
  const offerNudge = mode === 'daily' && (fails >= 3 || (data?.me.tries ?? 0) >= 3);

  // The hover tip: a mouse over a tile, or (on a touch screen) a tap on something there is nothing to do with.
  const [inspect, setInspect] = useState<readonly [number, number] | null>(null);
  const canInspect = phase === 'plan' && mode !== 'warmup';
  const onHover = (xy: readonly [number, number] | null) => setInspect(canInspect ? xy : null);
  // A held finger looks without acting: a ringed target previews the ability, anything else shows its tip. It reports
  // whether it showed anything; a hold that shows nothing (the warm-up, an empty tile) lets the tap through as a tap.
  const onHold = (x: number, y: number): boolean => {
    if (!canInspect) return false;
    const shows = !!previewAction(t.base, { actions: t.actions, selected: t.selected, pending: t.pending }, x, y) || !!inspectTile(t.display, t.strikes, x, y);
    if (!shows) return false;
    setIntro(false);
    setInspect([x, y]);
    journey.interaction('hold');
    return true;
  };

  const onTile = (x: number, y: number) => {
    if (phase !== 'plan') return;
    journey.start();
    setIntro(false);
    // A tap the input rules would ignore (a monster out of reach, terrain, a hero who has acted) inspects instead, and
    // leaves a half-made walk alone, so checking a monster's strike mid-move costs nothing.
    const at = (tiles: readonly (readonly [number, number])[]) => tiles.some(([tx, ty]) => tx === x && ty === y);
    const ready = t.display.units.find((u) => u.x === x && u.y === y && u.side === 'hero' && !t.committed.acted.includes(u.id));
    if (canInspect && !at(t.targetTiles) && !at(t.moveTiles) && !ready && inspectTile(t.display, t.strikes, x, y)) {
      setInspect([x, y]);
      journey.interaction('inspect');
      return;
    }
    setInspect(null);
    const r = t.tap(x, y);
    if (r === 'select') sfx.select();
    else if (r === 'move') sfx.step();
    else if (r === 'act') sfx.ability();
    else if (r === 'wait' || r === 'stay') sfx.select();
    if (r === 'act' || r === 'wait') journey.progress((t.actions.length + 1) / (puzzle.heroes.length + 1), r);
  };

  const pick = async (n: Nation) => {
    setBusy(true);
    try {
      const fresh = await api.nation(n);
      props.onData({ me: fresh.me, community: fresh.community });
      // The open win card reads the strike's own copy of the player: update it too, or the picker stays up.
      setResult((r) => (r?.server ? { ...r, server: { ...r.server, me: fresh.me, community: fresh.community } } : r));
      props.toast(`You fight for ${NATIONS[n].name}. Your flair is set.`);
    } catch (e) {
      props.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const chalk = async () => {
    setBusy(true);
    try {
      props.toast((await api.chalk()).message);
      setChalkedAt(result?.server?.me.ways.length ?? data?.me.ways.length ?? 0);
      journey.interaction('chalk_mark');
    } catch (e) {
      props.toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const join = async () => {
    setBusy(true);
    try {
      props.toast((await api.subscribe()).message);
      setJoined(true);
      journey.interaction('subscribe');
    } catch {
      // Reddit only lets an app subscribe a player once the app is approved. Until then, take them to the subreddit,
      // where Reddit's own Join button is one tap away.
      const sub = data?.subreddit;
      if (sub) {
        props.toast(`Opening r/${sub}. Tap Join there.`);
        navigateTo(`https://www.reddit.com/r/${sub}/`);
      } else props.toast('Could not join right now.');
    } finally {
      setBusy(false);
    }
  };

  // Pointing at or holding a ringed target shows the board as it would be after the ability, and its forecast.
  const preview = canInspect && inspect ? previewAction(t.base, { actions: t.actions, selected: t.selected, pending: t.pending }, inspect[0], inspect[1]) : null;
  const fc = preview ?? t;
  const showState = endState ?? preview?.display ?? t.display;
  const planning = phase === 'plan';
  const sel = t.selected ? puzzle.heroes.find((h) => h.id === t.selected) : undefined;
  const enemiesTotal = puzzle.enemies.length;
  const willFall = fc.predicted.fallen.length;
  const heroesHit = fc.predicted.lost.length;
  const lampsOut = fc.outcome.lampsOut;
  const perfect = t.outcome.win;
  // The Gauntlet is the hard mode (players asked for something more punishing, 30 November and 1 December): the strike
  // tiles still show, but not the outcome. No counts, no falling or danger badges, no glowing Strike button.
  const blind = mode === 'gauntlet';
  const showPerfect = planning && !blind && (preview ? preview.outcome.win : perfect);
  const lampsText =
    puzzle.lamps.length > 1 ? (lampsOut ? `${lampsOut} ${lampsOut === 1 ? 'lamp goes' : 'lamps go'} out` : 'Lamps lit') : lampsOut ? 'Lamp goes out' : 'Lamp lit';

  let coach: string | null = null;
  if (mode === 'warmup' && planning) {
    if (t.actions.length > 0) coach = perfect ? 'Both strikes now land on a monster. Press Strike.' : 'Not quite. Undo and try another tile.';
    else if (t.pending && t.targetTiles.length > 0) coach = 'Now tap the ringed Wolf to shove it into the Boar.';
    else if (t.selected) coach = 'Red tiles are where the monsters strike. Walk to a gold dot beside the Wolf, on its left.';
    else coach = 'Tap your Vanguard.';
  }
  if (!coach && intro && planning && mode === 'vigil') {
    coach = 'Wave 1. Fell what you can and keep every hero standing. Whatever lives comes back next wave.';
  }
  if (!coach && intro && planning && data) {
    const n = data.community.waysTotal;
    const found = data.community.ways.length;
    const ways = n === 1 ? 'one way' : `${n} ways`;
    coach = data.forge
      ? `u/${data.forge.author} built this one. It can be won ${ways}: find one, then hunt the rest.`
      : found >= n && n > 0
        ? `This trial can be won ${ways}, and r/${data.subreddit} has found every one. Can you?`
        : `This trial can be won ${ways}. Win it any way you can, then hunt the rest with r/${data.subreddit}${found ? ` (${found} found so far)` : ''}.`;
  }

  let hint: string | null = null;
  if (planning && mode !== 'warmup' && sel && !t.committed.acted.includes(sel.id)) {
    const c = CLASSES[sel.cls];
    const here = sel && t.pending && t.committed.units.some((u) => u.id === sel.id && u.x === t.pending![0] && u.y === t.pending![1]);
    // Other heroes are ringed only after staying or walking (see lib/input.ts), so say how to reach them.
    const allies = t.allyTargetsHidden ? ` To use it on another hero, tap the ${c.name} first.` : '';
    hint = t.pending
      ? t.targetTiles.length > 0
        ? `${c.ability}: tap a ringed target, or tap the ${c.name} again to ${here ? 'end its turn here' : 'stay there'}.`
        : `Nothing to reach from here. Tap the ${c.name} again to stay, or pick another dot.`
      : t.targetTiles.length > 0
        ? `${c.name}: walk to a gold dot, or use ${c.ability} on a ringed target.${allies || (CAN_HOVER ? ' Hover or hold one to see what it does.' : ' Hold one to see what it does.')}`
        : `${c.name}: walk to a gold dot. ${t.allyTargetsHidden ? `To use ${c.ability} on another hero, tap the ${c.name} first.` : c.blurb}`;
  }
  // A nudge shows until its hero has acted; its words replace the hint unless another hero is selected.
  const nudgeLive = planning && nudge && !t.committed.acted.includes(nudge.hero) ? nudge : null;
  if (nudgeLive && (!sel || sel.id === nudgeLive.hero)) hint = nudgeLive.text;
  // An inspected tile speaks over the hint while it is up; the next tap or the mouse leaving brings the hint back.
  // During a preview the tip describes the target only: who strikes it and whether it falls belong to the board as it
  // is now, and the forecast box already says what changes.
  const inspected = canInspect && inspect ? (preview ? inspectTile(t.display, [], inspect[0], inspect[1]) : inspectTile(t.display, t.strikes, inspect[0], inspect[1], blind ? undefined : t.doomed)) : null;
  if (inspected) hint = inspected.text;

  const gv = mode === 'gauntlet' ? props.gauntlet?.view : undefined;
  const vrun = mode === 'vigil' ? props.vigil?.view.run : undefined;
  const sub = vrun
    ? `Vigil · wave ${vrun.wave} · ${vrun.felled} felled`
    : gv
    ? `Gauntlet · floor ${gv.floor + 1} of ${gv.floors} · ${gv.moon}`
    : mode === 'proof'
      ? 'Prove your trial: clear it yourself'
      : data?.forge
        ? `Built by u/${data.forge.author}${data.forge.title ? ` · ${data.forge.title}` : ''}`
        : data
          ? `#${data.day} · ${data.moon} · ${data.feel}${data.isToday ? '' : ' · past trial'}`
          : 'Warm-up · one move';

  return (
    <div className="game">
      <div className="topbar">
        <Moon size={38} />
        <div className="title">
          <div className="wordmark">Foefall</div>
          <div className="sub">{sub}</div>
        </div>
        {gv && (
          <span className="ways-pill" title="Lives left in this run">
            {gv.lives} {gv.lives === 1 ? 'life' : 'lives'}
          </span>
        )}
        {vrun && (
          <span className="ways-pill" title="Lamps still lit">
            {puzzle.lamps.length} {puzzle.lamps.length === 1 ? 'lamp' : 'lamps'}
          </span>
        )}
        {mode === 'daily' && data && (
          <span className="ways-pill" title="Ways the subreddit has found">
            {data.community.ways.length}/{data.community.waysTotal} ways
          </span>
        )}
        <button
          className="icon-btn"
          aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
          aria-pressed={!muted}
          onClick={() => {
            sfx.setMuted(!muted);
            setMuted(!muted);
            if (muted) sfx.select();
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" />
            {muted ? (
              <path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            ) : (
              <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            )}
          </svg>
        </button>
        <button className="icon-btn" aria-label="How to play" onClick={() => (setHelp(true), journey.interaction('help'))}>
          ?
        </button>
      </div>

      {coach ? (
        <div className="coach">{coach}</div>
      ) : (
        <div className={`forecast${showPerfect ? ' perfect' : ''}${preview ? ' previewing' : ''}`} aria-live="polite">
          {preview && <span className="pv-label">{preview.label}</span>}
          {blind ? (
            <span className="muted">No forecast in the Gauntlet. Read the red tiles and trust your plan.</span>
          ) : showPerfect ? (
            <span>{preview ? 'Every strike would land true.' : 'Every strike lands true. Press Strike.'}</span>
          ) : preview ? (
            <span className="pv-nums">
              <span className={willFall === enemiesTotal ? 'good' : ''}>
                {willFall}/{enemiesTotal} monsters fall
              </span>
              <span className={heroesHit ? 'bad' : 'good'}>{heroesHit ? `${heroesHit} hero struck` : 'Heroes safe'}</span>
              {puzzle.lamps.length > 0 && <span className={lampsOut ? 'bad' : 'good'}>{lampsText}</span>}
            </span>
          ) : (
            <>
              <span className={willFall === enemiesTotal ? 'good' : ''}>
                {willFall}/{enemiesTotal} monsters fall
              </span>
              <span className={heroesHit ? 'bad' : 'good'}>{heroesHit ? `${heroesHit} hero struck` : 'Heroes safe'}</span>
              {puzzle.lamps.length > 0 && <span className={lampsOut ? 'bad' : 'good'}>{lampsText}</span>}
            </>
          )}
        </div>
      )}

      <div className="board-slot">
        <div className={`board-wrap${preview ? ' previewing' : ''}`}>
          <Board
            puzzle={puzzle}
            state={showState}
            strikes={phase === 'result' || endState ? [] : fc.strikes}
            doomed={planning && !blind ? fc.doomed : new Set()}
            danger={planning && !blind ? fc.danger : new Set()}
            selected={planning ? t.selected : null}
            moveTiles={planning && !preview ? t.moveTiles : []}
            targetTiles={planning && !preview ? t.targetTiles : []}
            striking={phase === 'striking' && !endState}
            attacking={fx?.attacking}
            hitting={fx?.hitting}
            bursts={fx?.bursts}
            onTile={onTile}
            onHover={onHover}
            onHold={onHold}
            inspected={inspected || preview ? inspect : null}
            focus={inspected?.focus}
            nudge={nudgeLive}
            label={`Trial board, ${puzzle.w} by ${puzzle.h}`}
          />
        </div>
      </div>

      {/* Always present outside the warm-up, so the board above does not move when a hint comes or goes. */}
      {mode !== 'warmup' && <div className="hint muted">{hint}</div>}

      <div className={`heroes${puzzle.heroes.length >= 3 ? ' three' : puzzle.heroes.length === 1 ? ' one' : ''}`}>
        {puzzle.heroes.map((h) => {
          const done = t.committed.acted.includes(h.id);
          const fallen = t.committed.lost.some((l) => l.id === h.id);
          return (
            <button
              key={h.id}
              className={`hero-card${t.selected === h.id ? ' selected' : ''}${done || fallen ? ' done' : ''}`}
              disabled={!planning || done || fallen}
              onClick={() => t.setSelected(h.id)}
            >
              <IconBadge name={CLASS_ICON[h.cls]} ring="#d9b66b" fill="#f1d590" dim={done || fallen} />
              <span style={{ minWidth: 0 }}>
                <span className="name">{CLASSES[h.cls].name}</span>
                <span className="ability" style={{ display: 'block' }}>
                  {fallen ? 'Fallen' : done ? 'Done' : CLASSES[h.cls].ability}
                </span>
                {/* Kept when the hero is done (the card dims), so the card keeps its height and the board does not move. */}
                <span className="blurb">{CLASSES[h.cls].blurb}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="actions">
        <button className="btn" disabled={!planning || (t.actions.length === 0 && !t.pending)} onClick={() => (t.undo(), journey.interaction('undo'))}>
          Undo
        </button>
        <button className="btn" disabled={!planning || !sel || t.committed.acted.includes(sel.id)} onClick={t.wait}>
          Wait
        </button>
        <button className={`btn primary${perfect && planning && !blind ? ' ready' : ''}`} disabled={!planning} onClick={strike}>
          Strike
        </button>
      </div>

      {phase === 'result' && result && mode === 'gauntlet' && props.gauntlet && (
        <GauntletSheet
          win={result.outcome.win}
          res={result.gauntlet ?? null}
          onContinue={(v) => props.gauntlet!.onView(v)}
          onAdjust={(v) => (props.gauntlet!.onView(v), backToPlan(true))}
          onAgain={(v) => (props.gauntlet!.onView(v), backToPlan(false))}
          onReload={props.gauntlet.onReload}
        />
      )}
      {phase === 'result' && result && mode === 'vigil' && props.vigil && (
        <VigilSheet res={result.vigil ?? null} onContinue={(v) => props.vigil!.onView(v)} onReload={props.vigil.onReload} />
      )}
      {phase === 'result' && result && mode !== 'gauntlet' && mode !== 'vigil' && (
        <ResultSheet
          mode={mode}
          puzzle={puzzle}
          outcome={result.outcome}
          server={result.server}
          data={data}
          busy={busy}
          onAgain={() => backToPlan(false)}
          onAdjust={() => backToPlan(true)}
          onBeginDaily={props.onBeginDaily}
          onNation={pick}
          onChalk={chalk}
          chalkedAt={chalkedAt}
          onJoin={join}
          joined={joined}
          onForge={props.onForge}
          onGauntlet={props.onGauntlet}
          onVigil={props.onVigil}
          onPublish={props.onPublish ? (title: string) => props.onPublish!(t.actions, title) : undefined}
          onBackToForge={props.onBackToForge}
          proofWays={props.proofWays}
          onNudge={offerNudge ? askNudge : undefined}
          nudging={nudging}
        />
      )}
      {help && <HelpSheet puzzle={puzzle} onClose={() => setHelp(false)} />}
    </div>
  );
}

/**
 * The daily Gauntlet around the board: loads today's run, shows the intro, plays each floor, and ends on the summary.
 * A logged-out player's run lives only here (the server is told where it stands with each Strike, and keeps nothing).
 */
function GauntletRun(props: { data: InitResponse; toast: (m: string) => void; onExit: () => void }) {
  const [view, setView] = useState<GauntletView | null>(null);
  // The day whose intro the player went past: a run reopened on a new day shows that day's intro again.
  const [startedDay, setStartedDay] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chalked, setChalked] = useState(false);
  // Bumped when a strike could not be saved and the run is reopened, so the board starts over from the plan.
  const [reloads, setReloads] = useState(0);
  // A view for the floor already on screen keeps the puzzle Play has, so "Adjust moves" keeps the selected hero.
  const show = useCallback(
    (next: GauntletView) =>
      setView((prev) => (prev?.puzzle && next.puzzle && prev.day === next.day && prev.floor === next.floor ? { ...next, puzzle: prev.puzzle } : next)),
    []
  );
  const load = useCallback(() => {
    setErr(null);
    api
      .gauntlet()
      .then(show)
      .catch((e: Error) => setErr(e.message));
  }, [show]);
  // After a strike that was not saved. The server keeps nothing for a logged-out run, so on the same day that run
  // carries on from where it stands here; a signed-in run is read back from the server.
  const reopen = (cur: GauntletView) => {
    api
      .gauntlet()
      .then((next) => {
        if (!cur.saved && next.day === cur.day) setView({ ...cur });
        else show(next);
        setReloads((n) => n + 1);
      })
      .catch((e: Error) => setErr(e.message));
  };
  useEffect(() => {
    // The first load sets state only when the request settles (load() also clears an error, for the retry button).
    api
      .gauntlet()
      .then(setView)
      .catch((e: Error) => setErr(e.message));
    journey.interaction('gauntlet_open');
  }, []);

  if (err) {
    return (
      <div className="center-msg">
        <Moon size={80} />
        <p>The Gauntlet is clouded over: {err}</p>
        <button className="btn primary" onClick={load}>
          Try again
        </button>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="center-msg">
        <Moon size={80} />
        <p className="muted">Reading the omens…</p>
      </div>
    );
  }
  if (view.over) {
    const chalk = async () => {
      setBusy(true);
      try {
        props.toast((await api.gauntletChalk()).message);
        setChalked(true);
        journey.interaction('gauntlet_chalk');
      } catch (e) {
        props.toast((e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    return <GauntletSummary view={view} onChalk={chalk} chalked={chalked} busy={busy} onExit={props.onExit} />;
  }
  if (startedDay !== view.day || !view.puzzle) return <GauntletIntro view={view} onBegin={() => setStartedDay(view.day)} onExit={props.onExit} />;
  const v = view;
  return (
    <Play
      key={`gauntlet-${v.day}-${v.floor}-${reloads}`}
      data={null}
      puzzle={v.puzzle!}
      mode="gauntlet"
      onData={() => undefined}
      onBeginDaily={props.onExit}
      toast={props.toast}
      gauntlet={{
        view: v,
        onStrike: (actions) =>
          api
            .gauntletStrike({ actions, floor: v.floor, day: v.day, guest: v.saved ? undefined : { floor: v.floor, lives: v.lives } })
            .catch((e: Error) => (props.toast(e.message), null)),
        onView: show,
        onReload: () => reopen(v),
      }}
    />
  );
}

/**
 * The Vigil around the board: loads tonight's run, shows the intro, plays wave after wave, and ends on the summary. A
 * signed-in run is kept by the server, which builds every next wave itself; a logged-out run is played on this device
 * with the same rules and kept nowhere.
 */
function VigilRun(props: { toast: (m: string) => void; onExit: () => void }) {
  const [view, setView] = useState<VigilView | null>(null);
  const [startedDay, setStartedDay] = useState<number | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chalked, setChalked] = useState(false);
  const [reloads, setReloads] = useState(0);
  const load = useCallback(() => {
    setErr(null);
    api
      .vigil()
      .then(setView)
      .catch((e: Error) => setErr(e.message));
  }, []);
  useEffect(() => {
    api
      .vigil()
      .then(setView)
      .catch((e: Error) => setErr(e.message));
    journey.interaction('vigil_open');
  }, []);
  // After a wave that was not saved: a signed-in run is read back from the server; a logged-out one stays as it is.
  const reopen = (cur: VigilView) => {
    if (!cur.saved) {
      setView({ ...cur });
      setReloads((n) => n + 1);
      return;
    }
    api
      .vigil()
      .then((next) => {
        setView(next);
        setReloads((n) => n + 1);
      })
      .catch((e: Error) => setErr(e.message));
  };

  if (err) {
    return (
      <div className="center-msg">
        <Moon size={80} />
        <p>The night is clouded over: {err}</p>
        <button className="btn primary" onClick={load}>
          Try again
        </button>
      </div>
    );
  }
  if (!view) {
    return (
      <div className="center-msg">
        <Moon size={80} />
        <p className="muted">Lighting the lamps…</p>
      </div>
    );
  }
  if (view.run.over) {
    const chalk = async () => {
      setBusy(true);
      try {
        props.toast((await api.vigilChalk()).message);
        setChalked(true);
        journey.interaction('vigil_chalk');
      } catch (e) {
        props.toast((e as Error).message);
      } finally {
        setBusy(false);
      }
    };
    return <VigilSummary view={view} onChalk={chalk} chalked={chalked} busy={busy} onExit={props.onExit} />;
  }
  if (startedDay !== view.day) return <VigilIntro view={view} onBegin={() => setStartedDay(view.day)} onExit={props.onExit} />;
  const v = view;
  const strike = async (actions: Action[]): Promise<VigilStrikeResponse | null> => {
    if (!v.saved) {
      const r = vigilStrike(v.run, actions);
      if (r.type === 'error') return (props.toast(r.message), null);
      return { type: 'vigil-strike', result: r.result, view: { ...v, run: r.run } };
    }
    return api.vigilStrike({ actions, wave: v.run.wave, day: v.day }).catch((e: Error) => (props.toast(e.message), null));
  };
  return (
    <Play
      key={`vigil-${v.day}-${v.run.wave}-${reloads}`}
      data={null}
      puzzle={v.run.puzzle}
      mode="vigil"
      onData={() => undefined}
      onBeginDaily={props.onExit}
      toast={props.toast}
      vigil={{ view: v, onStrike: strike, onView: setView, onReload: () => reopen(v) }}
    />
  );
}

const DRAFT_KEY = 'forewarned:forgeDraft';

function loadDraft(): Puzzle {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) return { ...EMPTY_FORGE, ...(JSON.parse(raw) as Partial<Puzzle>), id: 'forge' };
  } catch {
    /* no storage: start blank */
  }
  return EMPTY_FORGE;
}

function saveDraft(p: Puzzle) {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(p));
  } catch {
    /* no storage: the draft lives only in memory */
  }
}

function App() {
  const [data, setData] = useState<InitResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<Mode | null>(null);
  // gauntlet.html and vigil.html open straight into those modes (the feed card's other buttons); game.html opens the
  // day's trial.
  const startView = document.body.dataset.mode === 'gauntlet' ? 'gauntlet' : document.body.dataset.mode === 'vigil' ? 'vigil' : 'play';
  const [view, setView] = useState<'play' | 'forge' | 'gauntlet' | 'vigil'>(startView);
  const [draft, setDraft] = useState<Puzzle>(loadDraft);
  const [proofWays, setProofWays] = useState(0);
  const toast = useToast();

  useEffect(() => {
    journey.ready();
    api
      .init()
      .then((d) => {
        setData(d);
        setMode(d.me.firstVisit && !d.me.solved ? 'warmup' : 'daily');
      })
      .catch((e: Error) => setErr(e.message));
  }, []);

  const merge = useCallback((d: Partial<Pick<InitResponse, 'me' | 'community'>>) => {
    setData((prev) => (prev ? { ...prev, ...d } : prev));
  }, []);

  const beginDaily = () => {
    setMode('daily');
    api.seen().catch(() => undefined);
    journey.interaction('warmup_done');
  };

  const changeDraft = (p: Puzzle) => {
    setDraft(p);
    saveDraft(p);
  };
  const openForge = () => {
    setView('forge');
    journey.interaction('forge_open');
  };
  const openGauntlet = () => {
    setView('gauntlet');
    journey.interaction('gauntlet_from_win');
  };
  const openVigil = () => {
    setView('vigil');
    journey.interaction('vigil_from_win');
  };
  const publish = async (actions: Action[], title: string) => {
    const res = await api.forge(draft, actions, title);
    journey.interaction('forge_posted');
    changeDraft(EMPTY_FORGE);
    toast.show('Your trial is posted. Opening it now.');
    navigateTo(res.url);
  };

  let body;
  if (err) {
    body = (
      <div className="center-msg">
        <Moon size={80} />
        <p>The moon is clouded over: {err}</p>
        <button className="btn primary" onClick={() => location.reload()}>
          Try again
        </button>
      </div>
    );
  } else if (!data || !mode) {
    body = (
      <div className="center-msg">
        <Moon size={80} />
        <p className="muted">Reading the omens…</p>
      </div>
    );
  } else if (view === 'gauntlet') {
    body = <GauntletRun data={data} toast={toast.show} onExit={() => setView('play')} />;
  } else if (view === 'vigil') {
    body = <VigilRun toast={toast.show} onExit={() => setView('play')} />;
  } else if (view === 'forge') {
    body = (
      <ForgeEditor
        initial={draft}
        onChange={changeDraft}
        onExit={() => setView('play')}
        onProve={(p, ways) => {
          changeDraft(p);
          setProofWays(ways);
          setMode('proof');
          setView('play');
        }}
      />
    );
  } else if (mode === 'proof') {
    body = (
      <Play
        key={`proof-${JSON.stringify(draft)}`}
        data={data}
        puzzle={draft}
        mode="proof"
        onData={() => undefined}
        onBeginDaily={beginDaily}
        toast={toast.show}
        proofWays={proofWays}
        onPublish={publish}
        onBackToForge={() => {
          setMode('daily');
          setView('forge');
        }}
      />
    );
  } else {
    body = (
      <Play
        key={mode}
        data={mode === 'daily' ? data : null}
        puzzle={mode === 'daily' ? data.puzzle : WARMUP}
        mode={mode}
        onData={merge}
        onBeginDaily={beginDaily}
        toast={toast.show}
        onForge={data.me.username ? openForge : undefined}
        onGauntlet={mode === 'daily' ? openGauntlet : undefined}
        onVigil={mode === 'daily' ? openVigil : undefined}
      />
    );
  }

  return (
    <>
      <div className="sky" />
      {body}
      {toast.msg && <div className="toast">{toast.msg}</div>}
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
