// Bounded AI smoke proposal. No executable source changes are permitted.
export function validateSmokeComment(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9 .,]{7,119}$/.test(value)) {
    throw Error('Invalid synthetic comment');
  }
  return value;
}

export async function proposeSmokeComment({ ai, freePlanConfirmed, base, files }) {
  if (freePlanConfirmed !== true || typeof ai?.run !== 'function') throw Error('Free AI binding required');
  const path = 'src/admin/Settings.tsx';
  const source = files[path];
  if (typeof source !== 'string' || source.length < 256 || !source.endsWith('\n')) throw Error('Invalid pinned source');
  const result = await ai.run('@cf/qwen/qwen2.5-coder-32b-instruct', {
    messages: [{role:'system',content:'Return only one short ASCII sentence describing a synthetic notification browser test. Use letters, digits, spaces, periods and commas only.'},{role:'user',content:'Describe testing notification settings at viewport widths 390, 820 and 1440 pixels.'}],
    max_tokens: 64
  });
  const comment = validateSmokeComment(result?.response?.trim());
  const tail = source.slice(-256);
  if (source.indexOf(tail) !== source.lastIndexOf(tail)) throw Error('Ambiguous source anchor');
  return {base, edits:[{path,before:tail,after:tail+'\n// '+comment+'\n'}]};
}
