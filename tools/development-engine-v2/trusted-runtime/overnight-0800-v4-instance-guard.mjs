// Only the previously signed exact assignment is permitted. The original
// instance ID was consumed by a Cloudflare REST payload-shape rejection before
// any durable step. This one explicit recovery ID is allowed without changing
// the signed grant, database claim, staging scope, or completion conditions.
const ids=Object.freeze([
 'alpha-v2-overnight-0800-v4',
 'alpha-v2-overnight-0800-v4-recovery-1'
]);
export function requireOvernight0800V4Instance(event){
 const payload=event?.payload;
 if(!ids.includes(event?.instanceId)||!payload||typeof payload!=='object'||
    Array.isArray(payload)||Object.keys(payload).length!==1||
    payload.assignmentId!=='8018')
  throw Error('Unapproved overnight v4 workflow request');
 return true;
}
