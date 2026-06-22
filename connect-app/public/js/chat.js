// public/js/chat.js — full-page chat section for the view-chat SPA panel
// Depends on themes.js: escapeHtml, avatarHtml, timeShort, initials

let socket = null;
let chatUser = null;
let chatMembers = [];
let chatConversations = [];
let chatOnline = new Set();
let chatOpenUid = null;

const $ = (id) => document.getElementById(id);
const convList    = $('chatConvList');
const msgArea     = $('chatMessages');
const msgForm     = $('chatForm');
const msgInput    = $('chatInput');
const threadHeader = $('chatThreadHeader');
const threadName  = $('chatThreadName');
const threadUid   = $('chatThreadUid');
const emptyState  = $('chatEmptyState');
const backBtn     = $('chatBackBtn');
const navChatBtn  = $('navChat');
const sidebar     = $('chatSidebar');
const threadPanel = $('chatThreadPanel');

function markUnread(on) {
  navChatBtn && navChatBtn.classList.toggle('has-unread', on);
}

function renderConvList() {
  if (!convList) return;

  if (!chatUser) {
    convList.innerHTML = `
      <div class="chat-not-logged">
        <p>Log in to start chatting</p>
        <a href="/login.html" class="btn btn-accent btn-sm">Log in</a>
      </div>`;
    return;
  }

  const seen = new Set();
  const rows = [];
  for (const c of chatConversations) {
    seen.add(c.partner.uid);
    rows.push({ member: c.partner, preview: c.lastMessage.text, hasMsg: true });
  }
  for (const m of chatMembers) {
    if (!seen.has(m.uid)) rows.push({ member: m, preview: null, hasMsg: false });
  }

  if (rows.length === 0) {
    convList.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-dim);font-size:13px;">No other members yet.</div>';
    return;
  }

  convList.innerHTML = rows.map(r => {
    const av = avatarHtml(r.member.uid, r.member.name, r.member.avatar || null, 'sm');
    const online = chatOnline.has(r.member.uid);
    const isActive = chatOpenUid === r.member.uid;
    return `<button class="chat-conv-item${isActive ? ' active' : ''}"
        data-uid="${r.member.uid}"
        data-name="${escapeHtml(r.member.name)}"
        data-avatar="${r.member.avatar || ''}">
      ${av}
      <span class="conv-info">
        <span class="conv-name">
          ${escapeHtml(r.member.name)}
          <span style="font-family:var(--font-mono);font-size:10px;color:var(--text-dim);font-weight:400;">#${r.member.uid.slice(-4)}</span>
        </span>
        <span class="conv-preview">${r.preview ? escapeHtml(r.preview) : '<em style="opacity:.5">No messages yet</em>'}</span>
      </span>
      <span class="presence-dot${online ? ' online' : ''}"></span>
    </button>`;
  }).join('');
}

async function openThread(member) {
  chatOpenUid = member.uid;
  markUnread(false);

  if (threadHeader) {
    threadHeader.style.display = 'flex';
    if (threadName) threadName.textContent = member.name;
    if (threadUid) threadUid.textContent = '#' + member.uid;
  }
  if (emptyState) emptyState.style.display = 'none';
  if (msgArea) { msgArea.style.display = 'flex'; msgArea.innerHTML = '<div style="color:var(--text-dim);font-size:13px;align-self:center;margin:auto;">Loading…</div>'; }
  if (msgForm) msgForm.style.display = 'flex';

  // mobile: show thread, hide sidebar
  if (window.innerWidth <= 600) {
    sidebar && sidebar.classList.add('slide-out');
    threadPanel && threadPanel.classList.remove('slide-out');
  }

  renderConvList();

  const res = await fetch(`/api/messages/${member.uid}`);
  const msgs = res.ok ? await res.json() : [];
  renderMessages(msgs);
  msgInput && msgInput.focus();
}

function closeThread() {
  chatOpenUid = null;
  if (threadHeader) threadHeader.style.display = 'none';
  if (emptyState) emptyState.style.display = 'flex';
  if (msgArea) { msgArea.style.display = 'none'; msgArea.innerHTML = ''; }
  if (msgForm) msgForm.style.display = 'none';
  if (window.innerWidth <= 600) {
    sidebar && sidebar.classList.remove('slide-out');
    threadPanel && threadPanel.classList.add('slide-out');
  }
  renderConvList();
}

function buildMsgHtml(m) {
  const isMine = chatUser && m.from === chatUser.uid;
  const av = isMine
    ? avatarHtml(chatUser.uid, chatUser.name, chatUser.avatar || null, 'xs')
    : avatarHtml(m.from, m.fromName || '', m.fromAvatar || null, 'xs');
  return `<div class="msg-wrap ${isMine ? 'mine' : 'theirs'}">
    ${!isMine ? av : ''}
    <div class="msg">${escapeHtml(m.text)}<span class="msg-time">${timeShort(m.createdAt)}</span></div>
    ${isMine ? av : ''}
  </div>`;
}

function renderMessages(msgs) {
  if (!msgArea) return;
  if (msgs.length === 0) {
    msgArea.innerHTML = '<div style="color:var(--text-dim);font-size:13px;align-self:center;margin:auto;">No messages yet. Say hello.</div>';
    return;
  }
  msgArea.innerHTML = msgs.map(buildMsgHtml).join('');
  msgArea.scrollTop = msgArea.scrollHeight;
}

function appendMsg(m) {
  if (!msgArea) return;
  // clear placeholder text
  const ph = msgArea.querySelector('div[style*="align-self"]');
  if (ph) ph.remove();
  msgArea.insertAdjacentHTML('beforeend', buildMsgHtml(m));
  msgArea.scrollTop = msgArea.scrollHeight;
}

// ─── Events ────────────────────────────────────────────────────────────

convList && convList.addEventListener('click', (e) => {
  const btn = e.target.closest('.chat-conv-item');
  if (!btn) return;
  openThread({ uid: btn.dataset.uid, name: btn.dataset.name, avatar: btn.dataset.avatar || null });
});

backBtn && backBtn.addEventListener('click', closeThread);

msgForm && msgForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = msgInput && msgInput.value.trim();
  if (!text || !chatOpenUid || !socket) return;
  socket.emit('private_message', { to: chatOpenUid, text });
  if (msgInput) msgInput.value = '';
});

// ─── Socket.io ─────────────────────────────────────────────────────────

async function initChat(user) {
  chatUser = user;

  if (!user) {
    renderConvList();
    return;
  }

  const [usersRes, convRes, onlineRes] = await Promise.all([
    fetch('/api/users'),
    fetch('/api/conversations'),
    fetch('/api/online'),
  ]);
  chatMembers      = usersRes.ok ? await usersRes.json() : [];
  chatConversations = convRes.ok ? await convRes.json() : [];
  const onlineData = onlineRes.ok ? await onlineRes.json() : { online: [] };
  chatOnline = new Set(onlineData.online);
  renderConvList();

  socket = io();

  socket.on('presence', ({ uid, online }) => {
    if (online) chatOnline.add(uid); else chatOnline.delete(uid);
    renderConvList();
  });

  socket.on('private_message', (m) => {
    const partnerUid = m.from === chatUser.uid ? m.to : m.from;

    const existing = chatConversations.find(c => c.partner.uid === partnerUid);
    if (existing) {
      existing.lastMessage = m;
    } else {
      const member = chatMembers.find(u => u.uid === partnerUid) || { uid: partnerUid, name: 'Member', avatar: null };
      chatConversations.push({ partner: member, lastMessage: m });
    }
    chatConversations.sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt));

    if (chatOpenUid === partnerUid) {
      appendMsg(m);
    } else if (m.from !== chatUser.uid) {
      markUnread(true);
    }
    renderConvList();
  });

  socket.on('chat_error', msg => console.warn('Chat:', msg));
}

// ─── Public API ────────────────────────────────────────────────────────

// Called by profile.html "Message" button
window.openChatWith = function(member) {
  if (!chatUser) { window.location.href = '/login.html'; return; }
  window.switchToChat && window.switchToChat();
  // give the view a frame to appear before trying to open the thread
  setTimeout(() => openThread(member), 80);
};

document.addEventListener('app-ready', (e) => initChat(e.detail));
