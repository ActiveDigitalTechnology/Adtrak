import { Router } from 'express';
import * as users from '../services/users.js';
import { flash, HttpError } from '../lib/http.js';

export const accountRouter = Router();

accountRouter.get('/profile', async (req, res) => {
  res.render('account/profile', { title: 'Profile', item: req.user });
});

accountRouter.post('/profile', async (req, res) => {
  const { email, name } = req.body;
  try {
    await users.update(req.user.id, { email, name, role: req.user.role }, req.user);
    flash(req, 'success', 'Profile updated');
    res.redirect('/profile');
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    res.status(err.status).render('account/profile', {
      title: 'Profile',
      item: { ...req.user, email, name },
      error: err.message,
    });
  }
});

accountRouter.post('/profile/password', async (req, res) => {
  const { currentPassword, password, confirmPassword } = req.body;
  if (confirmPassword !== undefined && password !== confirmPassword) {
    flash(req, 'error', 'New passwords do not match');
    return res.redirect('/profile#password');
  }
  const ok = await users.verifyLogin(req.user.email, currentPassword || '');
  if (!ok) {
    flash(req, 'error', 'Current password is incorrect');
    return res.redirect('/profile#password');
  }
  try {
    await users.resetPassword(req.user.id, password);
    flash(req, 'success', 'Password updated');
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    flash(req, 'error', err.message);
  }
  res.redirect('/profile#password');
});

accountRouter.get('/settings', async (req, res) => {
  res.render('account/settings', { title: 'Settings', pages: users.DEFAULT_PAGES, themes: users.THEMES });
});

accountRouter.post('/settings', async (req, res) => {
  try {
    await users.updatePreferences(req.user.id, { defaultPage: req.body.defaultPage, appName: req.body.appName, theme: req.body.theme, customDimensions: req.body.customDimensions });
    flash(req, 'success', 'Settings saved');
  } catch (err) {
    if (!(err instanceof HttpError)) throw err;
    flash(req, 'error', err.message);
  }
  res.redirect('/settings');
});
