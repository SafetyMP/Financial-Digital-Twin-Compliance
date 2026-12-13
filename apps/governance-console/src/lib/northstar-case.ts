import { minutesBetween } from './posting-clock.ts';
import type { ReviewAction, SourcePeriod } from './liquidity-handoff.ts';
export const options = [
  { amount: 100, label: 'Original estimate' },
  { amount: 92, label: 'Lower outflows' },
  { amount: 110, label: 'Higher outflows' },
] as const;
export type Sponsor = 'retain' | 'checklist' | 'linked';
export type Stage = 'snapshot' | 'calculation' | 'receipt' | 'review' | 'settlement';
export type Trial = 'early' | 'late';
export type Selection = {
  batch: 'release' | 'reserve' | null;
  receipt: 'late' | 'scheduled';
  line: 0 | 20 | 40;
  tick: number;
  orderId: 'margin' | 'securities' | 'batch';
  outflows: 100 | 92 | 110;
  period: SourcePeriod;
  action: ReviewAction | null;
  reviews: number;
  minutes: number;
  sponsor: Sponsor | null;
  stage: Stage;
  trial: Trial;
  checkpoint: '10:00' | '10:10';
};
export const defaults: Selection = {
  batch: null, receipt: 'late', line: 0, tick: 7, orderId: 'margin',
  outflows: 100, period: 'prior', action: null, reviews: 100, minutes: 12, sponsor: null,
  stage: 'snapshot', trial: 'early', checkpoint: '10:00',
};
function choice<T extends string | null>(raw: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.find(v => v === raw) ?? fallback;
}
function numberIn(raw: string | null, min: number, max: number, step: number, fallback: number) {
  if (!raw || !/^\d+$/.test(raw)) return fallback;
  const n = Number(raw);
  return n >= min && n <= max && (n - min) % step === 0 ? n : fallback;
}
export function readSelection(query: string): Selection {
  const params = new URLSearchParams(query);
  // A shared case has one value per selection. A repeated key resets only
  // that field, regardless of the order in which its values were supplied.
  const single = (key: keyof Selection) => {
    const values = params.getAll(key);
    return values.length === 1 ? values[0] : null;
  };
  const line = single('line');
  const outflows = single('outflows');
  return {
    batch: choice(single('batch'), ['release', 'reserve'], null),
    receipt: choice(single('receipt'), ['late', 'scheduled'], defaults.receipt),
    line: line === '40' ? 40 : line === '20' ? 20 : defaults.line,
    orderId: choice(single('orderId'), ['margin', 'securities', 'batch'], defaults.orderId),
    tick: numberIn(single('tick'), 0, 7, 1, defaults.tick),
    outflows: options.find(o => String(o.amount) === outflows)?.amount ?? defaults.outflows,
    period: choice(single('period'), ['matched', 'prior'], defaults.period),
    action: choice(single('action'), ['request', 'document', 'escalate'], null),
    reviews: numberIn(single('reviews'), 10, 250, 10, defaults.reviews),
    minutes: numberIn(single('minutes'), 0, 30, 1, defaults.minutes),
    sponsor: choice(single('sponsor'), ['retain', 'checklist', 'linked'], null),
    stage: choice(single('stage'), ['snapshot', 'calculation', 'receipt', 'review', 'settlement'], defaults.stage),
    trial: choice(single('trial'), ['early', 'late'], defaults.trial),
    checkpoint: choice(single('checkpoint'), ['10:00', '10:10'], defaults.checkpoint),
  };
}
export function queryFor(s: Selection) {
  const q = new URLSearchParams();
  for (const k of Object.keys(s) as (keyof Selection)[]) {
    if (s[k] !== null && s[k] !== defaults[k]) q.set(k, String(s[k]));
  }
  return q.size ? '?' + q.toString() : '';
}
export function posting(s: Selection) {
  const recorded = s.trial === 'late' ? '10:05' : '09:55';
  const age = minutesBetween(recorded, s.checkpoint);
  const available = age >= 0;
  return {recorded, age, available, comparable: available && s.period === 'matched'};
}
export function receiptText(s: Selection) {
  const day = s.period === 'matched' ? '14' : '13';
  return ['GOV-1042', 'EUR', 'asset=92m@14-Nov', 'outflows=' + s.outflows + 'm@' + day + '-Nov',
    'horizon=30d', 'posted=' + posting(s).recorded].join('|');
}
