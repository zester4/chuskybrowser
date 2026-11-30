/**
 * Daily off-platform backup of the login vault file, to Cloudflare R2 (S3-compatible).
 *
 * The vault file is already encrypted with CHUSKY_VAULT_KEY, and that key is never uploaded here.
 * A backup without the key cannot be read, so the key must be kept separately (see the vault notes).
 *
 * Uses AWS Signature Version 4 with node:crypto, so no SDK dependency is needed.
 */
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

const REGION = 'auto';
const SERVICE = 's3';

const sha256Hex = (data) => createHash('sha256').update(data).digest('hex');
const hmac = (key, data) => createHmac('sha256', key).update(data).digest();

function encodePath(path) {
  return path.split('/').map((seg) => encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)).join('/');
}

/** Build a signed PUT request for one object. Pure, so it can be tested without a network. */
export function signPut({ accountId, bucket, key, body, accessKeyId, secretAccessKey, now = new Date() }) {
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const path = `/${bucket}/${key}`;
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256Hex(body);
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const canonicalRequest = ['PUT', encodePath(path), '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const kSigning = hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, dateStamp), REGION), SERVICE), 'aws4_request');
  const signature = createHmac('sha256', kSigning).update(stringToSign).digest('hex');
  return {
    url: `https://${host}${encodePath(path)}`,
    headers: {
      Authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
      'Content-Type': 'application/json',
    },
  };
}

/** Upload one copy of the vault file. Returns the object key on success. Throws on failure. */
export async function uploadVaultBackup({ filePath, accountId, bucket, accessKeyId, secretAccessKey, now = new Date(), fetchImpl = fetch }) {
  const body = readFileSync(filePath);
  const stamp = now.toISOString().replace(/[:.]/g, '-');
  const key = `vault/vault-${stamp}.json`;
  const req = signPut({ accountId, bucket, key, body, accessKeyId, secretAccessKey, now });
  const res = await fetchImpl(req.url, { method: 'PUT', headers: req.headers, body, signal: AbortSignal.timeout(60000) });
  if (!res.ok) {
    const detail = (await res.text().catch(() => '')).slice(0, 200);
    throw new Error(`vault backup upload failed (HTTP ${res.status}) ${detail}`);
  }
  return key;
}

/** Start the daily backup timer. Returns a stop function. Does nothing when not configured. */
export function startVaultBackups({ config, filePath, log }) {
  const { accountId, bucket, accessKeyId, secretAccessKey, intervalHours } = config;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return () => {};
  const run = async () => {
    if (!existsSync(filePath)) {
      log('info', 'vault backup skipped: no vault file yet');
      return;
    }
    try {
      const key = await uploadVaultBackup({ filePath, accountId, bucket, accessKeyId, secretAccessKey });
      log('info', 'vault backup uploaded', { key });
    } catch (err) {
      log('error', 'vault backup failed', { error: err.message });
    }
  };
  const first = setTimeout(run, 5 * 60 * 1000);
  const timer = setInterval(run, intervalHours * 60 * 60 * 1000);
  first.unref?.();
  timer.unref?.();
  return () => { clearTimeout(first); clearInterval(timer); };
}
