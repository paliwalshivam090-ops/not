// server.js
const path = require('path');
const express = require('express');
const session = require('express-session');
const http = require('http');
const { Server } = require('socket.io');

const db = require('./db');
const authRoutes = require('./routes/auth');
const mediaRoutes = require('./routes/media');
const socialRoutes = require('./routes/social');
const adminRoutes = require('./routes/admin');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// In production, set SESSION_SECRET in your environment instead of using the fallback.
const sessionMiddleware = session({
  secret: process.env.SESSION_SECRET || 'change-this-secret-before-going-live',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24 * 30, // 30 days
    httpOnly: true,
  },
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(sessionMiddleware);

app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api', authRoutes);
app.use('/api', mediaRoutes);
app.use('/api', socialRoutes);
app.use('/api', adminRoutes);

// --- Live chat over Socket.io, sharing the same session as Express ---
io.engine.use(sessionMiddleware);

const onlineSockets = new Map(); // uid -> Set of socket ids

io.on('connection', (socket) => {
  const session = socket.request.session;
  const uid = session && session.uid;

  if (!uid) {
    socket.emit('chat_error', 'You need to be logged in to chat.');
    socket.disconnect(true);
    return;
  }

  if (!onlineSockets.has(uid)) onlineSockets.set(uid, new Set());
  onlineSockets.get(uid).add(socket.id);
  io.emit('presence', { uid, online: true });

  socket.on('private_message', async ({ to, text }) => {
    const trimmed = String(text || '').trim().slice(0, 2000);
    if (!trimmed || !to) return;

    const user = await db.findUserByUid(to);
    if (!user) {
      socket.emit('chat_error', 'That member ID does not exist.');
      return;
    }

    const message = await db.addMessage({ from: uid, to, text: trimmed });

    // deliver to every open tab/device of both people in the conversation
    const recipientSockets = onlineSockets.get(to) || new Set();
    const senderSockets = onlineSockets.get(uid) || new Set();
    for (const id of recipientSockets) io.to(id).emit('private_message', message);
    for (const id of senderSockets) io.to(id).emit('private_message', message);
  });

  socket.on('disconnect', () => {
    const set = onlineSockets.get(uid);
    if (set) {
      set.delete(socket.id);
      if (set.size === 0) {
        onlineSockets.delete(uid);
        io.emit('presence', { uid, online: false });
      }
    }
  });
});

app.get('/api/online', (req, res) => {
  res.json({ online: Array.from(onlineSockets.keys()) });
});

server.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
