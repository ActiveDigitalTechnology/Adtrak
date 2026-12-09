import { Router } from 'express';

export const realtimeRouter = Router();

realtimeRouter.get('/', (req, res) => {
  res.render('realtime', { title: 'Real-Time' });
});
