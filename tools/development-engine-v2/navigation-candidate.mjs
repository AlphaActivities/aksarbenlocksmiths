import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const targets = Object.freeze({
  mike: Object.freeze({
    repo: 'AlphaActivities/aksarbenlocksmiths',
    base: 'b7c0e23d9b7da28201a1b8dfdfcd2092f3710a03',
    paths: ['src/admin/Entrance.tsx', 'src/admin/main.tsx']
  }),
  juan: Object.freeze({
    repo: 'AlphaActivities/Rodents-Extermination',
    base: '613c744e46c2f4f1384283eabe7e1ea4e8c983b3',
    paths: ['preview/cloudflare/prepare.mjs', 'preview/cloudflare/notifications.tsx',
      'preview/cloudflare/mobile-nav.js', 'preview/cloudflare/notification-nav.css']
  }),
  darcy: Object.freeze({
    repo: 'AlphaActivities/Pulse-of-divinity',
    base: '1bd1b1eb2184ad43201421f2e47371db0ca65931',
    paths: ['preview/cloudflare/prepare.mjs', 'preview/cloudflare/notifications.tsx',
      'preview/cloudflare/mobile-nav.js', 'preview/cloudflare/notification-nav.css']
  })
});
const branch = 'dev/v2-crm-navigation';
const digest = value => createHash('sha256').update(value).digest('hex');

function checkout({ client, repository, base }, cwd) {
  const target = Object.hasOwn(targets, client) ? targets[client] : null;
  if (!target || repository !== target.repo || base !== target.base) {
    throw Error('Navigation candidate is outside the approved repository or base');
  }

  const env = {
    PATH: process.env.PATH,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0'
  };
  const git = (...args) => execFileSync('git', [
    '-c', 'core.hooksPath=/dev/null', '-c', 'core.fsmonitor=false', '-C', cwd, ...args
  ], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 512 * 1024 });
  const remote = git('config', '--local', '--get', 'remote.origin.url').trim();
  const url = 'https://github.com/' + target.repo;
  if (remote !== url && remote !== url + '.git') throw Error('Unexpected checkout origin');
  if (git('symbolic-ref', '--short', 'HEAD').trim() !== branch) throw Error('Unexpected checkout branch');
  if (git('status', '--porcelain', '--untracked-files=all').trim()) throw Error('Checkout must be clean');

  return { branch, git, target };
}

export function verifyNavigationCandidate({ client, repository, base, candidate }, cwd) {
  if (!/^[0-9a-f]{40}$/.test(candidate ?? '') || candidate === base) {
    throw Error('A distinct candidate commit is required');
  }

  const { git, target } = checkout({ client, repository, base }, cwd);
  if (git('rev-parse', 'HEAD').trim() !== candidate ||
      git('rev-list', '--parents', '-n', '1', candidate).trim() !== candidate + ' ' + base) {
    throw Error('Candidate is stale or is not a single commit on the approved base');
  }

  const changes = git('diff-tree', '--no-commit-id', '-r', '--no-renames', '--raw', '-z', base, candidate);
  const patch = git('diff', '--binary', '--no-ext-diff', '--no-textconv', base, candidate);
  const files = checkNavigationDiff(target.paths, changes, patch);
  return { client, repository, branch, base, candidate, files, patchSha256: digest(patch) };
}

export function checkNavigationDiff(paths, rawChanges, patch) {
  if (Buffer.byteLength(patch) > 24 * 1024) throw Error('Candidate exceeds the navigation patch limit');
  const changes = rawChanges.split('\0');
  if (changes.pop() !== '' || changes.length % 2 !== 0) throw Error('Malformed Git change list');
  const files = [];
  for (let index = 0; index < changes.length; index += 2) {
    const [oldMode, newMode, , , status] = changes[index].slice(1).split(' ');
    const path = changes[index + 1];
    if (oldMode !== '100644' || newMode !== '100644' || status !== 'M' || !paths.includes(path)) {
      throw Error('Candidate changes a file or file mode outside the navigation scope');
    }
    files.push(path);
  }
  if (!files.length) throw Error('Candidate is empty');
  return files;
}
