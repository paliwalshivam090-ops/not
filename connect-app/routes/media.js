// routes/media.js
const express = require('express');
const multer = require('multer');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const db = require('../db');
const requireAuth = require('../middleware/requireAuth');

const router = express.Router();

const UPLOAD_ROOT = path.join(__dirname, '..', 'uploads');
const PHOTO_DIR = path.join(UPLOAD_ROOT, 'photos');
const VIDEO_DIR = path.join(UPLOAD_ROOT, 'videos');
const AVATAR_DIR = path.join(UPLOAD_ROOT, 'avatars');
[PHOTO_DIR, VIDEO_DIR, AVATAR_DIR].forEach((d) => fs.mkdirSync(d, { recursive: true }));

const ALLOWED_IMAGE = new Set(['image/jpeg', 'image/png', 'image/gif', 'image/webp']);
const ALLOWED_VIDEO = new Set(['video/mp4', 'video/webm', 'video/quicktime']);

// Keep videos short/small: 25MB cap. Photos: 8MB cap. Avatars: 4MB cap.
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_AVATAR_BYTES = 4 * 1024 * 1024;

const storage = multer.diskStorage({
  destination(req, file, cb) {
    if (ALLOWED_IMAGE.has(file.mimetype)) return cb(null, PHOTO_DIR);
    if (ALLOWED_VIDEO.has(file.mimetype)) return cb(null, VIDEO_DIR);
    cb(new Error('UNSUPPORTED_TYPE'));
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_VIDEO_BYTES }, // hard ceiling; photo size checked again below
  fileFilter(req, file, cb) {
    if (ALLOWED_IMAGE.has(file.mimetype) || ALLOWED_VIDEO.has(file.mimetype)) {
      return cb(null, true);
    }
    cb(new Error('UNSUPPORTED_TYPE'));
  },
});

router.post('/upload', requireAuth, (req, res) => {
  upload.single('media')(req, res, async (err) => {
    if (err) {
      if (err.message === 'UNSUPPORTED_TYPE') {
        return res.status(400).json({ error: 'Only JPEG/PNG/GIF/WebP photos or MP4/WebM/MOV videos are allowed.' });
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'File is too large. Photos: 8MB max. Videos: 25MB max.' });
      }
      console.error(err);
      return res.status(500).json({ error: 'Upload failed. Try again.' });
    }

    if (!req.file) return res.status(400).json({ error: 'Choose a photo or video first.' });

    const isImage = ALLOWED_IMAGE.has(req.file.mimetype);
    const type = isImage ? 'photo' : 'video';

    if (isImage && req.file.size > MAX_PHOTO_BYTES) {
      fs.unlink(req.file.path, () => {});
      return res.status(400).json({ error: 'Photo is too large. 8MB max.' });
    }

    const caption = String(req.body.caption || '').slice(0, 280);

    const item = await db.addMedia({
      uid: req.session.uid,
      name: req.session.name,
      type,
      filename: req.file.filename,
      caption,
    });

    res.json(item);
  });
});

router.get('/media', async (req, res) => {
  const type = req.query.type;
  const requesterUid = req.session && req.session.uid;
  const items = await db.listMedia(type, requesterUid);
  res.json(items);
});

router.post('/media/:id/like', requireAuth, async (req, res) => {
  const result = await db.toggleLike(req.params.id, req.session.uid);
  if (!result) return res.status(404).json({ error: 'Post not found.' });
  res.json(result);
});

router.get('/media/:id/comments', async (req, res) => {
  const comments = await db.listComments(req.params.id);
  if (comments === null) return res.status(404).json({ error: 'Post not found.' });
  res.json(comments);
});

router.post('/media/:id/comments', requireAuth, async (req, res) => {
  const text = String(req.body.text || '').trim().slice(0, 500);
  if (!text) return res.status(400).json({ error: 'Comment cannot be empty.' });
  const comment = await db.addComment(req.params.id, { uid: req.session.uid, name: req.session.name, text });
  if (!comment) return res.status(404).json({ error: 'Post not found.' });
  res.json(comment);
});

router.delete('/media/:id', requireAuth, async (req, res) => {
  const removed = await db.deleteMedia(req.params.id, req.session.uid);
  if (!removed) return res.status(404).json({ error: 'Not found, or it is not yours to delete.' });

  const dir = removed.type === 'photo' ? PHOTO_DIR : VIDEO_DIR;
  fs.unlink(path.join(dir, removed.filename), () => {});
  res.json({ ok: true });
});

// --- Profile picture ---
const avatarStorage = multer.diskStorage({
  destination(req, file, cb) {
    if (!ALLOWED_IMAGE.has(file.mimetype)) return cb(new Error('UNSUPPORTED_TYPE'));
    cb(null, AVATAR_DIR);
  },
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${req.session.uid}-${Date.now()}${ext}`);
  },
});

const uploadAvatar = multer({
  storage: avatarStorage,
  limits: { fileSize: MAX_AVATAR_BYTES },
  fileFilter(req, file, cb) {
    if (ALLOWED_IMAGE.has(file.mimetype)) return cb(null, true);
    cb(new Error('UNSUPPORTED_TYPE'));
  },
});

router.post('/profile/avatar', requireAuth, (req, res) => {
  uploadAvatar.single('avatar')(req, res, async (err) => {
    if (err) {
      if (err.message === 'UNSUPPORTED_TYPE') {
        return res.status(400).json({ error: 'Only JPEG/PNG/GIF/WebP images are allowed.' });
      }
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Image is too large. 4MB max.' });
      }
      console.error(err);
      return res.status(500).json({ error: 'Upload failed. Try again.' });
    }
    if (!req.file) return res.status(400).json({ error: 'Choose an image first.' });

    const result = await db.setUserAvatar(req.session.uid, req.file.filename);
    if (result && result.oldAvatar) {
      fs.unlink(path.join(AVATAR_DIR, result.oldAvatar), () => {});
    }
    res.json({ avatar: req.file.filename });
  });
});

module.exports = router;
