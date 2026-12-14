'use client';

import { useState } from 'react';
import type { Issue, Review } from '../lib/demo';
import { readTreasuryNote, treasuryReview, type TreasuryReview } from '../lib/treasury-review';
import styles from './TreasuryHandoff.module.css';

function dateText(iso: string) {
  return iso.replace('T', ' ').replace(':00.000Z', '').replace(/Z$/, '') + ' UTC';
}

function download(result: TreasuryReview) {
  const link = document.createElement('a');
  link.download = result.data.source === 'exercise' ? 'northstar-handoff.json' : 'treasury-handoff.json';
  link.href = URL.createObjectURL(new Blob([result.note], { type: 'application/json' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function HandoffCard({ result }: { result: TreasuryReview }) {
  const { alert, decision, owner, task, input, source } = result.data;
  const { meeting, followUp } = result.review;
  return <div className={styles.record} data-testid="treasury-handoff">
    <span className={styles.caption}>{source === 'exercise' ? 'Fictional exercise' : 'Reviewer supplied'} · {alert.id}</span>
    <strong>{decision}</strong>
    <span>{alert.entity} · {input.asOf} · 30 days · {input.currency} millions</span>
    <span>Assets · {input.assets.id} · {input.assets.amount}m throughout</span>
    <div className={styles.entries}>
      {[meeting, followUp].map((row,i) => <div key={row.cutoff}>
        <b>{i ? 'Follow-up' : 'Meeting'} · {dateText(row.cutoff)}</b>
        <span>{row.outflows ? row.outflows.id + ' · ' + row.outflows.amount + 'm outflows' : 'No supported estimate'}</span>
        {row.coveragePercent !== null && <span>Coverage · {row.coveragePercent.toLocaleString('en-GB', { maximumFractionDigits: 8 })}%</span>}
      </div>)}
    </div>
    <details><summary>Trace each source</summary>
      <ul>
        {[input.assets, input.original, ...input.arrivals].map((row, i) =>
          <li key={row.id}><b>{row.id}</b> · {row.amount}m {i ? 'outflows' : 'assets'} · {dateText(row.recordedAt)}
            {i > 1 && <span>{input.arrivals[i - 2].entity} · names {input.arrivals[i - 2].supersedes} as predecessor</span>}
          </li>)}
      </ul>
    </details>
    <span><b>Next owner · {owner}</b><br/>{task}</span>
    <span className={styles.notice}>Suggested follow-up only. No assignment, notification or verification of source records.</span>
    <button type="button" onClick={() => download(result)}>Download handoff JSON</button>
  </div>;
}

export function ReviewNote({ issue, note, empty }: { issue?: Issue; note: string; empty: string }) {
  const result = issue && readTreasuryNote(issue, note);
  return result ? <HandoffCard result={result}/> : <p>{note || empty}</p>;
}

function SourceFields({ name, title, entity }: { name: string; title: string; entity?: string }) {
  return <fieldset><legend>{title}</legend>
    <label>Source ID<input name={name + 'Id'} maxLength={48} required/></label>
    <label>Amount in millions<input name={name + 'Amount'} type="number" min={name === 'asset' ? 0 : 1} step="1" max="999999999" required/></label>
    <label>Received (UTC)<input name={name + 'Time'} type="datetime-local" required/></label>
    {entity && <>
      <label>Issuing entity<input name={name + 'Entity'} maxLength={100} defaultValue={entity} required/></label>
      <label>Replaces source ID<input name={name + 'Previous'} maxLength={48} required/></label>
    </>}
  </fieldset>;
}

export function TreasuryEditor({ issue, disabled, save, cancel }: {
  issue: Issue; disabled: boolean; save: (status: Review['status'], note: string) => void; cancel: () => void;
}) {
  const [second, setSecond] = useState(false);
  const [result, setResult] = useState<TreasuryReview|null>(null);
  const [error, setError] = useState('');
  function invalidate() {
    setResult(null);
    setError('');
  }
  function preview(form: HTMLFormElement) {
    const data = new FormData(form);
    const field = (name: string) => String(data.get(name) ?? '').trim();
    const time = (name: string) => field(name) + ':00.000Z';
    const source = (name: string) => ({
      id: field(name + 'Id'), amount: Number(field(name + 'Amount')), recordedAt: time(name + 'Time'),
    });
    const arrival = (name: string) => ({
      ...source(name), entity: field(name + 'Entity'), supersedes: field(name + 'Previous'),
    });
    invalidate();
    try {
      setResult(treasuryReview(issue, {
        asOf: field('asOf'), currency: field('currency'), meeting: time('meeting'), followUp: time('followUp'),
        assets: source('asset'), original: source('original'),
        arrivals: second ? [arrival('first'), arrival('second')] : [arrival('first')],
      }, 'reviewer'));
    } catch (e) { setError(e instanceof Error ? e.message : 'Check the source records.'); }
  }
  return <form className={styles.editor} onInput={invalidate} onChange={invalidate}
    onSubmit={event => { event.preventDefault(); if (!disabled) preview(event.currentTarget); }}>
    <fieldset disabled={disabled}>
      <legend>Treasury handoff · {issue.entity}</legend>
      <p>Enter the source records for a 30-day review in whole millions. Use one position date and currency. Enter exact entity identifiers. A different entity is excluded. These entries do not change the alert reading.</p>
      <label>Position date<input name="asOf" type="date" required/></label>
      <label>Currency<select name="currency" required defaultValue=""><option value="">Choose currency</option><option>EUR</option><option>USD</option></select></label>
      <label>Meeting cutoff (UTC)<input name="meeting" type="datetime-local" required/></label>
      <label>Follow-up cutoff (UTC)<input name="followUp" type="datetime-local" required/></label>
      <SourceFields name="asset" title="Meeting · assets"/>
      <SourceFields name="original" title="Meeting · outflows"/>
      <SourceFields name="first" title="Incoming outflows" entity={issue.entity}/>
      <label className={styles.toggle}><input type="checkbox" checked={second} onChange={event => setSecond(event.target.checked)}/> Include another update</label>
      {second && <SourceFields name="second" title="Second update" entity={issue.entity}/>}
      <button type="submit" className="button secondary">Preview handoff</button>
      {error && <p role="alert">{error}</p>}
      {result && <>
        <div role="status">Draft ready. Review the evidence before saving.</div>
        <HandoffCard result={result}/>
        <p>Save this comparison as the review note. Your decision leaves the underlying issue open.</p>
        <div className="review-actions">
          <button type="button" className="button primary" onClick={()=>save('Acknowledged', result.note)}>Acknowledge with handoff</button>
          <button type="button" className="button secondary" onClick={()=>save('Escalated', result.note)}>Escalate with handoff</button>
        </div>
      </>}
      <button type="button" className="text-button" onClick={cancel}>Discard handoff and return to note</button>
    </fieldset>
  </form>;
}
