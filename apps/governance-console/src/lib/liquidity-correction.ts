import { classifyLiquidity } from './liquidity-correction.generated.ts';

export type LiquidityScope = {
  entity: string;
  currency: string;
  asOf: string;
  horizonDays: number;
};
export type LiquidityRecord = LiquidityScope & {
  kind: 'assets' | 'outflows';
  id: string;
  supersedes: string | null;
  recordedAt: string;
  /** Integer millions in the scope currency, not an accounting data format. */
  amount: number;
};

type SourceSelection = { record: LiquidityRecord; problem?: never } |
  { record: null; problem: 'missing' | 'invalid' | 'conflicting-revisions' };

function canonicalTime(value: string) {
  const time = new Date(value);
  return Number.isFinite(time.getTime()) && time.toISOString() === value;
}

function selectRecord(
  records: readonly LiquidityRecord[], scope: LiquidityScope, kind: LiquidityRecord['kind'], cutoff: string,
): SourceSelection {
  const inScope = records.filter(row => row.kind === kind && row.entity === scope.entity &&
    row.currency === scope.currency && row.asOf === scope.asOf && row.horizonDays === scope.horizonDays);
  if (inScope.some(row => !canonicalTime(row.recordedAt))) return { record: null, problem: 'invalid' };
  const visible = inScope.filter(row => row.recordedAt <= cutoff)
    .sort((a, b) => a.recordedAt < b.recordedAt ? -1 : a.recordedAt > b.recordedAt ? 1 : 0);
  if (!visible.length) return { record: null, problem: 'missing' };
  const ids = new Set<string>();
  let previous: LiquidityRecord | null = null;
  for (const row of visible) {
    if (!row.id.trim() || ids.has(row.id) || !Number.isSafeInteger(row.amount) ||
        row.amount < 0 || (kind === 'outflows' && row.amount === 0)) {
      return { record: null, problem: 'invalid' };
    }
    if (row.supersedes !== (previous?.id ?? null) || (previous && previous.recordedAt >= row.recordedAt)) {
      return { record: null, problem: 'conflicting-revisions' };
    }
    ids.add(row.id);
    previous = row;
  }
  return { record: previous! };
}

function reviewAt(scope: LiquidityScope, cutoff: string, records: readonly LiquidityRecord[]) {
  const assets = selectRecord(records, scope, 'assets', cutoff);
  const outflows = selectRecord(records, scope, 'outflows', cutoff);
  const finding = classifyLiquidity(assets.record !== null && outflows.record !== null,
    assets.record?.amount ?? 0, outflows.record?.amount ?? 0);
  return {
    cutoff, finding,
    assets: assets.record,
    outflows: outflows.record,
    assetProblem: assets.problem ?? null,
    outflowProblem: outflows.problem ?? null,
    coveragePercent: assets.record && outflows.record ? assets.record.amount / outflows.record.amount * 100 : null,
  };
}

/** Synthetic, read-only worksheet. No adjudication or source verification occurs here. */
export function compareLiquidityReviews(
  scope: LiquidityScope, meetingCutoff: string, followUpCutoff: string, records: readonly LiquidityRecord[],
) {
  if (!canonicalTime(meetingCutoff) || !canonicalTime(followUpCutoff) || meetingCutoff > followUpCutoff) {
    throw new Error('Use ordered, canonical UTC review times.');
  }
  const meeting = reviewAt(scope, meetingCutoff, records);
  const followUp = reviewAt(scope, followUpCutoff, records);
  const disposition = followUp.finding === 'needs-evidence' ? 'request-evidence' :
    meeting.assets?.id !== followUp.assets?.id || meeting.outflows?.id !== followUp.outflows?.id ? 'reopen-review' : 'no-revision';
  return { scope, meeting, followUp, disposition } as const;
}
