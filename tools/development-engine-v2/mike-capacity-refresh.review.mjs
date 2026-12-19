// Review only. Supply account-wide readers and an isolated telemetry writer.
import { collectMikeCapacity } from './mike-capacity-provider.review.mjs';

export function makeMikeCapacityRefresh({ readProvider, sql, now = Date.now }) {
  if (typeof sql?.begin !== 'function') throw new Error('missing telemetry transaction');
  return async function refresh() {
    const snapshots = await collectMikeCapacity({ readProvider, now });
    await sql.begin(async transaction => {
      await transaction`lock table engine_v2.mike_capacity_snapshot in share row exclusive mode`;
      const rows = await transaction`
        insert into engine_v2.mike_capacity_snapshot as current (resource, used, observed_at)
        select resource, used, to_timestamp("observedAt" / 1000.0)
        from jsonb_to_recordset(${JSON.stringify(snapshots)}::jsonb)
          as incoming(resource text, used bigint, "observedAt" bigint)
        where to_timestamp("observedAt" / 1000.0)
          between statement_timestamp() - interval '60 seconds' and statement_timestamp()
        on conflict (resource) do update
          set used = excluded.used, observed_at = excluded.observed_at
        where excluded.observed_at > current.observed_at
           or (excluded.observed_at = current.observed_at and excluded.used = current.used)
        returning resource
      `;
      if (rows.length !== snapshots.length) throw new Error('incomplete or superseded capacity refresh');
    });
  };
}
