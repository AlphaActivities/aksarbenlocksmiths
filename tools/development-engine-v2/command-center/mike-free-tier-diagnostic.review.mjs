// Review-only diagnostics. Never consumed by the live admission or settlement gate.
// Catalog bytes are instantaneous diagnostics, NOT provider billing-period usage,
// a future upper bound, a capacity reservation or execution authorization.
export const alphaDev = Object.freeze({organizationId:'fbdiqyhrqlgzafffknjp', projectId:'zkmpjxqalntloinlaxmh'});
const limits = Object.freeze({databaseBytes:500_000_000, storageBytes:1_000_000_000});
const internal = Object.freeze({databaseBytes:400_000_000, storageBytes:800_000_000});
const int = n => Number.isSafeInteger(n) && n >= 0;
const base = Object.freeze({executionAuthorized:false,migrationAuthorized:false,ledgerPublicationAuthorized:false,
 providerQuotaVerified:false,automaticRetry:false,settlementAuthorized:false});
const stop = reason => Object.freeze({...base,snapshotWithinInternalCaps:false,reason});
export function inspectMikeFreeTierSnapshot(input) {
 try {
  const {organization,projects,catalog,now}=input??{};
  if (!organization || organization.id!==alphaDev.organizationId || organization.plan!=='free' ||
      organization.tier!=='tier_free') return stop('free plan or scope not established');
  // A project list must come from an unfiltered, complete organization listing.
  if (!projects || projects.organizationId!==alphaDev.organizationId || projects.complete!==true ||
      !Array.isArray(projects.items) || projects.items.length!==1 ||
      projects.items[0]?.id!==alphaDev.projectId || projects.items[0]?.status!=='ACTIVE_HEALTHY')
    return stop('organization inventory changed or incomplete');
  if (!catalog || catalog.projectId!==alphaDev.projectId || !int(now) || !int(catalog.observedAt) ||
      catalog.observedAt>now || now-catalog.observedAt>60_000 ||
      ![catalog.databaseBytes,catalog.storageBytes,catalog.objectCount,catalog.unknownSizes].every(int) ||
      catalog.unknownSizes!==0 || (catalog.objectCount===0 && catalog.storageBytes!==0))
    return stop('catalog incomplete or stale');
  const rows=Object.freeze(Object.keys(limits).map(resource=>Object.freeze({
    resource,bytes:catalog[resource],publishedAllowanceBytes:limits[resource],
    internalCapBytes:internal[resource],withinInternalCap:catalog[resource]<internal[resource],
    kind:'instantaneous-catalog-diagnostic'
  })));
  return Object.freeze({...base,snapshotWithinInternalCaps:rows.every(r=>r.withinInternalCap),
    observedAt:catalog.observedAt,rows,reason:'period usage, concurrency and future coverage unverified'});
 } catch { return stop('invalid observation'); }
}
// Input comes from a trusted transport adapter's structured error, not arbitrary
// message text or an untrusted response body. Even explicit quota rejection is
// not terminal proof of what happened before the response reached the caller.
export function classifyMikeProviderStop(input) {
 const {provider,status,code}=input??{};
 let reason='ambiguous provider outcome', reviewHint='reconcile exact request and instance before any new decision';
 if(provider==='supabase'){
  if(status===402){reason='supabase fair use restriction';reviewHint='inspect free quota and service restriction';}
  else if(code==='25006'||code==='53100'){reason='supabase database write unavailable';reviewHint='inspect disk and read only state';}
  else if(status===429){reason='supabase rate limit';reviewHint='inspect provider rate and quota';}
 }
 if(provider==='cloudflare'){
  if(code===1027||code==='1027'){reason='cloudflare worker daily request limit';reviewHint='inspect next UTC period and provider usage';}
  else if(status===429){reason='cloudflare rate or browser limit';reviewHint='inspect exact quota and next UTC period if daily limit';}
 }
 return Object.freeze({...base,reason,reviewHint,holdReservation:true,requiresIndependentTerminalEvidence:true});
}
