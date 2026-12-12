export function assignmentEvidencePrefix(assignmentId) {
  if (assignmentId !== '8019' && assignmentId !== '8020') throw Error('Unsupported evidence assignment');
  return 'alpha-v2/private-evidence/' + assignmentId;
}
