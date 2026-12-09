import { Router } from 'express';
import { getDb } from '../db/index.js';
import { toList } from '../db/adapter.js';

export const apiRouter = Router();

// API key auth middleware
apiRouter.use((req, res, next) => {
  const key = req.get('x-api-key') || req.query.api_key;
  const expected = process.env.API_KEY || '';
  if (!expected || key !== expected) {
    return res.status(401).json({ error: 'Invalid or missing API key' });
  }
  next();
});

// GET /api/v1/stats - aggregate stats
apiRouter.get('/stats', async (req, res) => {
  const { parseRange } = await import('../lib/time.js');
  const range = parseRange(req.query);
  const { aggregate } = await import('../services/reports.js');
  const groupBy = req.query.groupBy || 'campaignId';
  const { rows, total } = await aggregate({ from: range.from, to: range.to, groupBy });
  res.json({ range: { from: range.from, to: range.to, preset: range.preset }, total, rows });
});

// GET /api/v1/campaigns
apiRouter.get('/campaigns', async (req, res) => {
  const { list } = await import('../services/campaigns.js');
  res.json(await list());
});

// GET /api/v1/clicks - recent clicks
apiRouter.get('/clicks', async (req, res) => {
  const db = getDb();
  const limit = Math.min(parseInt(req.query.limit) || 50, 500);
  const clicks = toList(await db.collection('clicks').orderBy('createdAt', 'desc').limit(limit).get());
  res.json(clicks);
});

// GET /api/v1/conversions - recent conversions
apiRouter.get('/conversions', async (req, res) => {
  const db = getDb();
  const limit = Math.min(parseInt(req.query.limit) || 50, 500);
  const conversions = toList(await db.collection('conversions').orderBy('createdAt', 'desc').limit(limit).get());
  res.json(conversions);
});

// GET /api/v1/funnel
apiRouter.get('/funnel', async (req, res) => {
  const { parseRange } = await import('../lib/time.js');
  const range = parseRange(req.query);
  const { funnel } = await import('../services/reports.js');
  const data = await funnel({ from: range.from, to: range.to });
  res.json(data);
});
