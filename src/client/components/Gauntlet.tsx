import { GAUNTLET_LIVES, GAUNTLET_TIERS, type GauntletRow, type GauntletStrikeResponse, type GauntletView } from '../../shared/gauntlet';
import { TIERS } from '../../shared/engine/generator';
import { Moon } from './art';

const lives = (n: number) => `${n} ${n === 1 ? 'life' : 'lives'}`;

/** The six floors as a row of moons: cleared, current, still ahead. */
function FloorTrack(props: { view: GauntletView }) {
  const { view } = props;
  return (
    <ol className="floor-track" aria-label={`Floor ${Math.min(view.floor + 1, view.floors)} of ${view.floors}`}>
      {GAUNTLET_TIERS.map((t, i) => (
        <li
          key={t}
          className={i < view.floor ? 'cleared' : i === view.floor && !view.over ? 'current' : i === view.floor && view.lives <= 0 ? 'fell' : ''}
          title={`${i + 1}. ${TIERS[t].moon} · ${TIERS[t].feel}`}
        >
          <span className="n">{i + 1}</span>
          <span className="feel">{TIERS[t].feel}</span>
        </li>
      ))}
    </ol>
  );
}

function Board(props: { rows: GauntletRow[]; floors: number }) {
  if (props.rows.length === 0) return null;
  return (
    <>
      <h3>Deepest runs today</h3>
      <ol className="board-list">
        {props.rows.slice(0, 5).map((r, i) => (
          <li key={r.name}>
            <span className="rank">{i + 1}</span>
            <span className="nm">u/{r.name}</span>
            <span className="muted">
              {r.floors >= props.floors ? `all ${props.floors} floors` : `floor ${r.floors + 1}`} · {lives(r.lives)}
            </span>
          </li>
        ))}
      </ol>
    </>
  );
}

export function GauntletIntro(props: { view: GauntletView; onBegin: () => void; onExit: () => void }) {
  const { view } = props;
  const resuming = view.floor > 0 || view.lives < GAUNTLET_LIVES;
  return (
    <div className="gauntlet-screen">
      <div className="gauntlet-card">
        <Moon size={64} />
        <h2 className="wordmark">The Gauntlet</h2>
        <p className="lede">
          Six trials in a row, climbing from the New Moon to the Broken Moon. There is no forecast here: you see where
          every monster strikes, but you read the outcome yourself. A failed Strike costs one of your three lives and
          you try that floor again. Everyone runs the same six today, and you get one run.
        </p>
        <FloorTrack view={view} />
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn primary" onClick={props.onBegin}>
            {resuming ? `Go on: floor ${view.floor + 1}, ${lives(view.lives)}` : 'Begin the run'}
          </button>
        </div>
        {!view.saved && <p className="muted small">Log in to keep your run and get on the board.</p>}
        <Board rows={view.board} floors={view.floors} />
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={props.onExit}>
            Back to today’s trial
          </button>
        </div>
      </div>
    </div>
  );
}

export function GauntletSummary(props: {
  view: GauntletView;
  onChalk: () => void;
  chalked: boolean;
  busy: boolean;
  onExit: () => void;
}) {
  const { view } = props;
  const fellOn = GAUNTLET_TIERS[view.floor];
  return (
    <div className="gauntlet-screen">
      <div className="gauntlet-card">
        <Moon size={64} />
        <h2 className="wordmark">{view.perfect ? 'The Gauntlet falls' : 'The run ends'}</h2>
        <p className="lede">
          {view.perfect
            ? `All ${view.floors} floors cleared with ${lives(view.lives)} left.`
            : `You reached floor ${view.floor + 1} of ${view.floors}, under the ${fellOn ? TIERS[fellOn].moon : 'moon'}.`}{' '}
          A new Gauntlet opens with tomorrow’s moon.
        </p>
        <FloorTrack view={view} />
        {view.saved && (
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn primary" disabled={props.busy || props.chalked} onClick={props.onChalk}>
              {props.chalked ? 'Chalk mark left' : 'Leave a chalk mark'}
            </button>
          </div>
        )}
        <Board rows={view.board} floors={view.floors} />
        {view.runs > 1 && <p className="muted small">{view.runs} redditors have run today’s Gauntlet.</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button className="btn ghost" onClick={props.onExit}>
            Back to today’s trial
          </button>
        </div>
      </div>
    </div>
  );
}

/** The sheet after a Strike in the Gauntlet. `res` is null when the server could not record it. */
export function GauntletSheet(props: {
  win: boolean;
  res: GauntletStrikeResponse | null;
  onContinue: (v: GauntletView) => void;
  onAdjust: (v: GauntletView) => void;
  onAgain: (v: GauntletView) => void;
  onReload: () => void;
}) {
  const { res } = props;
  if (!res) {
    return (
      <div className="sheet-backdrop">
        <div className="sheet" role="dialog" aria-label="Result">
          <h2>That strike was not saved</h2>
          <p className="lede">Reopen the run to carry on from where it stands.</p>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={props.onReload}>
              Reopen the run
            </button>
          </div>
        </div>
      </div>
    );
  }
  const v = res.view;
  if (res.win) {
    const next = GAUNTLET_TIERS[v.floor];
    return (
      <div className="sheet-backdrop">
        <div className="sheet" role="dialog" aria-label="Result">
          <h2 className="wordmark">{v.perfect ? 'The Gauntlet falls' : `Floor ${v.floor} cleared`}</h2>
          <p className="lede">
            {v.perfect
              ? `Every floor, ${lives(v.lives)} left. That is the whole run.`
              : `Next: floor ${v.floor + 1}, under the ${next ? TIERS[next].moon : 'moon'}. ${lives(v.lives)} left.`}
          </p>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn primary" onClick={() => props.onContinue(v)}>
              {v.perfect ? 'See your run' : 'Next floor'}
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="sheet-backdrop">
      <div className="sheet" role="dialog" aria-label="Result">
        <h2>{v.over ? 'The run ends' : 'A life lost'}</h2>
        <p className="lede">
          {v.over
            ? `Your last life fell on floor ${v.floor + 1}.`
            : `${lives(v.lives)} left. Read the red tiles again and take this floor once more.`}
        </p>
        <div className="row" style={{ marginTop: 16 }}>
          {v.over ? (
            <button className="btn primary" onClick={() => props.onContinue(v)}>
              See your run
            </button>
          ) : (
            <>
              <button className="btn primary" onClick={() => props.onAdjust(v)}>
                Adjust moves
              </button>
              <button className="btn" onClick={() => props.onAgain(v)}>
                Start over
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
