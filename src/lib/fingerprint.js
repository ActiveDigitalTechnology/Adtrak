import { createHash } from 'node:crypto';

/**
 * Generate a fingerprint from IP + UA + campaign + time window (5 min bucket).
 * Used for conversion deduplication when no txid is provided.
 */
export function conversionFingerprint(click, now = Date.now()) {
  const bucket = Math.floor(now / 300000); // 5-minute window
  const raw = click.ip + '|' + click.ua + '|' + click.campaignId + '|' + click.offerId + '|' + (click.status||'') + '|' + (click.brand||'') + '|' + bucket;
  return createHash('sha256').update(raw).digest('hex').slice(0, 24);
}
