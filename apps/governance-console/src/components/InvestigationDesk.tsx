import { useMemo, useState } from 'react';
import type { Issue, Review } from '../lib/demo';
import { investigations } from '../lib/investigations';
import { REPOSITORY_URL } from '../lib/site';
import styles from './InvestigationDesk.module.css';

const guidance = {
  'Missing reference': 'No audit reference was supplied on this alert. Check the evidence before escalating. A reference alone would not verify a ledger entry.',
  'Treasury schedules': 'These liquidity alerts have a named subject. Open the review and choose Compare Treasury schedules with an empty note. Check both time cutoffs before saving.',
  'Escalated': 'Inspect the evidence or record a follow-up. Escalation records a decision without assigning a task or notifying a team.',
  'Latest handoffs': 'The most recent review contains a reproducible schedule comparison. The owner is a suggestion. Earlier comparisons remain in Review history.',
};

const tools = {
  alert: ['Reference', 'Search alerts and inspect a monitoring rule.'],
  audit: ['Reference', 'Look up ledger entries by rule and check the chain.'],
  graph: ['Reference', 'Explore Neo4j institutions and exposure layers. Twin explorer shows only the alert context.'],
  simulation: ['Scenario fixture', 'Run the deterministic adverse capital scenario against the seeded graph.'],
  report: ['Experimental', 'Validate sample reports. Submission needs compatible object storage. No regulatory filing.'],
};

export type Tool = { id: keyof typeof tools; label: string; url: string };

type Props = {
  issues: Issue[]; reviews: Review[]; consoles: Tool[];
  disabled: boolean; hasMore: boolean; loadMore: () => void;
  open: (id: string, tab: 'Review'|'Evidence') => void;
};

export function InvestigationDesk({ issues, reviews, consoles, disabled, hasMore, loadMore, open }: Props) {
  const groups = useMemo(() => investigations(issues, reviews), [issues, reviews]);
  const [focus, setFocus] = useState<keyof typeof guidance>(() =>
    groups.Escalated.length ? 'Escalated' : groups['Missing reference'].length ? 'Missing reference' : 'Treasury schedules');
  return <div className={styles.desk}>
    <section aria-label="Investigate loaded alerts" className="panel">
      <h2>Choose a follow-up</h2>
      <p>{issues.length} loaded alerts{hasMore && ' · More available'}. Groups can overlap and ignore queue filters. Opening an alert clears those filters.</p>
      <div role="group" aria-label="Investigation filters" className={styles.filters}>
        {(Object.keys(guidance) as (keyof typeof guidance)[]).map(name =>
          <button key={name} onClick={() => setFocus(name)} aria-pressed={focus===name}>{name} <b>{groups[name].length}</b></button>)}
      </div>
      <p role="status">{guidance[focus]}</p>
      {!groups[focus].length && !disabled && <p>No matches in the loaded alerts.</p>}
      {groups[focus].map(({issue, review, handoff}) => <article key={issue.id}>
        <div>
          <small>{issue.rule} · {issue.backendStatus}</small>
          <h3>{issue.entity}</h3>
          <p>{issue.observed} · {issue.id}</p>
          {review && <p>Latest review · {review.reviewedBy} · {review.at}</p>}
          {handoff && <p><b>{handoff.data.decision}</b> · Suggested owner · {handoff.data.owner}</p>}
        </div>
        <div className={styles.actions}>
          <button className="button secondary" disabled={disabled} onClick={() => open(issue.id,'Evidence')}>Inspect evidence</button>
          <button className="button primary" disabled={disabled} onClick={() => open(issue.id,'Review')}>Open review</button>
        </div>
      </article>)}
      {hasMore && <button className="button secondary" disabled={disabled} onClick={loadMore}>Load more issues</button>}
    </section>
    <section aria-label="Specialist consoles" className="panel">
      <h2>Specialist consoles</h2>
      <p>Separate local apps require the full development stack. Each opens in a new tab without passing issue data. Availability is unchecked.</p>
      {consoles.map(({id,label,url}) => <div className={styles.tool} key={id}>
        <a href={url} target="_blank" rel="noopener noreferrer">{label} ↗</a> <small>{tools[id][0]}</small>
        <p>{tools[id][1]}</p>
      </div>)}
      <details>
        <summary>Pipeline and experimental tools</summary>
        <p>Use the <a href={REPOSITORY_URL + '/blob/main/docs/quickstart.md'} target="_blank" rel="noopener noreferrer">stack guide</a> for change capture, Kafka, Flink and policy checks. Cedar access decisions and Zen rules run in separate services.</p>
        <p>The <a href={REPOSITORY_URL + '/tree/main/scripts'} target="_blank" rel="noopener noreferrer">development scripts</a> cover contagion, detection replay, draft policy checks and the optional OIDC overlay. The workspace still uses a configured reviewer.</p>
      </details>
    </section>
  </div>;
}
