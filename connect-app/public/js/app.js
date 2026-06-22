// app.js – home view, users view, shared card helpers, view routing
// Depends on themes.js being loaded first (escapeHtml, formatCount, formatTime, avatarHtml, applyTheme)

let currentUser = null; // { uid, name, avatar, theme } | null
let activeTab = 'all';
let allUsers = []; // used by users view

// ─── AUTH ──────────────────────────────────────────────────────
async function loadMe() {
  try {
    const res = await fetch('/api/me');
    if (!res.ok) { currentUser = null; return; }
    currentUser = await res.json();
  } catch { currentUser = null; }
}

// ─── SUB-STRIP ─────────────────────────────────────────────────
function renderSubStrip() {
  const el = document.getElementById('subStrip');
  if (!el) return;

  const gearSvg = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;

  if (currentUser) {
    const av = avatarHtml(currentUser.uid, currentUser.name, currentUser.avatar, 'xs');
    el.innerHTML = `
      <a class="icon-btn" href="/settings.html" title="Settings">${gearSvg}</a>
      <a class="who-badge" href="/profile.html?uid=${currentUser.uid}">
        ${av}
        <span class="uid-part">#${currentUser.uid}</span>
        <span class="name-part">${escapeHtml(currentUser.name)}</span>
      </a>
      <button class="btn btn-ghost btn-sm" id="logoutBtn">Log out</button>
    `;
    document.getElementById('logoutBtn').addEventListener('click', async () => {
      await fetch('/api/logout', { method: 'POST' });
      window.location.reload();
    });
  } else {
    el.innerHTML = `
      <a class="icon-btn" href="/settings.html" title="Settings">${gearSvg}</a>
      <a class="btn btn-ghost btn-sm" href="/login.html">Log in</a>
      <a class="btn btn-accent btn-sm" href="/register.html">Create ID</a>
    `;
  }
}

function renderMyBadge() {
  const el = document.getElementById('myBadge');
  if (!el) return;
  if (!currentUser) { el.innerHTML = ''; return; }
  const av = avatarHtml(currentUser.uid, currentUser.name, currentUser.avatar, 'md');
  el.innerHTML = `
    <div class="badge">
      ${av}
      <div>
        <div class="badge-label">Your N ID</div>
        <div class="badge-uid">${currentUser.uid}</div>
        <div class="badge-name">${escapeHtml(currentUser.name)}</div>
      </div>
      <div class="badge-corner">ID</div>
    </div>
  `;
}

// ─── MEDIA CARD ────────────────────────────────────────────────
function mediaCard(item) {
  const src = `/uploads/${item.type === 'photo' ? 'photos' : 'videos'}/${item.filename}`;
  const mediaTag = item.type === 'photo'
    ? `<img src="${src}" alt="${escapeHtml(item.caption || '')}" loading="lazy" />`
    : `<video src="${src}" controls preload="metadata"></video>`;

  const av = avatarHtml(item.uid, item.name, item.avatar || null, 'xs');

  return `
    <div class="card" data-media-id="${item.id}">
      <div class="media-wrap">${mediaTag}</div>
      <div class="card-body">
        ${item.caption ? `<div class="caption">${escapeHtml(item.caption)}</div>` : ''}
        <div class="meta-row">
          <span class="id-tag">
            <a class="id-tag-link" href="/profile.html?uid=${item.uid}">${av} ${escapeHtml(item.name)} <span class="uid-chip">#${item.uid}</span></a>
          </span>
          <span class="timestamp">${formatTime(item.createdAt)}</span>
        </div>
        <div class="card-actions">
          <button class="action-btn like-btn ${item.likedByMe ? 'liked' : ''}" data-action="like">
            <svg viewBox="0 0 24 24" fill="${item.likedByMe ? '#ec4899' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7.5-4.8-10-9.3C.7 7.7 3 4.3 6.4 4.3c2 0 3.6 1.4 5.6 3.4 2-2 3.6-3.4 5.6-3.4 3.4 0 5.7 3.4 4.4 7.4-2.5 4.5-10 9.3-10 9.3z"/></svg>
            <span class="like-count">${item.likeCount || 0}</span>
          </button>
          <button class="action-btn comment-toggle" data-action="toggle-comments">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
            <span class="comment-count">${item.commentCount || 0}</span>
          </button>
        </div>
        <div class="comments-section">
          <div class="comment-list"></div>
          <form class="comment-form" data-action="add-comment">
            <input type="text" placeholder="Write a comment…" maxlength="500" required />
            <button type="submit">Post</button>
          </form>
        </div>
      </div>
    </div>
  `;
}

function renderComments(listEl, comments) {
  if (comments.length === 0) { listEl.innerHTML = '<div class="comment-empty">No comments yet.</div>'; return; }
  listEl.innerHTML = comments.map(c => `
    <div class="comment-item">
      <span class="c-name">${escapeHtml(c.name)}</span><span class="c-text">${escapeHtml(c.text)}</span>
      <span class="c-time">${formatTime(c.createdAt)}</span>
    </div>
  `).join('');
  listEl.scrollTop = listEl.scrollHeight;
}

function setupFeedInteractions(grid) {
  if (!grid) return;
  grid.addEventListener('click', async (e) => {
    const card = e.target.closest('.card');
    if (!card) return;
    const mediaId = card.dataset.mediaId;

    if (e.target.closest('[data-action="like"]')) {
      if (!currentUser) { window.location.href = '/login.html'; return; }
      const res = await fetch(`/api/media/${mediaId}/like`, { method: 'POST' });
      if (!res.ok) return;
      const data = await res.json();
      const btn = card.querySelector('.like-btn');
      btn.classList.toggle('liked', data.liked);
      btn.querySelector('svg').setAttribute('fill', data.liked ? '#ec4899' : 'none');
      btn.querySelector('.like-count').textContent = data.likeCount;
      return;
    }

    if (e.target.closest('[data-action="toggle-comments"]')) {
      const section = card.querySelector('.comments-section');
      const opening = !section.classList.contains('open');
      section.classList.toggle('open', opening);
      if (opening && !section.dataset.loaded) {
        const res = await fetch(`/api/media/${mediaId}/comments`);
        const comments = res.ok ? await res.json() : [];
        renderComments(section.querySelector('.comment-list'), comments);
        section.dataset.loaded = '1';
      }
      return;
    }
  });

  grid.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-action="add-comment"]');
    if (!form) return;
    e.preventDefault();
    const card = form.closest('.card');
    const mediaId = card.dataset.mediaId;
    const input = form.querySelector('input');
    const text = input.value.trim();
    if (!text || !currentUser) { if (!currentUser) window.location.href = '/login.html'; return; }

    const res = await fetch(`/api/media/${mediaId}/comments`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }),
    });
    if (!res.ok) return;
    const comment = await res.json();
    input.value = '';
    const section = card.querySelector('.comments-section');
    const listEl = section.querySelector('.comment-list');
    if (listEl.querySelector('.comment-empty')) listEl.innerHTML = '';
    listEl.insertAdjacentHTML('beforeend', `
      <div class="comment-item">
        <span class="c-name">${escapeHtml(comment.name)}</span><span class="c-text">${escapeHtml(comment.text)}</span>
        <span class="c-time">${formatTime(comment.createdAt)}</span>
      </div>
    `);
    listEl.scrollTop = listEl.scrollHeight;
    const countEl = card.querySelector('.comment-count');
    countEl.textContent = Number(countEl.textContent) + 1;
  });
}

// ─── HOME FEED ─────────────────────────────────────────────────
async function loadFeed() {
  const grid = document.getElementById('feedGrid');
  const empty = document.getElementById('emptyState');
  if (!grid) return;
  const res = await fetch(`/api/media?type=${activeTab}`);
  const items = res.ok ? await res.json() : [];
  if (items.length === 0) { grid.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  grid.innerHTML = items.map(mediaCard).join('');
}

function setupTabs() {
  const tabs = document.getElementById('tabs');
  if (!tabs) return;
  tabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    tabs.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.type;
    loadFeed();
  });
}

function setupUpload() {
  const shareBtn = document.getElementById('shareBtn');
  const backdrop = document.getElementById('uploadBackdrop');
  const cancelBtn = document.getElementById('cancelUpload');
  const form = document.getElementById('uploadForm');
  const fileInput = document.getElementById('fileInput');
  const fileLabel = document.getElementById('fileDropLabel');
  const errorBox = document.getElementById('uploadError');
  if (!shareBtn) return;

  shareBtn.addEventListener('click', () => {
    if (!currentUser) { window.location.href = '/register.html'; return; }
    errorBox.textContent = '';
    form.reset();
    fileLabel.classList.remove('has-file');
    fileLabel.innerHTML = 'Click to choose a photo or video<br /><span style="font-size:11px;">Photos up to 8MB · Videos up to 25MB</span>';
    backdrop.style.display = 'flex';
  });

  cancelBtn.addEventListener('click', () => backdrop.style.display = 'none');
  backdrop.addEventListener('click', e => { if (e.target === backdrop) backdrop.style.display = 'none'; });

  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) { fileLabel.classList.add('has-file'); fileLabel.textContent = fileInput.files[0].name; }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    errorBox.textContent = '';
    if (!fileInput.files[0]) { errorBox.textContent = 'Choose a photo or video first.'; return; }
    const submitBtn = document.getElementById('submitUpload');
    submitBtn.disabled = true; submitBtn.textContent = 'Sharing…';
    const fd = new FormData();
    fd.append('media', fileInput.files[0]);
    fd.append('caption', document.getElementById('captionInput').value);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) { errorBox.textContent = data.error || 'Upload failed.'; return; }
      backdrop.style.display = 'none';
      activeTab = 'all';
      document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.type === 'all'));
      loadFeed();
    } catch { errorBox.textContent = 'Could not reach the server.'; }
    finally { submitBtn.disabled = false; submitBtn.textContent = 'Share'; }
  });
}

// ─── USERS VIEW ────────────────────────────────────────────────
async function loadUsers() {
  const list = document.getElementById('usersList');
  if (!list) return;
  list.innerHTML = '<div class="empty-state"><strong>Loading…</strong></div>';

  const res = await fetch('/api/users');
  if (!res.ok) {
    list.innerHTML = '<div class="empty-state"><strong>Log in to see other members</strong></div>';
    return;
  }
  allUsers = await res.json();
  renderUserList(allUsers);
}

function renderUserList(users) {
  const list = document.getElementById('usersList');
  if (!list) return;
  if (users.length === 0) {
    list.innerHTML = '<div class="empty-state"><strong>No members yet</strong>Register to be the first.</div>';
    return;
  }
  list.innerHTML = users.map(u => {
    const av = avatarHtml(u.uid, u.name, u.avatar, 'md');
    const followBtn = currentUser
      ? `<button class="follow-pill ${u.isFollowing ? 'following' : ''}" data-uid="${u.uid}" data-action="follow">${u.isFollowing ? 'Following' : '+ Follow'}</button>`
      : `<a class="follow-pill" href="/login.html">Log in</a>`;
    return `
      <div class="user-row">
        <a href="/profile.html?uid=${u.uid}">${av}</a>
        <div class="user-info">
          <a class="user-name" href="/profile.html?uid=${u.uid}">${escapeHtml(u.name)}</a>
          <div class="user-uid">#${u.uid}</div>
          <div class="user-fol">${formatCount(u.followerCount)} followers</div>
        </div>
        <div class="row-actions">${followBtn}</div>
      </div>
    `;
  }).join('');
}

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action="follow"]');
  if (!btn) return;
  const targetUid = btn.dataset.uid;
  if (!currentUser) { window.location.href = '/login.html'; return; }
  btn.disabled = true;
  const res = await fetch(`/api/follow/${targetUid}`, { method: 'POST' });
  if (res.ok) {
    const data = await res.json();
    btn.textContent = data.following ? 'Following' : '+ Follow';
    btn.classList.toggle('following', data.following);
    const row = btn.closest('.user-row');
    if (row) row.querySelector('.user-fol').textContent = `${formatCount(data.followerCount)} followers`;
    const user = allUsers.find(u => u.uid === targetUid);
    if (user) { user.isFollowing = data.following; user.followerCount = data.followerCount; }
  }
  btn.disabled = false;
});

// user search
document.addEventListener('input', (e) => {
  if (e.target.id !== 'userSearch') return;
  const q = e.target.value.toLowerCase();
  const filtered = q ? allUsers.filter(u => u.name.toLowerCase().includes(q) || u.uid.includes(q)) : allUsers;
  renderUserList(filtered);
});

// ─── VIEW ROUTING ──────────────────────────────────────────────
let usersLoaded = false;

function switchView(viewId) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const view = document.getElementById(`view-${viewId}`);
  const navBtn = document.querySelector(`.nav-btn[data-view="${viewId}"]`);
  if (view) view.classList.add('active');
  if (navBtn) navBtn.classList.add('active');

  if (viewId === 'users' && !usersLoaded) { usersLoaded = true; loadUsers(); }
}

const _bottomNav = document.getElementById('bottomNav');
_bottomNav && _bottomNav.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-btn');
  if (!btn) return;
  switchView(btn.dataset.view);
});

// expose for chat.js to switch to a thread
window.switchToChat = function() { switchView('chat'); };

// ─── INIT ──────────────────────────────────────────────────────
(async function init() {
  await loadMe();
  if (currentUser && currentUser.theme) applyTheme(currentUser.theme);
  renderSubStrip();
  renderMyBadge();
  setupTabs();
  setupUpload();
  setupFeedInteractions(document.getElementById('feedGrid'));
  loadFeed();
  document.dispatchEvent(new CustomEvent('app-ready', { detail: currentUser }));

  // deep-link: /?openChat=UID (from profile page Message button)
  const openChatUid = new URLSearchParams(window.location.search).get('openChat');
  if (openChatUid && currentUser) {
    switchView('chat');
    // let chat.js initialize first (it listens for app-ready)
    setTimeout(async () => {
      const usersRes = await fetch('/api/users');
      const members = usersRes.ok ? await usersRes.json() : [];
      const member = members.find(m => m.uid === openChatUid) || { uid: openChatUid, name: openChatUid };
      window.openChatWith && window.openChatWith(member);
    }, 200);
  }
})();
