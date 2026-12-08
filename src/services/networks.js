import { getDb } from '../db/index.js';
import { toList, toObj } from '../db/adapter.js';
import { HttpError } from '../lib/http.js';

const col = () => getDb().collection('networks');
export const STATUSES = ['active', 'archived'];

export async function list({ includeArchived = true } = {}) {
  let rows = toList(await col().get());
  if (!includeArchived) rows = rows.filter((r) => r.status !== 'archived');
  return rows.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getById(id) {
  return toObj(await col().doc(id).get());
}

export async function mapById(ids) {
  const out = new Map();
  const rows = ids ? await Promise.all([...new Set(ids)].map((id) => getById(id))) : await list();
  for (const r of rows) if (r) out.set(r.id, r);
  return out;
}

function fromBody(body) {
  return {
    name: String(body.name || '').trim(),
    domain: String(body.domain || '').trim(),
    postbackUrl: String(body.postbackUrl || '').trim(),
    currency: String(body.currency || 'USD').trim().toUpperCase().slice(0, 3) || 'USD',
    status: body.status || 'active',
  };
}

function validate(data) {
  if (!data.name || data.name.length > 80) throw new HttpError(400, 'Name is required (max 80 chars)');
  if (data.domain && !/^https?:\/\/.+/i.test(data.domain)) throw new HttpError(400, 'Domain must start with http:// or https://');
  if (data.postbackUrl && !/^https?:\/\/.+/i.test(data.postbackUrl)) throw new HttpError(400, 'Postback URL must start with http:// or https://');
  if (!STATUSES.includes(data.status)) throw new HttpError(400, 'Invalid status');
}

export async function create(body) {
  const data = fromBody(body);
  validate(data);
  const now = Date.now();
  const ref = await col().add({ ...data, createdAt: now, updatedAt: now });
  return getById(ref.id);
}

export async function update(id, body) {
  if (!(await getById(id))) throw new HttpError(404, 'Affiliate network not found');
  const data = fromBody(body);
  validate(data);
  await col().doc(id).update({ ...data, updatedAt: Date.now() });
  return getById(id);
}

export async function remove(id) {
  const offers = toList(await getDb().collection('offers').get());
  if (offers.some((o) => o.networkId === id)) {
    throw new HttpError(400, 'Cannot delete: an offer uses this network');
  }
  await col().doc(id).delete();
}
