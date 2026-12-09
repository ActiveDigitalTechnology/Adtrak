import { Router } from 'express';
import { parseRange, PRESETS } from '../lib/time.js';
import * as reports from '../services/reports.js';
import * as campaigns from '../services/campaigns.js';
import * as offers from '../services/offers.js';
import * as sources from '../services/sources.js';
import * as landers from '../services/landers.js';

export const reportsRouter = Router();

reportsRouter.get('/', async (req, res) => {
  const range = parseRange(req.query);
  const group = reports.GROUPS.find(([k]) => k === req.query.group) || reports.GROUPS[0];

  // Build filter object from query params
  const filter = {};
  if (req.query.campaignId) filter.campaignId = req.query.campaignId;
  if (req.query.sourceId) filter.sourceId = req.query.sourceId;
  if (req.query.offerId) filter.offerId = req.query.offerId;
  if (req.query.landerId) filter.landerId = req.query.landerId;
  if (req.query.country) filter.country = req.query.country;
  if (req.query.device) filter.device = req.query.device;
  if (req.query.os) filter.os = req.query.os;

  const { rows, total } = await reports.aggregate({ from: range.from, to: range.to, groupBy: group[2], filter });

  // Name lookup for the grouping entity
  let names = new Map();
  if (group[0] === 'campaigns') names = await campaigns.mapById();
  else if (group[0] === 'offers') names = await offers.mapById();
  else if (group[0] === 'sources') names = await sources.mapById();
  else if (group[0] === 'landers') names = await landers.mapById();

  const entityBase = group[0] === 'campaigns' ? '/campaigns/' : group[0] === 'offers' ? '/offers/' : group[0] === 'sources' ? '/sources/' : group[0] === 'landers' ? '/landers/' : '';

  // Load filter options
  const campaignList = await campaigns.list();
  const hasCampaigns = campaignList.length > 0;
  const sourceList = await sources.list();
  const offerList = await offers.list();
  const landerList = await landers.list();

  res.render('reports/index', {
    title: 'Reports',
    range,
    presets: PRESETS,
    groups: reports.GROUPS,
    group: group[0],
    rows,
    total,
    names,
    entityBase,
    filter,
    campaignList,
    sourceList,
    offerList,
    landerList,
    hasCampaigns,
  });
});
