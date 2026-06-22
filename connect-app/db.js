// db.js
// Lightweight file-based storage. No native build tools required.
// Good for small/medium sites. For heavy traffic, swap this for a real
// database (SQLite/Postgres) later -- the function signatures below are
// the only thing the rest of the app talks to, so the swap is localized.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, 'data.json');

function loadRaw() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = { users: [], media: [], messages: [] };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  const raw = fs.readFileSync(DB_PATH, 'utf-8');
  try {
    return JSON.parse(raw);
  } catch (e) {
    throw new Error('data.json is corrupted: ' + e.message);
  }
}

function saveRaw(data) {
  // write to a temp file then rename, so a crash mid-write can't corrupt data.json
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

// --- a tiny write queue so concurrent requests don't clobber each other ---
let queue = Promise.resolve();
function withDb(mutator) {
  queue = queue.then(() => {
    const data = loadRaw();
    const result = mutator(data);
    saveRaw(data);
    return result;
  });
  return queue;
}
function readDb(reader) {
  return queue.then(() => reader(loadRaw()));
}

// --- UID generation ---
function generateUid(existingUsers) {
  let uid;
  const taken = new Set(existingUsers.map((u) => u.uid));
  do {
    // 10 digits, first digit 1-9 so it never starts with 0
    uid = String(crypto.randomInt(1, 10)) + String(crypto.randomInt(0, 1e9)).padStart(9, '0');
  } while (taken.has(uid));
  return uid;
}

// --- Users ---
function createUser({ name, passwordHash }) {
  return withDb((data) => {
    const uid = generateUid(data.users);
    const user = {
      uid, name, passwordHash,
      theme: 'pure-void',
      following: [], // uids this person follows
      adminBonusFollowers: 0, // set via the admin panel, added on top of real followers
      avatar: null, // profile picture filename, in uploads/avatars/
      createdAt: new Date().toISOString(),
    };
    data.users.push(user);
    return user;
  });
}

function findUserByUid(uid) {
  return readDb((data) => data.users.find((u) => u.uid === uid) || null);
}

function setUserTheme(uid, theme) {
  return withDb((data) => {
    const user = data.users.find((u) => u.uid === uid);
    if (!user) return null;
    user.theme = theme;
    return user;
  });
}

function setUserAvatar(uid, filename) {
  return withDb((data) => {
    const user = data.users.find((u) => u.uid === uid);
    if (!user) return null;
    const oldAvatar = user.avatar;
    user.avatar = filename;
    return { uid, avatar: filename, oldAvatar };
  });
}

function listUsersPublic(requesterUid) {
  return readDb((data) => {
    const requester = requesterUid ? data.users.find((u) => u.uid === requesterUid) : null;
    return data.users
      .map((u) => ({
        uid: u.uid,
        name: u.name,
        avatar: u.avatar || null,
        createdAt: u.createdAt,
        followerCount: followerCount(data, u.uid),
        isFollowing: requester ? (requester.following || []).includes(u.uid) : false,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  });
}

function realFollowerCount(data, uid) {
  let count = 0;
  for (const u of data.users) {
    if (u.following && u.following.includes(uid)) count++;
  }
  return count;
}

// the count shown everywhere in the app = real follows + whatever the admin panel set
function followerCount(data, uid) {
  const target = data.users.find((u) => u.uid === uid);
  const bonus = (target && target.adminBonusFollowers) || 0;
  return realFollowerCount(data, uid) + bonus;
}

function setAdminBonusFollowers(uid, bonus) {
  return withDb((data) => {
    const user = data.users.find((u) => u.uid === uid);
    if (!user) return null;
    user.adminBonusFollowers = bonus;
    return { uid, adminBonusFollowers: bonus, followerCount: followerCount(data, uid) };
  });
}

function listAllUsersAdmin() {
  return readDb((data) =>
    data.users
      .map((u) => ({
        uid: u.uid,
        name: u.name,
        createdAt: u.createdAt,
        realFollowerCount: realFollowerCount(data, u.uid),
        adminBonusFollowers: u.adminBonusFollowers || 0,
        totalFollowerCount: followerCount(data, u.uid),
        followingCount: (u.following || []).length,
      }))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
  );
}

function toggleFollow(followerUid, targetUid) {
  if (followerUid === targetUid) return null; // can't follow yourself
  return withDb((data) => {
    const follower = data.users.find((u) => u.uid === followerUid);
    const target = data.users.find((u) => u.uid === targetUid);
    if (!follower || !target) return null;
    if (!follower.following) follower.following = [];
    const idx = follower.following.indexOf(targetUid);
    if (idx === -1) {
      follower.following.push(targetUid);
    } else {
      follower.following.splice(idx, 1);
    }
    return { following: idx === -1, followerCount: followerCount(data, targetUid) };
  });
}

function getUserProfile(uid, requesterUid) {
  return readDb((data) => {
    const user = data.users.find((u) => u.uid === uid);
    if (!user) return null;
    const requester = requesterUid ? data.users.find((u) => u.uid === requesterUid) : null;
    return {
      uid: user.uid,
      name: user.name,
      avatar: user.avatar || null,
      createdAt: user.createdAt,
      followerCount: followerCount(data, uid),
      followingCount: (user.following || []).length,
      isFollowing: requester ? (requester.following || []).includes(uid) : false,
      isSelf: requesterUid === uid,
    };
  });
}

// --- Media ---
function addMedia({ uid, name, type, filename, caption }) {
  return withDb((data) => {
    const item = {
      id: crypto.randomUUID(),
      uid,
      name,
      type, // 'photo' | 'video'
      filename,
      caption: caption || '',
      likes: [],     // array of uids who liked this
      comments: [],  // array of { id, uid, name, text, createdAt }
      createdAt: new Date().toISOString(),
    };
    data.media.push(item);
    return item;
  });
}

function listMedia(type, requesterUid) {
  return readDb((data) => {
    let items = data.media;
    if (type && type !== 'all') items = items.filter((m) => m.type === type);

    // posts from members with more followers rank higher; recency breaks ties
    const followerCounts = new Map();
    const avatars = new Map();
    for (const m of items) {
      if (!followerCounts.has(m.uid)) {
        followerCounts.set(m.uid, followerCount(data, m.uid));
        const poster = data.users.find((u) => u.uid === m.uid);
        avatars.set(m.uid, (poster && poster.avatar) || null);
      }
    }

    return items
      .slice()
      .sort((a, b) => {
        const diff = followerCounts.get(b.uid) - followerCounts.get(a.uid);
        if (diff !== 0) return diff;
        return new Date(b.createdAt) - new Date(a.createdAt);
      })
      .map((m) => ({
        id: m.id,
        uid: m.uid,
        name: m.name,
        avatar: avatars.get(m.uid),
        type: m.type,
        filename: m.filename,
        caption: m.caption,
        createdAt: m.createdAt,
        likeCount: m.likes.length,
        likedByMe: requesterUid ? m.likes.includes(requesterUid) : false,
        commentCount: m.comments.length,
      }));
  });
}

function listMediaByUser(uid, requesterUid) {
  return readDb((data) => {
    const poster = data.users.find((u) => u.uid === uid);
    const avatar = (poster && poster.avatar) || null;
    return data.media
      .filter((m) => m.uid === uid)
      .slice()
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((m) => ({
        id: m.id,
        uid: m.uid,
        name: m.name,
        avatar,
        type: m.type,
        filename: m.filename,
        caption: m.caption,
        createdAt: m.createdAt,
        likeCount: m.likes.length,
        likedByMe: requesterUid ? m.likes.includes(requesterUid) : false,
        commentCount: m.comments.length,
      }));
  });
}

function deleteMedia(id, uid) {
  return withDb((data) => {
    const idx = data.media.findIndex((m) => m.id === id && m.uid === uid);
    if (idx === -1) return null;
    const [removed] = data.media.splice(idx, 1);
    return removed;
  });
}

function toggleLike(mediaId, uid) {
  return withDb((data) => {
    const item = data.media.find((m) => m.id === mediaId);
    if (!item) return null;
    if (!item.likes) item.likes = [];
    const idx = item.likes.indexOf(uid);
    if (idx === -1) {
      item.likes.push(uid);
    } else {
      item.likes.splice(idx, 1);
    }
    return { liked: idx === -1, likeCount: item.likes.length };
  });
}

function addComment(mediaId, { uid, name, text }) {
  return withDb((data) => {
    const item = data.media.find((m) => m.id === mediaId);
    if (!item) return null;
    if (!item.comments) item.comments = [];
    const poster = data.users.find((u) => u.uid === uid);
    const comment = {
      id: crypto.randomUUID(),
      uid,
      name,
      avatar: (poster && poster.avatar) || null,
      text,
      createdAt: new Date().toISOString(),
    };
    item.comments.push(comment);
    return comment;
  });
}

function listComments(mediaId) {
  return readDb((data) => {
    const item = data.media.find((m) => m.id === mediaId);
    if (!item) return null;
    return (item.comments || []).map((c) => {
      const poster = data.users.find((u) => u.uid === c.uid);
      return { ...c, avatar: c.avatar || (poster && poster.avatar) || null };
    });
  });
}

// --- Messages ---
function addMessage({ from, to, text }) {
  return withDb((data) => {
    const msg = { id: crypto.randomUUID(), from, to, text, createdAt: new Date().toISOString() };
    data.messages.push(msg);
    return msg;
  });
}

function listMessagesBetween(a, b) {
  return readDb((data) =>
    data.messages
      .filter((m) => (m.from === a && m.to === b) || (m.from === b && m.to === a))
      .sort((x, y) => new Date(x.createdAt) - new Date(y.createdAt))
  );
}

// list the most recent message with each person someone has talked to (for a conversation list)
function listConversations(uid) {
  return readDb((data) => {
    const byPartner = new Map();
    for (const m of data.messages) {
      let partner = null;
      if (m.from === uid) partner = m.to;
      else if (m.to === uid) partner = m.from;
      else continue;
      const existing = byPartner.get(partner);
      if (!existing || new Date(m.createdAt) > new Date(existing.createdAt)) {
        byPartner.set(partner, m);
      }
    }
    return Array.from(byPartner.entries())
      .map(([partner, lastMessage]) => ({ partner, lastMessage }))
      .sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt));
  });
}

module.exports = {
  createUser,
  findUserByUid,
  setUserTheme,
  setUserAvatar,
  listUsersPublic,
  toggleFollow,
  getUserProfile,
  setAdminBonusFollowers,
  listAllUsersAdmin,
  addMedia,
  listMedia,
  listMediaByUser,
  deleteMedia,
  toggleLike,
  addComment,
  listComments,
  addMessage,
  listMessagesBetween,
  listConversations,
};
