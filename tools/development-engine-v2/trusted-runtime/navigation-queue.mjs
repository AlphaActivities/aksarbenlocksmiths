const clients = new Set(['mike', 'juan', 'darcy']);

export async function inspectNavigationQueue({ client, sha }, { queueStatus, github }) {
  if (!clients.has(client) || !/^[a-f0-9]{40}$/.test(sha ?? '')) {
    throw Error('Candidate is outside the navigation scope');
  }
  const data = new TextEncoder().encode('crm-navigation-acceptance:v1:' + client + ':' + sha);
  const hash = await crypto.subtle.digest('SHA-256', data);
  const requestId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
  const row = await queueStatus(requestId);
  if (!row) return { requestId, status: 'unsubmitted' };
  if (row.client !== client) throw Error('Queue client mismatch');
  if (row.status === 'failed') return { requestId, status: 'exhausted' };
  if (row.status === 'verified') {
    if (row.result_sha !== sha) throw Error('Queue result commit mismatch');
    return { requestId, status: 'previously_verified' };
  }
  if (!['queued', 'running'].includes(row.status)) throw Error('Unexpected queue status');
  return { requestId, ...await github.qa({ client, sha }) };
}

