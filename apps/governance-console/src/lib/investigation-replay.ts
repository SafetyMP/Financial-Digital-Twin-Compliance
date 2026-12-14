import { issues, type Review } from './demo.ts';
import { investigations } from './investigations.ts';
import { normalizeEvidence } from './connected.ts';
import { exerciseHandoff, reviewCutoff } from './northstar-correction-packets.ts';
import { treasuryReview } from './treasury-review.ts';

// Isolated fixture responses. Only the liquidity alert has both a schedule
// packet and a linked observation. The other two exercise distinct gaps.
const [bank, concentration, payments] = issues;
const loaded = [
  { ...bank, evidenceRef: 'OBS-1042' },
  { ...concentration, evidenceRef: undefined },
  { ...payments, evidenceRef: 'OBS-1040' },
];
function comparison() {
  const input = exerciseHandoff('conflict').data.input;
  return treasuryReview(bank, input, 'reviewer');
}

export function investigationReplay(history: Review[]) {
  const alerts = loaded.map(issue => ({
    ...issue, backendStatus: history.find(row => row.issueId === issue.id)?.status ?? 'Open',
  }));
  const groups = investigations(alerts, history);
  return { alerts, groups, comparison: comparison() };
}

export function inspectObservation(id: string) {
  const issue = loaded.find(row => row.id === id);
  const ledgerRecord = issue?.id === bank.id;
  return normalizeEvidence({
    available: !!issue?.evidenceRef, ledgerRecord, message: 'Synthetic response',
    entry: issue?.evidenceRef ? { entryId: issue.evidenceRef, recordedAt: issue.detectedAt,
      ...(ledgerRecord && { payload: { alert: issue.id, observation: issue.observed } }) } : null,
  });
}

export function appendInvestigation(history: Review[], id: string, action: 'compare'|'acknowledge'|'escalate') {
  if (!loaded.some(row => row.id === id)) throw new Error('Choose a loaded alert.');
  if (action === 'compare' && id !== bank.id) throw new Error('Schedules belong to Northstar Bank only.');
  const row: Review = {
    issueId: id, status: action === 'acknowledge' ? 'Acknowledged' : 'Escalated',
    at: new Date(Date.parse(reviewCutoff) + (history.length + 1) * 60000).toISOString(),
    note: action === 'compare' ? comparison().note : action === 'acknowledge'
      ? 'Received for review. No resolution recorded.' : 'Request supporting evidence from the source team.',
  };
  return [row, ...history];
}
