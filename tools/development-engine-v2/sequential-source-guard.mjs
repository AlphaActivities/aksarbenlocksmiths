// Pure guard; caller must independently authenticate the staging receipt.
export function assertSequentialSource({position,sourceSha,previousReceipt}) {
 const sha = /^[a-f0-9]{40}$/;
 if (!Number.isInteger(position) || position < 1 || position > 300 || !sha.test(sourceSha ?? '')) throw Error('Invalid sequential source');
 if (position === 1) return true;
 if (previousReceipt?.position !== position - 1 || previousReceipt.status !== 'verified' || previousReceipt.staging?.state !== 'verified' || !sha.test(previousReceipt.staging.sha ?? '') || previousReceipt.staging.sha !== sourceSha) throw Error('Sequential source continuity rejected');
 return true;
}
