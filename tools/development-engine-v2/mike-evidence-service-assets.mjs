export function makeMikeVersionAssets(binding) {
  if (typeof binding?.readIdentity !== 'function' || typeof binding?.readAsset !== 'function') throw Error('Private visual asset binding required');
  return async function openVersionAssets({commit,version}) {
    if (!/^[a-f0-9]{40}$/.test(commit ?? '') || typeof version !== 'string' || !version.trim()) throw Error('Exact asset identity required');
    async function verify() {
      const identity = await binding.readIdentity();
      if (identity?.scope !== 'private-admin-visual-assets' || identity.version !== version) throw Error('Private asset version mismatch');
    }
    await verify();
    return {commit,version,versionPinned:true,async readAsset(path) {
      if (typeof path !== 'string' || (path !== '/admin/index.html' && !/^\/assets\/[A-Za-z0-9_-]{1,120}\.(css|js)$/.test(path))) throw Error('Private asset path rejected');
      // Opening identity and each completed asset read are verified; the
      // response itself must also carry the exact pinned version.
      const response = await binding.readAsset({path,version});
      const type = path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : 'application/javascript';
      if (response?.status !== 200 || response.headers.get('x-alpha-visual-version') !== version || response.headers.get('content-type')?.split(';')[0].trim() !== type) throw Error('Private asset response mismatch');
      const body = new Uint8Array(await response.arrayBuffer());
      if (!body.length || body.length > 16 * 1024 * 1024) throw Error('Private asset size rejected');
      await verify();
      return {type,body};
    }};
  };
}
