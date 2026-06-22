// routes/auth.js
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

const NAME_MAX = 40;
const PASSWORD_MIN = 6;

const VALID_THEMES = new Set([
  'pure-void',
  'neon-cyber',
  'deep-ocean',
  'royal-gold',
  'drishti-academic',
  'astro-mystic',
  'forest-minimal',
  'sunset-gradient',
  'ice-glass',
  'blood-moon',
]);

router.post('/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const password = String(req.body.password || '');

    if (!name) return res.status(400).json({ error: 'Enter a name.' });
    if (name.length > NAME_MAX) return res.status(400).json({ error: `Name must be ${NAME_MAX} characters or fewer.` });
    if (password.length < PASSWORD_MIN) {
      return res.status(400).json({ error: `Password must be at least ${PASSWORD_MIN} characters.` });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await db.createUser({ name, passwordHash });

    req.session.uid = user.uid;
    req.session.name = user.name;

    res.json({ uid: user.uid, name: user.name, theme: user.theme || 'pure-void', avatar: user.avatar || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not create the account. Try again.' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const uid = String(req.body.uid || '').trim();
    const password = String(req.body.password || '');

    const user = await db.findUserByUid(uid);
    if (!user) return res.status(401).json({ error: 'ID or password is incorrect.' });

    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'ID or password is incorrect.' });

    req.session.uid = user.uid;
    req.session.name = user.name;

    res.json({ uid: user.uid, name: user.name, theme: user.theme || 'pure-void', avatar: user.avatar || null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not log in. Try again.' });
  }
});

router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.json({ ok: true });
  });
});

router.get('/me', async (req, res) => {
  if (req.session && req.session.uid) {
    const user = await db.findUserByUid(req.session.uid);
    return res.json({
      uid: req.session.uid,
      name: req.session.name,
      theme: (user && user.theme) || 'pure-void',
      avatar: (user && user.avatar) || null,
    });
  }
  res.status(401).json({ error: 'Not logged in.' });
});

router.post('/settings/theme', requireAuth, async (req, res) => {
  const theme = String(req.body.theme || '');
  if (!VALID_THEMES.has(theme)) return res.status(400).json({ error: 'Unknown theme.' });
  await db.setUserTheme(req.session.uid, theme);
  res.json({ theme });
});

module.exports = router;
