'use client';

import { useState, useEffect, useRef } from 'react';
import { exerciseHandoff, percentText } from '../lib/northstar-correction-packets';
import { fundingBrief, fundingOutcomes, pilotValue, replayCutoff, type Scenario } from '../lib/funding-brief';
import { HandoffCard } from './TreasuryHandoff';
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

function CutoffReplay({ brief }: { brief: ReturnType<typeof fundingBrief> }) {
  const [cutoff, setCutoff] = useState(brief.latest.recordedAt);
  const panel = useRef<HTMLDetailsElement>(null);
  const { meeting, arrivals } = brief.handoff.data.input;
  const { records, followUp } = replayCutoff(brief, cutoff);
  return <details className={styles.technical} ref={panel}
    onToggle={event => { if (!event.currentTarget.open) setCutoff(brief.latest.recordedAt); }}>
    <summary>Technical · Replay the evidence cutoff</summary>
    <p>Move the review time. Only records received by that instant can support this bank’s forecast. Your funding choices stay intact.</p>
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
    <p>Only the fixture’s receipt times and revision links are checked. This replay cannot authenticate bank records.</p>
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
  return <section className={styles.stage} aria-labelledby="pilot">
    <h3 id="pilot">Which process would you fund?</h3>
    <p>As CFO, weigh a €12,000 first-year pilot against time freed for other work at €60 per hour. Adjust these assumptions. No time savings have been measured.</p>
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
    <p className={styles.record} aria-live="polite">
      Break-even <b>{breakEven.toLocaleString('en-IE', { maximumFractionDigits: 1 })} minutes per review</b>
      <br/>Estimated value of freed time less pilot cost <b>{money.format(netCapacity)}</b>
    </p>
    <div className={styles.actions} role="group" aria-label="Choose a workflow">
      {['Keep email', 'Test a checklist', 'Pilot shared reviews'].map(option =>
        <button key={option} aria-pressed={option === plan} onClick={() => setPlan(option)}>{option}</button>)}
    </div>
    {plan && <p role="status"><strong>{plan}.</strong> {plan === 'Keep email'
      ? 'Measure how often a colleague reconstructs the correct source from email alone. Include time spent asking Treasury for missing context.'
      : plan === 'Test a checklist' ? 'Require the original figure, issuing company, replacement reference and next owner. Try the same disputed forecasts and count unsupported changes.'
      : (netCapacity < 0 ? 'Time freed falls short of the pilot cost. ' : netCapacity === 0 ? 'Time freed just covers the pilot cost. ' : 'Time freed could exceed the pilot cost. ') +
        'Compare against a checklist on identical cases. Track missed conflicts and reviewer time before committing to a rollout.'}</p>}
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
  const uncertain = brief.supportedGap === null;
  return <section className={styles.stage} aria-labelledby="funding-choice">
    <h3 id="funding-choice">CFO · Test a borrowing amount</h3>
    <p>{uncertain
      ? 'While Treasury resolves the conflict, test the effect of either forecast. Neither is confirmed.'
      : 'Compare proposed borrowing with the supported shortfall. Extra funds can cost interest. A remaining gap leaves payments exposed.'}</p>
    <div className={styles.actions} role="group" aria-label="Proposed borrowing">
      {[0, 8, 18].map(value => <button key={value} aria-pressed={funds === value}
        onClick={() => setFunds(value)}>{value ? 'Borrow ' + amount(value) : 'No borrowing'}</button>)}
    </div>
    {funds !== null && <>
      <div role="status" className={styles.record}>
        {fundingOutcomes(brief, funds).map(row => <p key={row.time}>
          {uncertain ? 'If Treasury confirms ' : 'Using '}{row.time} · {amount(row.gap)} gap<br/>
          <b>{row.unused ? amount(row.unused) + ' in unused borrowing' :
            row.uncovered ? amount(row.uncovered) + ' still uncovered' : 'The projected gap is exactly covered'}</b>
        </p>)}
      </div>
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
        <span>Financial Digital Twin<br/>Synthetic case · 14 Nov</span>
      </header>
      <h1 id="funding-question">How much is the bank short?</h1>
      <p className={styles.intro}>As independent risk reviewer, brief the CFO before she borrows. Too much costs interest. Too little could delay payments.</p>
      <p className={styles.memo}>
        <b>10:00 meeting</b> &nbsp; The bank has <b>€{assets.amount} million</b> available against <b>€{original.amount} million</b> due over 30 days of stress. Treasury has revised that <b>€{originalGap} million shortfall</b>.
      </p>
      <div className={styles.tabs} role="group" aria-label="Replay Treasury updates">
        {cases.map(([key, time, label]) => <button key={key} aria-pressed={scenario === key}
          onClick={() => { if (scenario !== key) { setScenario(key); setChoice(undefined); setCitation(''); } }}>
          <b>{time}</b> {label}
        </button>)}
      </div>
      <figure className={styles.ledger}>
        <figcaption>
          <strong>30-day forecast</strong>
          <div><span>Available · {amount(assets.amount)}</span><span>Shortfall</span></div>
        </figcaption>
        <div className={styles.headings} aria-hidden="true">
          <span>At the desk</span><span>Replaces</span><span>Net due</span><span>How much is covered?</span><span>Gap</span>
        </div>
        {[{ ...original, supersedes: null }, ...arrivals].map((row, i) => {
          const gap = Math.max(0, row.amount - assets.amount);
          const replaces = row.supersedes === original.id ? '10:00 original' : '10:05 update';
          return <div key={row.id} className={styles.entry}>
            <b>{i ? row.recordedAt.slice(11,16) + ' update' : '10:00 original'}</b>
            <span>{i ? <><em>Replaces </em>{replaces}</> : 'Meeting record'}</span>
            <strong>{amount(row.amount)}<em> due</em></strong>
            <div className={styles.track} aria-hidden="true">
              <div style={{ width: Math.min(assets.amount, row.amount) / 110 * 100 + '%' }}/>
              <span style={{ width: gap / 110 * 100 + '%' }}/>
            </div>
            <strong>{amount(gap)}<em> gap</em></strong>
          </div>;
        })}
      </figure>
      <div className={styles.paper} ref={draft}>
          <h2>Which gap can you report?</h2>
          <p className={styles.hint}>Decide what the CFO can use at {latest.recordedAt.slice(11,16)} and see who must act next.</p>
          <div className={styles.options} role="group" aria-label="Proposed funding gap">
            {options.map(item => <button key={String(item)} aria-pressed={choice === item} onClick={() => { setChoice(item); setCitation(''); }}>
              {item === null ? 'Withhold figure' : amount(item)}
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
          <div role="status" aria-atomic="true" ref={finding} data-testid="review-finding">
            {citation &&
              <>
                <div className={styles.comparison}>
                  <p>Latest file alone<b>{amount(lastFileGap)}</b></p>
                  <p>After checking revisions<b>{supportedGap === null ? 'Withheld' : amount(supportedGap)}</b></p>
                </div>
                <p className={styles.outcome}><strong>{citation === expected ? 'Source check passed.' : 'Check the source again.'}</strong> {expected === 'withhold' ? 'No single revision supports an updated figure.' : 'Cite ' + expected + ' for the current estimate.'}</p>
                <p className={styles.outcome}><strong>{choice === supportedGap ? 'Your brief holds up.' : 'Revise the brief.'}</strong> {reasons[scenario]}</p>
                <div className={styles.record}>
                  <p><strong>{handoff.data.decision}</strong> · Next owner · {handoff.data.owner}</p>
                  <p>{supportedGap === null
                    ? 'Escalate the conflict to Treasury for one confirmed forecast before borrowing.'
                    : 'Ask risk to compare the replacement with the original and update the funding lead.'}</p>
                  <p>The handoff keeps the 10:00 meeting’s <b>{amount(originalGap)} gap</b> and {arrivals.length === 1 ? 'the new forecast' : 'both updates'} together so the next reviewer can reconstruct the decision.</p>
                </div>
              </>}
          </div>
          {citation && <details key={scenario} className={styles.trace}>
            <summary>Inspect the recommended handoff</summary>
            <HandoffCard result={handoff}/>
          </details>}
          {citation && citation !== expected && <p className={styles.hint}>Choose another source above to continue to the CFO.</p>}
          {citation === expected && <FundingChoice brief={brief}/>}
        </div>
      <CutoffReplay key={scenario} brief={brief}/>
      <footer>
        <p>All financial data is synthetic. Nothing is sent. This exercise cannot authorize funding.</p>
      </footer>
    </div>
  </section>;
}
