import { Router } from 'express';
import * as campaigns from '../services/campaigns.js';
import * as sources from '../services/sources.js';
import { HttpError } from '../lib/http.js';

export const campaignLinksRouter = Router();

campaignLinksRouter.get('/', async (req, res) => {
  const rows = await campaigns.list();
  const sourceMap = await sources.mapById(rows.map((c) => c.sourceId));
  res.render('campaigns/links', { title: 'Campaign Links', rows, sourceMap });
});

campaignLinksRouter.get('/:id', async (req, res) => {
  const item = await campaigns.getById(req.params.id);
  if (!item) throw new HttpError(404, 'Campaign not found');
  const source = await sources.getById(item.sourceId);
  const clickUrl = campaigns.buildClickUrl(item, source);
  const postbackUrl = campaigns.postbackUrl(item);
  res.render('campaigns/link-detail', { title: `Links · ${item.name}`, item, source, clickUrl, postbackUrl });
});
