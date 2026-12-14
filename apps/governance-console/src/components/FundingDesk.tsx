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
  single: 'The first update replaces the original forecast. Available funds now cover projected payments exactly. Reopen the review and keep the meeting record.',
  conflict: 'Both updates say they replace the original forecast. The later one never cancels the earlier update. Ask Treasury which forecast stands before the CFO borrows.',
  successor: 'The amounts are unchanged, but the second update now cancels the first. The CFO can use the higher estimate. Reopen the review and keep the meeting record.',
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
          onClick={() => { if (scenario !== key) { setScenario(key); setChoice(undefined); } }}>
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
          <p className={styles.hint}>Choose a figure for the {latest.recordedAt.slice(11,16)} briefing or ask Treasury to clarify.</p>
          <div className={styles.options} role="group" aria-label="Proposed funding gap">
            {options.map(item => <button key={String(item)} aria-pressed={choice === item} onClick={() => setChoice(item)}>
              {item === null ? 'Withhold figure' : amount(item)}
            </button>)}
          </div>
          <div role="status" aria-atomic="true">
            {choice !== undefined &&
              <>
                <div className={styles.comparison}>
                  <p>Latest file alone<b>{amount(lastFileGap)}</b></p>
                  <p>Twin checks replacements<b>{supportedGap === null ? 'Withheld' : amount(supportedGap)}</b></p>
                </div>
                <p className={styles.outcome}><strong>{choice === supportedGap ? 'Your brief holds up.' : 'Revise the brief.'}</strong> {reasons[scenario]}</p>
              </>}
          </div>
          {choice !== undefined && <details key={scenario} className={styles.export}>
            <summary>Inspect and download the handoff</summary>
            <HandoffCard result={handoff}/>
          </details>}
        </div>
      <footer>
        <p>All financial data is synthetic. Nothing is sent. This exercise cannot authorize funding.</p>
        <div><a href="#correction-brief">More briefing cases</a><Link href={inspector}>Original alert workspace</Link></div>
      </footer>
    </div>
  </section>;
}
