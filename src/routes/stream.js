import { Router } from 'express';
import { realtimeBus } from '../lib/realtime.js';

export const streamRouter = Router();

streamRouter.get('/stream', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (event, data) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  send('connected', { time: Date.now() });

  const onClick = (click) => send('click', { id: click.id, campaignId: click.campaignId, country: click.country, city: click.city, lat: click.lat || 0, lon: click.lon || 0, device: click.device, os: click.os, bot: click.bot, cost: click.cost, createdAt: click.createdAt });
  const onConversion = (conv) => send('conversion', { id: conv.id, clickId: conv.clickId, status: conv.status, payout: conv.payout, country: conv.country || '', city: conv.city || '', lat: conv.lat || 0, lon: conv.lon || 0, createdAt: conv.createdAt });

  realtimeBus.on('click', onClick);
  realtimeBus.on('conversion', onConversion);

  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 30000);

  req.on('close', () => {
    clearInterval(heartbeat);
    realtimeBus.off('click', onClick);
    realtimeBus.off('conversion', onConversion);
  });
});
