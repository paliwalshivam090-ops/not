// public/js/profile.js
// Depends on themes.js (avatarHtml, escapeHtml, formatCount, initials)
// and app.js helper functions: mediaCard, setupFeedInteractions

const targetUid = new URLSearchParams(window.location.search).get('uid');

function profileBadgeHtml(profile) {
  const av = avatarHtml(profile.uid, profile.name, profile.avatar || null, 'lg');
  const followBtn = profile.isSelf
    ? ''
    : `<button class="btn btn-accent btn-follow ${profile.isFollowing ? 'following' : ''}" id="followBtn">
         ${profile.isFollowing ? 'Following' : '+ Follow'}
       </button>
       <a class="btn" href="/?openChat=${profile.uid}" id="messageBtn">Message</a>`;

  const loginPrompt = !profile.isSelf
    ? `<a href="/login.html" class="btn btn-accent">Log in to follow</a>`
    : '';

  return `
    <div class="profile-header">
      <div class="badge" style="flex:1; min-width:240px; gap:20px;">
        ${av}
        <div>
          <div class="badge-label">${profile.isSelf ? 'Your member ID' : 'Member ID'}</div>
          <div class="badge-uid">${profile.uid}</div>
          <div class="badge-name">${escapeHtml(profile.name)}</div>
        </div>
        <div class="badge-corner">ID</div>
      </div>
      <div class="profile-stats">
        <div class="stat-pill" title="${profile.followerCount} followers">
          <span class="stat-num">${formatCount(profile.followerCount)}</span>
          <span class="stat-label">Followers</span>
        </div>
        <div class="stat-pill" title="${profile.followingCount} following">
          <span class="stat-num">${formatCount(profile.followingCount)}</span>
          <span class="stat-label">Following</span>
        </div>
      </div>
      <div class="profile-actions">
        ${followBtn || loginPrompt}
      </div>
    </div>`;
}

async function loadProfile(me) {
  const wrap = document.getElementById('profileHeaderWrap');

  if (!targetUid) {
    wrap.innerHTML = '<div class="empty-state"><strong>No member ID given</strong></div>';
    return;
  }

  const res = await fetch(`/api/profile/${targetUid}`);
  if (!res.ok) {
    wrap.innerHTML = '<div class="empty-state"><strong>Member not found</strong></div>';
    return;
  }

  const profile = await res.json();
  wrap.innerHTML = profileBadgeHtml(profile);

  // Follow button
  const followBtn = document.getElementById('followBtn');
  if (followBtn) {
    followBtn.addEventListener('click', async () => {
      if (!me) { window.location.href = '/login.html'; return; }
      followBtn.disabled = true;
      const res = await fetch(`/api/follow/${targetUid}`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        followBtn.textContent = data.following ? 'Following' : '+ Follow';
        followBtn.classList.toggle('following', data.following);
        // update follower count pill
        const pill = document.querySelector('.profile-stats .stat-pill');
        if (pill) {
          pill.querySelector('.stat-num').textContent = formatCount(data.followerCount);
          pill.title = `${data.followerCount} followers`;
        }
      }
      followBtn.disabled = false;
    });
  }

  // Avatar upload zone (own profile only)
  const avatarZone = document.getElementById('avatarZone');
  if (profile.isSelf && avatarZone) {
    avatarZone.style.display = 'flex';
    const preview = document.getElementById('avatarPreview');
    preview.innerHTML = avatarHtml(profile.uid, profile.name, profile.avatar || null, 'lg');

    const avatarInput = document.getElementById('avatarInput');
    const avatarStatus = document.getElementById('avatarStatus');

    avatarInput.addEventListener('change', async () => {
      const file = avatarInput.files[0];
      if (!file) return;
      avatarStatus.textContent = 'Uploading…';
      const fd = new FormData();
      fd.append('avatar', file);
      try {
        const res = await fetch('/api/profile/avatar', { method: 'POST', body: fd });
        const data = await res.json();
        if (!res.ok) { avatarStatus.textContent = data.error || 'Upload failed.'; return; }
        preview.innerHTML = avatarHtml(profile.uid, profile.name, data.avatar, 'lg');
        avatarStatus.textContent = 'Photo updated!';
        setTimeout(() => { avatarStatus.textContent = ''; }, 2000);
        // update the badge avatar too
        const badgeImg = wrap.querySelector('.badge .avatar');
        if (badgeImg) {
          badgeImg.outerHTML = avatarHtml(profile.uid, profile.name, data.avatar, 'lg');
        }
      } catch {
        avatarStatus.textContent = 'Upload failed.';
      }
      avatarInput.value = '';
    });
  }

  loadPosts(me);
}

async function loadPosts(me) {
  const grid = document.getElementById('profileGrid');
  const empty = document.getElementById('emptyState');
  const title = document.getElementById('postsTitle');
  if (!grid) return;

  const res = await fetch(`/api/profile/${targetUid}/posts`);
  const posts = res.ok ? await res.json() : [];

  title && (title.style.display = 'block');

  if (posts.length === 0) {
    grid.innerHTML = '';
    empty && (empty.style.display = 'block');
    return;
  }
  empty && (empty.style.display = 'none');
  grid.innerHTML = posts.map(mediaCard).join('');
  setupFeedInteractions && setupFeedInteractions(grid);
}

// renderSubStrip for profile page (so N ID shows in subheader when logged in)
async function profileInit() {
  let me = null;
  try {
    const res = await fetch('/api/me');
    if (res.ok) me = await res.json();
  } catch {}

  if (me && me.theme) applyTheme(me.theme);

  // show N ID in substrip if logged in
  const strip = document.getElementById('subStrip');
  if (strip && me) {
    const gearLink = strip.querySelector('.icon-btn');
    const av = avatarHtml(me.uid, me.name, me.avatar || null, 'xs');
    const whoHtml = `<a class="who-badge" href="/profile.html?uid=${me.uid}">${av}<span class="uid-part">#${me.uid}</span><span class="name-part">${escapeHtml(me.name)}</span></a>
      <button class="btn btn-ghost btn-sm" id="profileLogout">Log out</button>`;
    // insert after gear icon
    if (gearLink) {
      gearLink.insertAdjacentHTML('afterend', whoHtml);
    }
    document.getElementById('profileLogout')?.addEventListener('click', async () => {
      await fetch('/api/logout', { method: 'POST' });
      window.location.reload();
    });
  }

  loadProfile(me);
}

profileInit();
