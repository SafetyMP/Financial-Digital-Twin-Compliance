'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { fundingBrief, type Scenario } from '../lib/funding-brief';
import { HandoffCard } from './TreasuryHandoff';
import styles from './FundingDesk.module.css';

const cases = [
  ['single', '10:05', 'First update'],
  ['conflict', '10:07', 'Second update'],
  ['successor', 'What if', 'Second replaces first'],
] as const;

const reasons = {
  single: 'The first file replaces the meeting estimate. Projected outflows now equal liquid assets. Risk should reopen the review and keep the original alert.',
  conflict: 'Both files replace the meeting estimate. Neither replaces the other. Ask Treasury which one stands before the CFO acts on either figure.',
  successor: 'Only the replacement link changed. Now the second file explicitly replaces the first. Risk can cite the higher estimate and reopen the review.',
};

const amount = (value: number) => '€' + value + 'm';

export default function FundingDesk({ inspector }: { inspector: string }) {
  const [scenario, setScenario] = useState<Scenario>('conflict');
  const [choice, setChoice] = useState<number | null | undefined>(undefined);
  const draft = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (choice !== undefined) draft.current?.scrollIntoView({ block: 'nearest' });
  }, [choice]);

  const { handoff, latest, originalGap, lastFileGap, supportedGap } = fundingBrief(scenario);
  const { assets, original, arrivals } = handoff.data.input;
  const firstGap = Math.max(0, arrivals[0].amount - assets.amount);
  const options = firstGap === lastFileGap ? [firstGap, originalGap, null] : [lastFileGap, firstGap, null];
  return <section className={styles.desk} data-case-opening="finance" aria-labelledby="funding-question">
    <header className={styles.mast}>
      <strong><svg viewBox="0 0 36 30" width="36" height="30" aria-hidden="true">
        <path d="M1 26 12 4h11L12 26zm13 0L25 4h10L24 26z" fill="currentColor"/>
      </svg>Financial Digital Twin</strong>
      <span>Synthetic case</span>
    </header>
    <div className={styles.body}>
      <p className={styles.kicker}>Northstar Bank &nbsp; / &nbsp; Independent risk &nbsp; / &nbsp; 14 Nov</p>
      <h1 id="funding-question">How much is the bank short?</h1>
      <p className={styles.intro}>Treasury revised its <b>{amount(originalGap)} gap</b> forecast. Brief the CFO before she borrows. Too much costs interest. Too little could leave payments uncovered.</p>
      <div className={styles.grid}>
        <div>
          <div className={styles.tabs} role="group" aria-label="Replay Treasury updates">
            {cases.map(([key, time, label]) => <button key={key} aria-pressed={scenario === key}
              onClick={() => { if (scenario !== key) { setScenario(key); setChoice(undefined); } }}>
              <b>{time}</b>{label}
            </button>)}
          </div>
          <figure className={styles.ledger}>
            <figcaption>Projected net outflows <span>30 days of stress · EUR</span></figcaption>
            {[{ ...original, supersedes: null }, ...arrivals].map((row, i) => <div key={row.id} className={styles.entry}>
              <div><b>{i ? row.recordedAt.slice(11,16) + ' UTC' : '10:00 meeting'}</b><span>{row.id}</span></div>
              <div>
                <div className={styles.track} aria-hidden="true">
                  <div style={{ width: (row.amount / 120 * 100) + '%' }}/>
                  <span style={{ left: (assets.amount / 120 * 100) + '%' }}/>
                </div>
                <span>{row.supersedes ? 'Replaces ' + row.supersedes : 'Original forecast'}</span>
              </div>
              <strong>{amount(row.amount)}</strong>
            </div>)}
            <p>Liquid assets stay at <b>{amount(assets.amount)}</b> throughout.</p>
          </figure>
        </div>
        <div className={styles.paper} ref={draft}>
          <p className={styles.stamp}>Draft for the CFO &nbsp; / &nbsp; {latest.recordedAt.slice(11,16)} UTC</p>
          <h2>Which gap can you report?</h2>
          <div className={styles.options} role="group" aria-label="Proposed funding gap">
            {options.map(item => <button key={String(item)} aria-pressed={choice === item} onClick={() => setChoice(item)}>
              {item === null ? 'Withhold figure' : amount(item)}
            </button>)}
          </div>
          <div role="status" aria-atomic="true">
            {choice === undefined ? <p className={styles.hint}>Choose the figure you would use. The twin will check which file each update replaces and compare your brief with a simple “use the latest file” rule.</p> :
              <>
                <div className={styles.comparison}>
                  <p>Latest file alone<b>{amount(lastFileGap)}</b></p>
                  <p>After checking revisions<b>{supportedGap === null ? 'Withheld' : amount(supportedGap)}</b></p>
                </div>
                <p className={styles.outcome}><strong>{choice === supportedGap ? 'Your brief holds up.' : 'Revise the brief.'}</strong> {reasons[scenario]}</p>
              </>}
          </div>
          {choice !== undefined && <details key={scenario} className={styles.export}>
            <summary>Inspect and download the handoff</summary>
            <HandoffCard result={handoff}/>
          </details>}
        </div>
      </div>
      <footer>
        <p>All financial data is synthetic. Nothing is sent. This exercise cannot authorize funding.</p>
        <div><a href="#correction-brief">More briefing cases</a><Link href={inspector}>Original alert workspace</Link></div>
      </footer>
    </div>
  </section>;
}
