import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {createHash, generateKeyPairSync} from 'node:crypto';
import {copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {createGitHubIndependentRegistration} from './trusted-runtime/github-independent-registration.mjs';
import {createIndependentApprovalAgreement} from './trusted-runtime/independent-approval-agreement.mjs';
import {createSignedApprovalLookup} from './trusted-runtime/signed-approval-entry.mjs';

const manifestPath = 'tools/development-engine-v2/requests/batch-910-approval.json';
const sample = {
  batchId:'910', client:'mike',
  tasks:[{objective:'Append a synthetic comment', acceptance:'Verify the isolated fixture', dependsOn:[],
    execution:{mode:'approved-edits', base:'1'.repeat(40),
      edits:[{path:'src/admin/Settings.tsx',before:'fixture',after:'fixture\n// synthetic'}]}}],
};
const script = name => fileURLToPath(new URL(name, import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'alpha-intake-'));
  t.after(() => rmSync(cwd, {recursive:true,force:true}));
  const node = (name, ...args) => spawnSync(process.execPath, [script(name), ...args], {cwd,encoding:'utf8'});
  const git = (...args) => execFileSync('git', args, {cwd,encoding:'utf8'}).trim();
  const read = path => JSON.parse(readFileSync(join(cwd,path),'utf8'));
  writeFileSync(join(cwd,'input.json'), JSON.stringify(sample));
  git('init','-q');
  mkdirSync(join(cwd,'tools/development-engine-v2/requests'),{recursive:true});
  return {cwd,node,git,read};
}

function commitManifest(f) {
  assert.equal(f.node('assignment-intake-cli.mjs','input.json','draft.json').status,0);
  assert.equal(f.node('assignment-intake-handoff.mjs','manifest','draft.json',manifestPath).status,0);
  f.git('add',manifestPath);
  f.git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Synthetic manifest');
  return f.git('rev-parse','HEAD');
}

test('intake CLI prepares an unauthorized draft and preserves existing output', t => {
  const f = fixture(t);
  assert.notEqual(f.node('assignment-intake-cli.mjs','input.json').status,0);
  assert.equal(f.node('assignment-intake-cli.mjs','input.json','draft.json').status,0);
  const d = f.read('draft.json');
  assert.equal(d.status,'draft-only');
  assert.equal(d.authorizationRequired,true);
  assert.equal(d.manifest.policy.productionAllowed,false);
  assert.notEqual(f.node('assignment-intake-cli.mjs','input.json','draft.json').status,0);
  assert.deepEqual(f.read('draft.json'),d);
});

test('handoff rejects fabricated status, mutable refs and mismatched immutable content', t => {
  const f = fixture(t);
  const commit = commitManifest(f);
  const cmd = (...args) => f.node('assignment-intake-handoff.mjs', ...args);
  assert.notEqual(cmd('signing-request','draft.json','request.json','HEAD').status,0);
  const draft = f.read('draft.json');
  writeFileSync(join(f.cwd,'false.json'),JSON.stringify({...draft,status:'approved'}));
  assert.notEqual(cmd('manifest','false.json','manifest.json').status,0);
  draft.manifest.tasks[0].objective = 'Altered objective';
  writeFileSync(join(f.cwd,'changed.json'),JSON.stringify(draft));
  const rejected = cmd('signing-request','changed.json','request.json',commit);
  assert.notEqual(rejected.status,0);
  assert.match(rejected.stderr,/Committed manifest does not match draft/);
});

test('synthetic handoff prepares protected files and verifies independent signed agreement', async t => {
  const f = fixture(t);
  const commit = commitManifest(f);
  const command = () => f.node('assignment-intake-handoff.mjs','signing-request','draft.json','request.json',commit);
  assert.equal(command().status,0);
  const request = f.read('request.json');
  assert.notEqual(command().status,0);
  assert.equal(request.authorizationRequired,true);
  assert.equal(request.manifest.commit,commit);
  assert.equal(request.signer.environment,'alpha-v2-signing');
  const registration = request.files['approvals/910.json'];
  const workflow = request.files['.github/workflows/protected-batch-910-signing.yml'];
  assert.match(workflow,/workflow_dispatch:/);
  assert.match(workflow,/if: github.ref == 'refs\/heads\/main'/);
  assert.match(workflow,/contents: read/);
  assert.match(workflow,/environment: alpha-v2-signing/);
  assert.match(workflow,/secrets\.ALPHA_V2_SIGNING_PRIVATE_KEY/);
  const {privateKey,publicKey} = generateKeyPairSync('ed25519');
  const testFingerprint = createHash('sha256').update(publicKey.export({type:'spki',format:'der'})).digest('hex');
  mkdirSync(join(f.cwd,'approvals'));
  mkdirSync(join(f.cwd,'signer'));
  writeFileSync(join(f.cwd,'approvals/910.json'),registration);
  for (const name of ['approval-signing.mjs','signed-approval-entry.mjs']) {
    copyFileSync(script('./trusted-runtime/'+name),join(f.cwd,'signer',name));
  }
  const step = workflow.split("<<'NODE'\n")[1].split('\n          NODE')[0].split('\n').map(line=>line.slice(10)).join('\n');
  const run = body => spawnSync(process.execPath,['--input-type=module'],{
    cwd:f.cwd,encoding:'utf8',input:body,
    env:{...process.env,SIGNER_PRIVATE_KEY:privateKey.export({type:'pkcs8',format:'pem'}),GITHUB_STEP_SUMMARY:join(f.cwd,'summary.json')},
  });
  assert.notEqual(run(step).status,0);
  const testStep = step.replace(/assert.equal\(fingerprint, '[a-f0-9]{64}'\);/,
    "assert.equal(fingerprint, '"+testFingerprint+"');");
  assert.equal(run(testStep).status,0);
  const entry = f.read('summary.json');
  const readIndependentCommit = createGitHubIndependentRegistration({readContents:async ({repository,ref,path})=>{
    assert.equal(repository,request.signer.repository);
    assert.equal(ref,'refs/heads/main');
    assert.equal(path,'approvals/910.json');
    return {type:'file',encoding:'base64',content:Buffer.from(registration).toString('base64')};
  }});
  const lookup = createSignedApprovalLookup({repository:entry.repository,publicKey,readEntry:async()=>entry});
  const readSignedApproval = async id => ({commit:await lookup(id),manifest:f.read(manifestPath)});
  const agree = createIndependentApprovalAgreement({readIndependentCommit,readSignedApproval});
  assert.equal((await agree('910')).commit,commit);
  await assert.rejects(createIndependentApprovalAgreement({
    readIndependentCommit:async()=>null,readSignedApproval,
  })('910'),/Independent approval missing/);
});
