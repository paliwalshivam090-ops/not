// routes/social.js
const express = require('express');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

router.get('/users', async (req, res) => {
  const requesterUid = req.session && req.session.uid;
  const users = await db.listUsersPublic(requesterUid);
  res.json(requesterUid ? users.filter((u) => u.uid !== requesterUid) : users);
});

router.get('/conversations', requireAuth, async (req, res) => {
  const conversations = await db.listConversations(req.session.uid);
  const users = await db.listUsersPublic(req.session.uid);
  const byUid = new Map(users.map((u) => [u.uid, u]));
  res.json(
    conversations.map((c) => ({
      partner: byUid.get(c.partner) || { uid: c.partner, name: 'Unknown member', avatar: null },
      lastMessage: c.lastMessage,
    }))
  );
});

router.get('/messages/:withUid', requireAuth, async (req, res) => {
  const messages = await db.listMessagesBetween(req.session.uid, req.params.withUid);
  res.json(messages);
});

router.get('/profile/:uid', async (req, res) => {
  const requesterUid = req.session && req.session.uid;
  const profile = await db.getUserProfile(req.params.uid, requesterUid);
  if (!profile) return res.status(404).json({ error: 'No member with that ID.' });
  res.json(profile);
});

router.get('/profile/:uid/posts', async (req, res) => {
  const requesterUid = req.session && req.session.uid;
  const posts = await db.listMediaByUser(req.params.uid, requesterUid);
  res.json(posts);
});

router.post('/follow/:uid', requireAuth, async (req, res) => {
  if (req.params.uid === req.session.uid) {
    return res.status(400).json({ error: "You can't follow yourself." });
  }
  const result = await db.toggleFollow(req.session.uid, req.params.uid);
  if (!result) return res.status(404).json({ error: 'No member with that ID.' });
  res.json(result);
});

module.exports = router;
