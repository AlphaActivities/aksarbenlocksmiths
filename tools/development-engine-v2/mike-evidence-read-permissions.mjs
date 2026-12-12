const repoId = 1031468590;
const root = '/repos/AlphaActivities/aksarbenlocksmiths';
const allowed = new RegExp('^'+root+'/(?:actions/runs/[1-9][0-9]*(?:/jobs\\?per_page=100)?|commits/[a-f0-9]{40}/statuses\\?per_page=100)$');
export function verifyMikeEvidenceReadScope(permissions, repositories) {
  if (permissions?.actions !== 'read' || permissions?.statuses !== 'read' ||
      Object.keys(permissions).some(k => !['actions','statuses','metadata'].includes(k)) ||
      (permissions.metadata !== undefined && permissions.metadata !== 'read') ||
      repositories?.total_count !== 1 || repositories.repositories?.length !== 1 ||
      repositories.repositories[0].id !== repoId) throw Error('Dedicated Mike read-only evidence identity required');
}
export function makeMikeEvidenceReader(withReadInstallation) {
  if(typeof withReadInstallation !== 'function') throw TypeError('Authenticated read installation required');
  return async path => {
    if(typeof path !== 'string' || !allowed.test(path)) throw Error('Evidence path outside Mike scope');
    return withReadInstallation(async ({request,permissions,repositories}) => {
      verifyMikeEvidenceReadScope(permissions,repositories);
      return request(path,'GET');
    });
  };
}
