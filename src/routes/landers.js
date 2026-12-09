import { Router } from 'express';
import * as landers from '../services/landers.js';
import { flash, HttpError } from '../lib/http.js';
import { parseRange } from '../lib/time.js';
import * as reports from '../services/reports.js';

export const landersRouter = Router();

landersRouter.get('/', async (req, res) => {
  const rows = await landers.list();
  const today = parseRange({ preset: 'today' });
  const { rows: statRows } = await reports.aggregate({ from: today.from, to: today.to, groupBy: 'landerId' });
  const stats = new Map(statRows.map((r) => [r.key, r]));
  res.render('landers/index', { title: 'Landing Pages', rows, stats });
});

landersRouter.get('/new', async (req, res) => {
  const item = { name: '', url: '', tags: [], status: 'active', mode: 'direct' };
  res.render('landers/form', { title: 'New landing page', isNew: true, item, statuses: landers.STATUSES });
});

landersRouter.post('/', async (req, res) => {
  try {
    const l = await landers.create(req.body);
    flash(req, 'success', 'Landing page created');
    res.redirect(`/landers/${l.id}`);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    res.status(err.status).render('landers/form', { title: 'New landing page', isNew: true, error: err.message, item: req.body, statuses: landers.STATUSES });
  }
});

landersRouter.get('/:id', async (req, res) => {
  const item = await landers.getById(req.params.id);
  if (!item) throw new HttpError(404, 'Landing page not found');
  res.render('landers/show', { title: item.name, item });
});

landersRouter.get('/:id/edit', async (req, res) => {
  const item = await landers.getById(req.params.id);
  if (!item) throw new HttpError(404, 'Landing page not found');
  res.render('landers/form', { title: 'Edit landing page', isNew: false, item, statuses: landers.STATUSES });
});

landersRouter.post('/:id', async (req, res) => {
  try {
    await landers.update(req.params.id, req.body);
    flash(req, 'success', 'Landing page updated');
    res.redirect(`/landers/${req.params.id}`);
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    const existing = await landers.getById(req.params.id);
    res.status(err.status).render('landers/form', { title: 'Edit landing page', isNew: false, error: err.message, item: { ...existing, ...req.body }, statuses: landers.STATUSES });
  }
});


landersRouter.post('/:id/clone', async (req, res) => {
  const existing = await landers.getById(req.params.id);
  if (!existing) return res.status(404).send('Not found');
  const body = { name: existing.name + ' (copy)', url: existing.url, tags: existing.tags, status: existing.status };
  const item = await landers.create(body);
  flash(req, 'success', 'Landing page cloned');
  res.redirect('/landers/' + item.id);
});
landersRouter.post('/:id/delete', async (req, res) => {
  try {
    await landers.remove(req.params.id);
    flash(req, 'success', 'Landing page deleted');
    res.redirect('/landers');
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    flash(req, 'error', err.message);
    res.redirect(`/landers/${req.params.id}`);
  }
});