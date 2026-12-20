'use strict';
/* ChainlySSO demo authorization page: login/register, then consent screen.
   Simulated IdP — no real external identity provider. */
(function () {
  const params = new URLSearchParams(location.search);
  const lang = localStorage.getItem('belajarku-lang') || 'id';
  const L = lang === 'en' ? {
    tagline: 'One account for every Chainly app',
    appLine: '<b>BelajarKu</b> wants to sign you in with ChainlySSO',
    login: 'Log in', register: 'Create ChainlySSO', name: 'Full name',
    email: 'ChainlySSO email', password: 'Password',
    demo: 'Demo account: <b>chainly@chainly.id</b> / <b>chainly-demo</b> (fictional). Or register a new ChainlySSO.',
    consentTitle: 'Allow BelajarKu to access:',
    scopeProfile: ['Your profile', 'Name shown in BelajarKu'],
    scopeEmail: ['Your email address', 'Used as your BelajarKu account email'],
    scopePoints: ['Your BelajarKu points', 'Points balance for course completion & voucher redemption'],
    allow: 'Allow', cancel: 'Cancel',
    signedInAs: 'Signed in as', switchAccount: 'Use a different account',
    foot: 'Demo SSO simulation (OAuth2/OIDC authorization code + PKCE). No real external identity provider; credentials stay on this demo server.',
    working: 'Working…',
  } : {
    tagline: 'Satu akun untuk semua aplikasi Chainly',
    appLine: '<b>BelajarKu</b> ingin masuk dengan ChainlySSO kamu',
    login: 'Masuk', register: 'Daftar ChainlySSO', name: 'Nama lengkap',
    email: 'Email ChainlySSO', password: 'Kata sandi',
    demo: 'Akun demo: <b>chainly@chainly.id</b> / <b>chainly-demo</b> (fiktif). Atau daftar ChainlySSO baru.',
    consentTitle: 'Izinkan BelajarKu mengakses:',
    scopeProfile: ['Profil kamu', 'Nama yang ditampilkan di BelajarKu'],
    scopeEmail: ['Alamat email kamu', 'Dipakai sebagai email akun BelajarKu'],
    scopePoints: ['Poin BelajarKu kamu', 'Saldo poin dari penyelesaian kursus & penukaran voucher'],
    allow: 'Izinkan', cancel: 'Batal',
    signedInAs: 'Masuk sebagai', switchAccount: 'Gunakan akun lain',
    foot: 'Simulasi SSO demo (OAuth2/OIDC authorization code + PKCE). Bukan IdP eksternal sungguhan; kredensial hanya di server demo ini.',
    working: 'Memproses…',
  };
  document.documentElement.lang = lang;
  document.getElementById('tagline').textContent = L.tagline;
  document.getElementById('appLine').innerHTML = L.appLine;
  document.getElementById('footNote').textContent = L.foot;
  const main = document.getElementById('ssoMain');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (n) => String(n || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

  async function api(path, body) {
    const res = await fetch(path, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Permintaan gagal');
    return data;
  }

  function showConsent(user) {
    main.innerHTML = `
      <div class="account-line"><span class="avatar">${esc(initials(user.name))}</span>
        <div><small>${L.signedInAs}</small><b>${esc(user.name)}</b><small>${esc(user.email)}</small></div></div>
      <h2 style="font-size:18px;color:#0B1F4A;margin:0">${L.consentTitle}</h2>
      <ul class="scopes">
        <li><span class="ic">◉</span><span><b>${L.scopeProfile[0]}</b><span>${L.scopeProfile[1]}</span></span></li>
        <li><span class="ic">@</span><span><b>${L.scopeEmail[0]}</b><span>${L.scopeEmail[1]}</span></span></li>
        <li><span class="ic">★</span><span><b>${L.scopePoints[0]}</b><span>${L.scopePoints[1]}</span></span></li>
      </ul>
      <div id="consentError"></div>
      <button class="btn btn-gold" id="allowBtn" type="button">${L.allow}</button>
      <button class="btn btn-ghost" id="cancelBtn" type="button">${L.cancel}</button>
      <button class="btn btn-ghost" id="switchBtn" type="button" style="background:none;color:#66708a">${L.switchAccount}</button>`;
    const decide = async (decision) => {
      try {
        const { redirectUrl } = await api('/sso/consent', {
          decision,
          client_id: params.get('client_id'),
          redirect_uri: params.get('redirect_uri'),
          response_type: params.get('response_type') || 'code',
          scope: params.get('scope') || 'openid profile email points',
          state: params.get('state'),
          code_challenge: params.get('code_challenge'),
          code_challenge_method: params.get('code_challenge_method') || 'S256',
        });
        location.href = redirectUrl;
      } catch (err) {
        document.getElementById('consentError').innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
      }
    };
    document.getElementById('allowBtn').addEventListener('click', () => decide('allow'));
    document.getElementById('cancelBtn').addEventListener('click', () => decide('cancel'));
    document.getElementById('switchBtn').addEventListener('click', async () => {
      await api('/sso/logout', {});
      showAuth('masuk');
    });
  }

  function showAuth(mode) {
    main.innerHTML = `
      <div class="tabs">
        <button type="button" data-mode="masuk" class="${mode === 'masuk' ? 'active' : ''}">${L.login}</button>
        <button type="button" data-mode="daftar" class="${mode === 'daftar' ? 'active' : ''}">${L.register}</button>
      </div>
      <div id="authError"></div>
      <form id="ssoForm">
        ${mode === 'daftar' ? `<div class="field"><label>${L.name}</label>
          <input name="name" required minlength="3" autocomplete="name"></div>` : ''}
        <div class="field"><label>${L.email}</label>
          <input name="email" type="email" required autocomplete="email" placeholder="nama@chainly.id"></div>
        <div class="field"><label>${L.password}</label>
          <input name="password" type="password" required minlength="8"
            autocomplete="${mode === 'masuk' ? 'current-password' : 'new-password'}"></div>
        <button class="btn btn-gold" type="submit">${mode === 'masuk' ? L.login : L.register}</button>
      </form>
      <div class="demo-hint">${L.demo}</div>`;
    main.querySelectorAll('[data-mode]').forEach((b) =>
      b.addEventListener('click', () => showAuth(b.dataset.mode)));
    document.getElementById('ssoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const form = e.target;
      try {
        const { user } = mode === 'daftar'
          ? await api('/sso/register', { name: form.name.value, email: form.email.value, password: form.password.value })
          : await api('/sso/login', { email: form.email.value, password: form.password.value });
        showConsent(user);
      } catch (err) {
        document.getElementById('authError').innerHTML =
          `<div class="error">${esc(err.message)}</div>`;
      }
    });
  }

  (async function init() {
    try {
      const res = await fetch('/sso/me', { credentials: 'same-origin' });
      const { user } = await res.json();
      if (user) { showConsent(user); return; }
    } catch { /* fall through to login */ }
    showAuth(params.get('mode') === 'daftar' ? 'daftar' : 'masuk');
  })();
})();
