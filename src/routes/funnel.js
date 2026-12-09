import { Router } from 'express';
import { parseRange, PRESETS } from '../lib/time.js';
import * as reports from '../services/reports.js';

export const funnelRouter = Router();

funnelRouter.get('/', async (req, res) => {
  const range = parseRange(req.query);
  const filter = {};
  if (req.query.campaignId) filter.campaignId = req.query.campaignId;
  if (req.query.sourceId) filter.sourceId = req.query.sourceId;
  if (req.query.offerId) filter.offerId = req.query.offerId;
  const data = await reports.funnel({ from: range.from, to: range.to, filter });
  res.render('reports/funnel', { title: 'Funnel', range, presets: PRESETS, data, filter });
});
