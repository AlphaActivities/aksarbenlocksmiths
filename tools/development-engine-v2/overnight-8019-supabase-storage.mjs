import {Buffer} from 'node:buffer';
import {createHash} from 'node:crypto';

import {assignmentEvidencePrefix} from './assignment-evidence-storage-keys.mjs';
const baseline = /^before\/[a-f0-9]{40}\/[a-f0-9-]{36}\/(390|820|1440)\.png$/;

function objectPath(key, prefix, assignmentId) {
  const path = typeof key === 'string' && key.startsWith(prefix) ? key.slice(prefix.length) : '';
  if (path !== 'receipt.json' && !baseline.test(path) && !/^images\/[a-f0-9]{64}\.png$/.test(path)) {
    throw Error('8019 storage path denied');
  }
  return {path: assignmentId === '8019' ? path : assignmentId + '/' + path, isBaseline: baseline.test(path)};
}

// Accept a server-side client scoped to the private evidence bucket.
export function makeAssignmentSupabaseStorage(storage, assignmentId) {
  const prefix = assignmentEvidencePrefix(assignmentId) + '/';
  if (typeof storage?.download !== 'function' || typeof storage?.upload !== 'function') {
    throw Error('Private Supabase Storage unavailable');
  }
  return {
    async get(key) {
      const {path, isBaseline} = objectPath(key, prefix, assignmentId);
      const {data, error} = await storage.download(path);
      if (error?.statusCode === 404 || error?.statusCode === '404') return null;
      if (error || !data) throw Error('Private evidence download failed');
      if (!isBaseline) return data;
      const bytes = Buffer.from(await data.arrayBuffer());
      const sha256 = bytes.subarray(0, 64).toString('ascii');
      if (!/^[a-f0-9]{64}$/.test(sha256)) throw Error('Invalid baseline checkpoint header');
      return {
        customMetadata: {sha256},
        arrayBuffer: async () => Uint8Array.from(bytes.subarray(64)).buffer
      };
    },
    async put(key, value, options) {
      const {path, isBaseline} = objectPath(key, prefix, assignmentId);
      if (options?.onlyIf?.etagDoesNotMatch !== '*') throw Error('Evidence uploads must be create only');
      let body = value;
      let contentType = options.httpMetadata?.contentType;
      if (isBaseline) {
        const sha = options.customMetadata?.sha256;
        if (!(value instanceof Uint8Array) || createHash('sha256').update(value).digest('hex') !== sha) {
          throw Error('Baseline checkpoint integrity mismatch');
        }
        body = Buffer.concat([Buffer.from(sha, 'ascii'), value]);
        contentType = 'application/octet-stream';
      }
      const {data, error} = await storage.upload(path, body, {contentType, upsert: false});
      if (error?.message === 'The resource already exists' || error?.error === 'Duplicate') return null;
      if (error || !data) throw Error('Private evidence upload failed');
      return data;
    }
  };
}

export function make8019SupabaseStorage(storage) {
  return makeAssignmentSupabaseStorage(storage, '8019');
}
