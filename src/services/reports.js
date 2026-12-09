import { getDb } from '../db/index.js';
import { toList } from '../db/adapter.js';
import { REJECTED_STATUSES } from './conversions.js';

export const GROUPS = [
  ['campaigns', 'Campaigns', 'campaignId'],
  ['offers', 'Offers', 'offerId'],
  ['sources', 'Traffic sources', 'sourceId'],
  ['landers', 'Landing pages', 'landerId'],
  ['country', 'Country', 'country'],
  ['city', 'City', 'city'],
  ['device', 'Device', 'device'],
  ['os', 'OS', 'os'],
  ['browser', 'Browser', 'browser'],
  ['referrerDomain', 'Referrer', 'referrerDomain'],
  ['adClickType', 'Ad click type', 'adClickType'],
  ['utm_source', 'UTM Source', 'utm_source'],
  ['utm_medium', 'UTM Medium', 'utm_medium'],
  ['utm_campaign', 'UTM Campaign', 'utm_campaign'],
];

function emptyRow(key) {
  return { key, views: 0, clicks: 0, uniques: 0, conversions: 0, brandClicks: 0, revenue: 0, cost: 0, _ips: new Set() };
}

function finish(r) {
  r.uniques = r._ips.size;
  delete r._ips;
  r.profit = r.revenue - r.cost;
  r.cr = r.clicks ? r.conversions / r.clicks : NaN;
  r.viewToClick = r.views ? r.clicks / r.views : NaN;
  r.roi = r.cost ? r.profit / r.cost : NaN;
  r.epc = r.clicks ? r.revenue / r.clicks : 0;
  r.cpc = r.clicks ? r.cost / r.clicks : 0;
  return r;
}

/**
 * Aggregate clicks (by click time) and conversions (attributed to click time) in [from, to).
 * Scans documents in memory; see firestoreStore.js for the stats_daily plan at scale.
 */
export async function aggregate({ from, to, groupBy = 'campaignId', filter = {} }) {
  const db = getDb();
  let cq = db.collection('clicks').where('createdAt', '>=', from).where('createdAt', '<', to);
  let vq = db.collection('conversions').where('clickCreatedAt', '>=', from).where('clickCreatedAt', '<', to);
  for (const [k, v] of Object.entries(filter)) {
    if (v) {
      cq = cq.where(k, '==', v);
      vq = vq.where(k, '==', v);
    }
  }
  const clicks = toList(await cq.get());
  const conversions = toList(await vq.get());

  const rows = new Map();
  const total = emptyRow('__total');
  const row = (key) => {
    if (!rows.has(key)) rows.set(key, emptyRow(key));
    return rows.get(key);
  };
  for (const c of clicks) {
    const r = row(c[groupBy] || '');
    if (c.type === 'view') {
      r.views++;
      total.views++;
    } else {
      r.clicks++;
      total.clicks++;
    }
    if (c.type !== 'view') { r.cost += Number(c.cost) || 0; total.cost += Number(c.cost) || 0; }
    if (c.ip) {
      r._ips.add(c.ip);
      total._ips.add(c.ip);
    }
  }
  for (const v of conversions) {
    if (REJECTED_STATUSES.has(v.status)) continue;
    if (v.status === 'brandclick') { const r = row(v[groupBy] || ''); r.brandClicks++; total.brandClicks++; continue; }
    const r = row(v[groupBy] || '');
    r.conversions++;
    total.conversions++;
    r.revenue += Number(v.payout) || 0;
    total.revenue += Number(v.payout) || 0;
  }
  const list = [...rows.values()].map(finish).sort((a, b) => b.clicks - a.clicks);
  return { rows: list, total: finish(total) };
}

/**
 * Funnel data: clicks → brand clicks → conversions for a given filter set.
 */
export async function funnel({ from, to, filter = {} }) {
  const db = getDb();
  let cq = db.collection('clicks').where('createdAt', '>=', from).where('createdAt', '<', to);
  for (const [k, v] of Object.entries(filter)) {
    if (v) cq = cq.where(k, '==', v);
  }
  const clicks = toList(await cq.get());
  const totalClicks = clicks.length;
  const botClicks = clicks.filter((c) => c.bot).length;
  const uniqueIPs = new Set(clicks.map((c) => c.ip).filter(Boolean)).size;

  let vq = db.collection('conversions').where('clickCreatedAt', '>=', from).where('clickCreatedAt', '<', to);
  for (const [k, v] of Object.entries(filter)) {
    if (v) vq = vq.where(k, '==', v);
  }
  const conversions = toList(await vq.get());
  const views = clicks.filter((c) => c.type === 'view').length;
  const realClicks = clicks.filter((c) => c.type !== 'view').length;
  const sales = conversions.filter((c) => !REJECTED_STATUSES.has(c.status)).length;
  const revenue = conversions.filter((c) => !REJECTED_STATUSES.has(c.status)).reduce((s, c) => s + (Number(c.payout) || 0), 0);

  return {
    totalClicks,
    botClicks,
    humanClicks: totalClicks - botClicks,
    uniqueIPs,
    views,
    realClicks,
    sales,
    revenue,
    viewToClick: views ? realClicks / views : 0,
    clickToSale: realClicks ? sales / realClicks : 0,
  };
}
