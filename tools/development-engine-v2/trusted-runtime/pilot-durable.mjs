import { executePilotStep, validatePilot } from '../batch-001-executor.mjs';

const requiredPorts = ['readDevelopment', 'verify', 'propose', 'submitCandidate',
  'readCandidateAcceptance', 'publishDevelopment', 'readVerifiedAcceptance', 'promoteStaging', 'readStagingDeployment'];
const once = { retries: { limit: 0, delay: '1 second' }, timeout: '60 seconds' };
const invocationPause = '65 seconds';
const sha = /^[a-f0-9]{40}$/;
const sha256 = /^[a-f0-9]{64}$/;

async function candidateDigest(candidate) {
  const entries = Object.entries(candidate).sort(([a], [b]) => a.localeCompare(b));
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(entries)));
  return Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join('');
}

export async function runDurablePilot({ manifest, queue, ports, step, firstPosition }) {
  validatePilot(manifest);
  if (!Number.isInteger(firstPosition) || firstPosition < 2 || firstPosition > 10 ||
      requiredPorts.some(name => typeof ports?.[name] !== 'function') ||
      typeof step?.do !== 'function' || typeof step?.sleep !== 'function') {
    throw Error('Incomplete Batch 001 runtime');
  }

  for (let position = firstPosition; position <= 10; position++) {
    const prefix = 'Batch 001 position ' + position + ': ';
    const DO = (name, fn) => step.do(prefix + name, once, fn);
    // A durable sleep separates high request phases into fresh Worker invocations.
    const yieldInvocation = name => step.sleep(prefix + name, invocationPause);
    if (position > firstPosition) await yieldInvocation('start next assignment');
    // claimExpected must roll back a claim of any other position in the same transaction.
    const claim = await DO('claim expected assignment', () => queue.claimExpected(position));
    if (!claim) return { status: 'idle', position };
    if (claim.batchId !== '001' || claim.client !== 'mike' || claim.position !== position ||
        claim.lease !== 'attempt-1') throw Error('Unexpected durable assignment claim');

    const snapshot = await DO('pin development source', () => ports.readDevelopment(position));
    const testCandidate = async input => {
      const digest = await candidateDigest(input.candidate);
      let receipt = input.savedReceipt;
      if (!receipt) {
        await yieldInvocation('yield before isolated candidate submission');
        receipt = await DO('submit isolated candidate for acceptance', () =>
          ports.submitCandidate({ position, base:input.base, candidate:input.candidate, digest }));
      }
      if (!sha.test(receipt?.sha ?? '') || !sha256.test(receipt?.digest ?? '') ||
          receipt.digest !== digest || receipt.base !== input.base) throw Error('Candidate receipt mismatch');
      // Each read and wait gets a stable, distinct workflow step ID.
      for (let poll = 0; poll < 20; poll++) {
        const qa = await DO('read candidate acceptance ' + poll, () =>
          ports.readCandidateAcceptance({ position, receipt }));
        if (qa?.status === 'pending') {
          if (poll < 19) await yieldInvocation('wait for acceptance ' + poll);
          continue;
        }
        if (qa?.status !== 'passed' || qa.sha !== receipt.sha || qa.digest !== digest ||
            qa.base !== input.base || qa.position !== position || !Number.isSafeInteger(qa.runId) ||
            qa.runId < 1 || JSON.stringify(qa.widths) !== '[390,820,1440]' ||
            qa.notificationsPassed !== true || !qa.evidence) throw Error('Candidate acceptance gate failed');
        return { passed: true, evidence: qa };
      }
      throw Error('Candidate acceptance did not finish within the poll limit');
    };
    const result = await executePilotStep({
      manifest, task: manifest.tasks[position - 1], base: snapshot.sha, files: snapshot.files,
      ports: {
        reuseCandidate: ports.reusePositionTwo
          ? base => DO('load preserved position 2 candidate', () => ports.reusePositionTwo(base))
          : undefined,
        propose: input => DO('generate bounded proposal', () => ports.propose({ position, ...input })),
        testCandidate,
        publishDevelopment: async input => {
          await yieldInvocation('yield before development publication');
          return DO('publish one accepted development candidate', () => ports.publishDevelopment(input));
        },
        verify: async input => {
          const verified = await DO('verify exact assignment result', () => ports.verify(input));
          if (![6, 8, 9].includes(position)) return verified;
          const qa = await testCandidate({ base: input.sha, candidate: {} });
          return { ...verified, evidence: { ...verified.evidence, acceptance: qa.evidence } };
        },
        readVerifiedAcceptance: base => DO('load staging acceptance evidence', () => ports.readVerifiedAcceptance(base)),
        deployStaging: async input => {
          await yieldInvocation('yield before private staging promotion');
          const promotion = await DO('promote verified candidate to private staging', () => ports.promoteStaging(input));
          if (promotion?.sha !== input.sha || !sha.test(promotion.stagingSha ?? '')) {
            throw Error('Staging promotion receipt mismatch');
          }
          for (let poll = 0; poll < 20; poll++) {
            const result = await DO('read staging deployment ' + poll, () => ports.readStagingDeployment(promotion));
            if (result?.status === 'pending') {
              if (poll < 19) await yieldInvocation('wait for staging deployment ' + poll);
              continue;
            }
            if (result?.verified !== true || result.sha !== promotion.sha || result.stagingSha !== promotion.stagingSha) {
              throw Error('Staging deployment receipt mismatch');
            }
            return result;
          }
          throw Error('Staging deployment did not finish within the poll limit');
        }
      }
    });
    // If any operation or its acknowledgement is uncertain, Workflow stops without
    // repeating the write or claiming a dependent assignment. Reconcile the receipt first.
    await DO('record durable completion', () => queue.finish(claim, { status: 'verified', evidence: result.evidence }));
  }
  return { status: 'verified', through: 10 };
}
