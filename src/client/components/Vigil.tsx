import type { VigilRow, VigilStrikeResponse, VigilView } from '../../shared/vigil';
import { Moon } from './art';

const felled = (n: number) => `${n} felled`;
const lamps = (n: number) => `${n} ${n === 1 ? 'lamp' : 'lamps'}`;

const ENDING = { hero: 'A hero falls', lamps: 'The last lamp goes out', dawn: 'Dawn breaks' } as const;

function Board(props: { rows: VigilRow[] }) {
  if (props.rows.length === 0) return null;
  return (
    <>
      <h3>Longest vigils tonight</h3>
      <ol className="board-list">
        {props.rows.slice(0, 5).map((r, i) => (
          <li key={r.name}>
            <span className="rank">{i + 1}</span>
            <span className="nm">u/{r.name}</span>
            <span className="muted">
              {felled(r.felled)} · wave {r.wave}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function VigilIntro(props: { view: VigilView; onBegin: () => void; onExit: () => void }) {
  const { view } = props;
  const run = view.run;
  return (
    <div className="gauntlet-screen">
      <div className="gauntlet-card">
        <Moon size={64} />
        <h2 className="wordmark">The Vigil</h2>
        <p className="lede">
          One long night on one board. Each wave plays like a trial, but the board carries on: monsters that live walk
          and take new aim, and more come out of the dark as the night goes on. A lamp that goes out is gone. The vigil
          ends when a hero falls or the last lamp goes out. Fell as many as you can.
        </p>
        <p className="muted small">
          Every wave can be held: there is always a way to keep every hero standing and lose at most one lamp.
          Everyone starts the same night, and you get one vigil a night.
        </p>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={props.onBegin}>
            {run.wave > 1 ? `Go on: wave ${run.wave}, ${felled(run.felled)}` : 'Begin the vigil'}
          </button>
        </div>
        {!view.saved && <p className="muted small">Log in to keep your vigil and get on the board.</p>}
        <Board rows={view.board} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={props.onExit}>
            Back to today’s trial
          </button>
        </div>
      </div>
    </div>
  );
}

export function VigilSummary(props: { view: VigilView; onChalk: () => void; chalked: boolean; busy: boolean; onExit: () => void }) {
  const { view } = props;
  const run = view.run;
  const end = run.over ?? 'lamps';
  return (
    <div className="gauntlet-screen">
      <div className="gauntlet-card">
        <Moon size={64} />
        <h2 className="wordmark">{ENDING[end]}</h2>
        <p className="lede">
          {end === 'dawn' ? `You held all ${view.dawn} waves` : `You held to wave ${run.wave}`} and felled{' '}
          {run.felled} {run.felled === 1 ? 'monster' : 'monsters'}. A new night falls with tomorrow’s moon.
        </p>
        {view.saved && (
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn primary" disabled={props.busy || props.chalked} onClick={props.onChalk}>
              {props.chalked ? 'Chalk mark left' : 'Leave a chalk mark'}
            </button>
          </div>
        )}
        <Board rows={view.board} />
        {view.runs > 1 && <p className="muted small">{view.runs} redditors have kept tonight’s vigil.</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={props.onExit}>
            Back to today’s trial
          </button>
        </div>
      </div>
    </div>
  );
}

/** The sheet after a Strike in the Vigil. `res` is null when the server could not record it. */
export function VigilSheet(props: { res: VigilStrikeResponse | null; onContinue: (v: VigilView) => void; onReload: () => void }) {
  const { res } = props;
  if (!res) {
    return (
      <div className="sheet-backdrop">
        <div className="sheet" role="dialog" aria-label="Result">
          <h2>That wave was not saved</h2>
          <p className="lede">Reopen the vigil to carry on from where it stands.</p>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={props.onReload}>
              Reopen the vigil
            </button>
          </div>
        </div>
      </div>
    );
  }
  const v = res.view;
  const r = res.result;
  const run = v.run;
  if (run.over) {
    return (
      <div className="sheet-backdrop">
        <div className="sheet" role="dialog" aria-label="Result">
          <h2 className="wordmark">{ENDING[run.over]}</h2>
          <p className="lede">
            {run.over === 'hero'
              ? 'A struck hero ends the vigil. '
              : run.over === 'lamps'
                ? 'With no lamp left to keep, the vigil ends. '
                : 'The night is over. '}
            {run.felled} {run.felled === 1 ? 'monster' : 'monsters'} felled in all.
          </p>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => props.onContinue(v)}>
              See your vigil
            </button>
          </div>
        </div>
      </div>
    );
  }
  const left = run.puzzle.lamps.length;
  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-label="Result">
        <h2 className="wordmark">Wave {run.wave - 1} held</h2>
        <p className="lede">
          {r.felled === 0 ? 'Nothing fell this wave' : `${r.felled} fell this wave`} ({run.felled} in all).{' '}
          {r.lampsOut === 0
            ? `${lamps(left)} still lit. `
            : `${r.lampsOut === 1 ? 'A lamp' : `${r.lampsOut} lamps`} went out: ${lamps(left)} left. `}
          {r.retreated > 0
            ? `${r.retreated === 1 ? 'One monster falls' : `${r.retreated} monsters fall`} back into the dark, so there is still a way through.`
            : r.arriving > 0
              ? `${r.arriving} more ${r.arriving === 1 ? 'comes' : 'come'} out of the dark.`
              : 'Nothing new comes this time.'}
        </p>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="btn primary" onClick={() => props.onContinue(v)}>
            Next wave
          </button>
        </div>
      </div>
    </div>
  );
}
