const origin = 'https://zkmpjxqalntloinlaxmh.supabase.co';
const bucket = 'alpha-v2-mike-evidence';
const probePath = /^diagnostics\/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\/(8018|8019|8020)\.json$/;

export function makeDiagnosticSupabaseClient(url, key, _options, fetcher = fetch) {
  if (url !== origin || !/^sb_publishable_[a-zA-Z0-9_-]+$/.test(key ?? '')) {
    throw Error('Private diagnostic project or key denied');
  }
  let token;
  const request = (path, init = {}) => fetcher(origin + path, {
    ...init, redirect: 'error', headers: {
      apikey: key, ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...init.headers
    }, signal: AbortSignal.timeout(6000)
  });
  const storageRequest = async (path, options) => {
    if (!probePath.test(path)) throw Error('Private diagnostic object path denied');
    const target = options ? 'object' : 'object/authenticated';
    return request(`/storage/v1/${target}/${bucket}/${path}`, options);
  };
  return {
    auth: {
      async signInWithPassword(credentials) {
        const response = await request('/auth/v1/token?grant_type=password', {
          method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(credentials)
        });
        if (!response.ok) return {error: true};
        const data = await response.json();
        if (!data.user?.id || typeof data.access_token !== 'string' || !data.access_token) {
          return {error: true};
        }
        token = data.access_token;
        return {data: {user: {id: data.user.id}, session: {access_token: token}}};
      }
    },
    storage: {
      from(name) {
        if (name !== bucket) throw Error('Private diagnostic bucket denied');
        return {
          async download(path) {
            const response = await storageRequest(path);
            if (response.ok) return {data: await response.blob()};
            const details = await response.json().catch(() => ({}));
            const wrappedNotFound = response.status === 400 && details?.statusCode === '404' &&
              details?.error === 'not_found' && details?.code === 'NoSuchKey';
            return {error: {status: response.status, statusCode: wrappedNotFound ? 404 : undefined,
              error: details?.error, message: details?.message}};
          },
          async upload(path, body, options) {
            const response = await storageRequest(path, {
              method: 'POST', body, headers: {
                'Content-Type': options.contentType, 'x-upsert': String(options.upsert),
                'Cache-Control': 'no-store'
              }
            });
            if (response.ok) return {data: true};
            const details = await response.json().catch(() => ({}));
            return {error: {status: response.status, error: details.error, message: details.message}};
          }
        };
      }
    }
  };
}
