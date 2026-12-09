import bcrypt from 'bcryptjs';
import { getDb } from '../db/index.js';
import { toList, toObj } from '../db/adapter.js';
import { HttpError } from '../lib/http.js';

const col = () => getDb().collection('users');
export const ROLES = ['admin', 'user'];

/** Pages a user can pick as their post-login landing page (Settings). */
export const DEFAULT_PAGES = [
  { href: '/reports', label: 'Reports overview' },
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/landers', label: 'Landing pages' },
  { href: '/offers', label: 'Offers' },
  { href: '/sources', label: 'Traffic Sources' },
  { href: '/sites', label: 'Sites' },
  { href: '/triggers', label: 'Postback' },
  { href: '/clicklog', label: 'Clicklog' },
  { href: '/conversions', label: 'Conversions' },
  { href: '/exports', label: 'Exports' },
  { href: '/integration', label: 'Integration' },
];
export const DEFAULT_PAGE_HREFS = DEFAULT_PAGES.map((p) => p.href);

/** Available UI themes. */
export const THEMES = [
  { id: 'default', label: 'Default (Dark Gold)' },
  { id: 'light', label: 'Light' },
  { id: 'neon', label: 'Neon Cyberpunk' },
  { id: 'futuristic', label: 'Futuristic Glass' },
];
export const THEME_IDS = THEMES.map((t) => t.id);

export function validTheme(user) {
  return user && THEME_IDS.includes(user.theme) ? user.theme : 'default';
}

export function validDefaultPage(user) {
  return user && DEFAULT_PAGE_HREFS.includes(user.defaultPage) ? user.defaultPage : '/reports';
}

function norm(email) {
  return String(email || '').trim().toLowerCase();
}

export async function list() {
  const rows = toList(await col().get());
  return rows.sort((a, b) => a.email.localeCompare(b.email));
}

export async function count() {
  return (await col().limit(1).get()).size;
}

export async function getById(id) {
  return toObj(await col().doc(id).get());
}

export async function getByEmail(email) {
  const qs = await col().where('email', '==', norm(email)).limit(1).get();
  return qs.empty ? null : toObj(qs.docs[0]);
}

function validate({ email, name, role, password }, { requirePassword }) {
  if (!norm(email) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm(email))) throw new HttpError(400, 'Valid email required');
  if (!ROLES.includes(role)) throw new HttpError(400, 'Invalid role');
  if (requirePassword && (!password || password.length < 8)) throw new HttpError(400, 'Password must be at least 8 characters');
  if (name && name.length > 80) throw new HttpError(400, 'Name too long');
}

export async function create({ email, name = '', role = 'user', password }) {
  validate({ email, name, role, password }, { requirePassword: true });
  if (await getByEmail(email)) throw new HttpError(400, 'Email already in use');
  const now = Date.now();
  const ref = await col().add({
    email: norm(email),
    name: String(name || '').trim(),
    passwordHash: await bcrypt.hash(password, 10),
    role,
    disabled: false,
    defaultPage: '/reports',
    appName: null,
    theme: 'default',
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  });
  return getById(ref.id);
}

async function adminCount() {
  const qs = await col().where('role', '==', 'admin').get();
  return qs.docs.filter((d) => !d.data().disabled).length;
}

export async function update(id, { email, name, role }, actor) {
  const existing = await getById(id);
  if (!existing) throw new HttpError(404, 'User not found');
  validate({ email, name, role, password: 'x'.repeat(8) }, { requirePassword: false });
  const other = await getByEmail(email);
  if (other && other.id !== id) throw new HttpError(400, 'Email already in use');
  if (existing.role === 'admin' && role !== 'admin') {
    if (actor && actor.id === id) throw new HttpError(400, 'You cannot demote yourself');
    if ((await adminCount()) <= 1) throw new HttpError(400, 'Cannot demote the last admin');
  }
  await col().doc(id).update({ email: norm(email), name: String(name || '').trim(), role, updatedAt: Date.now() });
  return getById(id);
}

export async function setDisabled(id, disabled, actor) {
  const existing = await getById(id);
  if (!existing) throw new HttpError(404, 'User not found');
  if (disabled) {
    if (actor && actor.id === id) throw new HttpError(400, 'You cannot disable yourself');
    if (existing.role === 'admin' && (await adminCount()) <= 1) throw new HttpError(400, 'Cannot disable the last admin');
  }
  await col().doc(id).update({ disabled: !!disabled, updatedAt: Date.now() });
}

export async function resetPassword(id, password) {
  if (!password || password.length < 8) throw new HttpError(400, 'Password must be at least 8 characters');
  const existing = await getById(id);
  if (!existing) throw new HttpError(404, 'User not found');
  await col().doc(id).update({ passwordHash: await bcrypt.hash(password, 10), updatedAt: Date.now() });
}

export async function updatePreferences(id, { defaultPage, appName, theme, customDimensions }) {
  const existing = await getById(id);
  if (!existing) throw new HttpError(404, 'User not found');
  if (!DEFAULT_PAGE_HREFS.includes(defaultPage)) throw new HttpError(400, 'Invalid landing page');
  const updates = { defaultPage, updatedAt: Date.now() };
  if (appName !== undefined) {
    if (appName && appName.length > 60) throw new HttpError(400, 'App name too long');
    updates.appName = appName.trim() || null;
  }
  if (theme !== undefined) {
    if (!THEME_IDS.includes(theme)) throw new HttpError(400, 'Invalid theme');
    updates.theme = theme;
  }
  if (customDimensions !== undefined) {
    updates.customDimensions = customDimensions;
  }
  await col().doc(id).update(updates);
  return getById(id);
}

export async function verifyLogin(email, password) {
  const user = await getByEmail(email);
  if (!user || user.disabled) return null;
  const ok = await bcrypt.compare(String(password || ''), user.passwordHash);
  if (!ok) return null;
  await col().doc(user.id).update({ lastLoginAt: Date.now() });
  return user;
}
