import type { Issue, Review } from './demo.ts';
import { readTreasuryNote } from './treasury-review.ts';

export function canCompare(issue: Issue) {
  return issue.rule === 'BASEL-M001' && issue.entity !== 'Entity not provided';
}

// The gateway returns newest-first history. An ordinary follow-up must not
// resurrect an earlier handoff as the current recommendation.
export function investigations(issues: Issue[], reviews: Review[]) {
  const latest = new Map<string, Review>();
  for (const review of reviews) if (!latest.has(review.issueId)) latest.set(review.issueId, review);
  const rows = issues.map(issue => {
    const review = latest.get(issue.id);
    return { issue, review, handoff: review && readTreasuryNote(issue, review.note) };
  });
  return {
    'Missing reference': rows.filter(row => !row.issue.evidenceRef?.trim()),
    'Treasury schedules': rows.filter(row => canCompare(row.issue)),
    'Escalated': rows.filter(row => row.issue.backendStatus === 'Escalated'),
    'Latest handoffs': rows.filter(row => row.handoff),
  };
}
