import { executePilotStep, validatePilot } from './batch-001-executor.mjs';

const requiredPorts = ['readDevelopment', 'verify', 'propose', 'testCandidate',
  'publishDevelopment', 'readVerifiedAcceptance', 'deployStaging'];

export async function runPilot({ manifest, queue, ports }) {
  validatePilot(manifest);
  if (requiredPorts.some(port => typeof ports?.[port] !== 'function')) {
    throw Error('Batch 001 execution ports must be configured before claiming a task');
  }

  const claim = await queue.claim('001', 'mike');
  if (!claim) return { status: 'idle' };
  if (claim.batchId !== '001' || claim.client !== 'mike' ||
      !Number.isInteger(claim.position) || claim.position < 1 || claim.position > 10 ||
      typeof claim.lease !== 'string' || !claim.lease) throw Error('Invalid claim');

  let completion;
  try {
    const snapshot = await ports.readDevelopment();
    const result = await executePilotStep({
      manifest, task: manifest.tasks[claim.position - 1], base: snapshot.sha, files: snapshot.files, ports
    });
    completion = { status: 'verified', evidence: result.evidence };
  } catch {
    completion = { status: 'blocked', evidence: 'Execution or verification uncertain; reconcile before retry' };
  }

  // An unacknowledged completion may already have committed. Do not issue a second write.
  await queue.finish(claim, completion);
  return { status: completion.status, position: claim.position };
}
