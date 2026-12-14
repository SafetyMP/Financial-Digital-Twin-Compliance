'use client';

import { useState, useEffect, useRef } from 'react';
import { exerciseHandoff, percentText } from '../lib/northstar-correction-packets';
import { fundingBrief, fundingOutcomes, pilotValue, replayCutoff, type Scenario } from '../lib/funding-brief';
import { REPOSITORY_URL } from '../lib/site';
import { HandoffCard } from './TreasuryHandoff';
import { InvestigationReplay } from './InvestigationReplay';
import { PlatformExplorer } from './PlatformExplorer';
import styles from './FundingDesk.module.css';

const cases = [
  ['single', '10:05', 'First update'],
  ['conflict', '10:07', 'Second update'],
  ['successor', 'What if', 'Second replaces first'],
] as const;

const reasons = {
  single: 'The first update replaces the original forecast. Available funds now cover projected payments exactly. Overwriting the alert would hide why the CFO considered borrowing.',
  conflict: 'Both updates replace the original forecast. Picking the newest email would present a disputed €18m gap as settled.',
  successor: 'The second update explicitly replaces the first. The same €18m now has a clear source. The CFO can use it to reassess funding.',
};

const amount = (value: number) => '€' + value + 'm';

const model = 'apps/governance-console/src/lib/';
const store = 'services/alert-service/internal/store/';

function SourceLink({ path, children }: { path?: string; children: string }) {
  return <a href={path ? REPOSITORY_URL + '/blob/main/' + path : REPOSITORY_URL}
    target="_blank" rel="noopener noreferrer">{children}</a>;
}

function CutoffReplay({ brief }: { brief: ReturnType<typeof fundingBrief> }) {
  const [view, setView] = useState('cutoff');
  const [cutoff, setCutoff] = useState(brief.latest.recordedAt);
  const panel = useRef<HTMLDetailsElement>(null);
  const { meeting, arrivals } = brief.handoff.data.input;
  const { records, followUp } = replayCutoff(brief, cutoff);
  return <details className={styles.technical} ref={panel}
    onToggle={event => { if (!event.currentTarget.open) { setCutoff(brief.latest.recordedAt); setView('cutoff'); } }}>
    <summary>Technical · Replay the evidence cutoff</summary>
    <div role="group" aria-label="Technical view" className={styles.modes}>
      <button aria-pressed={view === 'cutoff'} onClick={() => setView('cutoff')}>Evidence cutoff</button>
      <button aria-pressed={view === 'queue'} onClick={() => setView('queue')}>Investigation queue</button>
      <button aria-pressed={view === 'platform'} onClick={() => setView('platform')}>Explore the platform</button>
    </div>
    {view === 'queue' ? <InvestigationReplay/> : view === 'platform' ? <PlatformExplorer/> : <div className={styles.developer}>
    <div>
    <h2>Replay the bank’s source records</h2>
    <p>Move the UTC cutoff without changing your funding decision. This browser replay uses synthetic records and cannot authenticate them.</p>
    <div className={styles.actions} role="group" aria-label="Evidence cutoff">
      {[meeting, ...arrivals.map(row => row.recordedAt)].map(time =>
        <button key={time} aria-pressed={cutoff === time} onClick={() => setCutoff(time)}>{time.slice(11,16)} UTC</button>)}
    </div>
    <ul>
      {records.map(row => <li key={row.id}>
        <b>{row.recordedAt <= cutoff ? 'Received' : 'Pending'}</b> · {row.recordedAt.slice(11,16)} · {row.id} · {amount(row.amount)} {row.kind}
        {row.supersedes && ' · replaces ' + row.supersedes}
      </li>)}
    </ul>
    <div role="status" className={styles.record}>
      <b>{followUp.outflows ? followUp.outflows.id + ' · ' + percentText(followUp.coveragePercent) + ' coverage' : 'Withheld · competing revisions'}</b>
      <p>{followUp.outflows && followUp.assets
        ? amount(followUp.assets.amount) + ' available ÷ ' + amount(followUp.outflows.amount) + ' due. ' +
          (followUp.finding === 'below-line' ? 'Below the 100% monitoring line.' : 'Meets the 100% monitoring line.')
        : 'Two records name the same original. Neither can replace the other, so the calculation has no supported denominator.'}</p>
    </div>
    </div>
    <section className={styles.sources} aria-labelledby="source-title">
      <h2 id="source-title">Trace this result in code</h2>
      <p><SourceLink>Financial Digital Twin on GitHub ↗</SourceLink></p>
      <div className={styles.execution}>
        <p><b>01 · Browser input</b> &nbsp; <SourceLink path={model + 'funding-brief.ts'}>replayCutoff</SourceLink></p>
        <p>At {cutoff.slice(11,16)} UTC, {records.filter(row => row.recordedAt <= cutoff).length} of {records.length} records satisfy <code>recordedAt ≤ cutoff</code>.</p>
        <p><b>02 · Revision chain</b> &nbsp; <SourceLink path={model + 'liquidity-correction.ts'}>selectRecord</SourceLink></p>
        <p>Within each entity, currency, date and horizon, each revision must replace its immediate predecessor. Result <code>{followUp.outflowProblem ?? followUp.outflows?.id}</code>.</p>
        <p><b>03 · Classifier</b> &nbsp; <SourceLink path={'apps/governance-console/formal/LiquidityCorrection.lean'}>LiquidityCorrection.lean</SourceLink></p>
        <p>The <SourceLink path={model + 'liquidity-correction.generated.ts'}>generated TypeScript</SourceLink> checks qualified amounts against the 100% line. It returns <code>{followUp.finding}</code>.</p>
        <p><SourceLink path={model + 'funding-brief.test.ts'}>Cutoff and competing revision tests</SourceLink></p>
      </div>
      <div className={styles.connected}>
        <b>Connected persistence</b>
        <p>Both modes use <SourceLink path={model + 'treasury-review.ts'}>treasuryReview</SourceLink> to build the note. Only on a connected save does the <SourceLink path={'apps/governance-live/src/lib/gateway.ts'}>gateway</SourceLink> check the request. Then <SourceLink path={store + 'reviews.go'}>RecordReview</SourceLink> writes history and status in one PostgreSQL transaction. This replay makes no service calls.</p>
        <SourceLink path={store + 'reviews_test.go'}>Review retry and rollback tests</SourceLink>
      </div>
    </section>
    </div>}
    <button className={styles.return} onClick={() => {
      if (!panel.current) return;
      panel.current.open = false;
      panel.current.querySelector('summary')?.focus();
    }}>Return to the briefing</button>
  </details>;
}

function Pilot() {
  const [volume, setVolume] = useState(100);
  const [minutes, setMinutes] = useState(10);
  const [plan, setPlan] = useState('');
  const { netCapacity, breakEven } = pilotValue(volume, minutes);
  const money = new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const scale = Math.max(15000, netCapacity + 12000);
  return <section className={styles.pilot} aria-labelledby="pilot">
    <div>
    <p className={styles.kicker}>Investment decision · Year one</p>
    <h3 id="pilot">Which process would you fund?</h3>
    <p>Ask the risk director to time a second reviewer defending the figure. Compare today’s spreadsheet with a checklist and a shared review. Test a €12,000 pilot at €60 per hour. No time savings have been measured.</p>
    <div className={styles.inputs}>
      <label>Reviews per month <b>{volume}</b>
        <input type="range" min="10" max="250" step="10" value={volume}
          onChange={event => { setVolume(Number(event.target.value)); setPlan(''); }}/>
      </label>
      <label>Minutes freed per review <b>{minutes}</b>
        <input type="range" min="0" max="30" value={minutes}
          onChange={event => { setMinutes(Number(event.target.value)); setPlan(''); }}/>
      </label>
    </div>
    </div>
    <div className={styles.pilotChart}>
      <div>Estimated value of time <b>{money.format(netCapacity + 12000)}</b></div>
      <div className={styles.measure}><span style={{width: (netCapacity + 12000) / scale * 100 + '%'}}/></div>
      <div>Pilot cost <b>€12,000</b></div>
      <div className={styles.measure}><span style={{width: 12000 / scale * 100 + '%'}}/></div>
    <p className={styles.record} aria-live="polite">
      Break-even <b>{breakEven.toLocaleString('en-IE', { maximumFractionDigits: 1 })} minutes per review</b>
      <br/>Estimated value of freed time less pilot cost <b>{money.format(netCapacity)}</b>
    </p>
    </div>
    <div className={styles.actions} role="group" aria-label="Choose a workflow">
      {['Keep email', 'Test a checklist', 'Pilot shared reviews'].map(option =>
        <button key={option} aria-pressed={option === plan} onClick={() => setPlan(option)}>{option}</button>)}
    </div>
    {plan && <p role="status"><strong>{plan}.</strong> {plan === 'Keep email'
      ? 'Time a colleague reconstructing the original brief from the email trail. Count revisions accepted in error and valid updates delayed. Include time spent chasing Treasury.'
      : plan === 'Test a checklist' ? 'List the original figure, company, replacement reference and owner. Replay the disputed forecasts and count unsupported changes. Keep the checklist if it catches as many errors with less work.'
      : (netCapacity < 0 ? 'Time freed falls short of the pilot cost. ' : netCapacity === 0 ? 'Time freed just covers the pilot cost. ' : 'Time freed could exceed the pilot cost. ') +
        'Have Treasury compare uncovered payments and unused borrowing on the same cases. Choose the cheaper checklist if it protects payments equally well and reviewers can defend the figures just as quickly.'}</p>}
  </section>;
}

function SameCoverage() {
  const [packet, setPacket] = useState<'other-entity' | 'same-amount'>('other-entity');
  const [citation, setCitation] = useState('');
  const result = exerciseHandoff(packet);
  const { original, arrivals } = result.data.input;
  const update = arrivals[0];
  const supported = result.review.followUp.outflows?.id;
  return <details className={styles.trace}>
    <summary>Test a harder case · coverage stays at 92%</summary>
    <p>Try a different 10:10 review. The bank still has €92m against €100m due. Which schedule belongs in the brief?</p>
    <div className={styles.actions} role="group" aria-label="Change the sender">
      {(['other-entity', 'same-amount'] as const).map(value =>
        <button key={value} aria-pressed={value === packet} onClick={() => { setPacket(value); setCitation(''); }}>
          {value === 'other-entity' ? 'Northstar Leasing' : 'Northstar Bank'}
        </button>)}
    </div>
    <p>The 10:05 update from <b>{update.entity}</b> names the bank’s original forecast as its predecessor.</p>
    <div className={styles.actions} role="group" aria-label="Choose a source at 92%">
      {[original, update].map(row =>
        <button key={row.id} aria-pressed={row.id === citation} onClick={() => setCitation(row.id)}>
          {row === original ? 'Original' : 'Update'} · {row.id}
        </button>)}
    </div>
    {citation && <p role="status"><strong>{citation === supported ? 'Supported.' : 'Change the citation.'}</strong> {result.data.decision}. {packet === 'other-entity'
      ? 'The leasing company cannot revise the bank’s own forecast. Keep the original.'
      : 'The bank replaced its own schedule. Cite the new one even though the amount stayed the same.'}</p>}
  </details>;
}

function FundingChoice({ brief }: { brief: ReturnType<typeof fundingBrief> }) {
  const [funds, setFunds] = useState<number | null>(null);
  const { supportedGap } = brief;
  const uncertain = supportedGap === null;
  return <section className={styles.funding} aria-labelledby="funding-choice">
    <div className={styles.borrow}>
    <div>
    <p className={styles.kicker}>03 / 03 · CFO decision</p>
    <h3 id="funding-choice">Test a borrowing amount</h3>
    <p>{uncertain
      ? 'Risk withheld the update. As CFO, test the €8m meeting estimate against both possibilities while Treasury checks which forecast stands.'
      : 'Risk confirmed which forecast applies at ' + brief.latest.recordedAt.slice(11,16) + '. As CFO, compare borrowing for the original €8m gap with the revised gap of ' + amount(supportedGap) + '.'}</p>
    <div className={styles.actions} role="group" aria-label="Proposed borrowing">
      {[0, 8, 18].map(value => <button key={value} aria-pressed={funds === value}
        onClick={() => setFunds(value)}>{value ? 'Borrow ' + amount(value) : 'No borrowing'}</button>)}
    </div>
    </div>
    <div className={styles.exposure} role="status">
      <div className={styles.axis}><span>Still uncovered</span><span>Unused borrowing</span></div>
      {fundingOutcomes(brief, funds ?? 0).map(row => <div key={row.time}>
        <p>{uncertain ? 'If Treasury confirms ' : 'Using '}{row.time} · {amount(row.gap)} gap</p>
        <div className={styles.balance} aria-hidden="true">
          <span style={{ width: row.uncovered / 18 * 50 + '%' }}/>
          <span style={{ width: row.unused / 18 * 50 + '%' }}/>
        </div>
        <b>{row.unused ? amount(row.unused) + ' in unused borrowing' :
          row.uncovered ? amount(row.uncovered) + ' still uncovered' : 'The projected gap is exactly covered'}</b>
      </div>)}
      {funds === null && <p>Before borrowing · Choose an amount to compare.</p>}
    </div>
    </div>
    {funds !== null && <>
      <SameCoverage/>
      <Pilot key={funds}/>
    </>}
  </section>;
}

export default function FundingDesk() {
  const [scenario, setScenario] = useState<Scenario>('conflict');
  const [choice, setChoice] = useState<number | null | undefined>(undefined);
  const [citation, setCitation] = useState('');
  const draft = useRef<HTMLDivElement>(null);
  const finding = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (citation) finding.current?.scrollIntoView({ block: 'nearest' });
  }, [citation]);
  useEffect(() => {
    if (choice !== undefined) draft.current?.scrollIntoView({ block: 'nearest' });
  }, [choice]);

  const brief = fundingBrief(scenario);
  const { handoff, latest, originalGap, lastFileGap, supportedGap } = brief;
  const expected = handoff.review.followUp.outflows?.id ?? 'withhold';
  const { assets, original, arrivals } = handoff.data.input;
  const fork = arrivals.length === 2 && arrivals[1].supersedes === original.id;
  const firstGap = Math.max(0, arrivals[0].amount - assets.amount);
  const options = firstGap === lastFileGap ? [firstGap, originalGap, null] : [lastFileGap, firstGap, null];
  return <section className={styles.desk} data-case-opening="finance" aria-labelledby="funding-question">
    <div className={styles.body}>
      <header className={styles.mast}>
        <strong>
          <svg width="38" height="38" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="19" stroke="currentColor" fill="none"/>
            <path d="M20 3 23 16 37 20 23 23 20 37 17 23 3 20 17 16Z" fill="currentColor"/>
            <path d="M9 9 20 15 31 9 25 20 31 31 20 25 9 31 15 20Z" fill="none" stroke="currentColor"/>
          </svg>
          Northstar Bank
        </strong>
        <span>Financial Digital Twin</span>
        <CutoffReplay key={scenario} brief={brief}/>
      </header>
      <div className={styles.hero}>
        <div>
          <p className={styles.kicker}>Treasury &nbsp; / &nbsp; 14 November &nbsp; / &nbsp; Synthetic case</p>
          <h1 id="funding-question">How much is the bank short?</h1>
          <p className={styles.intro}>Treasury overwrites one spreadsheet. As independent risk reviewer, brief the CFO. Too much borrowing costs interest. Too little could delay payments.</p>
        </div>
        <aside className={styles.memo}>
          <svg viewBox="0 0 180 180" aria-hidden="true">
            {Array.from({length: 32}, (_, i) => <ellipse key={i} cx="90" cy="90" rx="87" ry="41" transform={'rotate(' + (i * 5.625) + ' 90 90)'}/>)}
          </svg>
          <b>10:00 meeting</b>
          <span>€{assets.amount} million available against €{original.amount} million due over 30 days of stress.</span>
          <strong>€{originalGap} million shortfall</strong>
        </aside>
      </div>
      <div className={styles.tabs} role="group" aria-label="Replay Treasury updates">
        {cases.map(([key, time, label]) => <button key={key} aria-pressed={scenario === key}
          onClick={() => { if (scenario !== key) { setScenario(key); setChoice(undefined); setCitation(''); } }}>
          <b>{time}</b> {label}
        </button>)}
      </div>
      <div className={styles.review}>
        <figure className={styles.ledger}>
          <figcaption><strong>Forecast history</strong><span>{arrivals.length === 1 ? '1 update' : fork ? '2 competing updates' : '2 linked updates'}</span></figcaption>
          <div className={styles.graph}>
            <svg viewBox={arrivals.length === 1 ? '0 0 60 200' : '0 0 60 300'} preserveAspectRatio="none" aria-hidden="true">
              <path d="M51 50 H34 Q25 50 25 60 V140 Q25 150 34 150 H51"/>
              <path d="M43 142 L51 150 43 158"/>
              {arrivals.length === 2 && <>
                <path d={fork ? 'M51 50 H14 Q5 50 5 60 V240 Q5 250 14 250 H51' : 'M51 150 H34 Q25 150 25 160 V240 Q25 250 34 250 H51'}/>
                <path d="M43 242 L51 250 43 258"/>
              </>}
              <circle cx="51" cy="50" r="4"/>
            </svg>
            {[{ ...original, supersedes: null }, ...arrivals].map((row, i) => {
              const gap = Math.max(0, row.amount - assets.amount);
              return <div key={row.id} className={styles.entry} data-cited={row.id === citation}>
                <div>
                  <b>{i ? row.recordedAt.slice(11,16) + ' update' : '10:00 original'}</b>
                  <small>{i ? 'Replaces ' + (row.supersedes === original.id ? '10:00' : '10:05') : 'Meeting record'}</small>
                </div>
                <div>
                  <strong>{amount(row.amount)}</strong> due
                  <div className={styles.track} aria-hidden="true">
                    <div style={{ width: Math.min(assets.amount, row.amount) / 110 * 100 + '%' }}/>
                    <span style={{ width: gap / 110 * 100 + '%' }}/>
                  </div>
                </div>
                <div><strong>{amount(gap)}</strong><small>gap</small></div>
              </div>;
            })}
          </div>
          <p className={styles.legend}><span>Available · {amount(assets.amount)}</span><span>Shortfall</span></p>
          <p className={styles.readout} aria-live="polite">{fork ? 'Two updates point back to 10:00. Which one can the bank rely on?' : arrivals.length === 1 ? 'The 10:05 forecast replaces the original. Later records are outside this cutoff.' : 'Only one reference changed. The 10:07 forecast now replaces the 10:05 update.'}</p>
        </figure>
        <div className={styles.paper} ref={draft}>
          <p className={styles.kicker}>{choice === undefined ? '01 / 03 · Risk review' : '02 / 03 · Source check'} &nbsp; · &nbsp; {latest.recordedAt.slice(11,16)} UTC</p>
          <h2>Which gap can you report?</h2>
          {choice === undefined && <p className={styles.instruction}>Keep the meeting record and link each correction. Pick a figure a colleague can verify.</p>}
          <div className={styles.options} data-chosen={choice !== undefined} role="group" aria-label="Proposed funding gap">
            {options.map(item => <button key={String(item)} aria-label={item === null ? 'Withhold figure' : amount(item)} aria-pressed={choice === item} onClick={() => { setChoice(item); setCitation(''); }}>
              <strong>{item === null ? 'Withhold figure' : amount(item)}</strong>
              <small aria-hidden="true">{item === null ? 'Ask Treasury' : item === 0 ? 'Fully covered' : 'Projected gap'}</small>
            </button>)}
          </div>
          {choice !== undefined && <section className={styles.stage} aria-labelledby="receiver">
            <h3 id="receiver">Receiving reviewer · Which forecast can you cite?</h3>
            <p>The 10:00 record shows a <b>{amount(originalGap)} gap</b>. The proposed brief {choice === null ? 'withholds the figure' : <>reports <b>{amount(choice)}</b></>}. Check the source independently before the CFO acts.</p>
            <details className={styles.trace}>
              <summary>Examine dates and replacement references</summary>
              <p>Northstar Bank · {handoff.data.input.asOf} · 30 days · cutoff {latest.recordedAt.slice(11,16)} UTC</p>
              <p>{original.id} · {amount(original.amount)} due · received {original.recordedAt.slice(11,16)} UTC</p>
              {arrivals.map(row => <p key={row.id}>{row.id} · {row.entity} · {amount(row.amount)} due · {row.recordedAt.slice(11,16)} UTC · replaces {row.supersedes}</p>)}
            </details>
            <div className={styles.actions} role="group" aria-label="Cite a forecast">
              {[original, ...arrivals].map((row, i) => <button key={row.id} aria-pressed={citation === row.id}
                onClick={() => setCitation(row.id)}>{i ? row.recordedAt.slice(11,16) + ' update' : '10:00 original'} · {amount(row.amount)}</button>)}
              <button aria-pressed={citation === 'withhold'} onClick={() => setCitation('withhold')}>Withhold update</button>
            </div>
          </section>}
        </div>
      </div>
      <div className={styles.finding} role="status" aria-atomic="true" ref={finding} data-testid="review-finding">
            {citation &&
              <>
                <div className={styles.comparison}>
                  <p>Latest email alone<b>{amount(lastFileGap)}</b></p>
                  <p>After checking revisions<b>{supportedGap === null ? 'Withheld' : amount(supportedGap)}</b></p>
                </div>
                <div>
                <p className={styles.outcome}><strong>{citation === expected ? 'Source check passed.' : 'Check the source again.'}</strong> {expected === 'withhold' ? 'No single revision supports an updated figure.' : 'Cite ' + expected + ' for the current estimate.'}</p>
                <p className={styles.outcome}><strong>{choice === supportedGap ? 'Your brief holds up.' : 'Revise the brief.'}</strong> {reasons[scenario]}</p>
                </div>
                <div className={styles.record}>
                  <p><strong>{handoff.data.decision}</strong> · Next owner · {handoff.data.owner}</p>
                  <p>{supportedGap === null
                    ? 'Escalate the conflict to Treasury for one confirmed forecast before borrowing.'
                    : 'Ask risk to compare the replacement with the original and update the funding lead.'}</p>
                  <p>A quick refresh would erase the 10:00 meeting’s <b>{amount(originalGap)} gap</b>. Keeping it beside {arrivals.length === 1 ? 'the revision' : 'both revisions'} lets a colleague explain why the CFO considered borrowing.</p>
                </div>
              </>}
          </div>
          {citation && <div className={styles.readMore}>
            <a href="https://github.com/SafetyMP/SafetyMP/blob/main/docs/lessons/finance.md" target="_blank" rel="noopener noreferrer">SafetyMP · What the CFO knew at 10:00 ↗</a>
          </div>}
          {citation && <details key={scenario} className={styles.trace}>
            <summary>Inspect the recommended handoff</summary>
            <HandoffCard result={handoff}/>
          </details>}
          {citation && citation !== expected && <p className={styles.hint}>Choose another source above to continue to the CFO.</p>}
          {citation === expected && <FundingChoice brief={brief}/>}
      <footer>
        <p>All financial data is synthetic. Nothing is sent. This exercise cannot authorize funding.</p>
      </footer>
    </div>
  </section>;
}
