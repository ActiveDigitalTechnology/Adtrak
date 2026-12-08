import { Router } from 'express';
import * as networks from '../services/networks.js';
import * as offers from '../services/offers.js';
import { flash, HttpError } from '../lib/http.js';

export const networksRouter = Router();

networksRouter.get('/', async (req, res) => {
  const rows = await networks.list();
  res.render('networks/index', { title: 'Affiliate Networks', rows });
});

networksRouter.get('/new', async (req, res) => {
  const item = { name: '', domain: '', postbackUrl: '', currency: 'USD', status: 'active' };
  res.render('networks/form', { title: 'New affiliate network', isNew: true, item, statuses: networks.STATUSES });
});

networksRouter.post('/', async (req, res) => {
  try {
    const n = await networks.create(req.body);
    flash(req, 'success', 'Affiliate network created');
    res.redirect(`/networks/${n.id}`);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    res.status(err.status).render('networks/form', { title: 'New affiliate network', isNew: true, error: err.message, item: req.body, statuses: networks.STATUSES });
  }
});

networksRouter.get('/:id', async (req, res) => {
  const item = await networks.getById(req.params.id);
  if (!item) throw new HttpError(404, 'Affiliate network not found');
  const offerList = await offers.list({ includeArchived: false });
  const networkOffers = offerList.filter((o) => o.networkId === item.id);
  res.render('networks/show', { title: item.name, item, networkOffers });
});

networksRouter.get('/:id/edit', async (req, res) => {
  const item = await networks.getById(req.params.id);
  if (!item) throw new HttpError(404, 'Affiliate network not found');
  res.render('networks/form', { title: 'Edit affiliate network', isNew: false, item, statuses: networks.STATUSES });
});

networksRouter.post('/:id', async (req, res) => {
  try {
    await networks.update(req.params.id, req.body);
    flash(req, 'success', 'Affiliate network updated');
    res.redirect(`/networks/${req.params.id}`);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    const existing = await networks.getById(req.params.id);
    res.status(err.status).render('networks/form', { title: 'Edit affiliate network', isNew: false, error: err.message, item: { ...existing, ...req.body }, statuses: networks.STATUSES });
  }
});

networksRouter.post('/:id/delete', async (req, res) => {
  try {
    await networks.remove(req.params.id);
    flash(req, 'success', 'Affiliate network deleted');
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    flash(req, 'error', err.message);
  }
  res.redirect('/networks');
});
