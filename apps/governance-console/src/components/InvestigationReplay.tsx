import { useState } from 'react';
import { type Review } from '../lib/demo';
import { appendInvestigation, inspectObservation, investigationReplay } from '../lib/investigation-replay';
import { readTreasuryNote } from '../lib/treasury-review';
import { REPOSITORY_URL } from '../lib/site';
import styles from './FundingDesk.module.css';

const code = REPOSITORY_URL + '/blob/main/apps/governance-console/src/lib/';
type Filter = 'All alerts' | keyof ReturnType<typeof investigationReplay>['groups'];

export function InvestigationReplay() {
  const [history, setHistory] = useState<Review[]>([]);
  const [filter, setFilter] = useState<Filter>('All alerts');
  const [id, setId] = useState('');
  const { alerts, groups, comparison } = investigationReplay(history);
  const rows = filter === 'All alerts' ? alerts : groups[filter].map(row => row.issue);
  const active = rows.find(row => row.id === id) ?? rows[0];
  const evidence = active && inspectObservation(active.id);
  const latest = groups['Latest handoffs'].find(row => row.issue.id === active?.id)?.handoff;
  const reviews = history.filter(row => row.issueId === active?.id);
  const schedules = comparison.data.input.arrivals;
  function record(action: Parameters<typeof appendInvestigation>[2]) {
    setHistory(appendInvestigation(history, active.id, action));
    setId(active.id);
    setFilter('All alerts');
  }
  return <section aria-label="Investigation queue" className={styles.developer}>
    <div>
      <h2>Who owns the next check?</h2>
      <p>Escalate Northstar’s conflicting schedules. Then acknowledge the alert with a newer note. Watch which handoff survives.</p>
      <div className={styles.queueFilters} role="group" aria-label="Filter loaded alerts">
        {(['All alerts', ...Object.keys(groups)] as Filter[]).map(name =>
          <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
            {name} <b>{name === 'All alerts' ? alerts.length : groups[name].length}</b>
          </button>)}
      </div>
      <div className={styles.queueRows} role="group" aria-label="Choose an alert">
        {rows.map(issue => <button key={issue.id} aria-pressed={issue.id === active.id} onClick={() => setId(issue.id)}>
          <b>{issue.entity}</b><span>{issue.backendStatus}</span>
          <small>{issue.id} · {issue.rule} · {issue.observed}</small>
        </button>)}
        {!active && <p>No matching alerts. Choose All alerts to continue.</p>}
      </div>
      <button className={styles.resetQueue} onClick={() => { setHistory([]); setId(''); setFilter('All alerts'); }}>Reset queue</button>
      <p>Synthetic records only. This exercise never contacts services, assigns work or resolves alerts.</p>
      <div className={styles.references}>
        {Object.entries({ 'Grouping rules': 'investigations.ts', 'Note comparison': 'treasury-review.ts',
          'Replay tests': 'investigation-replay.test.ts', 'Handoff tests': 'investigations.test.ts' }).map(([name, file]) =>
          <a key={file} href={code + file} target="_blank" rel="noopener noreferrer">{name} ↗</a>)}
      </div>
    </div>
    {active && <section className={styles.sources} aria-label="Selected alert">
      <h2>{active.title}</h2>
      <p><b>{active.id} · {active.observed}</b> against {active.threshold}</p>
      <p className={styles.observation}><b>{evidence.evidence[0]?.title ?? 'Missing reference'}</b>
        {active.evidenceRef && ' · ' + active.evidenceRef}<br/>
        {evidence.ledgerRecord ? evidence.evidence[1].detail + ' · Chain not verified.'
          : evidence.available ? 'The index lacks the original observation.' : 'No entry to request. Ask for an audit reference.'}</p>
      {active.id === comparison.data.alert.id && <>
        <p><b>10:10 UTC · Compare Treasury schedules</b></p>
        <p>{schedules.map(row => row.id + ' (€' + row.amount + 'm)').join(' and ')} both replace {schedules[0].supersedes}. The original 92% alert stays on record.</p>
        <button className={styles.return} onClick={() => record('compare')}>Escalate with comparison</button>
      </>}
      <p>Ordinary notes omit the comparison.</p>
      <div className={styles.queueFilters}>
        <button onClick={() => record('acknowledge')}>Acknowledge receipt</button>
        <button onClick={() => record('escalate')}>Escalate for evidence</button>
      </div>
      <div role="status" className={styles.currentNote}>
        <b>{active.backendStatus} · {latest ? latest.data.decision : 'No current handoff'}</b>
        {latest ? <p>Suggested owner · {latest.data.owner}. {latest.data.task}</p>
          : reviews.length > 0 && <p>The latest note has no schedule. Earlier reviews remain in history.</p>}
      </div>
      <b>Review history · {reviews.length}</b>
      <ol className={styles.history}>{reviews.map((row,i) => {
        const handoff = readTreasuryNote(active, row.note);
        return <li key={row.at}>{i ? 'Earlier' : 'Latest'} · {row.at.slice(11,16)} UTC · {row.status}
          <p>{handoff ? handoff.data.decision + ' · ' + handoff.data.owner : row.note}</p>
        </li>;
      })}</ol>
    </section>}
  </section>;
}
