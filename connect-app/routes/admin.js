// routes/admin.js
const express = require('express');
const db = require('../db');

const router = express.Router();

// Can be overridden by setting ADMIN_PASSWORD in your hosting environment,
// without touching this code.
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'n1o2t3010seq';

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) return next();
  res.status(401).json({ error: 'Admin login required.' });
}

router.post('/admin/login', (req, res) => {
  const password = String(req.body.password || '');
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Wrong password.' });
  }
  req.session.isAdmin = true;
  res.json({ ok: true });
});

router.post('/admin/logout', (req, res) => {
  if (req.session) req.session.isAdmin = false;
  res.json({ ok: true });
});

router.get('/admin/check', (req, res) => {
  res.json({ isAdmin: !!(req.session && req.session.isAdmin) });
});

router.get('/admin/users', requireAdmin, async (req, res) => {
  const users = await db.listAllUsersAdmin();
  res.json(users);
});

router.post('/admin/users/:uid/followers', requireAdmin, async (req, res) => {
  const bonus = Number(req.body.bonus);
  if (!Number.isInteger(bonus) || bonus < 0) {
    return res.status(400).json({ error: 'Enter a whole number, 0 or more.' });
  }
  const result = await db.setAdminBonusFollowers(req.params.uid, bonus);
  if (!result) return res.status(404).json({ error: 'No member with that ID.' });
  res.json(result);
});

module.exports = router;
