// themes.js — shared utilities + 10 selectable themes
// Loaded on every page (before app.js / profile.js etc.)

const THEME_LIST = [
  { id: 'pure-void',        label: 'Pure void',        colors: ['#000000', '#111111', '#ff3b3b'] },
  { id: 'neon-cyber',       label: 'Neon cyber',        colors: ['#0a0a0a', '#121212', '#00f5ff'] },
  { id: 'deep-ocean',       label: 'Deep ocean',        colors: ['#0a1628', '#0f2040', '#00b4d8'] },
  { id: 'royal-gold',       label: 'Royal gold',        colors: ['#0a0a00', '#141400', '#d4a017'] },
  { id: 'drishti-academic', label: 'Drishti academic',  colors: ['#f0f4f8', '#ffffff', '#1e3a8a'] },
  { id: 'astro-mystic',     label: 'Astro mystic',      colors: ['#0f0a1a', '#1a1228', '#b8860b'] },
  { id: 'forest-minimal',   label: 'Forest minimal',    colors: ['#0a1208', '#0f1a0c', '#2ecc71'] },
  { id: 'sunset-gradient',  label: 'Sunset gradient',   colors: ['#1a0a2e', '#240f3d', '#ff6b9d'] },
  { id: 'ice-glass',        label: 'Ice glass',         colors: ['#eef2ff', '#f8faff', '#3b82f6'] },
  { id: 'blood-moon',       label: 'Blood moon',        colors: ['#080000', '#120000', '#cc0000'] },
];

const DEFAULT_THEME = 'pure-void';

function applyTheme(themeId) {
  const valid = THEME_LIST.some(t => t.id === themeId);
  document.documentElement.setAttribute('data-theme', valid ? themeId : DEFAULT_THEME);
  try { localStorage.setItem('not_theme', valid ? themeId : DEFAULT_THEME); } catch(e) {}
}

function getStoredTheme() {
  try { return localStorage.getItem('not_theme') || DEFAULT_THEME; } catch(e) { return DEFAULT_THEME; }
}

// 950 → "950"  1000 → "1k"  1900 → "1.9k"  1500000 → "1.5M"
function formatCount(n) {
  n = Number(n) || 0;
  if (n < 1000) return String(n);
  if (n < 1000000) {
    const v = Math.floor(n / 100) / 10;
    return (Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)) + 'k';
  }
  const v = Math.floor(n / 100000) / 10;
  return (Number.isInteger(v) ? v.toFixed(0) : v.toFixed(1)) + 'M';
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function initials(name) {
  return (name || '?').trim().slice(0, 2).toUpperCase();
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function timeShort(iso) {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

// Returns HTML for a circular avatar — uses photo if available, falls back to initials
function avatarHtml(uid, name, avatarFile, size) {
  // size: 'xs' 24px | 'sm' 34px | 'md' 44px | 'lg' 80px
  const s = size || 'sm';
  if (avatarFile) {
    return `<img class="avatar avatar-${s}" src="/uploads/avatars/${escapeHtml(avatarFile)}" alt="${escapeHtml(name)}" />`;
  }
  return `<span class="avatar avatar-${s} avatar-init">${initials(name)}</span>`;
}
