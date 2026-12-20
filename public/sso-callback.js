'use strict';
/* BelajarKu SSO callback: validates state, exchanges code + PKCE verifier
   for tokens at ChainlySSO, then creates the local BelajarKu session. */
(async function () {
  const msg = document.getElementById('callbackMsg');
  const params = new URLSearchParams(location.search);
  const fail = (text) => {
    msg.textContent = text;
    setTimeout(() => { location.href = '/#/masuk?sso=error'; }, 1600);
  };
  if (params.get('error')) {
    location.href = '/#/masuk?sso=cancelled';
    return;
  }
  const code = params.get('code');
  const state = params.get('state');
  const expectedState = sessionStorage.getItem('belajarku-sso-state');
  const verifier = sessionStorage.getItem('belajarku-sso-verifier');
  if (!code || !state || state !== expectedState || !verifier) {
    fail('State SSO tidak cocok — kemungkinan percobaan CSRF. Kembali ke halaman masuk…');
    return;
  }
  sessionStorage.removeItem('belajarku-sso-state');
  sessionStorage.removeItem('belajarku-sso-verifier');
  try {
    const tokenRes = await fetch('/sso/token', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code', code, client_id: 'belajarku',
        redirect_uri: '/sso/callback', code_verifier: verifier,
      }),
    });
    const tokens = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok) throw new Error(tokens.error || 'Penukaran token gagal');
    const sessionRes = await fetch('/api/auth/sso', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: tokens.id_token }),
    });
    const session = await sessionRes.json().catch(() => ({}));
    if (!sessionRes.ok) throw new Error(session.error || 'Sesi BelajarKu gagal dibuat');
    location.href = session.provisioned ? '/#/dashboard?sso=welcome' : '/#/dashboard?sso=ok';
  } catch (err) {
    fail(`${err.message} Kembali ke halaman masuk…`);
  }
})();
