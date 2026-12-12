// Private build only. This command has no Cloudflare, GitHub or upload operations.
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const baseline = Object.freeze({
  version:'86e4c4f2-883a-4899-9369-3a6c0ccb3ff0',
  modules:Object.freeze({
    'worker.mjs':'daf44e878a94faf84d2bca1198729e5058b67433a4a35e7bfc05987bd6248f4e',
    'mike-diagnostic.mjs':'b4a2b6ed40a9dd71c30c31b0b62384a1a1522530ad65583eafcc5835731fc47c',
    'mike-hd-probe.mjs':'ac922608fbc532844ff6b40c8864191ad29ca6a28c6d810cc74a43ef0683ee11'
  })
});
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const extension = Buffer.from("\nexport { MikeEvidenceWorkflow } from './mike-evidence-live.mjs';\n");

const [archiveDirectory, reviewedEvidenceBundle, outputDirectory, ...extra] = process.argv.slice(2);
if (extra.length || !archiveDirectory || !reviewedEvidenceBundle || !outputDirectory ||
    resolve(archiveDirectory) === resolve(outputDirectory)) {
  throw Error('Expected baseline module directory, bundled evidence entry, and a fresh private output directory');
}
const modules = new Map();
for (const [name, expected] of Object.entries(baseline.modules)) {
  const bytes = await readFile(join(archiveDirectory,name));
  if (digest(bytes) !== expected) throw Error('Recovered live baseline hash differs: ' + name);
  modules.set(name,bytes);
}
const evidence = await readFile(reviewedEvidenceBundle);
if (!evidence.length) throw Error('Review evidence build is empty');
modules.set('worker.mjs',Buffer.concat([modules.get('worker.mjs'),extension]));
modules.set('mike-evidence-live.mjs',evidence);

await mkdir(outputDirectory,{mode:0o700});
const outputHashes = {};
for (const [name, bytes] of modules) {
  await writeFile(join(outputDirectory,name),bytes,{flag:'wx',mode:0o600});
  outputHashes[name] = digest(bytes);
}
await writeFile(join(outputDirectory,'review-manifest.json'),JSON.stringify({
  purpose:'private review only, no deployment authorization',
  baseline,
  mainModule:'worker.mjs',
  expectedExecutionFlag:'0',
  outputHashes
},null,2)+'\n',{flag:'wx',mode:0o600});
