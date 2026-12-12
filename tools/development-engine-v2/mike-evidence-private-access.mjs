const target = 'https://aksarben-admin-review.gta-alpha-activities.workers.dev/admin/';
export function makeMikePrivateAccess(env, fetcher = fetch) {
  if (env?.ALPHA_V2_MIKE_EVIDENCE_ENABLED !== '1') throw Error('Mike evidence execution disabled');
  return async function checkPrivateAccess() {
    const response = await fetcher(target, {method:'GET', redirect:'manual', credentials:'omit', headers:{'Cache-Control':'no-cache'}});
    try {
      if (response.status !== 302) return false;
      const location = response.headers.get('location');
      if (!location) return false;
      const url = new URL(location);
      return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
        /^[a-z0-9-]+\.cloudflareaccess\.com$/.test(url.hostname) &&
        url.pathname.startsWith('/cdn-cgi/access/login/');
    } finally { await response.body?.cancel(); }
  };
}
