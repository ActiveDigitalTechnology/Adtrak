import { getBus } from '../bus/index.js';
import { dayUTC } from '../lib/time.js';
import { ulid } from '../lib/ids.js';
import { render, buildCtx } from '../lib/macros.js';
import { logger } from '../lib/logger.js';
import { config } from '../config.js';
import { getBundleByKey } from './campaigns.js';
import { fireForEvent } from './postbacks.js';
import { T_KEYS, tValue } from '../lib/tparams.js';
import { findByHost } from './sites.js';
import { detectBot, getBotFlag } from '../lib/botdetect.js';
import { emitClick } from '../lib/realtime.js';
import { UAParser } from 'ua-parser-js';

/** Weighted random pick among active offers with weight > 0. Returns null when none. */
export function pickOffer(offers, rand = Math.random) {
  const eligible = offers.filter((o) => o.status === 'active' && o.weight > 0);
  if (eligible.length === 0) return null;
  const total = eligible.reduce((s, o) => s + o.weight, 0);
  let r = rand() * total;
  for (const o of eligible) {
    r -= o.weight;
    if (r < 0) return o;
  }
  return eligible[eligible.length - 1];
}

function str(v, max) {
  if (Array.isArray(v)) v = v[0];
  if (v === undefined || v === null) return '';
  return String(v).slice(0, max);
}

export const AD_CLICK_PARAMS = ['gclid', 'msclkid', 'fbclid', 'wbraid', 'gbraid'];

/** Parse user-agent into detailed device/browser/OS info using ua-parser-js. */
export function parseUA(ua) {
  const parser = new UAParser(ua || '');
  const result = parser.getResult();
  const deviceType = result.device.type || 'desktop';
  return {
    device: deviceType,
    os: result.os.name || 'other',
    osVersion: result.os.version || '',
    browser: result.browser.name || 'other',
    browserVersion: result.browser.version || '',
    deviceVendor: result.device.vendor || '',
    deviceModel: result.device.model || '',
  };
}

/** Parse referrer into domain, path, and search keywords. */
export function parseReferrer(referrer) {
  const raw = str(referrer, 1024);
  if (!raw) return { referrerDomain: '', referrerPath: '', referrerKeywords: '' };
  try {
    const u = new URL(raw);
    let keywords = '';
    // Extract search keywords from common search engines
    const searchParams = u.searchParams;
    keywords = searchParams.get('q') || searchParams.get('query') || searchParams.get('search') || searchParams.get('p') || '';
    return {
      referrerDomain: u.hostname.toLowerCase(),
      referrerPath: u.pathname,
      referrerKeywords: str(keywords, 255),
    };
  } catch {
    return { referrerDomain: '', referrerPath: '', referrerKeywords: '' };
  }
}

/** Extract UTM parameters from query string. */
export function extractUTM(query) {
  const utm = {};
  const keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];
  for (const k of keys) {
    const v = str(query[k], 255);
    if (v) utm[k] = v;
  }
  return utm;
}

/** Geo-lookup from IP using free ip-api.com (cached, 45 req/min limit). */
const geoCache = new Map();
const GEO_CACHE_TTL = 3600000; // 1 hour

export async function geoLookup(ip) {
  if (!ip || ip === '::1' || ip === '127.0.0.1' || ip.startsWith('::ffff:127.')) {
    return { country: '', city: '', region: '', isp: '', asn: '', timezone: '', lat: 0, lon: 0 };
  }
  const cached = geoCache.get(ip);
  if (cached && Date.now() - cached.ts < GEO_CACHE_TTL) return cached.data;
  try {
    const res = await fetch(`http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,city,isp,as,timezone,lat,lon`);
    const json = await res.json();
    if (json.status === 'success') {
      const data = {
        country: json.countryCode || '',
        countryName: json.country || '',
        city: json.city || '',
        region: json.regionName || '',
        isp: json.isp || '',
        asn: json.as || '',
        timezone: json.timezone || '',
        lat: json.lat || 0,
        lon: json.lon || 0,
      };
      geoCache.set(ip, { ts: Date.now(), data });
      return data;
    }
  } catch (err) {
    // Silently fail - geo is best-effort
  }
  const fallback = { country: '', city: '', region: '', isp: '', asn: '', timezone: '', lat: 0, lon: 0 };
  geoCache.set(ip, { ts: Date.now(), data: fallback });
  return fallback;
}

export function adClick(query) {
  for (const k of AD_CLICK_PARAMS) {
    const v = str(query[k], 512);
    if (v) return { adClickId: v, adClickType: k };
  }
  return { adClickId: '', adClickType: '' };
}

/**
 * Add our click id and the click's t1…t20 / ad click id to a landing URL, keeping its existing params:
 *   https://site/page?x=1  ->  https://site/page?x=1&se=<clickid>&t1=…&msclkid=…
 * The website stores them as cookies and fills {se} {t1} … in its offer links.
 */
export function appendTracking(url, click, param = 'se') {
  let u;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  u.searchParams.set(param || 'se', click.id);
  for (const k of T_KEYS) {
    const v = tValue(click, k);
    if (v) u.searchParams.set(k, v);
  }
  if (click.adClickType && click.adClickId && !u.searchParams.has(click.adClickType)) {
    u.searchParams.set(click.adClickType, click.adClickId);
  }
  return u.toString();
}

/** QA page runs tag their traffic with ?adtrak_qa=<runId> so results can be counted and cleaned up. */
const QA_RE = /^qa_[A-Za-z0-9]{6,40}$/;
export function qaTag(query) {
  const v = str(query.adtrak_qa, 44);
  return QA_RE.test(v) ? { qaRun: v } : {};
}

/** ?lp=<url> override: only http(s) URLs on an active registered Site (never an open redirect). */
export async function landingOverride(lp) {
  const raw = str(lp, 2048);
  if (!raw) return '';
  let u;
  try {
    u = new URL(raw);
  } catch {
    return '';
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return '';
  return (await findByHost(u.hostname)) ? u.toString() : '';
}

/**
 * Read mapped query params according to the source's param mapping.
 * Returns { externalId, costRaw, t: { t1: '…', … } } with only the non-empty t values.
 */
export function readMappedParams(query, source) {
  const params = (source && source.params) || {};
  const get = (key) => {
    const name = params[key] && params[key].name ? params[key].name : key;
    return str(query[name], 255);
  };
  const t = {};
  for (const k of T_KEYS) {
    const v = get(k);
    if (v) t[k] = v;
  }
  return { externalId: get('clickid'), costRaw: get('cost'), t };
}

export function computeCost(source, campaign, costRaw) {
  const model = source ? source.costModel : 'cpc';
  if (model === 'none') return 0;
  if (model === 'param') {
    const n = parseFloat(costRaw);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return Number(campaign.costPerClick) || 0;
}

/**
 * Express handler for GET /click/:campaignKey. Redirects first, persists after.
 */
// ---- Fraud detection: duplicate click tracking ----
const recentClicks = new Map();
const CLICK_DEDUP_WINDOW_MS = 30000;

function isDuplicateClick(ip, campaignId) {
  const key = ip + ':' + campaignId;
  const last = recentClicks.get(key);
  const now = Date.now();
  if (last && now - last < CLICK_DEDUP_WINDOW_MS) return true;
  recentClicks.set(key, now);
  if (recentClicks.size > 10000) {
    const cutoff = now - CLICK_DEDUP_WINDOW_MS * 2;
    for (const [k, v] of recentClicks) {
      if (v < cutoff) recentClicks.delete(k);
    }
  }
  return false;
}

export async function handleClick(req, res) {
  res.set('Cache-Control', 'no-store');
  const bundle = await getBundleByKey(req.params.campaignKey);
  if (!bundle || bundle.campaign.status === 'archived') return res.status(404).type('text').send('Unknown campaign');
  const { campaign, source, offers, lander } = bundle;

  if (campaign.status !== 'active') {
    if (campaign.fallbackUrl) return res.redirect(302, campaign.fallbackUrl);
    return res.status(404).type('text').send('Campaign paused');
  }

  const offer = pickOffer(offers);
  if (!offer) {
    if (campaign.fallbackUrl) return res.redirect(302, campaign.fallbackUrl);
    return res.status(404).type('text').send('No active offer');
  }

  const mapped = readMappedParams(req.query, source);
  const now = Date.now();
  const botInfo = detectBot(req);
  const duplicateClick = isDuplicateClick(req.ip || "", campaign.id);
  const uaInfo = parseUA(str(req.get('user-agent'), 512));
  const refInfo = parseReferrer(req.get('referer'));
  const utm = extractUTM(req.query);

  // Geo-lookup from IP (async, best-effort)
  const geo = await geoLookup(req.ip || '');

  const click = {
    id: ulid(now),
    day: dayUTC(now),
    createdAt: now,
    campaignId: campaign.id,
    campaignKey: campaign.key,
    sourceId: campaign.sourceId,
    offerId: offer.id,
    landerId: lander ? lander.id : null,
    externalId: mapped.externalId,
    cost: computeCost(source, campaign, mapped.costRaw),
    ...mapped.t,
    ...adClick(req.query),
    ...qaTag(req.query),
    ip: req.ip || '',
    ua: str(req.get('user-agent'), 512),
    ...uaInfo,
    referer: str(req.get('referer'), 1024),
    ...refInfo,
    ...utm,
    country: geo.country || str(req.get('cloudfront-viewer-country') || req.get('x-country'), 2).toUpperCase(),
    countryName: geo.countryName || '',
    city: geo.city || '',
    region: geo.region || '',
    lat: geo.lat || 0,
    lon: geo.lon || 0,
    isp: geo.isp || '',
    timezone: geo.timezone || '',
    bot: botInfo.isBot,
    botConfidence: botInfo.confidence,
    botType: botInfo.botType,
    botReasons: botInfo.reasons.join(','),
    duplicateClick,
    type: 'click',
    converted: false,
    convertedAt: null,
    revenue: 0,
  };

  const ctx = buildCtx({ click, campaign, offer, source });
  let target;
  if (lander && lander.status === 'active') {
    // Redirect to lander with tracking params
    target = appendTracking(lander.url, click, 'se');
  } else {
    // Direct to offer (existing behavior)
    target = (campaign.allowLp && (await landingOverride(req.query.lp))) || render(offer.url, ctx, 'url');
    if (offer.appendTracking) target = appendTracking(target, click, offer.trackingParam);
  }
  res.redirect(302, target);

  const { id, ...data } = click;
  getBus().publish({ type: 'click', id, clickId: id, data });
  emitClick(click);
  if (config.logClicks) logger.info({ msg: 'click', clickid: id, campaign: campaign.key, offer: offer.id, lander: lander?.id || '', ext: click.externalId, ip: click.ip, bot: click.bot, botType: click.botType, country: click.country, device: click.device, os: click.os });
  fireForEvent('click', { click, campaign, offer, source, conversion: null }).catch((err) =>
    logger.error({ msg: 'click trigger failed', err: String(err) }),
  );
}

export { str };
