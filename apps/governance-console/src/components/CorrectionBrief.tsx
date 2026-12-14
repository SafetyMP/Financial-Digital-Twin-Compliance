'use client';

import { useEffect, useRef, useState } from 'react';
import { HandoffCard } from './TreasuryHandoff';
import { exerciseHandoff, correctionPackets, formatCorrectionBrief, openingRecords, percentText, recommendations, reviewPacket, type CorrectionPacket } from '../lib/northstar-correction-packets';
import styles from './LiquidityCase.module.css';

const answers = {
  replace: 'Replace the original alert',
  'reopen-review': 'Keep the alert and reopen the review',
  'request-evidence': 'Ask Treasury to resolve the evidence',
  'no-revision': 'Keep the existing Northstar Bank review',
} as const;
type Answer = keyof typeof answers;

function ReceiverCheck({ packet }: { packet: CorrectionPacket }) {
  const result = exerciseHandoff(packet);
  const { review, data } = result;
  const [choice, setChoice] = useState('');
  const expected = review.followUp.outflows?.id ?? 'withhold';
  const sameAmount = review.meeting.coveragePercent === review.followUp.coveragePercent;
  const reason = expected === 'withhold' ? 'Both schedules name the original as predecessor. Ask Treasury to resolve the competing versions.' :
    review.disposition === 'no-revision' ? 'The new schedule belongs to a different entity. Keep the bank’s own source.' :
    sameAmount ? 'The percentage stayed the same. The source changed, so review the replacement.' :
    'The replacement belongs to this bank and names the original schedule. Preserve both records.';
  return <section className={styles.receiver} aria-labelledby="receiver-title">
    <h3 id="receiver-title">Take the next reviewer’s seat</h3>
    <p>As the {data.owner === 'Treasury analyst' ? 'Treasury analyst' : 'risk reviewer'} receiving this file, which outflow schedule can you cite for 10:10?</p>
    <div className={styles.briefButtons}>
      {[data.input.original, ...data.input.arrivals].map(row =>
        <button key={row.id} type="button" className={styles.correctionSecondary}
          aria-pressed={choice === row.id} onClick={() => setChoice(row.id)}>{row.id}</button>)}
      <button type="button" className={styles.correctionSecondary}
        aria-pressed={choice === 'withhold'} onClick={() => setChoice('withhold')}>Withhold the update</button>
    </div>
    <p role="status">{choice && <><b>{choice === expected ? 'Supported.' : 'Check the source again.'}</b> {reason}</>}</p>
    {choice && <HandoffCard result={result}/>}
  </section>;
}

export default function CorrectionBrief() {
  const [packet, setPacket] = useState<CorrectionPacket>('correction');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const decisionHeading = useRef<HTMLHeadingElement>(null);
  const outcomeHeading = useRef<HTMLHeadingElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const selected = correctionPackets[packet];
  const review = reviewPacket(packet);
  const recommendation = recommendations[review.disposition];
  const feedback = answer === review.disposition ? 'Your recommendation fits the records.' :
    answer === 'replace' ? 'Replacing the alert would erase what the CFO knew at 10:00.' :
    'That choice would not reflect what changed in this packet.';
  const sourceRows = <ul className={styles.correctionRecords} aria-label="Records received after the meeting">
    {selected.records.map(record => <li key={record.id}><b>{record.recordedAt.slice(11, 16)} UTC · {record.entity}</b>
      <span>€{record.amount}m in 30-day outflows. {record.id} names {record.supersedes} as the previous version.</span></li>)}
  </ul>;

  useEffect(() => {
    if (step === 2) decisionHeading.current?.focus();
    if (step === 3) outcomeHeading.current?.focus();
  }, [step]);

  function reset() {
    setAnswer(null);
    setStep(1);
  }

  function download() {
    const url = URL.createObjectURL(new Blob([formatCorrectionBrief(packet)], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'northstar-draft-brief-GOV-1042.txt';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return <section id="correction-brief" className={styles.section} aria-labelledby="correction-heading">
    <div className={styles.intro}>
      <p className={styles.eyebrow}>Independent risk · 10:10 UTC</p>
      <h2 id="correction-heading" tabIndex={-1}>The CFO’s follow-up</h2>
      <p>You review funding risk at Northstar Bank. At 10:00 the bank had €{openingRecords[0].amount} million in liquid assets against €{openingRecords[1].amount} million in projected outflows over 30 days of stress. Before the CFO arranges extra funding, check whether Treasury’s new records change that estimate.</p>
      <p className={styles.provenance}>Fictional case. Your choices don’t notify Treasury, clear the alert or move money.</p>
    </div>
    <div className={`${styles.handoff} ${styles.correction}`}>
      <ol className={styles.progress} aria-label="Briefing steps">
        {['Read the packet', 'Make the call', 'Check the brief'].map((label, i) => <li key={label} aria-current={step === i + 1 ? 'step' : undefined}><span>{i + 1}</span>{label}</li>)}
      </ol>
      <label htmlFor="correction-packet">Treasury packet</label>
      <select id="correction-packet" value={packet} onChange={event => {
        setPacket(event.target.value as CorrectionPacket);
        reset();
      }}>
        {Object.entries(correctionPackets).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
      </select>
      <p className={styles.original}><strong>10:00 meeting · GOV-1042</strong><span>{percentText(review.meeting.coveragePercent)} · Below the monitoring line</span></p>
      <button ref={openButton} type="button" hidden={step !== 1} className={styles.correctionPrimary} onClick={() => setStep(2)}>Open Treasury packet</button>
      {step === 2 && <>
        <h3 ref={decisionHeading} tabIndex={-1}>What would you tell the CFO?</h3>
        <p>Compare Treasury’s new records with the meeting’s €{openingRecords[0].amount}m in assets and €{openingRecords[1].amount}m in projected outflows for Northstar Bank. All figures apply to 14 November.</p>
        {sourceRows}
        <form onSubmit={event => { event.preventDefault(); if (answer) setStep(3); }}>
          <fieldset><legend>Your recommendation</legend>
            <div className={styles.answers}>{Object.entries(answers).map(([key, label]) => <label key={key}>
              <input type="radio" name="correction-answer" value={key} required checked={answer === key} onChange={() => setAnswer(key as Answer)} />{label}
            </label>)}</div>
          </fieldset>
          <button type="submit" className={styles.correctionPrimary}>Check my recommendation</button>
        </form>
      </>}
      {step === 3 && <section aria-labelledby="brief-output" className={styles.briefOutput}>
        <h3 id="brief-output" ref={outcomeHeading} tabIndex={-1}>Recommended brief</h3>
        <p><strong>{feedback}</strong>
          {' '}You chose: {answer && answers[answer]}.</p>
        <dl className={styles.briefCompare}>
          <div><dt>At 10:00 · What the meeting knew</dt><dd>{percentText(review.meeting.coveragePercent)}</dd><dd className={styles.briefSource}>{review.meeting.outflows?.id}</dd></div>
          <div><dt>At 10:10 · What the reviewer can use</dt><dd>{percentText(review.followUp.coveragePercent)}</dd><dd className={styles.briefSource}>{review.followUp.outflows?.id ?? 'Competing revisions'}</dd></div>
        </dl>
        <p><b>{recommendation.title}.</b> {recommendation.next}</p>
        <details className={styles.sourceDisclosure}><summary>Review the Treasury records</summary>{sourceRows}</details>
        <p>Next owner: <b>{recommendation.owner}</b></p>
        <ReceiverCheck key={packet} packet={packet}/>
        <details className={styles.sourceDisclosure}>
          <summary>What would make a pilot worthwhile?</summary>
          <p>Independent risk and Treasury compare this note with a versioned worksheet in a shadow review of the same cases. Measure unsupported updates, lost meeting history, and time to an accepted brief, including setup, training, and rework. Keep the worksheet if it is as reliable and less work. No pilot results are available.</p>
        </details>
        <div className={styles.briefButtons}>
          <button type="button" className={styles.correctionPrimary} onClick={download}>Download draft brief</button>
          <button type="button" className={styles.correctionSecondary} onClick={() => { reset(); requestAnimationFrame(() => openButton.current?.focus()); }}>Try this packet again</button>
        </div>
      </section>}
    </div>
  </section>;
}
