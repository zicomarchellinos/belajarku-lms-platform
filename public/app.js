'use strict';
/* BelajarKu frontend — Moodle-style LMS layout, vanilla JS SPA (hash routing). */

const state = {
  user: null,
  lang: localStorage.getItem('belajarku-lang') || 'id',
  categories: [],
  myCourses: [],
  catalog: { search: '', category: 'Semua', level: '', price: 'all', sort: 'popular' },
  dashboardTab: 'inprogress',
  quiz: null,
};
const $view = document.getElementById('view');
const t = (key) => (window.I18N[state.lang] && window.I18N[state.lang][key]) || window.I18N.id[key] || key;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = (n) => (n === 0 ? t('free') : 'Rp' + Number(n).toLocaleString('id-ID'));
const num = (n) => Number(n).toLocaleString('id-ID');
const initials = (name) => String(name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
const fmtDate = (d) => {
  if (!d) return '-';
  const date = new Date(String(d).replace(' ', 'T') + (String(d).includes('T') ? '' : 'Z'));
  return isNaN(date) ? String(d) : date.toLocaleDateString(state.lang === 'id' ? 'id-ID' : 'en-GB',
    { day: 'numeric', month: 'long', year: 'numeric' });
};
const stars = (rating) => '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating));
const durationText = (min) => (min >= 60
  ? `${Math.floor(min / 60)}j ${min % 60 ? (min % 60) + 'm' : ''}`.trim() : `${min} mnt`);

async function api(path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Permintaan gagal (${res.status})`);
  return data;
}

let toastTimer;
function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = 'toast' + (isError ? ' error' : '');
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
}
const fail = (err) => toast(err.message || String(err), true);

function openModal(html, wide = false) {
  document.getElementById('modalRoot').innerHTML =
    `<div class="modal-back" data-action="modal-back"><div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true">${html}</div></div>`;
}
function closeModal() { document.getElementById('modalRoot').innerHTML = ''; }

/* ---------------- icons (inline SVG, original) ---------------- */
const ICONS = {
  dashboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6h-6v6H4a1 1 0 01-1-1z" stroke-linejoin="round"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  files: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z" stroke-linejoin="round"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19V5a2 2 0 012-2h13v16H6a2 2 0 00-2 2zm0 0a2 2 0 002 2h13" stroke-linejoin="round"/></svg>',
  cert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="9" r="6"/><path d="M8.5 14L7 21l5-2.5L17 21l-1.5-7" stroke-linejoin="round"/></svg>',
  users: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5M16 4.6a3.5 3.5 0 010 6.8M17.8 15.3c2 .6 3.3 2.1 3.8 4.7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l8 3v6c0 4.5-3.4 7.7-8 9-4.6-1.3-8-4.5-8-9V6z" stroke-linejoin="round"/><path d="M9 12l2 2 4-4"/></svg>',
  page: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2h8l5 5v15H6z" stroke-linejoin="round"/><path d="M14 2v5h5M9 13h7M9 17h7"/></svg>',
  video: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg>',
  quiz: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.3A2.6 2.6 0 1112 12.4V14"/><circle cx="12" cy="17.2" r=".6" fill="currentColor"/></svg>',
  assign: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v4h16v-4" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  forum: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 5h16v11H9l-5 4z" stroke-linejoin="round"/></svg>',
  url: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 14a5 5 0 007.1 0l2.8-2.8a5 5 0 00-7.1-7.1L11 5.9M14 10a5 5 0 00-7.1 0L4.1 12.8a5 5 0 007.1 7.1L13 18.1"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="M4 12.5l5 5L20 6.5" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20.5S3.5 15 3.5 9.3A4.6 4.6 0 0112 6a4.6 4.6 0 018.5 3.3c0 5.7-8.5 11.2-8.5 11.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>',
  clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></svg>',
};
const activityIcon = (type) => ({
  video: ['ic-video', ICONS.video, 'URL / Video'],
  teks: ['ic-page', ICONS.page, 'Page'],
  quiz: ['ic-quiz', ICONS.quiz, 'Quiz'],
  assignment: ['ic-assign', ICONS.assign, 'Assignment'],
  forum: ['ic-forum', ICONS.forum, 'Forum'],
}[type] || ['ic-page', ICONS.page, 'Page']);

/* ---------------- chrome: navbar, drawer, language ---------------- */
function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('.lang-toggle button').forEach((b) =>
    b.classList.toggle('active', b.dataset.lang === state.lang));
}

function renderAuthArea() {
  const area = document.getElementById('authArea');
  const bell = document.getElementById('bellBtn');
  const msg = document.getElementById('msgBtn');
  if (!state.user) {
    bell.hidden = true; msg.hidden = true;
    area.innerHTML = `<a class="btn btn-secondary btn-sm" href="#/masuk">${t('login')}</a>
      <a class="btn btn-primary btn-sm" href="#/masuk?mode=daftar">${t('register')}</a>`;
    return;
  }
  bell.hidden = false; msg.hidden = false;
  area.innerHTML = `
    <button class="avatar" type="button" data-action="user-menu" aria-label="User menu">${esc(initials(state.user.name))}</button>
    <div class="user-menu" id="userMenu" hidden>
      <div class="um-head"><b>${esc(state.user.name)}</b><span>${esc(state.user.role)} · ${esc(state.user.email)}</span></div>
      <a href="#/dashboard">${t('dashboard')}</a>
      ${state.user.role === 'siswa' ? `<a href="#/poin">★ ${t('pointsWallet')}</a>` : ''}
      <a href="#/sertifikat">${t('certificates')}</a>
      <a href="#/keamanan">${t('securitySettings')}</a>
      ${state.user.role === 'mentor' ? `<a href="#/mentor">${t('mentorStudio')}</a>` : ''}
      ${state.user.role === 'admin' ? `<a href="#/admin">${t('adminPanel')}</a>` : ''}
      <button type="button" data-action="logout">${t('logout')}</button>
    </div>`;
  refreshBell();
}

async function refreshBell() {
  if (!state.user) return;
  try {
    const { unread } = await api('/api/notifications');
    const badge = document.getElementById('bellBadge');
    badge.textContent = unread;
    badge.hidden = unread === 0;
  } catch { /* bell is best-effort */ }
}

function renderDrawer(route) {
  const u = state.user;
  const link = (href, icon, label, key) =>
    `<a href="${href}" class="${route === key ? 'active' : ''}">${ICONS[icon]}<span>${label}</span></a>`;
  let html = link('#/dashboard', 'dashboard', 'Dashboard', 'dashboard')
    + link('#/', 'home', t('siteHome'), 'home')
    + link('#/kalender', 'calendar', t('calendar'), 'kalender')
    + link('#/sertifikat', 'files', t('privateFiles'), 'sertifikat');
  if (u && u.role === 'siswa') {
    html += `<div class="drawer-head">${t('myCourses')}</div>`;
    html += state.myCourses.length
      ? state.myCourses.map((c) =>
          `<a class="drawer-course" href="#/kursus/${c.id}">${esc(c.title)}</a>`).join('')
      : `<a class="drawer-course" href="#/kursus">— ${t('catalog')}</a>`;
  }
  if (u && u.role === 'siswa') html += link('#/poin', 'cert', t('pointsWallet'), 'poin');
  if (u) html += link('#/keamanan', 'shield', t('securitySettings'), 'keamanan');
  html += `<div class="drawer-head">${state.lang === 'id' ? 'Jelajahi' : 'Explore'}</div>`
    + link('#/kursus', 'book', t('catalog'), 'kursus')
    + link('#/verifikasi', 'cert', t('verifyTitle'), 'verifikasi');
  if (u && u.role === 'mentor') html += link('#/mentor', 'users', t('mentorStudio'), 'mentor');
  if (u && u.role === 'admin') html += link('#/admin', 'shield', t('adminPanel'), 'admin');
  document.getElementById('drawerNav').innerHTML = html;
  document.querySelectorAll('.primary-nav a').forEach((a) => {
    const map = { home: 'home', dashboard: 'dashboard', mycourses: 'dashboard', catalog: 'kursus' };
    a.classList.toggle('active', map[a.dataset.nav] === route);
  });
}

async function loadMe() {
  try {
    const { user } = await api('/api/auth/me');
    state.user = user;
  } catch { state.user = null; }
  if (state.user && state.user.role === 'siswa') {
    try { state.myCourses = (await api('/api/me/courses')).courses; } catch { state.myCourses = []; }
  } else state.myCourses = [];
  renderAuthArea();
}

/* ---------------- right-hand blocks (Moodle-style) ---------------- */
function calendarBlock() {
  const now = new Date();
  const year = now.getFullYear(), month = now.getMonth();
  const first = new Date(year, month, 1);
  const startDay = (first.getDay() + 6) % 7; // Monday first
  const days = new Date(year, month + 1, 0).getDate();
  const eventDays = new Set([now.getDate() + 2, now.getDate() + 5, now.getDate() + 9].filter((d) => d <= days));
  const monthName = now.toLocaleDateString(state.lang === 'id' ? 'id-ID' : 'en-GB', { month: 'long', year: 'numeric' });
  const dow = state.lang === 'id' ? ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min']
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  let cells = '<tr>' + dow.map((d) => `<th>${d}</th>`).join('') + '</tr><tr>';
  for (let i = 0; i < startDay; i++) cells += '<td></td>';
  for (let d = 1; d <= days; d++) {
    const col = (startDay + d - 1) % 7;
    if (d > 1 && col === 0) cells += '</tr><tr>';
    cells += `<td>${d === now.getDate()
      ? `<span class="today">${d}</span>`
      : `<span class="${eventDays.has(d) ? 'has-event' : ''}">${d}</span>`}</td>`;
  }
  cells += '</tr>';
  return `<section class="block"><header>${t('calendar')}</header>
    <div class="block-body"><p class="small muted" style="margin:0 0 8px"><b>${esc(monthName)}</b></p>
    <table class="mini-cal">${cells}</table></div></section>`;
}

function upcomingEvents(courses = []) {
  const base = courses.length ? courses : state.myCourses;
  const inDays = (n) => new Date(Date.now() + n * 86400000)
    .toLocaleDateString(state.lang === 'id' ? 'id-ID' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const events = [];
  base.slice(0, 3).forEach((c, i) => {
    events.push({ color: '#ca3120', text: `Quiz — ${c.title}`, when: inDays(2 + i * 3) });
    if (i === 0) events.push({ color: '#357a32', text: `Assignment — ${c.title}`, when: inDays(5) });
  });
  if (!events.length) {
    events.push({ color: '#0f6cbf', text: state.lang === 'id' ? 'Sesi orientasi siswa baru' : 'New student orientation', when: inDays(2) });
    events.push({ color: '#e67e22', text: state.lang === 'id' ? 'Webinar karier: portofolio digital' : 'Career webinar: digital portfolio', when: inDays(6) });
  }
  return events;
}
function upcomingBlock(courses) {
  return `<section class="block"><header>${t('upcomingEvents')}</header><div class="block-body"><ul>
    ${upcomingEvents(courses).map((e) => `<li><span class="dot" style="background:${e.color}"></span>
      <span>${esc(e.text)}<br><span class="muted small">${esc(e.when)}</span></span></li>`).join('')}
    </ul></div></section>`;
}
function announcementsBlock(notifications) {
  const items = notifications && notifications.length
    ? notifications.slice(0, 4).map((n) => ({ title: n.title, body: n.body }))
    : [
        { title: state.lang === 'id' ? 'Selamat datang di BelajarKu' : 'Welcome to BelajarKu',
          body: state.lang === 'id' ? 'Semester baru dimulai — pilih kursus dan mulai belajar.' : 'A new term begins — pick a course and start learning.' },
        { title: state.lang === 'id' ? 'Sertifikat digital kini terverifikasi' : 'Digital certificates are now verifiable',
          body: state.lang === 'id' ? 'Setiap sertifikat punya kode unik BK-2026-XXXXXX.' : 'Every certificate carries a unique BK-2026-XXXXXX code.' },
      ];
  return `<section class="block"><header>${t('latestAnnouncements')}</header><div class="block-body"><ul>
    ${items.map((n) => `<li><span class="dot" style="background:#e67e22"></span>
      <span><b>${esc(n.title)}</b><br><span class="muted small">${esc(n.body)}</span></span></li>`).join('')}
    </ul></div></section>`;
}
function onlineUsersBlock(users) {
  const names = users && users.length ? users
    : ['Rani Amelia', 'Fajar Nugroho', 'Intan Permata', 'Galih Saputra', 'Maya Kusuma'];
  return `<section class="block"><header>${t('onlineUsers')}</header><div class="block-body"><ul>
    ${names.slice(0, 6).map((n) => `<li class="online-user"><span class="avatar">${esc(initials(n))}</span>
      <span>${esc(n)}</span><span class="presence"></span></li>`).join('')}
    </ul><p class="small muted" style="margin:10px 0 0">${names.length} ${state.lang === 'id' ? 'pengguna online (5 menit terakhir)' : 'users online (last 5 minutes)'}</p>
    </div></section>`;
}
const blocksColumn = ({ courses, notifications, online } = {}) =>
  `<div class="blocks">${calendarBlock()}${upcomingBlock(courses)}${announcementsBlock(notifications)}${onlineUsersBlock(online)}</div>`;

const breadcrumb = (items) => `<nav class="breadcrumb" aria-label="Breadcrumb">${
  items.map((it, i) => (it.href && i < items.length - 1
    ? `<a href="${it.href}">${esc(it.label)}</a>`
    : `<span>${esc(it.label)}</span>`)).join('<span class="sep">›</span>')}</nav>`;

/* ---------------- course card ---------------- */
function courseCard(c) {
  return `<article class="course-card">
    <div class="thumb" style="background:linear-gradient(135deg,${esc(c.color)},${esc(c.color2)})">
      <div class="thumb-top"><span class="level-badge">${esc(c.level)}</span>
        ${state.user && state.user.role === 'siswa'
          ? `<button class="wish-btn${c.wishlisted ? ' on' : ''}" type="button" data-action="wishlist" data-id="${c.id}" aria-label="Wishlist">${ICONS.heart}</button>` : ''}
      </div>
      <div class="thumb-glyph">${esc(c.glyph)}</div>
    </div>
    <div class="card-body">
      <span class="card-cat">${esc(c.category)}</span>
      <a class="card-title" href="#/kursus/${c.id}">${esc(c.title)}</a>
      <span class="card-mentor">${esc(c.mentorName)}</span>
      <div class="card-meta">
        <span><span class="rating">${c.rating ? Number(c.rating).toFixed(1) : '—'}</span>
          <span class="stars">${stars(c.rating || 0)}</span> (${num(c.reviewCount)})</span>
        <span>${num(c.students)} ${t('students')}</span>
        <span>${c.lessonCount} ${t('lessons')} · ${durationText(c.durationMin)}</span>
      </div>
      <div class="card-foot">
        <span class="price${c.isFree ? ' free' : ''}">${c.originalPrice > c.price ? `<s>${rp(c.originalPrice)}</s>` : ''}${rp(c.price)}</span>
        <a class="btn ${c.enrolled ? 'btn-outline' : 'btn-primary'} btn-sm" href="#/kursus/${c.id}">${c.enrolled ? t('continueCourse') : t('viewCourse')}</a>
      </div>
    </div>
  </article>`;
}

/* ---------------- site home ---------------- */
async function viewHome() {
  const [{ courses }, { categories }] = await Promise.all([
    api('/api/courses?sort=popular'), api('/api/categories'),
  ]);
  state.categories = categories;
  const free = courses.filter((c) => c.isFree);
  const continuing = state.myCourses.filter((c) => c.progress > 0 && c.progress < 100);
  $view.innerHTML = `
    <section class="site-banner">
      <h1>${t('heroTitle')}</h1>
      <p>${t('heroSub')}</p>
      <div class="hero-cta">
        <a class="btn btn-amber btn-lg" href="#/kursus">${t('heroCta')}</a>
        <a class="btn btn-secondary btn-lg" href="#/verifikasi">${t('heroCta2')}</a>
      </div>
      <div class="site-stats">
        <div><b>${courses.length}+</b><span>${state.lang === 'id' ? 'Kursus pilihan' : 'Curated courses'}</span></div>
        <div><b>${num(courses.reduce((a, c) => a + c.students, 0))}</b><span>${t('students')}</span></div>
        <div><b>5</b><span>${t('categories')}</span></div>
        <div><b>BK-2026</b><span>${t('certificates')}</span></div>
      </div>
    </section>
    <div class="content-grid">
      <div>
        ${continuing.length ? `<section>
          <div class="section-head"><h2>${t('continueLearning')}</h2><a href="#/dashboard">${t('myCourses')} →</a></div>
          <div class="overview-list">${continuing.slice(0, 3).map(overviewCard).join('')}</div>
        </section>` : ''}
        <section class="section" style="margin-top:${continuing.length ? '34px' : '0'}">
          <h2>${t('courseCategories')}</h2>
          <div class="category-list">
            ${categories.map((cat) => `<a href="#/kursus?kategori=${encodeURIComponent(cat.name)}">
              <span class="cat-ic" style="background:${esc(cat.color)}">${esc(cat.name.slice(0, 2).toUpperCase())}</span>
              <span><b>${esc(cat.name)}</b><span>${cat.courseCount} ${state.lang === 'id' ? 'kursus tersedia' : 'courses available'}</span></span>
              <span class="count">›</span></a>`).join('')}
          </div>
        </section>
        <section class="section">
          <div class="section-head"><h2>${t('availableCourses')}</h2><a href="#/kursus">${t('viewAll')} →</a></div>
          <div class="grid">${courses.slice(0, 6).map(courseCard).join('')}</div>
        </section>
        ${free.length ? `<section class="section">
          <div class="section-head"><h2>${t('freeCourses')}</h2><a href="#/kursus?harga=free">${t('viewAll')} →</a></div>
          <div class="grid">${free.map(courseCard).join('')}</div>
        </section>` : ''}
      </div>
      ${blocksColumn({ courses: state.myCourses })}
    </div>`;
}

function overviewCard(c) {
  const done = c.progress >= 100;
  return `<article class="overview-card">
    <div class="overview-thumb" style="background:linear-gradient(135deg,${esc(c.color)},${esc(c.color2)})">${esc(c.glyph)}</div>
    <div class="overview-main">
      <span class="card-cat">${esc(c.category)} · ${esc(c.level)}</span>
      <h3><a href="#/kursus/${c.id}">${esc(c.title)}</a></h3>
      <span class="muted small">${esc(c.mentorName)} · ${c.lessonCount} ${t('lessons')}</span>
      <div class="progress-wrap">
        <div class="progress-bar${done ? ' done' : ''}"><i style="width:${c.progress || 0}%"></i></div>
        <span class="progress-pct">${c.progress || 0}% ${state.lang === 'id' ? 'selesai' : 'complete'}</span>
      </div>
    </div>
    <a class="btn ${done ? 'btn-secondary' : 'btn-primary'}" href="#/kursus/${c.id}">${done ? t('viewCourse') : t('continueCourse')}</a>
  </article>`;
}

/* ---------------- catalog ---------------- */
async function viewCatalog(params) {
  if (params.kategori) state.catalog.category = params.kategori;
  if (params.harga) state.catalog.price = params.harga;
  if (params.cari !== undefined) state.catalog.search = params.cari;
  if (!state.categories.length) state.categories = (await api('/api/categories')).categories;
  const f = state.catalog;
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('catalog') }])}
    <div class="page-head"><h1>${t('catalog')}</h1>
      <p class="sub">${state.lang === 'id'
        ? 'Telusuri kursus berdasarkan kategori, level, dan harga. Kursus gratis bisa langsung diikuti; kursus berbayar melalui checkout simulasi.'
        : 'Browse courses by category, level, and price. Free courses enrol instantly; paid courses use a simulated checkout.'}</p></div>
    <div class="chips" id="catChips">
      ${['Semua', ...state.categories.map((c) => c.name)].map((name) =>
        `<button type="button" class="chip${f.category === name ? ' active' : ''}" data-action="filter-cat" data-cat="${esc(name)}">${name === 'Semua' ? t('allCategories') : esc(name)}</button>`).join('')}
    </div>
    <div class="filter-bar">
      <div class="segmented" id="priceSeg">
        ${[['all', t('filterAll')], ['free', t('filterFree')], ['paid', t('filterPaid')]].map(([v, label]) =>
          `<button type="button" class="${f.price === v ? 'active' : ''}" data-action="filter-price" data-price="${v}">${label}</button>`).join('')}
      </div>
      <select class="select" id="levelSel" aria-label="${t('level')}">
        <option value="">${t('level')}: ${t('filterAll')}</option>
        ${['Pemula', 'Menengah', 'Lanjutan', 'Semua Level'].map((l) =>
          `<option value="${l}"${f.level === l ? ' selected' : ''}>${l}</option>`).join('')}
      </select>
      <select class="select" id="sortSel" aria-label="Sort">
        ${[['popular', t('sortPopular')], ['rating', t('sortRating')], ['cheapest', t('sortCheapest')], ['newest', t('sortNewest')]]
          .map(([v, label]) => `<option value="${v}"${f.sort === v ? ' selected' : ''}>${label}</option>`).join('')}
      </select>
      <span class="muted" id="catalogCount"></span>
    </div>
    <div id="catalogGrid"><div class="loading">…</div></div>`;
  document.getElementById('levelSel').addEventListener('change', (e) => { f.level = e.target.value; loadCatalog(); });
  document.getElementById('sortSel').addEventListener('change', (e) => { f.sort = e.target.value; loadCatalog(); });
  await loadCatalog();
}
async function loadCatalog() {
  const f = state.catalog;
  const qs = new URLSearchParams({
    search: f.search, category: f.category, level: f.level, price: f.price, sort: f.sort,
  });
  const { courses } = await api(`/api/courses?${qs}`);
  const grid = document.getElementById('catalogGrid');
  if (!grid) return;
  document.getElementById('catalogCount').textContent =
    `${courses.length} ${state.lang === 'id' ? 'kursus' : 'courses'}${f.search ? ` · “${f.search}”` : ''}`;
  grid.innerHTML = courses.length
    ? `<div class="grid">${courses.map(courseCard).join('')}</div>`
    : `<div class="empty">${t('noResults')}</div>`;
}

/* ---------------- certificate (prominent) ---------------- */
function certHTML(cert) {
  return `<div class="cert" id="certCard"><div class="cert-inner">
    <div class="cert-seal">${ICONS.cert}</div>
    <div class="cert-kicker">BelajarKu · ${state.lang === 'id' ? 'Sertifikat Penyelesaian' : 'Certificate of Completion'}</div>
    <h2>${state.lang === 'id' ? 'Sertifikat Digital' : 'Digital Certificate'}</h2>
    <p class="muted" style="margin:0">${state.lang === 'id' ? 'Diberikan kepada' : 'Awarded to'}</p>
    <div class="cert-name">${esc(cert.studentName || cert.student_name || '')}</div>
    <p class="muted" style="margin:0">${state.lang === 'id' ? 'atas keberhasilannya menyelesaikan kursus' : 'for successfully completing the course'}</p>
    <div class="cert-course">${esc(cert.courseTitle || cert.course_title || '')}</div>
    <div class="cert-meta">
      <div><b>${cert.score ?? '-'} / 100</b><span>${state.lang === 'id' ? 'Skor Akhir' : 'Final Score'}</span></div>
      <div><b>${fmtDate(cert.issuedAt || cert.issued_at)}</b><span>${state.lang === 'id' ? 'Tanggal Terbit' : 'Issued'}</span></div>
      <div><b>${esc(cert.mentorName || cert.mentor_name || '-')}</b><span>${t('mentor')}</span></div>
    </div>
    <div class="cert-code">${esc(cert.code)}</div>
    <p class="small muted" style="margin:14px 0 0">${state.lang === 'id'
      ? 'Verifikasi keaslian sertifikat ini di halaman Verifikasi Sertifikat BelajarKu dengan kode di atas.'
      : 'Verify this certificate on the BelajarKu Certificate Verification page using the code above.'}</p>
  </div></div>`;
}
function showCertificateModal(cert) {
  openModal(`
    <div class="alert success" style="text-align:center"><b>🎓 ${state.lang === 'id'
      ? 'Selamat! Sertifikat kamu baru saja terbit.'
      : 'Congratulations! Your certificate has just been issued.'}</b>
      ${cert.pointsEarned ? `<br>★ +${cert.pointsEarned} ${t('points').toLowerCase()} · ${t('pointsBalance')}: ${num(cert.pointsBalance || 0)} — <a href="#/poin" data-action="modal-close-link">${t('pointsWallet')}</a>` : ''}</div>
    ${certHTML(cert)}
    <div class="cert-actions">
      <button class="btn btn-primary" type="button" data-action="cert-print">🖨 ${state.lang === 'id' ? 'Cetak / Unduh PDF' : 'Print / Download PDF'}</button>
      <button class="btn btn-outline" type="button" data-action="cert-download" data-code="${esc(cert.code)}">⬇ ${state.lang === 'id' ? 'Unduh Sertifikat' : 'Download Certificate'}</button>
      <a class="btn btn-secondary" href="#/verifikasi?code=${encodeURIComponent(cert.code)}" data-action="modal-close-link">${t('verifyTitle')}</a>
      <button class="btn btn-secondary" type="button" data-action="modal-close">${state.lang === 'id' ? 'Tutup' : 'Close'}</button>
    </div>`, true);
  state.lastCert = cert;
}
function downloadCertificate(cert) {
  const html = `<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
<title>Sertifikat ${esc(cert.code)} — BelajarKu</title>
<style>body{font-family:Georgia,serif;background:#f4f6fb;margin:0;padding:40px}
.cert{max-width:820px;margin:auto;background:#fffdf6;border:10px solid #0f6cbf;outline:3px solid #f59e0b;
padding:56px;text-align:center}h1{color:#0B1F4A}.name{font-size:38px;font-weight:bold;color:#0B1F4A}
.course{font-size:22px;color:#0b5596;font-weight:bold}.code{font-family:monospace;font-weight:bold;
background:#e7f0f9;padding:8px 18px;border-radius:999px;display:inline-block}</style></head>
<body><div class="cert"><p style="letter-spacing:.25em;color:#b45309"><b>BELAJARKU · SERTIFIKAT PENYELESAIAN</b></p>
<h1>Sertifikat Digital</h1><p>Diberikan kepada</p><div class="name">${esc(cert.studentName || '')}</div>
<p>atas keberhasilannya menyelesaikan kursus</p><div class="course">${esc(cert.courseTitle || '')}</div>
<p>Skor akhir: <b>${cert.score} / 100</b> · Tanggal terbit: <b>${fmtDate(cert.issuedAt)}</b> · Mentor: <b>${esc(cert.mentorName || '-')}</b></p>
<p><span class="code">${esc(cert.code)}</span></p>
<p>Verifikasi keaslian sertifikat ini dengan kode di atas di halaman Verifikasi Sertifikat BelajarKu.</p>
</div></body></html>`;
  const url = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
  const a = document.createElement('a');
  a.href = url; a.download = `sertifikat-belajarku-${cert.code}.html`; a.click();
  URL.revokeObjectURL(url);
}

/* ---------------- course page (topics & activities) ---------------- */
function courseTabs(course, active) {
  const tabs = [
    ['course', t('courseTab'), `#/kursus/${course.id}`],
    ['participants', t('participants'), `#/kursus/${course.id}/peserta`],
    ['grades', t('grades'), `#/kursus/${course.id}/nilai`],
  ];
  return `<nav class="course-tabs">${tabs.map(([key, label, href]) =>
    `<a href="${href}" class="${active === key ? 'active' : ''}">${label}</a>`).join('')}</nav>`;
}
const courseBreadcrumb = (course) => breadcrumb([
  { label: t('home'), href: '#/' },
  { label: t('myCourses'), href: '#/dashboard' },
  { label: course.category, href: `#/kursus?kategori=${encodeURIComponent(course.category)}` },
  { label: course.title },
]);

function activityRow({ type, title, sub, href, done, lessonId, locked }) {
  const [cls, icon, label] = activityIcon(type);
  const completion = done === undefined ? ''
    : lessonId && !done
      ? `<button class="completion todo" type="button" data-action="complete-lesson" data-id="${lessonId}"
           title="${t('markComplete')}" aria-label="${t('markComplete')}: ${esc(title)}"></button>`
      : `<span class="completion${done ? ' done' : ''}" title="${done ? t('completed') : ''}">${done ? ICONS.check : ''}</span>`;
  return `<li class="activity">
    <span class="activity-ic ${cls}">${icon}</span>
    <div class="activity-main">
      ${href && !locked ? `<a href="${href}">${esc(title)}</a>` : `<span style="font-weight:600">${esc(title)}</span>`}
      <small>${label}${sub ? ` · ${esc(sub)}` : ''}${locked ? ` · 🔒 ${state.lang === 'id' ? 'daftar dulu untuk membuka' : 'enrol to unlock'}` : ''}</small>
    </div>${completion}</li>`;
}

async function viewCourse(id) {
  const { course } = await api(`/api/courses/${id}`);
  const enrolled = course.enrolled;
  const totalLessons = course.modules.reduce((a, m) => a + m.lessons.length, 0);
  const doneLessons = course.modules.reduce((a, m) => a + m.lessons.filter((l) => l.completed).length, 0);
  const firstUndone = course.modules.flatMap((m) => m.lessons).find((l) => !l.completed)
    || course.modules.flatMap((m) => m.lessons)[0];

  const topics = course.modules.map((m, mi) => `
    <section class="topic-section">
      <div class="topic-head"><h2>${t('topic')} ${mi + 1}: ${esc(m.title)}</h2>
        <span class="topic-meta">${m.lessons.length} ${t('lessons')}${m.quiz ? ' · 1 Quiz' : ''}</span></div>
      <ul class="activity-list">
        ${m.lessons.map((l) => activityRow({
          type: l.type, title: l.title,
          sub: `${durationText(l.durationMin)}`,
          href: `#/belajar/${course.id}/${l.id}`,
          done: enrolled ? l.completed : undefined,
          lessonId: enrolled ? l.id : null,
          locked: !enrolled,
        })).join('')}
        ${m.quiz ? activityRow({
          type: 'quiz', title: m.quiz.title,
          sub: `${m.quiz.questionCount} ${state.lang === 'id' ? 'soal pilihan ganda' : 'multiple-choice questions'} · ${state.lang === 'id' ? 'lulus' : 'pass'} ≥ ${m.quiz.passScore}${m.quiz.bestScore !== null ? ` · ${state.lang === 'id' ? 'skor terbaik' : 'best score'} ${m.quiz.bestScore}/100` : ''}`,
          href: `#/kuis/${m.quiz.id}`,
          done: enrolled ? m.quiz.passed : undefined,
          locked: !enrolled,
        }) : ''}
      </ul>
    </section>`).join('');

  const assignmentSection = course.assignments.length ? `
    <section class="topic-section">
      <div class="topic-head"><h2>${t('assignment')}</h2></div>
      <ul class="activity-list">
        ${course.assignments.map((a) => activityRow({
          type: 'assignment', title: a.title,
          sub: a.submission ? `${state.lang === 'id' ? 'Sudah dikumpulkan' : 'Submitted'} · ${fmtDate(a.submission.created_at)}` : a.description,
          href: enrolled ? `#/kursus/${course.id}` : null,
          done: enrolled ? !!a.submission : undefined,
          locked: !enrolled,
        })).join('')}
      </ul>
      ${enrolled ? course.assignments.map((a) => `
        <form class="assignment-form" data-assignment="${a.id}" style="padding:4px 20px 20px">
          <div class="field"><label>${esc(a.title)}</label>
            <textarea name="content" rows="3" placeholder="${state.lang === 'id'
              ? 'Tempel tautan proyek / jawaban kamu di sini (min. 10 karakter)…'
              : 'Paste your project link / answer here (min. 10 characters)…'}">${esc(a.submission ? a.submission.content : '')}</textarea></div>
          <button class="btn btn-primary btn-sm" style="margin-top:10px" type="submit">${t('submitAssignment')}</button>
        </form>`).join('') : ''}
    </section>` : '';

  const sideBox = enrolled ? `
    <div class="enrol-box">
      <h3>${t('progress')}</h3>
      <div class="progress-wrap"><div class="progress-bar${course.progress >= 100 ? ' done' : ''}">
        <i style="width:${course.progress || 0}%"></i></div>
        <span class="progress-pct">${course.progress || 0}%</span></div>
      <p class="small muted">${doneLessons}/${totalLessons} ${t('lessons')} ${state.lang === 'id' ? 'selesai' : 'done'}
        · ${course.modules.filter((m) => m.quiz && m.quiz.passed).length}/${course.modules.filter((m) => m.quiz).length} quiz ${state.lang === 'id' ? 'lulus' : 'passed'}</p>
      ${course.certificate
        ? `<div class="alert success">🎓 ${state.lang === 'id' ? 'Sertifikat terbit' : 'Certificate issued'}:
             <b>${esc(course.certificate.code)}</b> · ${state.lang === 'id' ? 'skor' : 'score'} ${course.certificate.score}/100</div>
           <button class="btn btn-amber btn-block" type="button" data-action="view-cert" data-course="${course.id}">${t('certificates')}</button>`
        : `<p class="small muted">${state.lang === 'id'
            ? 'Selesaikan 100% aktivitas dan lulus semua kuis — sertifikat digital terbit otomatis.'
            : 'Complete 100% of activities and pass every quiz — your digital certificate is issued automatically.'}</p>
           ${firstUndone ? `<a class="btn btn-primary btn-block" href="#/belajar/${course.id}/${firstUndone.id}">${t('continueCourse')}</a>` : ''}`}
    </div>` : `
    <div class="enrol-box">
      <div class="enrol-price">${rp(course.price)}${course.originalPrice > course.price
        ? `<s>${rp(course.originalPrice)}</s><span class="off">-${Math.round((1 - course.price / course.originalPrice) * 100)}%</span>` : ''}</div>
      <ul class="includes">
        <li>${ICONS.check}${totalLessons} ${t('lessons')} · ${durationText(course.durationMin)}</li>
        <li>${ICONS.check}${t('quizzesProjects')}</li>
        <li>${ICONS.check}${t('certIncluded')}</li>
        <li>${ICONS.check}${t('lifetimeAccess')}</li>
      </ul>
      ${state.user && state.user.role !== 'siswa'
        ? `<p class="small muted">${state.lang === 'id' ? 'Masuk sebagai siswa untuk mendaftar kursus ini.' : 'Log in as a student to enrol in this course.'}</p>`
        : course.isFree
          ? `<button class="btn btn-primary btn-block btn-lg" type="button" data-action="enroll" data-id="${course.id}">${t('enrollNow')} — ${t('free')}</button>`
          : `<button class="btn btn-primary btn-block btn-lg" type="button" data-action="checkout" data-id="${course.id}">${t('buyNow')}</button>`}
      ${state.user && state.user.role === 'siswa'
        ? `<button class="btn btn-secondary btn-block" style="margin-top:10px" type="button" data-action="wishlist" data-id="${course.id}">${course.wishlisted ? '♥' : '♡'} ${t('wishlist')}</button>` : ''}
      ${!state.user ? `<p class="small muted" style="margin-top:12px"><a href="#/masuk">${t('login')}</a> ${state.lang === 'id' ? 'untuk mendaftar.' : 'to enrol.'}</p>` : ''}
    </div>`;

  $view.innerHTML = `
    ${courseBreadcrumb(course)}
    <div class="page-head">
      <h1>${esc(course.title)}</h1>
      <p class="sub">${esc(course.subtitle)}</p>
      <p class="small muted" style="margin-top:8px">
        <span class="rating">${course.rating ? Number(course.rating).toFixed(1) : '—'}</span>
        <span class="stars">${stars(course.rating || 0)}</span> (${num(course.reviewCount)} ${t('reviews').toLowerCase()})
        · ${num(course.students)} ${t('students')} · ${esc(course.level)} · ${esc(course.category)}
      </p>
    </div>
    ${courseTabs(course, 'course')}
    <div class="content-grid">
      <div>
        <section class="topic-section">
          <div class="topic-head"><h2>${t('general')}</h2></div>
          <p class="topic-summary">${esc(course.description)}</p>
          <ul class="activity-list">
            ${activityRow({ type: 'forum', title: t('announcementsForum'),
              sub: state.lang === 'id' ? 'Pengumuman dari mentor' : 'Announcements from your mentor',
              href: `#/kursus/${course.id}`, done: undefined })}
            ${activityRow({ type: 'forum', title: `${state.lang === 'id' ? 'Forum diskusi & ulasan' : 'Discussion forum & reviews'} (${num(course.reviewCount)})`,
              sub: state.lang === 'id' ? 'Lihat ulasan siswa di bawah' : 'See student reviews below',
              href: `#/kursus/${course.id}`, done: undefined })}
          </ul>
        </section>
        ${topics}
        ${assignmentSection}
        <section class="panel">
          <h2>${t('mentor')}</h2>
          <div class="mentor-line"><span class="avatar lg">${esc(initials(course.mentorName))}</span>
            <div><b style="font-size:17px">${esc(course.mentorName)}</b>
            <div class="muted">${esc(course.mentorHeadline)}</div></div></div>
        </section>
        <section class="panel" id="reviewsPanel">
          <h2>${t('reviews')} (${num(course.reviewCount)})</h2>
          ${course.reviews.length ? course.reviews.map((r) => `
            <div class="review"><div class="review-head"><span class="avatar">${esc(initials(r.user_name))}</span>
              <div><b>${esc(r.user_name)}</b><div class="stars">${stars(r.rating)}</div></div>
              <span class="muted small" style="margin-left:auto">${fmtDate(r.created_at)}</span></div>
              <p style="margin:0">${esc(r.comment)}</p></div>`).join('')
            : `<p class="muted">${state.lang === 'id' ? 'Belum ada ulasan.' : 'No reviews yet.'}</p>`}
          ${enrolled ? `<form id="reviewForm" style="margin-top:18px">
            <h3>${t('writeReview')}</h3>
            <div class="form-grid two">
              <div class="field"><label>Rating</label>
                <select name="rating">${[5, 4, 3, 2, 1].map((n) =>
                  `<option value="${n}"${course.myReview && course.myReview.rating === n ? ' selected' : ''}>${n} ★</option>`).join('')}</select></div>
              <div class="field"><label>${state.lang === 'id' ? 'Komentar' : 'Comment'}</label>
                <input name="comment" maxlength="500" value="${esc(course.myReview ? course.myReview.comment : '')}"
                  placeholder="${state.lang === 'id' ? 'Bagaimana pengalaman belajarmu?' : 'How was your learning experience?'}"></div>
            </div>
            <button class="btn btn-primary btn-sm" style="margin-top:12px" type="submit">${t('sendReview')}</button>
          </form>` : ''}
        </section>
      </div>
      <div class="blocks">${sideBox}${calendarBlock()}${upcomingBlock([course])}</div>
    </div>`;

  document.querySelectorAll('.assignment-form').forEach((form) => {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api(`/api/courses/${course.id}/assignments/${form.dataset.assignment}/submit`, {
          method: 'POST', body: { content: form.content.value },
        });
        toast(`✅ ${state.lang === 'id' ? 'Tugas terkumpul' : 'Assignment submitted'}${res.xpEarned ? ` · +${res.xpEarned} XP` : ''}`);
        viewCourse(course.id);
      } catch (err) { fail(err); }
    });
  });
  const reviewForm = document.getElementById('reviewForm');
  if (reviewForm) reviewForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/api/courses/${course.id}/reviews`, {
        method: 'POST',
        body: { rating: Number(reviewForm.rating.value), comment: reviewForm.comment.value },
      });
      toast(`⭐ ${state.lang === 'id' ? 'Ulasan terkirim, terima kasih!' : 'Review sent, thank you!'}`);
      viewCourse(course.id);
    } catch (err) { fail(err); }
  });
}

async function viewParticipants(id) {
  const { course } = await api(`/api/courses/${id}`);
  let body;
  try {
    const { participants } = await api(`/api/courses/${id}/participants`);
    body = `<div class="table-scroll"><table class="data">
      <tr><th>${state.lang === 'id' ? 'Nama' : 'Name'}</th><th>${t('role')}</th>
        <th>${t('progress')}</th><th>${t('enrolled')}</th></tr>
      ${participants.map((p) => `<tr>
        <td><span class="participant"><span class="avatar">${esc(initials(p.name))}</span>${esc(p.name)}</span></td>
        <td><span class="pill ${p.role === 'mentor' ? 'blue' : 'grey'}">${p.role === 'mentor' ? t('mentor') : (state.lang === 'id' ? 'Siswa' : 'Student')}</span></td>
        <td>${p.progress === null ? '—' : `${p.progress}%`}</td>
        <td>${p.enrolledAt ? fmtDate(p.enrolledAt) : '—'}</td></tr>`).join('')}
    </table></div>`;
  } catch (err) {
    body = `<div class="alert warn">${esc(err.message)}</div>
      <a class="btn btn-primary" href="#/kursus/${course.id}">${t('backToCourse')}</a>`;
  }
  $view.innerHTML = `${courseBreadcrumb(course)}
    <div class="page-head"><h1>${esc(course.title)}</h1></div>
    ${courseTabs(course, 'participants')}
    <div class="content-grid"><div>${body}</div>${blocksColumn({ courses: [course] })}</div>`;
}

async function viewGrades(id) {
  const { course } = await api(`/api/courses/${id}`);
  const quizRows = course.modules.filter((m) => m.quiz).map((m) => `
    <tr><td>Quiz — ${esc(m.title)}</td>
      <td>${m.quiz.bestScore === null ? '—' : `${m.quiz.bestScore} / 100`}</td>
      <td>${m.quiz.bestScore === null
        ? `<span class="pill grey">${state.lang === 'id' ? 'Belum dikerjakan' : 'Not attempted'}</span>`
        : m.quiz.passed
          ? `<span class="pill green">${t('passed')}</span>`
          : `<span class="pill amber">${t('failed')} (≥ ${m.quiz.passScore})</span>`}</td></tr>`).join('');
  const assignRows = course.assignments.map((a) => `
    <tr><td>Assignment — ${esc(a.title)}</td>
      <td>${a.submission ? '100 / 100' : '—'}</td>
      <td>${a.submission
        ? `<span class="pill green">${state.lang === 'id' ? 'Terkumpul' : 'Submitted'}</span>`
        : `<span class="pill grey">${state.lang === 'id' ? 'Belum dikumpulkan' : 'Not submitted'}</span>`}</td></tr>`).join('');
  $view.innerHTML = `${courseBreadcrumb(course)}
    <div class="page-head"><h1>${esc(course.title)}</h1></div>
    ${courseTabs(course, 'grades')}
    <div class="content-grid"><div>
      ${course.enrolled ? `<div class="table-scroll"><table class="data">
        <tr><th>${t('gradeItem')}</th><th>${t('grade')}</th><th>${t('feedback')}</th></tr>
        ${quizRows}${assignRows}
        <tr><td><b>${state.lang === 'id' ? 'Total kursus (progres aktivitas)' : 'Course total (activity progress)'}</b></td>
          <td><b>${course.progress || 0} / 100</b></td>
          <td>${course.certificate
            ? `<span class="pill green">🎓 ${esc(course.certificate.code)} · ${course.certificate.score}/100</span>`
            : `<span class="pill grey">${state.lang === 'id' ? 'Sertifikat belum terbit' : 'Certificate not issued yet'}</span>`}</td></tr>
      </table></div>` : `<div class="alert warn">${state.lang === 'id'
        ? 'Daftar kursus ini untuk melihat gradebook kamu.' : 'Enrol in this course to see your gradebook.'}</div>`}
    </div>${blocksColumn({ courses: [course] })}</div>`;
}

/* ---------------- lesson activity page ---------------- */
async function viewLesson(courseId, lessonId) {
  const { course } = await api(`/api/courses/${courseId}`);
  const flat = course.modules.flatMap((m, mi) =>
    m.lessons.map((l) => ({ ...l, moduleTitle: m.title, moduleIndex: mi, quiz: m.quiz })));
  const idx = flat.findIndex((l) => l.id === Number(lessonId));
  if (idx < 0) { $view.innerHTML = `<div class="empty">${state.lang === 'id' ? 'Pelajaran tidak ditemukan.' : 'Lesson not found.'}</div>`; return; }
  const lesson = flat[idx];
  const prev = flat[idx - 1], next = flat[idx + 1];
  const isVideo = lesson.type === 'video';
  $view.innerHTML = `
    ${breadcrumb([
      { label: t('home'), href: '#/' }, { label: t('myCourses'), href: '#/dashboard' },
      { label: course.title, href: `#/kursus/${course.id}` },
      { label: `${t('topic')} ${lesson.moduleIndex + 1}` }, { label: lesson.title },
    ])}
    <div class="page-head"><h1>${esc(lesson.title)}</h1>
      <p class="sub">${isVideo ? 'URL / Video' : 'Page'} · ${t('topic')} ${lesson.moduleIndex + 1}: ${esc(lesson.moduleTitle)} · ${durationText(lesson.durationMin)}</p></div>
    <div class="content-grid"><div>
      ${isVideo ? `<div class="video-stage">
        <div class="video-screen" style="background:linear-gradient(135deg,${esc(course.color)},${esc(course.color2)})">
          <div class="lesson-glyph">${esc(course.glyph)}</div>
          <button class="play-btn" id="playBtn" type="button" aria-label="Play / Pause">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg></button>
          <div class="video-caption"><b>${esc(lesson.title)}</b>
            <span>${esc(course.mentorName)} · ${esc(course.title)}</span></div>
        </div>
        <div class="video-controls"><div class="timeline"><i id="timelineBar"></i></div>
          <div class="controls-row"><span id="timeLabel">00:00 / ${String(lesson.durationMin).padStart(2, '0')}:00</span>
            <span class="spacer"></span><span>HD 1080p</span><span>CC</span><span>⛶</span></div></div>
      </div>` : ''}
      <section class="panel lesson-body" style="margin-top:${isVideo ? '18px' : '0'}">
        <p>${esc(lesson.content || '')}</p>
        <div style="margin-top:20px;display:flex;gap:11px;flex-wrap:wrap;align-items:center">
          ${lesson.completed
            ? `<span class="pill green" style="font-size:14px;padding:7px 16px">✓ ${t('completed')}</span>`
            : `<button class="btn btn-primary" type="button" data-action="complete-lesson" data-id="${lesson.id}" data-course="${course.id}">✓ ${t('markComplete')}</button>`}
          ${lesson.quiz ? `<a class="btn btn-outline" href="#/kuis/${lesson.quiz.id}">${t('takeQuiz')}: ${esc(lesson.moduleTitle)}</a>` : ''}
        </div>
      </section>
      <nav class="activity-nav">
        ${prev ? `<a class="btn btn-secondary" href="#/belajar/${course.id}/${prev.id}">← ${t('previous')}: ${esc(prev.title)}</a>` : '<span></span>'}
        ${next ? `<a class="btn btn-primary" href="#/belajar/${course.id}/${next.id}">${t('next')}: ${esc(next.title)} →</a>`
          : `<a class="btn btn-primary" href="#/kursus/${course.id}">${t('backToCourse')} →</a>`}
      </nav>
    </div>
    <div class="blocks">
      <section class="block"><header>${t('progress')}</header><div class="block-body">
        <div class="progress-wrap"><div class="progress-bar${course.progress >= 100 ? ' done' : ''}">
          <i style="width:${course.progress || 0}%"></i></div>
          <span class="progress-pct">${course.progress || 0}%</span></div>
        <p class="small muted">${esc(course.title)}</p>
        <a class="btn btn-secondary btn-sm" href="#/kursus/${course.id}">${t('backToCourse')}</a>
      </div></section>
      ${calendarBlock()}${upcomingBlock([course])}
    </div></div>`;

  const playBtn = document.getElementById('playBtn');
  if (playBtn) {
    let playing = false, pct = 0, timer = null;
    playBtn.addEventListener('click', () => {
      playing = !playing;
      playBtn.classList.toggle('playing', playing);
      playBtn.innerHTML = playing
        ? '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4.5" height="16"/><rect x="13.5" y="4" width="4.5" height="16"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
      clearInterval(timer);
      if (playing) timer = setInterval(() => {
        pct = Math.min(100, pct + 1.4);
        const bar = document.getElementById('timelineBar');
        const label = document.getElementById('timeLabel');
        if (!bar) { clearInterval(timer); return; }
        bar.style.width = pct + '%';
        const secs = Math.round((pct / 100) * lesson.durationMin * 60);
        label.textContent = `${String(Math.floor(secs / 60)).padStart(2, '0')}:${String(secs % 60).padStart(2, '0')} / ${String(lesson.durationMin).padStart(2, '0')}:00`;
        if (pct >= 100) clearInterval(timer);
      }, 220);
    });
  }
}

/* ---------------- quiz attempt (prominent, Moodle-style) ---------------- */
async function viewQuiz(quizId) {
  const { quiz } = await api(`/api/quizzes/${quizId}`);
  const { course } = await api(`/api/courses/${quiz.courseId}`);
  state.quiz = { quiz, course, answers: new Array(quiz.questions.length).fill(null), submitted: false };
  renderQuizAttempt();
}
function renderQuizAttempt(result = null) {
  const { quiz, course, answers } = state.quiz;
  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const answered = answers.filter((a) => a !== null).length;
  $view.innerHTML = `
    ${breadcrumb([
      { label: t('home'), href: '#/' }, { label: t('myCourses'), href: '#/dashboard' },
      { label: course.title, href: `#/kursus/${course.id}` }, { label: quiz.title },
    ])}
    <div class="page-head"><h1>${esc(quiz.title)}</h1>
      <p class="sub">Quiz · ${esc(quiz.moduleTitle)} · ${esc(course.title)}</p></div>
    ${result ? `<div class="score-banner ${result.passed ? 'pass' : 'fail'}" id="scoreBanner">
        <div class="big">${t('yourScore')}: ${result.score}/100 — ${result.passed ? t('passed') : t('failed')}</div>
        <p class="verdict-big" style="margin:8px 0 4px">${result.passed ? '🎉' : '💪'}
          ${result.correct} / ${result.total} ${state.lang === 'id' ? 'jawaban benar' : 'correct answers'}
          · ${state.lang === 'id' ? 'nilai lulus' : 'pass mark'} ≥ ${result.passScore}
          ${result.xpEarned ? ` · +${result.xpEarned} XP` : ''}</p>
        ${result.certificate ? `<p style="margin:10px 0"><b>🎓 ${state.lang === 'id'
          ? `Sertifikat kamu terbit: ${esc(result.certificate.code)} (skor ${result.certificate.score}/100)`
          : `Your certificate is issued: ${esc(result.certificate.code)} (score ${result.certificate.score}/100)`}</b></p>
          <button class="btn btn-amber" type="button" data-action="show-cert">🎓 ${state.lang === 'id' ? 'Lihat Sertifikat' : 'View Certificate'}</button>` : ''}
        <div style="margin-top:14px;display:flex;gap:11px;justify-content:center;flex-wrap:wrap">
          <button class="btn btn-primary" type="button" data-action="quiz-retake">↻ ${t('retryQuiz')}</button>
          <a class="btn btn-secondary" href="#/kursus/${course.id}">${t('backToCourse')}</a>
          <a class="btn btn-outline" href="#/kursus/${course.id}/nilai">${t('grades')}</a>
        </div>
      </div>` : `
    <section class="quiz-info">
      <table>
        <tr><td>${state.lang === 'id' ? 'Metode penilaian' : 'Grading method'}</td><td>${state.lang === 'id' ? 'Nilai tertinggi' : 'Highest grade'}</td></tr>
        <tr><td>${state.lang === 'id' ? 'Percobaan' : 'Attempts'}</td><td>${t('attemptsAllowed')}</td></tr>
        <tr><td>${state.lang === 'id' ? 'Batas waktu' : 'Time limit'}</td><td>${t('timeLimit')}</td></tr>
        <tr><td>${state.lang === 'id' ? 'Nilai lulus' : 'Grade to pass'}</td><td>${quiz.passScore} / 100</td></tr>
      </table>
      <h3 style="margin-top:16px">${state.lang === 'id' ? 'Navigasi kuis' : 'Quiz navigation'}</h3>
      <div class="qnav" id="qnav">${quiz.questions.map((q, i) =>
        `<button type="button" class="${answers[i] !== null ? 'answered' : ''}" data-action="quiz-goto" data-i="${i}">${i + 1}</button>`).join('')}</div>
      <p class="small muted" id="answeredCount">${answered}/${quiz.questions.length} ${state.lang === 'id' ? 'terjawab' : 'answered'}</p>
    </section>`}
    <form id="quizForm">
      ${quiz.questions.map((q, qi) => `
      <section class="que" id="que-${qi}">
        <div class="que-info">
          <h3>${t('question')} ${qi + 1}</h3>
          <div class="state" id="state-${qi}">${result
            ? (answers[qi] === result.correctAnswers[qi]
              ? `✓ ${state.lang === 'id' ? 'Benar' : 'Correct'}` : `✗ ${state.lang === 'id' ? 'Salah' : 'Incorrect'}`)
            : (answers[qi] !== null ? (state.lang === 'id' ? 'Jawaban tersimpan' : 'Answer saved') : t('notAnswered'))}</div>
          <div class="mark">${t('markedOutOf')}</div>
          <div class="flag">⚑ ${state.lang === 'id' ? 'Tandai pertanyaan' : 'Flag question'}</div>
        </div>
        <div class="que-body">
          <p class="qtext">${esc(q.question)}</p>
          ${q.options.map((opt, oi) => {
            let cls = '', verdict = '';
            if (result) {
              if (oi === result.correctAnswers[qi]) { cls = ' correct'; verdict = `<span class="verdict">✓ ${state.lang === 'id' ? 'Benar' : 'Correct'}</span>`; }
              else if (answers[qi] === oi) { cls = ' wrong'; verdict = `<span class="verdict">✗ ${state.lang === 'id' ? 'Jawabanmu' : 'Your answer'}</span>`; }
            } else if (answers[qi] === oi) cls = ' selected';
            return `<label class="opt${cls}">
              <input type="radio" name="q${qi}" value="${oi}" ${answers[qi] === oi ? 'checked' : ''} ${result ? 'disabled' : ''}>
              <span class="letter">${letters[oi]}.</span><span>${esc(opt)}</span>${verdict}</label>`;
          }).join('')}
        </div>
      </section>`).join('')}
      ${result ? '' : `<div style="display:flex;gap:11px;flex-wrap:wrap;margin:6px 0 30px">
        <button class="btn btn-primary btn-lg" type="submit">✓ ${t('finishAttempt')}</button>
        <a class="btn btn-secondary btn-lg" href="#/kursus/${course.id}">${t('backToCourse')}</a>
      </div>`}
    </form>`;
  if (result) {
    document.getElementById('scoreBanner').scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  $view.querySelectorAll('input[type="radio"]').forEach((input) => {
    input.addEventListener('change', () => {
      const qi = Number(input.name.slice(1));
      state.quiz.answers[qi] = Number(input.value);
      const que = document.getElementById(`que-${qi}`);
      que.querySelectorAll('.opt').forEach((o) => o.classList.remove('selected'));
      input.closest('.opt').classList.add('selected');
      document.getElementById(`state-${qi}`).textContent =
        state.lang === 'id' ? 'Jawaban tersimpan' : 'Answer saved';
      const navBtn = document.querySelector(`#qnav button[data-i="${qi}"]`);
      if (navBtn) navBtn.classList.add('answered');
      const n = state.quiz.answers.filter((a) => a !== null).length;
      document.getElementById('answeredCount').textContent =
        `${n}/${state.quiz.quiz.questions.length} ${state.lang === 'id' ? 'terjawab' : 'answered'}`;
    });
  });
  document.getElementById('quizForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { quiz: qz, answers: ans } = state.quiz;
    if (ans.some((a) => a === null)) {
      toast(state.lang === 'id' ? 'Masih ada pertanyaan yang belum dijawab.' : 'Some questions are still unanswered.', true);
      const first = ans.findIndex((a) => a === null);
      document.getElementById(`que-${first}`).scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    try {
      const result = await api(`/api/quizzes/${qz.id}/submit`, { method: 'POST', body: { answers: ans } });
      state.quiz.submitted = true;
      state.quiz.result = result;
      renderQuizAttempt(result);
      toast(`${t('yourScore')}: ${result.score}/100 — ${result.passed ? t('passed') : t('failed')}`, !result.passed);
      if (result.certificate && result.certificate.newlyIssued) {
        state.lastCert = result.certificate;
        setTimeout(() => showCertificateModal(result.certificate), 900);
      }
      loadMe().then(() => renderDrawer('kursus'));
    } catch (err) { fail(err); }
  });
}

/* ---------------- checkout (simulasi) ---------------- */
async function openCheckout(courseId) {
  const { course } = await api(`/api/courses/${courseId}`);
  const methods = [
    ['QRIS', state.lang === 'id' ? 'Semua e-wallet & m-banking' : 'All e-wallets & mobile banking'],
    ['Transfer Bank', 'BCA · Mandiri · BRI · BNI'],
    ['E-Wallet', 'OVO · DANA · GoPay'],
    ['Kartu Kredit', 'Visa · Mastercard'],
  ];
  openModal(`
    <h2>${t('checkout')}</h2>
    <p class="muted">${esc(course.title)}</p>
    <div class="alert info">${t('paymentSim')}</div>
    <h3>${t('choosePayment')}</h3>
    <form id="checkoutForm">
      ${methods.map(([m, sub], i) => `<label class="pay-opt${i === 0 ? ' selected' : ''}">
        <input type="radio" name="method" value="${m}" ${i === 0 ? 'checked' : ''}>
        <span>${m}<small>${sub}</small></span></label>`).join('')}
      <div style="display:flex;justify-content:space-between;font-size:17px;margin:16px 0">
        <span>Total</span><b>${rp(course.price)}</b></div>
      <button class="btn btn-primary btn-block btn-lg" type="submit">${t('payNow')} · ${rp(course.price)}</button>
      <button class="btn btn-secondary btn-block" style="margin-top:10px" type="button" data-action="modal-close">${state.lang === 'id' ? 'Batal' : 'Cancel'}</button>
    </form>`);
  const form = document.getElementById('checkoutForm');
  form.querySelectorAll('input[name="method"]').forEach((input) => input.addEventListener('change', () => {
    form.querySelectorAll('.pay-opt').forEach((o) => o.classList.remove('selected'));
    input.closest('.pay-opt').classList.add('selected');
  }));
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const res = await api(`/api/courses/${courseId}/checkout`, {
        method: 'POST', body: { method: form.method.value },
      });
      closeModal();
      toast(`✅ ${state.lang === 'id' ? 'Pembayaran simulasi berhasil' : 'Simulated payment successful'} (${res.payment.code})`);
      await loadMe(); renderDrawer('kursus');
      location.hash = `#/kursus/${courseId}`;
      if (location.hash === `#/kursus/${courseId}`) route();
    } catch (err) { fail(err); }
  });
}

/* ---------------- dashboard: course overview ---------------- */
async function viewDashboard(params = {}) {
  if (!state.user) { location.hash = '#/masuk'; return; }
  if (state.user.role === 'mentor') { location.hash = '#/mentor'; return; }
  if (state.user.role === 'admin') { location.hash = '#/admin'; return; }
  const data = await api('/api/me/dashboard');
  state.myCourses = data.myCourses;
  const tab = state.dashboardTab;
  const lists = {
    inprogress: data.myCourses.filter((c) => c.progress < 100),
    future: data.wishlist,
    past: data.myCourses.filter((c) => c.progress >= 100),
  };
  const list = lists[tab] || lists.inprogress;
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: 'Dashboard' }])}
    ${params.sso === 'welcome' ? `<div class="alert success">🔗 ${t('ssoWelcome')}</div>` : ''}
    <div class="page-head"><h1>Dashboard</h1>
      <p class="sub">${t('welcomeBack')}, <b>${esc(data.user.name)}</b> · 🔥 ${data.user.streak} ${t('streak')} · ⭐ ${num(data.user.xp)} XP</p></div>
    <div class="stat-row">
      <div class="stat-card"><b>${data.stats.enrolled}</b><span>${t('coursesEnrolled')}</span></div>
      <div class="stat-card"><b>${data.stats.lessonsDone}</b><span>${t('lessonsDone')}</span></div>
      <div class="stat-card"><b>${data.stats.quizzesPassed}</b><span>${t('quizzesPassed')}</span></div>
      <div class="stat-card"><b>${data.stats.completed}</b><span>${t('certificates')}</span></div>
      <div class="stat-card"><b>${num(data.user.xp)}</b><span>${t('totalXp')}</span></div>
      <div class="stat-card"><b>★ ${num(data.pointsBalance || 0)}</b><span>${t('pointsBalance')} · <a href="#/poin">${t('redeemNow')}</a></span></div>
    </div>
    <div class="content-grid"><div>
      <section class="panel">
        <h2>${t('courseOverview')}</h2>
        <div class="tabs" role="tablist">
          ${[['inprogress', t('inProgress')], ['future', t('future')], ['past', t('past')]].map(([key, label]) =>
            `<button type="button" role="tab" class="${tab === key ? 'active' : ''}" data-action="dash-tab" data-tab="${key}">${label} (${lists[key].length})</button>`).join('')}
        </div>
        ${list.length
          ? `<div class="overview-list">${list.map((c) => tab === 'future'
              ? `<article class="overview-card">
                  <div class="overview-thumb" style="background:linear-gradient(135deg,${esc(c.color)},${esc(c.color2)})">${esc(c.glyph)}</div>
                  <div class="overview-main"><span class="card-cat">${esc(c.category)} · ${esc(c.level)}</span>
                    <h3><a href="#/kursus/${c.id}">${esc(c.title)}</a></h3>
                    <span class="muted small">${esc(c.mentorName)} · <span class="price${c.isFree ? ' free' : ''}" style="font-size:14px">${rp(c.price)}</span></span></div>
                  <a class="btn btn-primary" href="#/kursus/${c.id}">${t('viewCourse')}</a></article>`
              : overviewCard({ ...c, progress: c.progress || 0 })).join('')}</div>`
          : `<div class="empty">${tab === 'future'
              ? (state.lang === 'id' ? 'Wishlist kosong. Tandai kursus dengan ikon hati di katalog.' : 'Your wishlist is empty. Heart a course in the catalog.')
              : tab === 'past'
                ? (state.lang === 'id' ? 'Belum ada kursus selesai. Selesaikan satu kursus untuk melihatnya di sini.' : 'No completed courses yet.')
                : (state.lang === 'id' ? 'Belum ada kursus berjalan.' : 'No courses in progress.')}
              <br><br><a class="btn btn-primary" href="#/kursus">${t('catalog')}</a></div>`}
      </section>
      <section class="panel"><h2>${t('leaderboard')}</h2>
        ${data.leaderboard.map((u) => `<div class="lb-row${u.rank <= 3 ? ' top' : ''}${u.isMe ? ' me' : ''}">
          <span class="lb-rank">${u.rank}</span><span class="avatar" style="width:32px;height:32px;font-size:12px">${esc(initials(u.name))}</span>
          <span>${esc(u.name)}${u.isMe ? ` (${state.lang === 'id' ? 'kamu' : 'you'})` : ''}<br>
          <span class="muted small">🔥 ${u.streak} ${t('streak')}</span></span>
          <span class="xp">${num(u.xp)} XP</span></div>`).join('')}
      </section>
    </div>
    <div class="blocks">
      ${calendarBlock()}${upcomingBlock(data.myCourses)}
      <section class="block"><header>${t('notifications')}</header><div class="block-body">
        ${data.notifications.length ? data.notifications.slice(0, 5).map((n) => `
          <div class="notif-row${n.isRead ? '' : ' unread'}"><b>${esc(n.title)}</b>
            <div class="muted small">${esc(n.body)}</div></div>`).join('')
          : `<p class="muted small">${state.lang === 'id' ? 'Tidak ada notifikasi.' : 'No notifications.'}</p>`}
        <button class="btn btn-secondary btn-sm" type="button" data-action="read-all" style="margin-top:10px">${t('markAllRead')}</button>
      </div></section>
      ${onlineUsersBlock(data.leaderboard.map((u) => u.name))}
    </div></div>`;
  renderDrawer('dashboard');
}

/* ---------------- certificates & verification ---------------- */
async function viewCertificates() {
  if (!state.user) { location.hash = '#/masuk'; return; }
  if (state.user.role !== 'siswa') {
    $view.innerHTML = `${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('certificates') }])}
      <div class="page-head"><h1>${t('certificates')}</h1></div>
      <div class="alert info">${state.lang === 'id'
        ? 'Sertifikat diterbitkan untuk siswa yang menyelesaikan kursus. Gunakan halaman verifikasi untuk memeriksa kode sertifikat.'
        : 'Certificates are issued to students who complete a course. Use the verification page to check a certificate code.'}</div>
      <a class="btn btn-primary" href="#/verifikasi">${t('verifyTitle')}</a>`;
    return;
  }
  const { certificates, studentName } = await api('/api/certificates');
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: 'Dashboard', href: '#/dashboard' }, { label: t('privateFiles') }])}
    <div class="page-head"><h1>${t('myCertificates')}</h1>
      <p class="sub">${state.lang === 'id'
        ? 'Sertifikat terbit otomatis saat progres aktivitas 100% dan semua kuis modul lulus.'
        : 'Certificates are issued automatically at 100% activity progress with every module quiz passed.'}</p></div>
    ${certificates.length ? certificates.map((c) => `
      <div style="margin-bottom:30px">${certHTML({ ...c, studentName, courseTitle: c.course_title, mentorName: c.mentor_name, issuedAt: c.issued_at })}
        <div class="cert-actions no-print">
          <button class="btn btn-primary" type="button" data-action="cert-print">🖨 ${state.lang === 'id' ? 'Cetak / Unduh PDF' : 'Print / Download PDF'}</button>
          <button class="btn btn-outline" type="button" data-action="cert-download-one"
            data-cert='${esc(JSON.stringify({ code: c.code, score: c.score, studentName, courseTitle: c.course_title, mentorName: c.mentor_name, issuedAt: c.issued_at }))}'>⬇ ${state.lang === 'id' ? 'Unduh Sertifikat' : 'Download Certificate'}</button>
          <a class="btn btn-secondary" href="#/verifikasi?code=${encodeURIComponent(c.code)}">${t('verifyTitle')}</a>
        </div></div>`).join('')
      : `<div class="empty">🎓<br>${t('noCertificates')}<br><br>
          <a class="btn btn-primary" href="#/dashboard">${t('myCourses')}</a></div>`}`;
}

async function viewVerify(params) {
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('verifyTitle') }])}
    <div class="page-head"><h1>${t('verifyTitle')}</h1><p class="sub">${t('verifySub')}</p></div>
    <form class="verify-form" id="verifyForm">
      <input name="code" placeholder="BK-2026-XXXXXX" value="${esc(params.code || '')}" autocomplete="off" required>
      <button class="btn btn-primary btn-lg" type="submit">${t('verifyBtn')}</button>
    </form>
    <div id="verifyResult"></div>`;
  const run = async (code) => {
    const box = document.getElementById('verifyResult');
    try {
      const { certificate } = await api(`/api/certificates/verify/${encodeURIComponent(code.trim().toUpperCase())}`);
      box.innerHTML = `<div class="alert success" style="max-width:820px">✓ <b>${t('certValid')}</b> — ${esc(certificate.code)}</div>
        <div style="max-width:820px">${certHTML(certificate)}</div>`;
    } catch {
      box.innerHTML = `<div class="alert warn" style="max-width:820px">✗ ${t('certInvalid')}</div>`;
    }
  };
  document.getElementById('verifyForm').addEventListener('submit', (e) => {
    e.preventDefault(); run(e.target.code.value);
  });
  if (params.code) run(params.code);
}

function viewCalendar() {
  const events = upcomingEvents(state.myCourses);
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('calendar') }])}
    <div class="page-head"><h1>${t('calendar')}</h1></div>
    <div class="content-grid"><div>
      <section class="panel"><h2>${t('upcomingEvents')}</h2>
        ${events.map((e) => `<div class="notif-row"><span class="dot" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${e.color};margin-right:9px"></span>
          <b>${esc(e.text)}</b> <span class="muted">· ${esc(e.when)}</span></div>`).join('')}
      </section>
    </div><div class="blocks">${calendarBlock()}${announcementsBlock()}</div></div>`;
}

/* ---------------- auth ---------------- */
function viewAuth(params) {
  let mode = params.mode === 'daftar' ? 'daftar' : 'masuk';
  const render = () => {
    $view.innerHTML = `<div class="auth-wrap"><div class="auth-card">
      <div style="text-align:center"><span class="brand-mark" style="display:inline-block">
        <svg viewBox="0 0 100 100" style="width:52px;height:52px"><rect width="100" height="100" rx="18" fill="#0f6cbf"/><path d="M22 30 L50 20 L78 30 L78 72 L50 62 L22 72 Z" fill="#fff"/><path d="M50 20 L50 62" stroke="#0f6cbf" stroke-width="5"/></svg></span>
        <h1 style="margin-top:10px">${mode === 'masuk' ? t('login') : t('register')} — BelajarKu</h1>
        <p class="muted small">${state.lang === 'id' ? 'Masuk untuk melanjutkan belajarmu.' : 'Log in to continue learning.'}</p></div>
      <div class="auth-tabs">
        <button type="button" class="${mode === 'masuk' ? 'active' : ''}" data-auth-tab="masuk">${t('login')}</button>
        <button type="button" class="${mode === 'daftar' ? 'active' : ''}" data-auth-tab="daftar">${t('register')}</button>
      </div>
      <form id="authForm" class="form-grid">
        ${mode === 'daftar' ? `<div class="field"><label>${t('name')}</label>
          <input name="name" required minlength="3" autocomplete="name"></div>` : ''}
        <div class="field"><label>${t('email')}</label>
          <input name="email" type="email" required autocomplete="email" placeholder="nama@email.id"></div>
        <div class="field"><label>${t('password')}</label>
          <input name="password" type="password" required minlength="8" autocomplete="${mode === 'masuk' ? 'current-password' : 'new-password'}"></div>
        <button class="btn btn-primary btn-block btn-lg" type="submit">${mode === 'masuk' ? t('login') : t('register')}</button>
      </form>
      ${params.sso === 'cancelled' ? `<div class="alert warn">${t('ssoCancelled')}</div>` : ''}
      ${params.sso === 'error' ? `<div class="alert warn">${t('ssoCancelled')}</div>` : ''}
      <div class="auth-divider">SSO</div>
      <button class="chainly-btn" type="button" data-action="sso-login">
        <span class="c-mark">C</span>${t('loginChainly')}</button>
      <button class="chainly-btn" type="button" data-action="sso-register" style="margin-top:10px;background:#fff;color:#0B1F4A;border:2px solid #0B1F4A;box-shadow:none">
        <span class="c-mark">C</span>${t('registerChainly')}</button>
      <p class="small muted" style="text-align:center;margin:11px 0 0">${t('chainlyTagline')} · ${t('ssoSim')}</p>
      <div class="demo-box"><h4>${t('demoAccounts')}</h4><div class="demo-btns">
        <button type="button" data-demo="demo@belajarku.id|belajarku-demo">🎓 ${state.lang === 'id' ? 'Siswa' : 'Student'} — Dewi Anggraini<small>demo@belajarku.id / belajarku-demo</small></button>
        <button type="button" data-demo="mentor@belajarku.id|belajarku-mentor">🧑‍🏫 ${t('mentor')} — Nadia Prameswari<small>mentor@belajarku.id / belajarku-mentor</small></button>
        <button type="button" data-demo="admin@belajarku.id|belajarku-admin">🛠 Admin<small>admin@belajarku.id / belajarku-admin</small></button>
      </div></div>
    </div></div>`;
    $view.querySelectorAll('[data-auth-tab]').forEach((b) => b.addEventListener('click', () => {
      mode = b.dataset.authTab; render();
    }));
    const doLogin = async (email, password) => {
      const { user } = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      state.user = user;
      await loadMe();
      toast(`👋 ${t('welcomeBack')}, ${user.name}!`);
      location.hash = user.role === 'mentor' ? '#/mentor' : user.role === 'admin' ? '#/admin' : '#/dashboard';
    };
    $view.querySelectorAll('[data-demo]').forEach((b) => b.addEventListener('click', async () => {
      const [email, password] = b.dataset.demo.split('|');
      try { await doLogin(email, password); } catch (err) { fail(err); }
    }));
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      try {
        if (mode === 'daftar') {
          const { user } = await api('/api/auth/register', {
            method: 'POST',
            body: { name: form.name.value, email: form.email.value, password: form.password.value },
          });
          state.user = user; await loadMe();
          toast(`🎉 ${state.lang === 'id' ? 'Akun dibuat, selamat belajar' : 'Account created, happy learning'}, ${user.name}!`);
          location.hash = '#/kursus';
        } else await doLogin(form.email.value, form.password.value);
      } catch (err) { fail(err); }
    });
  };
  render();
}

/* ---------------- mentor studio ---------------- */
async function viewMentor() {
  if (!state.user || state.user.role !== 'mentor') { location.hash = '#/masuk'; return; }
  const [statsData, { courses }, { students }, { categories }] = await Promise.all([
    api('/api/mentor/stats'), api('/api/mentor/courses'),
    api('/api/mentor/students'), api('/api/categories'),
  ]);
  state.categories = categories;
  const s = statsData.stats;
  const maxRevenue = Math.max(1, ...statsData.perCourse.map((c) => c.revenue));
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('mentorStudio') }])}
    <div class="page-head"><h1>${t('mentorStudio')}</h1>
      <p class="sub">${esc(state.user.name)} · ${esc(state.user.headline || '')}</p></div>
    <div class="stat-row">
      <div class="stat-card"><b>${s.courses}</b><span>${state.lang === 'id' ? 'Kursus saya' : 'My courses'}</span></div>
      <div class="stat-card"><b>${num(s.students)}</b><span>${t('totalStudents')}</span></div>
      <div class="stat-card"><b>${rp(s.revenue)}</b><span>${t('revenue')}</span></div>
      <div class="stat-card"><b>${rp(s.mentorShare)}</b><span>${t('yourShare')}</span></div>
      <div class="stat-card"><b>${num(s.sales)}</b><span>${t('totalSales')}</span></div>
    </div>
    <div class="content-grid"><div>
      <section class="panel"><h2>${state.lang === 'id' ? 'Kursus Saya' : 'My Courses'}</h2>
        <div class="table-scroll"><table class="data">
          <tr><th>${state.lang === 'id' ? 'Judul' : 'Title'}</th><th>Status</th><th>${t('students')}</th>
            <th>Rating</th><th>${t('revenue')}</th><th></th></tr>
          ${statsData.perCourse.map((c) => `<tr>
            <td><a href="#/kursus/${c.id}">${esc(c.title)}</a></td>
            <td><span class="pill ${c.status === 'published' ? 'green' : c.status === 'pending' ? 'amber' : 'red'}">${esc(c.status)}</span></td>
            <td>${num(c.students)}</td><td>${c.rating || '—'} ★</td><td>${rp(c.revenue)}</td>
            <td><button class="btn btn-secondary btn-sm" type="button" data-action="mentor-edit" data-id="${c.id}">${state.lang === 'id' ? 'Edit' : 'Edit'}</button></td></tr>`).join('')}
        </table></div>
        <h3 style="margin-top:22px">${state.lang === 'id' ? 'Pendapatan per kursus' : 'Revenue by course'}</h3>
        ${statsData.perCourse.map((c) => `<div class="bar-row"><span>${esc(c.title)}</span><span>${rp(c.revenue)}</span>
          <div class="progress-bar"><i style="width:${Math.round((c.revenue / maxRevenue) * 100)}%"></i></div></div>`).join('')}
      </section>

      <section class="panel"><h2>${t('createCourse')}</h2>
        <p class="small muted">${state.lang === 'id'
          ? 'Kursus baru berstatus pending dan tayang setelah dimoderasi admin.'
          : 'New courses start as pending and go live after admin moderation.'}</p>
        <form id="createCourseForm" class="form-grid">
          <div class="field"><label>${state.lang === 'id' ? 'Judul kursus' : 'Course title'}</label>
            <input name="title" required minlength="8" placeholder="cth. Excel untuk Administrasi Kantor"></div>
          <div class="field"><label>Subtitle</label><input name="subtitle" maxlength="200"></div>
          <div class="field"><label>${state.lang === 'id' ? 'Deskripsi' : 'Description'}</label>
            <textarea name="description" rows="3" maxlength="2000"></textarea></div>
          <div class="form-grid two">
            <div class="field"><label>${t('categories')}</label>
              <select name="categoryId">${categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></div>
            <div class="field"><label>${t('level')}</label>
              <select name="level">${['Pemula', 'Menengah', 'Lanjutan', 'Semua Level'].map((l) => `<option>${l}</option>`).join('')}</select></div>
            <div class="field"><label>${state.lang === 'id' ? 'Harga (Rp, 0 = gratis)' : 'Price (Rp, 0 = free)'}</label>
              <input name="price" type="number" min="0" step="1000" value="0"></div>
          </div>
          <button class="btn btn-primary" type="submit">${t('createCourse')}</button>
        </form>
      </section>

      <section class="panel"><h2>${state.lang === 'id' ? 'Tambah Topik, Aktivitas & Kuis' : 'Add Topics, Activities & Quizzes'}</h2>
        <div class="form-grid">
          <div class="field"><label>${state.lang === 'id' ? 'Pilih kursus' : 'Select course'}</label>
            <select id="builderCourse">${courses.map((c) => `<option value="${c.id}">${esc(c.title)} (${esc(c.status)})</option>`).join('')}</select></div>
          <div class="field"><label>${state.lang === 'id' ? 'Pilih topik (modul)' : 'Select topic (module)'}</label>
            <select id="builderModule"></select></div>
        </div>
        <div class="form-grid two" style="margin-top:16px">
          <form id="addModuleForm" class="form-grid">
            <h3>${t('addModule')}</h3>
            <div class="field"><label>${state.lang === 'id' ? 'Judul topik' : 'Topic title'}</label>
              <input name="title" required minlength="3"></div>
            <button class="btn btn-secondary" type="submit">${t('addModule')}</button>
          </form>
          <form id="addLessonForm" class="form-grid">
            <h3>${t('addLesson')}</h3>
            <div class="field"><label>${state.lang === 'id' ? 'Judul aktivitas' : 'Activity title'}</label>
              <input name="title" required minlength="3"></div>
            <div class="form-grid two">
              <div class="field"><label>${state.lang === 'id' ? 'Jenis' : 'Type'}</label>
                <select name="type"><option value="video">URL / Video</option><option value="teks">Page</option></select></div>
              <div class="field"><label>${state.lang === 'id' ? 'Durasi (menit)' : 'Duration (min)'}</label>
                <input name="durationMin" type="number" min="1" max="240" value="10"></div>
            </div>
            <div class="field"><label>${state.lang === 'id' ? 'Isi materi' : 'Content'}</label>
              <textarea name="content" rows="3"></textarea></div>
            <button class="btn btn-secondary" type="submit">${t('addLesson')}</button>
          </form>
        </div>
        <form id="addQuizForm" class="form-grid" style="margin-top:20px">
          <h3>${t('addQuiz')}</h3>
          <div class="field"><label>${state.lang === 'id' ? 'Judul kuis' : 'Quiz title'}</label>
            <input name="title" placeholder="Kuis: …"></div>
          <div class="field"><label>${state.lang === 'id'
            ? 'Pertanyaan (satu per baris: Pertanyaan? | Opsi A | Opsi B | Opsi C | Opsi D | indeks jawaban benar 0-3)'
            : 'Questions (one per line: Question? | Option A | Option B | Option C | Option D | correct index 0-3)'}</label>
            <textarea name="questions" rows="4" required
              placeholder="Ibu kota Indonesia adalah…? | Bandung | Jakarta | Surabaya | Medan | 1"></textarea></div>
          <button class="btn btn-primary" type="submit">${t('addQuiz')}</button>
        </form>
      </section>

      <section class="panel"><h2>${t('myStudents')}</h2>
        <div class="table-scroll"><table class="data">
          <tr><th>${state.lang === 'id' ? 'Siswa' : 'Student'}</th><th>${state.lang === 'id' ? 'Kursus' : 'Course'}</th><th>${t('progress')}</th></tr>
          ${students.slice(0, 20).map((st) => `<tr>
            <td><span class="participant"><span class="avatar">${esc(initials(st.student_name))}</span>${esc(st.student_name)}</span></td>
            <td>${esc(st.course_title)}</td>
            <td><div class="progress-wrap" style="margin:0"><div class="progress-bar" style="min-width:90px"><i style="width:${st.progress}%"></i></div>
              <span class="progress-pct">${st.progress}%</span></div></td></tr>`).join('')}
        </table></div>
      </section>
    </div>
    <div class="blocks">${calendarBlock()}
      <section class="block"><header>${state.lang === 'id' ? 'Penjualan Terakhir' : 'Recent Sales'}</header>
        <div class="block-body"><ul>
        ${statsData.recentPayments.length ? statsData.recentPayments.map((p) => `<li>
          <span class="dot" style="background:#357a32"></span>
          <span><b>${rp(p.amount)}</b> · ${esc(p.method)}<br>
          <span class="muted small">${esc(p.course_title)} — ${esc(p.student_name)}</span></span></li>`).join('')
          : `<li class="muted">${state.lang === 'id' ? 'Belum ada penjualan.' : 'No sales yet.'}</li>`}
        </ul></div></section>
      ${announcementsBlock()}
    </div></div>`;

  const builderCourse = document.getElementById('builderCourse');
  const builderModule = document.getElementById('builderModule');
  const loadModules = async () => {
    if (!builderCourse.value) { builderModule.innerHTML = ''; return; }
    const { course } = await api(`/api/courses/${builderCourse.value}`);
    builderModule.innerHTML = course.modules.length
      ? course.modules.map((m, i) => `<option value="${m.id}">${t('topic')} ${i + 1}: ${esc(m.title)}</option>`).join('')
      : `<option value="">— ${state.lang === 'id' ? 'belum ada topik' : 'no topics yet'} —</option>`;
  };
  builderCourse.addEventListener('change', loadModules);
  await loadModules();

  document.getElementById('createCourseForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const res = await api('/api/mentor/courses', { method: 'POST', body: {
        title: f.title.value, subtitle: f.subtitle.value, description: f.description.value,
        categoryId: Number(f.categoryId.value), level: f.level.value, price: Number(f.price.value),
      } });
      toast(`✅ ${res.message}`);
      viewMentor();
    } catch (err) { fail(err); }
  });
  document.getElementById('addModuleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/api/mentor/courses/${builderCourse.value}/modules`,
        { method: 'POST', body: { title: e.target.title.value } });
      toast(`✅ ${t('addModule')}`); e.target.reset(); loadModules();
    } catch (err) { fail(err); }
  });
  document.getElementById('addLessonForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api(`/api/mentor/courses/${builderCourse.value}/modules/${builderModule.value}/lessons`,
        { method: 'POST', body: { title: f.title.value, type: f.type.value,
          durationMin: Number(f.durationMin.value), content: f.content.value } });
      toast(`✅ ${t('addLesson')}`); f.reset();
    } catch (err) { fail(err); }
  });
  document.getElementById('addQuizForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    const questions = f.questions.value.split('\n').map((line) => line.trim()).filter(Boolean)
      .map((line) => {
        const parts = line.split('|').map((p) => p.trim());
        const answerIndex = Number(parts.pop());
        const [question, ...options] = parts;
        return { question, options, answerIndex };
      });
    try {
      await api(`/api/mentor/courses/${builderCourse.value}/modules/${builderModule.value}/quiz`,
        { method: 'POST', body: { title: f.title.value, questions } });
      toast(`✅ ${t('addQuiz')}`); f.reset();
    } catch (err) { fail(err); }
  });
}

/* ---------------- admin ---------------- */
async function viewAdmin() {
  if (!state.user || state.user.role !== 'admin') { location.hash = '#/masuk'; return; }
  const [{ stats }, { courses }, { reviews }, { categories }] = await Promise.all([
    api('/api/admin/stats'), api('/api/admin/courses'),
    api('/api/admin/reviews'), api('/api/categories'),
  ]);
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: t('adminPanel') }])}
    <div class="page-head"><h1>${t('adminPanel')}</h1><p class="sub">${t('platformStats')} · ${t('moderation')}</p></div>
    <div class="stat-row">
      <div class="stat-card"><b>${num(stats.users)}</b><span>${state.lang === 'id' ? 'Pengguna' : 'Users'} (${stats.students} ${t('students')}, ${stats.mentors} ${t('mentor').toLowerCase()})</span></div>
      <div class="stat-card"><b>${stats.courses}</b><span>${state.lang === 'id' ? 'Kursus' : 'Courses'} (${stats.pendingCourses} pending)</span></div>
      <div class="stat-card"><b>${num(stats.enrollments)}</b><span>${state.lang === 'id' ? 'Pendaftaran' : 'Enrolments'}</span></div>
      <div class="stat-card"><b>${stats.certificates}</b><span>${t('certificates')}</span></div>
      <div class="stat-card"><b>${rp(stats.revenue)}</b><span>${t('revenue')}</span></div>
    </div>
    <section class="panel"><h2>${t('moderation')} — ${state.lang === 'id' ? 'Kursus' : 'Courses'}</h2>
      <div class="table-scroll"><table class="data">
        <tr><th>${state.lang === 'id' ? 'Judul' : 'Title'}</th><th>${t('mentor')}</th><th>${t('categories')}</th>
          <th>${state.lang === 'id' ? 'Harga' : 'Price'}</th><th>Status</th><th></th></tr>
        ${courses.map((c) => `<tr>
          <td><a href="#/kursus/${c.id}">${esc(c.title)}</a></td><td>${esc(c.mentorName)}</td>
          <td>${esc(c.category)}</td><td>${rp(c.price)}</td>
          <td><span class="pill ${c.status === 'published' ? 'green' : c.status === 'pending' ? 'amber' : 'red'}">${esc(c.status)}</span></td>
          <td style="white-space:nowrap">
            ${c.status !== 'published' ? `<button class="btn btn-primary btn-sm" type="button" data-action="admin-course-status" data-id="${c.id}" data-status="published">${t('publish')}</button>` : ''}
            ${c.status !== 'rejected' ? `<button class="btn btn-secondary btn-sm" type="button" data-action="admin-course-status" data-id="${c.id}" data-status="rejected">${t('reject')}</button>` : ''}
          </td></tr>`).join('')}
      </table></div>
    </section>
    <section class="panel"><h2>${t('moderation')} — ${t('reviews')}</h2>
      <div class="table-scroll"><table class="data">
        <tr><th>${state.lang === 'id' ? 'Siswa' : 'Student'}</th><th>${state.lang === 'id' ? 'Kursus' : 'Course'}</th>
          <th>Rating</th><th>${state.lang === 'id' ? 'Komentar' : 'Comment'}</th><th>Status</th><th></th></tr>
        ${reviews.slice(0, 25).map((r) => `<tr>
          <td>${esc(r.user_name)}</td><td>${esc(r.course_title)}</td>
          <td><span class="stars">${stars(r.rating)}</span></td><td>${esc(r.comment)}</td>
          <td><span class="pill ${r.status === 'visible' ? 'green' : 'red'}">${esc(r.status)}</span></td>
          <td><button class="btn btn-secondary btn-sm" type="button" data-action="admin-review"
            data-id="${r.id}" data-status="${r.status === 'visible' ? 'hidden' : 'visible'}">${r.status === 'visible' ? t('hide') : t('show')}</button></td></tr>`).join('')}
      </table></div>
    </section>
    <section class="panel"><h2>${t('manageCategories')}</h2>
      <div class="chips" style="margin-bottom:16px">
        ${categories.map((c) => `<span class="chip" style="cursor:default">${esc(c.name)} (${c.courseCount})
          <button type="button" data-action="admin-cat-delete" data-id="${c.id}" aria-label="Delete ${esc(c.name)}"
            style="border:0;background:none;color:var(--red);font-weight:800;padding:0 0 0 6px">×</button></span>`).join('')}
      </div>
      <form id="addCategoryForm" style="display:flex;gap:11px;flex-wrap:wrap">
        <input name="name" required minlength="3" placeholder="${state.lang === 'id' ? 'Nama kategori baru' : 'New category name'}"
          style="border:1px solid #ced4da;border-radius:6px;padding:10px 14px;flex:1;min-width:220px">
        <button class="btn btn-primary" type="submit">+ ${t('categories')}</button>
      </form>
    </section>`;
  document.getElementById('addCategoryForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/categories', { method: 'POST', body: { name: e.target.name.value } });
      toast('✅'); viewAdmin();
    } catch (err) { fail(err); }
  });
}


/* ---------------- ChainlySSO SSO start (PKCE) ---------------- */
async function startChainlySso(mode) {
  const random = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)),
    (b) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~'[b % 66]).join('');
  const verifier = random(48);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const stateParam = random(24);
  sessionStorage.setItem('belajarku-sso-state', stateParam);
  sessionStorage.setItem('belajarku-sso-verifier', verifier);
  const qs = new URLSearchParams({
    client_id: 'belajarku', redirect_uri: '/sso/callback', response_type: 'code',
    scope: 'openid profile email points', state: stateParam,
    code_challenge: challenge, code_challenge_method: 'S256', mode,
  });
  location.href = `/sso/authorize?${qs}`;
}

/* ---------------- points & voucher redemption ---------------- */
async function viewPoints() {
  if (!state.user) { location.hash = '#/masuk'; return; }
  if (state.user.role !== 'siswa') { location.hash = '#/dashboard'; return; }
  const data = await api('/api/me/points');
  const walletMeta = {
    GoPay: ['#00aed6', 'G'], DANA: ['#108ee9', 'D'], OVO: ['#4c3494', 'O'],
  };
  let selectedWallet = 'GoPay';
  let selectedDenom = data.vouchers[0].denomination;
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: 'Dashboard', href: '#/dashboard' }, { label: t('pointsWallet') }])}
    <div class="page-head"><h1>★ ${t('pointsWallet')}</h1>
      <p class="sub">${t('earnPoints')}</p></div>
    <section class="points-hero">
      <div><div class="bal-label">${t('pointsBalance')}</div>
        <div class="bal" id="pointsBalance">★ ${num(data.balance)}</div>
        <div style="color:#cfe2f3">${state.lang === 'id' ? 'poin' : 'points'}</div></div>
      <div style="max-width:420px;color:#cfe2f3">${t('redeemSim')}</div>
    </section>
    <div class="content-grid"><div>
      <section class="panel"><h2>${t('redeemTitle')}</h2>
        ${(!data.security.pinSet || !data.security.totpEnabled)
          ? `<div class="alert warn">🔒 ${t('setupSecurityFirst')}
               <a href="#/keamanan"><b>${t('goSecurity')}</b></a></div>` : ''}
        <form id="redeemForm" class="form-grid">
          <div class="field"><label>${t('chooseWallet')}</label>
            <div class="wallet-grid" id="walletGrid">
              ${data.wallets.map((w) => `<button type="button" class="wallet-card${w === selectedWallet ? ' selected' : ''}" data-wallet="${w}">
                <span class="w-ic" style="background:${walletMeta[w][0]}">${walletMeta[w][1]}</span>${w}
                <small>${state.lang === 'id' ? 'voucher simulasi' : 'simulated voucher'}</small></button>`).join('')}
            </div></div>
          <div class="field"><label>${t('chooseDenom')}</label>
            <div class="denom-grid" id="denomGrid">
              ${data.vouchers.map((v) => `<button type="button"
                class="denom-card${v.denomination === selectedDenom ? ' selected' : ''}${data.balance < v.points ? ' disabled' : ''}"
                data-denom="${v.denomination}"><b>${rp(v.denomination)}</b>
                <span>★ ${num(v.points)} ${t('points').toLowerCase()}</span></button>`).join('')}
            </div></div>
          <div class="field"><label>${t('phoneDest')}</label>
            <input name="phone" inputmode="tel" required placeholder="081234567890" autocomplete="tel"></div>
          <fieldset style="border:1.5px solid var(--line);border-radius:12px;padding:18px;margin:0">
            <legend style="font-weight:800;padding:0 8px">🔒 ${t('securityStep')}</legend>
            <div class="form-grid two">
              <div class="field"><label>${t('enterPin')}</label>
                <input name="pin" class="pin-input" inputmode="numeric" autocomplete="off"
                  maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"></div>
              <div class="field"><label>${t('enterTotp')}</label>
                <input name="totpCode" class="pin-input" inputmode="numeric" autocomplete="one-time-code"
                  maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"></div>
            </div>
            <p class="small muted" style="margin:10px 0 0">${state.lang === 'id'
              ? 'Penukaran wajib PIN + kode 2FA yang valid. PIN salah berulang akan mengunci akun sementara.'
              : 'Redemption requires your PIN + a valid 2FA code. Repeated wrong PINs temporarily lock the account.'}</p>
          </fieldset>
          <button class="btn btn-primary btn-lg" type="submit">★ ${t('redeemNow')}</button>
        </form>
        <div id="redeemResult"></div>
      </section>
    </div>
    <div class="blocks">
      <section class="block"><header>${t('redemptionHistory')}</header><div class="block-body">
        ${data.redemptions.length ? `<ul>${data.redemptions.map((r) => `<li>
          <span class="dot" style="background:#357a32"></span>
          <span><b>${esc(r.wallet)} ${rp(r.denomination)}</b> · −${num(r.pointsCost)} ★<br>
          <span class="muted small" style="font-family:ui-monospace,Menlo,monospace">${esc(r.voucherCode)}</span><br>
          <span class="muted small">${esc(r.phone)} · ${fmtDate(r.createdAt)}</span></span></li>`).join('')}</ul>`
          : `<p class="muted small">${state.lang === 'id' ? 'Belum ada penukaran.' : 'No redemptions yet.'}</p>`}
      </div></section>
      ${calendarBlock()}
    </div></div>
    <section class="panel"><h2>${t('pointsHistory')}</h2>
      ${data.ledger.length ? `<div class="table-scroll"><table class="data">
        <tr><th>${state.lang === 'id' ? 'Tanggal' : 'Date'}</th><th>${state.lang === 'id' ? 'Keterangan' : 'Description'}</th>
          <th>${t('points')}</th><th>${t('pointsBalance')}</th></tr>
        ${data.ledger.map((l) => `<tr><td>${fmtDate(l.createdAt)}</td><td>${esc(l.description)}</td>
          <td><span class="pill ${l.type === 'earn' ? 'green' : 'amber'}">${l.amount > 0 ? '+' : ''}${num(l.amount)} ★</span></td>
          <td>${num(l.balanceAfter)}</td></tr>`).join('')}
      </table></div>` : `<p class="muted">${state.lang === 'id'
        ? 'Belum ada poin. Selesaikan kursus pertamamu untuk mendapat 500 poin.'
        : 'No points yet. Complete your first course to earn 500 points.'}</p>`}
    </section>`;

  document.getElementById('walletGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-wallet]'); if (!btn) return;
    selectedWallet = btn.dataset.wallet;
    document.querySelectorAll('#walletGrid .wallet-card').forEach((c) =>
      c.classList.toggle('selected', c.dataset.wallet === selectedWallet));
  });
  document.getElementById('denomGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-denom]'); if (!btn) return;
    selectedDenom = Number(btn.dataset.denom);
    document.querySelectorAll('#denomGrid .denom-card').forEach((c) =>
      c.classList.toggle('selected', Number(c.dataset.denom) === selectedDenom));
  });
  document.getElementById('redeemForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const res = await api('/api/points/redeem', { method: 'POST', body: {
        wallet: selectedWallet, denomination: selectedDenom,
        phone: f.phone.value, pin: f.pin.value, totpCode: f.totpCode.value,
      } });
      const r = res.redemption;
      document.getElementById('pointsBalance').textContent = `★ ${num(res.balance)}`;
      document.getElementById('redeemResult').innerHTML = `
        <div class="alert success" style="margin-top:18px">🎉 <b>${t('voucherIssued')}</b> —
          ${esc(r.wallet)} ${rp(r.denomination)} → ${esc(r.phone)} · ${t('pointsBalance')}: ★ ${num(res.balance)}</div>
        <div class="voucher-code">${esc(r.voucherCode)}</div>
        <div style="display:flex;gap:11px;flex-wrap:wrap">
          <button class="btn btn-primary" type="button" data-action="copy-voucher" data-code="${esc(r.voucherCode)}">📋 ${t('copyCode')}</button>
          <button class="btn btn-secondary" type="button" id="redeemAgain">${state.lang === 'id' ? 'Muat Ulang Riwayat' : 'Reload History'}</button>
        </div>
        <p class="small muted">${t('redeemSim')}</p>`;
      document.getElementById('redeemAgain').addEventListener('click', viewPoints);
      document.getElementById('redeemResult').scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast(`🎟 ${r.voucherCode}`);
    } catch (err) { fail(err); }
  });
}

/* ---------------- security settings (PIN, 2FA, ChainlySSO) ---------------- */
function qrStyleGrid(secret) {
  // QR-style visual derived deterministically from the secret.
  // The manual key / otpauth URI below is the authoritative enrolment method.
  let seed = 0;
  for (const ch of secret) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rand = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  let cells = '';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const on = finder
      ? (x === 0 || x === 6 || y === 0 || y === 6 || (x >= 2 && x <= 4 && y >= 2 && y <= 4) ||
         x === 14 || x === 20 || y === 14 || y === 20)
      : rand() > 0.52;
    cells += `<i class="${on ? 'on' : ''}"></i>`;
  }
  return `<div class="qr-grid" aria-hidden="true">${cells}</div>`;
}

async function viewSecurity() {
  if (!state.user) { location.hash = '#/masuk'; return; }
  const [sec, sso] = await Promise.all([api('/api/me/security'), api('/api/me/sso')]);
  $view.innerHTML = `
    ${breadcrumb([{ label: t('home'), href: '#/' }, { label: 'Dashboard', href: '#/dashboard' }, { label: t('securitySettings') }])}
    <div class="page-head"><h1>🔒 ${t('securitySettings')}</h1>
      <p class="sub">${esc(state.user.name)} · ${esc(state.user.email)} · ${esc(state.user.role)}
      ${sso.linked ? ` · <span class="linked-badge">C ${t('linkedChainly')}</span>` : ''}</p></div>
    <div class="content-grid"><div>
      <section class="panel"><h2>PIN ${state.lang === 'id' ? 'Keamanan' : 'Security'}
        <span class="pill ${sec.pinSet ? 'green' : 'amber'}">${sec.pinSet
          ? (state.lang === 'id' ? 'Sudah diatur' : 'Set') : (state.lang === 'id' ? 'Belum diatur' : 'Not set')}</span></h2>
        <p class="muted small">${state.lang === 'id'
          ? 'PIN 6 digit wajib untuk menukar poin. Tersimpan ter-hash (scrypt). 5 kali salah = terkunci 15 menit.'
          : 'A 6-digit PIN is required to redeem points. Stored hashed (scrypt). 5 wrong attempts = 15-minute lockout.'}</p>
        ${sec.lockedUntil ? `<div class="alert warn">🔒 ${state.lang === 'id' ? 'Terkunci sampai' : 'Locked until'} ${new Date(sec.lockedUntil).toLocaleTimeString()}</div>` : ''}
        <form id="pinForm" class="form-grid">
          ${sec.pinSet ? `<div class="field"><label>${t('currentPin')}</label>
            <input name="currentPin" class="pin-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required></div>` : ''}
          <div class="field"><label>${t('newPin')}</label>
            <input name="pin" class="pin-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required placeholder="••••••"></div>
          <button class="btn btn-primary" type="submit">${sec.pinSet ? t('changePin') : t('setPin')}</button>
        </form>
      </section>

      <section class="panel"><h2>${t('twoFactor')}
        <span class="pill ${sec.totpEnabled ? 'green' : 'amber'}">${sec.totpEnabled
          ? (state.lang === 'id' ? 'Aktif' : 'Enabled') : (state.lang === 'id' ? 'Nonaktif' : 'Disabled')}</span></h2>
        <p class="muted small">${state.lang === 'id'
          ? 'TOTP standar RFC 6238 (SHA-1, 6 digit, 30 detik) — kompatibel Google Authenticator/Authy. Wajib bersama PIN saat menukar poin.'
          : 'Standard RFC 6238 TOTP (SHA-1, 6 digits, 30 seconds) — compatible with Google Authenticator/Authy. Required with your PIN when redeeming.'}</p>
        <div id="totpArea">
        ${sec.totpEnabled ? `
          <form id="disable2faForm" class="form-grid">
            <div class="form-grid two">
              <div class="field"><label>${t('enterPin')}</label>
                <input name="pin" class="pin-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required></div>
              <div class="field"><label>${t('enterTotp')}</label>
                <input name="code" class="pin-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required></div>
            </div>
            <button class="btn btn-secondary" type="submit">${t('disable2fa')}</button>
          </form>`
        : `<button class="btn btn-primary" type="button" id="setup2faBtn">${t('enable2fa')}</button>
           <div id="setup2faArea" style="margin-top:18px"></div>`}
        </div>
      </section>

      <section class="panel"><h2>ChainlySSO SSO
        ${sso.linked ? `<span class="linked-badge">C ${t('linkedChainly')}</span>` : ''}</h2>
        ${sso.linked
          ? `<p><b>${esc(sso.linked.name)}</b> · ${esc(sso.linked.email)}<br>
               <span class="muted small">${state.lang === 'id' ? 'Terhubung sejak' : 'Linked since'} ${fmtDate(sso.linked.linkedAt)}</span></p>`
          : `<p class="muted">${t('notLinkedChainly')}. ${t('chainlyTagline')}.</p>
             <button class="chainly-btn" type="button" data-action="sso-login" style="max-width:360px">
               <span class="c-mark">C</span>${t('loginChainly')}</button>`}
        <h3 style="margin-top:20px">${t('connectedApps')}</h3>
        <div class="table-scroll"><table class="data">
          ${sso.connectedApps.map((a) => `<tr><td><b>${esc(a.name)}</b></td>
            <td><span class="pill ${a.connected ? 'green' : 'grey'}">${a.connected
              ? (state.lang === 'id' ? 'Terhubung' : 'Connected') : (state.lang === 'id' ? 'Belum terhubung' : 'Not connected')}</span></td></tr>`).join('')}
        </table></div>
        <p class="small muted" style="margin-top:14px">${t('logoutNote')} ${t('ssoSim')}</p>
        <div style="display:flex;gap:11px;flex-wrap:wrap">
          ${sso.linked ? `<button class="btn btn-secondary" type="button" data-action="sso-revoke">${t('revokeConnection')}</button>` : ''}
          <button class="btn btn-outline" type="button" data-action="sso-logout">${t('ssoLogout')}</button>
        </div>
      </section>
    </div>
    <div class="blocks">
      <section class="block"><header>${t('activityLog')}</header><div class="block-body">
        ${sec.events.length ? `<ul>${sec.events.slice(0, 12).map((e) => `<li>
          <span class="dot" style="background:${e.event.includes('wrong') || e.event.includes('rejected') || e.event.includes('lockout') || e.event.includes('failed') ? '#ca3120' : '#357a32'}"></span>
          <span><b>${esc(e.event)}</b><br><span class="muted small">${esc(e.detail)} · ${fmtDate(e.created_at)}</span></span></li>`).join('')}</ul>`
          : `<p class="muted small">${state.lang === 'id' ? 'Belum ada aktivitas keamanan.' : 'No security activity yet.'}</p>`}
      </div></section>
      <section class="block"><header>${t('redemptionHistory')}</header><div class="block-body">
        ${sec.redemptions.length ? `<ul>${sec.redemptions.map((r) => `<li>
          <span class="dot" style="background:#357a32"></span>
          <span><b>${esc(r.wallet)} ${rp(r.denomination)}</b><br>
          <span class="muted small" style="font-family:ui-monospace,Menlo,monospace">${esc(r.voucherCode)}</span></span></li>`).join('')}</ul>`
          : `<p class="muted small">${state.lang === 'id' ? 'Belum ada penukaran.' : 'No redemptions yet.'}</p>`}
      </div></section>
    </div></div>`;

  document.getElementById('pinForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('/api/me/security/pin', { method: 'POST', body: {
        pin: f.pin.value, currentPin: f.currentPin ? f.currentPin.value : undefined,
      } });
      toast(`🔒 PIN ${state.lang === 'id' ? 'tersimpan' : 'saved'}`);
      viewSecurity();
    } catch (err) { fail(err); }
  });
  const setupBtn = document.getElementById('setup2faBtn');
  if (setupBtn) setupBtn.addEventListener('click', async () => {
    try {
      const setup = await api('/api/me/security/2fa/setup', { method: 'POST' });
      document.getElementById('setup2faArea').innerHTML = `
        <div class="qr-box">${qrStyleGrid(setup.secret)}
          <div style="flex:1;min-width:260px">
            <p class="small muted" style="margin-top:0">${state.lang === 'id'
              ? 'Tambahkan akun ke aplikasi authenticator dengan kunci manual ini (atau buka tautan otpauth di HP), lalu masukkan kode 6 digit untuk mengaktifkan.'
              : 'Add the account to your authenticator app with this manual key (or open the otpauth link on your phone), then enter the 6-digit code to enable.'}</p>
            <label class="small muted"><b>${t('manualKey')}</b></label>
            <div class="secret-key">${esc(setup.secret)}</div>
            <p class="small" style="word-break:break-all"><a href="${esc(setup.otpauthUri)}">${esc(setup.otpauthUri)}</a></p>
            <form id="enable2faForm" class="form-grid">
              <div class="field"><label>${t('confirmCode')}</label>
                <input name="code" class="pin-input" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required></div>
              <button class="btn btn-primary" type="submit">${t('enable2fa')}</button>
            </form>
          </div></div>`;
      document.getElementById('enable2faForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await api('/api/me/security/2fa/enable', { method: 'POST', body: { code: e.target.code.value } });
          toast(`🔐 2FA ${state.lang === 'id' ? 'aktif' : 'enabled'}`);
          viewSecurity();
        } catch (err) { fail(err); }
      });
    } catch (err) { fail(err); }
  });
  const disableForm = document.getElementById('disable2faForm');
  if (disableForm) disableForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/me/security/2fa/disable', { method: 'POST',
        body: { pin: e.target.pin.value, code: e.target.code.value } });
      toast(`🔓 2FA ${state.lang === 'id' ? 'nonaktif' : 'disabled'}`);
      viewSecurity();
    } catch (err) { fail(err); }
  });
}

/* ---------------- global actions ---------------- */
document.addEventListener('click', async (e) => {
  const el = e.target.closest('[data-action]');
  const menu = document.getElementById('userMenu');
  if (menu && !e.target.closest('.auth-area')) menu.hidden = true;
  if (!el) return;
  const action = el.dataset.action;
  try {
    if (action === 'sso-login') await startChainlySso('masuk');
    else if (action === 'sso-register') await startChainlySso('daftar');
    else if (action === 'copy-voucher') {
      try { await navigator.clipboard.writeText(el.dataset.code); toast(`📋 ${el.dataset.code}`); }
      catch { toast(el.dataset.code); }
    } else if (action === 'sso-revoke') {
      await api('/api/me/sso/revoke', { method: 'POST' });
      toast(`🔗 ${t('revokeConnection')} ✓`); viewSecurity();
    } else if (action === 'sso-logout') {
      await fetch('/sso/logout', { method: 'POST', credentials: 'same-origin' });
      toast(`👋 ${t('ssoLogout')} ✓`);
    } else if (action === 'user-menu') { if (menu) menu.hidden = !menu.hidden; }
    else if (action === 'logout') {
      await api('/api/auth/logout', { method: 'POST' });
      state.user = null; state.myCourses = [];
      renderAuthArea(); toast(`👋 ${t('logout')}`);
      location.hash = '#/'; route();
    } else if (action === 'modal-back') { if (e.target === el) closeModal(); }
    else if (action === 'modal-close' || action === 'modal-close-link') closeModal();
    else if (action === 'wishlist') {
      const res = await api(`/api/courses/${el.dataset.id}/wishlist`, { method: 'POST' });
      toast(res.wishlisted ? `♥ ${t('wishlist')}` : `♡ ${t('wishlist')}`);
      route();
    } else if (action === 'enroll') {
      if (!state.user) { location.hash = '#/masuk'; return; }
      await api(`/api/courses/${el.dataset.id}/enroll`, { method: 'POST' });
      toast(`🎉 ${state.lang === 'id' ? 'Berhasil terdaftar, selamat belajar!' : 'Enrolled, happy learning!'}`);
      await loadMe(); route();
    } else if (action === 'checkout') {
      if (!state.user) { location.hash = '#/masuk'; return; }
      await openCheckout(Number(el.dataset.id));
    } else if (action === 'complete-lesson') {
      const res = await api(`/api/lessons/${el.dataset.id}/complete`, { method: 'POST' });
      toast(`✓ ${t('completed')} · ${t('progress')} ${res.progress}%${res.xpEarned ? ` · +${res.xpEarned} XP` : ''}`);
      await loadMe();
      if (res.certificate && res.certificate.newlyIssued) {
        state.lastCert = res.certificate;
        route();
        setTimeout(() => showCertificateModal(res.certificate), 500);
      } else route();
    } else if (action === 'filter-cat') {
      state.catalog.category = el.dataset.cat;
      document.querySelectorAll('#catChips .chip').forEach((c) =>
        c.classList.toggle('active', c.dataset.cat === state.catalog.category));
      loadCatalog();
    } else if (action === 'filter-price') {
      state.catalog.price = el.dataset.price;
      document.querySelectorAll('#priceSeg button').forEach((b) =>
        b.classList.toggle('active', b.dataset.price === state.catalog.price));
      loadCatalog();
    } else if (action === 'dash-tab') {
      state.dashboardTab = el.dataset.tab; viewDashboard();
    } else if (action === 'read-all') {
      await api('/api/notifications/read-all', { method: 'POST' });
      refreshBell(); viewDashboard();
    } else if (action === 'quiz-goto') {
      document.getElementById(`que-${el.dataset.i}`)
        .scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (action === 'quiz-retake') {
      state.quiz.answers = new Array(state.quiz.quiz.questions.length).fill(null);
      state.quiz.result = null;
      renderQuizAttempt();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (action === 'show-cert') {
      if (state.lastCert) showCertificateModal(state.lastCert);
    } else if (action === 'view-cert') {
      const { certificates, studentName } = await api('/api/certificates');
      const c = certificates.find((x) => x.course_id === Number(el.dataset.course)) || certificates[0];
      if (c) {
        state.lastCert = { code: c.code, score: c.score, studentName, courseTitle: c.course_title,
          mentorName: c.mentor_name, issuedAt: c.issued_at };
        showCertificateModal(state.lastCert);
      }
    } else if (action === 'cert-print') window.print();
    else if (action === 'cert-download') { if (state.lastCert) downloadCertificate(state.lastCert); }
    else if (action === 'cert-download-one') downloadCertificate(JSON.parse(el.dataset.cert));
    else if (action === 'mentor-edit') {
      const { course } = await api(`/api/courses/${el.dataset.id}`);
      openModal(`<h2>${state.lang === 'id' ? 'Edit Kursus' : 'Edit Course'}</h2>
        <form id="editCourseForm" class="form-grid">
          <div class="field"><label>${state.lang === 'id' ? 'Judul' : 'Title'}</label>
            <input name="title" required minlength="8" value="${esc(course.title)}"></div>
          <div class="field"><label>Subtitle</label><input name="subtitle" value="${esc(course.subtitle)}"></div>
          <div class="field"><label>${state.lang === 'id' ? 'Deskripsi' : 'Description'}</label>
            <textarea name="description" rows="3">${esc(course.description)}</textarea></div>
          <div class="form-grid two">
            <div class="field"><label>${t('level')}</label>
              <select name="level">${['Pemula', 'Menengah', 'Lanjutan', 'Semua Level'].map((l) =>
                `<option${course.level === l ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="field"><label>${state.lang === 'id' ? 'Harga (Rp)' : 'Price (Rp)'}</label>
              <input name="price" type="number" min="0" step="1000" value="${course.price}"></div>
          </div>
          <button class="btn btn-primary btn-block" type="submit">${state.lang === 'id' ? 'Simpan' : 'Save'}</button>
        </form>`);
      document.getElementById('editCourseForm').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const f = ev.target;
        try {
          await api(`/api/mentor/courses/${course.id}`, { method: 'PUT', body: {
            title: f.title.value, subtitle: f.subtitle.value, description: f.description.value,
            level: f.level.value, price: Number(f.price.value), categoryId: course.categoryId,
          } });
          closeModal(); toast('✅'); viewMentor();
        } catch (err) { fail(err); }
      });
    } else if (action === 'admin-course-status') {
      await api(`/api/admin/courses/${el.dataset.id}/status`,
        { method: 'PATCH', body: { status: el.dataset.status } });
      toast('✅'); viewAdmin();
    } else if (action === 'admin-review') {
      await api(`/api/admin/reviews/${el.dataset.id}`,
        { method: 'PATCH', body: { status: el.dataset.status } });
      toast('✅'); viewAdmin();
    } else if (action === 'admin-cat-delete') {
      await api(`/api/admin/categories/${el.dataset.id}`, { method: 'DELETE' });
      toast('✅'); viewAdmin();
    }
  } catch (err) { fail(err); }
});

/* ---------------- router & init ---------------- */
function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, query] = raw.split('?');
  return { segments: path.split('/').filter(Boolean), params: Object.fromEntries(new URLSearchParams(query || '')) };
}
async function route() {
  const { segments, params } = parseHash();
  closeModal();
  window.scrollTo(0, 0);
  $view.innerHTML = '<div class="loading">…</div>';
  const key = segments[0] || 'home';
  renderDrawer(key === '' ? 'home' : key);
  try {
    if (!segments.length) await viewHome();
    else if (segments[0] === 'kursus' && segments.length === 1) await viewCatalog(params);
    else if (segments[0] === 'kursus' && segments[2] === 'peserta') await viewParticipants(segments[1]);
    else if (segments[0] === 'kursus' && segments[2] === 'nilai') await viewGrades(segments[1]);
    else if (segments[0] === 'kursus') await viewCourse(segments[1]);
    else if (segments[0] === 'belajar') await viewLesson(segments[1], segments[2]);
    else if (segments[0] === 'kuis') await viewQuiz(segments[1]);
    else if (segments[0] === 'dashboard') await viewDashboard(params);
    else if (segments[0] === 'poin') await viewPoints();
    else if (segments[0] === 'keamanan') await viewSecurity();
    else if (segments[0] === 'sertifikat') await viewCertificates();
    else if (segments[0] === 'verifikasi') await viewVerify(params);
    else if (segments[0] === 'kalender') viewCalendar();
    else if (segments[0] === 'masuk') viewAuth(params);
    else if (segments[0] === 'mentor') await viewMentor();
    else if (segments[0] === 'admin') await viewAdmin();
    else await viewHome();
  } catch (err) {
    $view.innerHTML = `<div class="empty">⚠ ${esc(err.message)}<br><br>
      <a class="btn btn-primary" href="#/">${t('home')}</a></div>`;
  }
  renderDrawer(key);
}

document.getElementById('drawerToggle').addEventListener('click', () =>
  document.getElementById('drawer').classList.toggle('hidden'));
document.getElementById('navSearch').addEventListener('submit', (e) => {
  e.preventDefault();
  const q = document.getElementById('navSearchInput').value.trim();
  state.catalog.search = q;
  state.catalog.category = 'Semua';
  location.hash = `#/kursus?cari=${encodeURIComponent(q)}`;
  route();
});
document.getElementById('bellBtn').addEventListener('click', () => { location.hash = '#/dashboard'; });
document.getElementById('msgBtn').addEventListener('click', () =>
  toast(state.lang === 'id' ? 'Belum ada pesan baru. Gunakan forum diskusi di kursusmu.' : 'No new messages. Use the discussion forum in your course.'));
document.querySelectorAll('.lang-toggle button').forEach((b) => b.addEventListener('click', () => {
  state.lang = b.dataset.lang;
  localStorage.setItem('belajarku-lang', state.lang);
  applyI18n(); renderAuthArea(); route();
}));
if (window.innerWidth < 860) document.getElementById('drawer').classList.add('hidden');
window.addEventListener('hashchange', route);

(async function init() {
  applyI18n();
  await loadMe();
  try { state.categories = (await api('/api/categories')).categories; } catch { /* offline */ }
  route();
})();
