import { execFileSync } from 'node:child_process';
import { lstat, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { validatePilotTestEnvelope } from './trusted-runtime/pilot-ci-adapter.mjs';

const app = resolve(process.argv[3] ?? '.');
const envelope = await validatePilotTestEnvelope(JSON.parse(await readFile(process.argv[2], 'utf8')));
const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8' });
if (git('rev-parse', 'HEAD').trim() !== envelope.base || git('status', '--porcelain').trim()) {
  throw Error('Unclean or nonmatching candidate base');
}

for (const [path, content] of Object.entries(envelope.files)) {
  const target = join(app, path);
  if (!(await lstat(target)).isFile()) throw Error('Candidate target is not a regular file');
  if (path.endsWith('.css') && envelope.position !== 3 && content !== await readFile(target, 'utf8')) {
    throw Error('Only position 3 may modify the stylesheet');
  }
  await writeFile(target, content);
}
const changed = git('diff', '--name-only').trim().split('\n').filter(Boolean);
if ([6,8,9].includes(envelope.position) && changed.length) throw Error('Acceptance-only tasks cannot modify files');
if (![6,8,9].includes(envelope.position) && (!changed.length ||
    changed.some(path => path !== 'src/admin/Settings.tsx' &&
      !(envelope.position === 3 && path === 'src/admin/admin.css')))) {
  throw Error('Candidate files do not match the assignment scope');
}
if (changed.includes('src/admin/admin.css')) {
  const extract = source => new Set(source.match(/#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)]*\)/gi) ?? []);
  const before = extract(git('show', 'HEAD:src/admin/admin.css'));
  const after = extract(await readFile(join(app, 'src/admin/admin.css'), 'utf8'));
  for (const color of after) if (!before.has(color)) throw Error('Candidate introduces a new palette value');
}
