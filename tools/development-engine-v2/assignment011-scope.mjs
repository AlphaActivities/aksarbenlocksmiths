// Assignment 011 only. This guard does not authorize intake or publication.
// Call after independent manifest authorization and before browser acceptance.
export function assertAssignment011Candidate({base, expectedBase, candidate}) {
  if (!/^[a-f0-9]{40}$/.test(expectedBase ?? '') || base !== expectedBase)
    throw Error('Assignment 011 source mismatch');
  if (!candidate || Object.keys(candidate).length !== 1 ||
      !Object.hasOwn(candidate, 'src/admin/Settings.tsx') ||
      typeof candidate['src/admin/Settings.tsx'] !== 'string' ||
      !candidate['src/admin/Settings.tsx'].trim())
    throw Error('Assignment 011 candidate outside authorized Settings scope');
  return true;
}
