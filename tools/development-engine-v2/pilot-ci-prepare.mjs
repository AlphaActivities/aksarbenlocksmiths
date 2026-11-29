import { execFileSync } from 'node:child_process';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { validatePilotTestEnvelope } from './trusted-runtime/pilot-ci-adapter.mjs';

const app = resolve(process.argv[3] ?? '.');
const envelope = await validatePilotTestEnvelope(JSON.parse(await readFile(process.argv[2], 'utf8')));
if (envelope.position !== 2) throw Error('No live browser gate for this assignment');
const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== envelope.base || git('status', '--porcelain').trim()) {
  throw Error('Unclean or nonmatching candidate base');
}

for (const [path, content] of Object.entries(envelope.files)) {
  const target = join(app, path);
  if (!(await lstat(target)).isFile()) throw Error('Candidate target is not a regular file');
  if (path.endsWith('.css') && content !== await readFile(target, 'utf8')) {
    throw Error('Position 2 must preserve the stylesheet');
  }
  await writeFile(target, content);
}
if (git('diff', '--name-only').trim() !== 'src/admin/Settings.tsx') {
  throw Error('Position 2 must change only the Settings component');
}
