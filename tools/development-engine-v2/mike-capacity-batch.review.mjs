// Pure, dormant capacity ingestion boundary. No credentials, database writes or authorization.
// The caller must inject independently reviewed provider adapters and immutable scope pins.
// A response's flags are not proof of authenticity; only trusted server-side adapters may set them.
import { limits } from './mike-capacity.review.mjs';

const resources = Object.freeze(Object.keys(limits));
const counters = new Set(['requests', 'workflowSteps', 'browserMs']);
const age = 60_000;
const day = 86_400_000;
const utcStart = t => Math.floor(t / day) * day;
const integer = n => Number.isSafeInteger(n) && n >= 0;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const exactKeys = o => o && typeof o === 'object' &&
  Object.keys(o).length === resources.length && resources.every(k => own(o, k));
const stop = reason => Object.freeze({
  readyForLedgerReview: false, executionAuthorized: false, migrationAuthorized: false, reason,
});

export async function collectMikeCapacityBatch({readers, pinnedSources, now = Date.now} = {}) {
  try {
    if (!exactKeys(readers) || !exactKeys(pinnedSources) || typeof now !== 'function') return stop('configuration');
    // Snapshot the configuration before awaiting any adapter.
    const pins = {}, adapters = {};
    for (const resource of resources) {
      const p = pinnedSources[resource];
      if (typeof readers[resource] !== 'function' || !p ||
          typeof p.provider !== 'string' || !p.provider.trim() ||
          typeof p.scopeId !== 'string' || !p.scopeId.trim()) return stop('configuration');
      pins[resource] = Object.freeze({provider:p.provider, scopeId:p.scopeId});
      adapters[resource] = readers[resource];
    }
    const startedAt = now();
    if (!integer(startedAt)) return stop('clock');
    const periodStart = utcStart(startedAt);
    const rows = [];
    let lastClock = startedAt;
    for (const resource of resources) {
      const expectedPeriodStart = counters.has(resource) ? periodStart : null;
      const response = await adapters[resource](Object.freeze({resource, periodStart:expectedPeriodStart}));
      const readAt = now();
      if (!integer(readAt) || readAt < lastClock) return stop('clock');
      lastClock = readAt;
      const r = response;
      if (!r || r.resource !== resource || r.provider !== pins[resource].provider ||
          r.scopeId !== pins[resource].scopeId || r.scope !== 'account-wide' ||
          r.complete !== true || r.authoritative !== true || r.sampled !== false ||
          r.periodStart !== expectedPeriodStart) return stop('unverified ' + resource);
      // usedUpperBound must include all possible unobserved usage until validThrough,
      // not merely the last sampled count. Missing coverage must never default to zero.
      if (![r.used,r.usedUpperBound,r.observedAt,r.coveredThrough,r.validThrough].every(integer) ||
          r.usedUpperBound < r.used || r.coveredThrough > r.observedAt ||
          r.observedAt > readAt || r.coveredThrough < startedAt-age ||
          r.validThrough < readAt || r.validThrough < r.coveredThrough ||
          r.validThrough-r.coveredThrough > age ||
          (expectedPeriodStart !== null && r.coveredThrough < expectedPeriodStart))
        return stop('invalid coverage ' + resource);
      if (r.usedUpperBound > limits[resource]) return stop('ceiling ' + resource);
      rows.push(Object.freeze({resource,used:r.usedUpperBound,observedAt:r.coveredThrough,validThrough:r.validThrough}));
    }
    const finishedAt = now();
    if (!integer(finishedAt) || finishedAt < lastClock || finishedAt-startedAt > age ||
        utcStart(finishedAt) !== periodStart) return stop('collection window');
    if (rows.some(r=>r.observedAt>finishedAt || finishedAt-r.observedAt>age || r.validThrough<finishedAt))
      return stop('expired collection');
    const observedAt = Math.min(...rows.map(r=>r.observedAt));
    const validThrough = Math.min(...rows.map(r=>r.validThrough),periodStart+day-1);
    // A single batch; do not write these rows one by one. Downstream migration still needs review.
    return Object.freeze({readyForLedgerReview:true,executionAuthorized:false,migrationAuthorized:false,
      periodStart,observedAt,validThrough,rows:Object.freeze(rows.map(r=>Object.freeze({
        resource:r.resource,used:r.used,observedAt,
      })))});
  } catch {
    return stop('provider unavailable');
  }
}
