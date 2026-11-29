import assert from 'node:assert/strict';
import test from 'node:test';
import { createPilotInference } from './pilot-inference.mjs';
import { applyProposal } from './batch-001-executor.mjs';

const path = 'src/admin/Settings.tsx';
const base = 'a'.repeat(40);
const request = { base, objective: 'Improve the button label', files: { [path]: '<Button>Old</Button>' },
  anchors: [{ path, before: 'Old' }] };
const fake = edits => ({ run: async (_model, input) => {
  assert.equal(input.max_tokens, 512);
  return { response: JSON.stringify({ edits }) };
} });

test('produces an exact-base proposal limited to the selected excerpts', async () => {
  const propose = createPilotInference(fake([{ index: 0, after: 'New' }]));
  const result = await propose(request);
  assert.deepEqual(applyProposal(request.files, result, base), { [path]: '<Button>New</Button>' });
});

test('rejects foreign anchors and model-supplied paths', async () => {
  const propose = createPilotInference(fake([{ index: 0, after: 'New', path: '.github/workflows/deploy.yml' }]));
  await assert.rejects(propose(request), /model replacement/);
  await assert.rejects(propose({ ...request, anchors: [{ path: '.github/workflows/deploy.yml', before: 'Old' }] }),
    /anchor missing/);
});

test('refuses more than the excerpt budget before calling the model', async () => {
  const before = 'x'.repeat(3000);
  const propose = createPilotInference({ run: async () => assert.fail('inference should not run') });
  await assert.rejects(propose({ ...request, files: { [path]: before }, anchors: [{ path, before }] }), /budget/);
});

test('normalizes bounded plain, fenced and structured Workers AI results', async () => {
  const edits = [{ index: 0, after: 'New' }];
  for (const result of [
    JSON.stringify({ edits }), { response: { edits } },
    { response: '```json\n' + JSON.stringify({ edits }) + '\n```' }
  ]) {
    const proposal = await createPilotInference({ run: async () => result })(request);
    assert.deepEqual(applyProposal(request.files, proposal, base), { [path]: '<Button>New</Button>' });
  }
});
