'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../src/app');
const crypto = require('node:crypto');
const totpLib = require('../src/totp');

let server, base, dbPath, db;
const jars = new Map(); // name -> cookie header

before(async () => {
  dbPath = path.join(os.tmpdir(), `belajarku-test-${process.pid}.db`);
  const created = createApp(dbPath);
  db = created.db;
  await new Promise((resolve) => { server = created.app.listen(0, resolve); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
  for (const suffix of ['', '-wal', '-shm']) fs.rmSync(dbPath + suffix, { force: true });
});

async function req(method, url, { body, jar } = {}) {
  const res = await fetch(base + url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(jar && jars.get(jar) ? { Cookie: jars.get(jar) } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const setCookie = res.headers.get('set-cookie');
  if (jar && setCookie) jars.set(jar, setCookie.split(';')[0]);
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}
const login = (jar, email, password) => req('POST', '/api/auth/login', { jar, body: { email, password } });

test('health, security headers, catalog search & filters', async () => {
  const health = await req('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.app, 'BelajarKu');
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.match(health.headers.get('content-security-policy'), /default-src 'self'/);

  const all = await req('GET', '/api/courses');
  assert.equal(all.data.courses.length, 10);
  const search = await req('GET', '/api/courses?search=JavaScript');
  assert.ok(search.data.courses.some((c) => c.title.includes('JavaScript')));
  const byCat = await req('GET', '/api/courses?category=Data');
  assert.ok(byCat.data.courses.length >= 2 && byCat.data.courses.every((c) => c.category === 'Data'));
  const free = await req('GET', '/api/courses?price=free');
  assert.ok(free.data.courses.length >= 2 && free.data.courses.every((c) => c.price === 0));
  const paid = await req('GET', '/api/courses?price=paid&level=Pemula');
  assert.ok(paid.data.courses.every((c) => c.price > 0 && c.level === 'Pemula'));
  const cats = await req('GET', '/api/categories');
  assert.deepEqual(cats.data.categories.map((c) => c.name),
    ['Programming', 'Data', 'Desain', 'Bisnis', 'Bahasa']);
});

test('auth: demo roles login, wrong password rejected, role enforcement', async () => {
  const siswa = await login('siswa', 'demo@belajarku.id', 'belajarku-demo');
  assert.equal(siswa.status, 200);
  assert.equal(siswa.data.user.role, 'siswa');
  assert.match(siswa.headers.get('set-cookie'), /HttpOnly/);

  const mentor = await login('mentor', 'mentor@belajarku.id', 'belajarku-mentor');
  assert.equal(mentor.data.user.role, 'mentor');
  const admin = await login('admin', 'admin@belajarku.id', 'belajarku-admin');
  assert.equal(admin.data.user.role, 'admin');

  const wrong = await login('bad', 'demo@belajarku.id', 'salah-password');
  assert.equal(wrong.status, 401);

  assert.equal((await req('GET', '/api/auth/me')).status, 401);
  assert.equal((await req('GET', '/api/mentor/stats', { jar: 'siswa' })).status, 403);
  assert.equal((await req('GET', '/api/admin/stats', { jar: 'mentor' })).status, 403);
  assert.equal((await req('GET', '/api/admin/stats', { jar: 'admin' })).status, 200);
  assert.equal((await req('POST', '/api/courses/1/enroll', { jar: 'mentor' })).status, 403);

  const dash = await req('GET', '/api/me/dashboard', { jar: 'siswa' });
  assert.equal(dash.data.myCourses.length, 5, 'demo: 3 in progress + 2 completed courses');
  assert.equal(dash.data.pointsBalance, 1000, 'demo seeded with 500 x 2 completed courses');
  assert.ok(dash.data.myCourses.some((c) => c.progress > 0), 'demo progress seeded');
  assert.ok(dash.data.user.streak >= 1 && dash.data.user.xp > 0);
  assert.ok(dash.data.leaderboard.length >= 5);
  assert.ok(dash.data.notifications.length >= 1);
});

test('register validation + duplicate email', async () => {
  const bad = await req('POST', '/api/auth/register',
    { body: { name: 'X', email: 'bukan-email', password: 'pendek' } });
  assert.equal(bad.status, 400);
  const ok = await req('POST', '/api/auth/register', {
    jar: 'baru',
    body: { name: 'Siswa Baru', email: 'baru@contoh.id', password: 'belajarku-baru' },
  });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.user.role, 'siswa');
  const dup = await req('POST', '/api/auth/register',
    { body: { name: 'Siswa Baru', email: 'baru@contoh.id', password: 'belajarku-baru' } });
  assert.equal(dup.status, 409);
});

test('enrol free instantly, paid requires checkout simulation', async () => {
  const { data: { courses } } = await req('GET', '/api/courses?sort=newest');
  const freeCourse = courses.find((c) => c.isFree);
  const paidCourse = courses.find((c) => !c.isFree);

  const enrolFree = await req('POST', `/api/courses/${freeCourse.id}/enroll`, { jar: 'baru' });
  assert.equal(enrolFree.status, 201);
  const dup = await req('POST', `/api/courses/${freeCourse.id}/enroll`, { jar: 'baru' });
  assert.equal(dup.status, 409);

  const enrolPaid = await req('POST', `/api/courses/${paidCourse.id}/enroll`, { jar: 'baru' });
  assert.equal(enrolPaid.status, 402, 'paid course must go through checkout');

  const badMethod = await req('POST', `/api/courses/${paidCourse.id}/checkout`,
    { jar: 'baru', body: { method: 'Tunai' } });
  assert.equal(badMethod.status, 400);

  const checkout = await req('POST', `/api/courses/${paidCourse.id}/checkout`,
    { jar: 'baru', body: { method: 'QRIS' } });
  assert.equal(checkout.status, 201);
  assert.equal(checkout.data.payment.amount, paidCourse.price);
  assert.equal(checkout.data.payment.simulated, true);
  assert.match(checkout.data.payment.code, /^PAY-2026-\d{6}$/);

  const my = await req('GET', '/api/me/courses', { jar: 'baru' });
  assert.equal(my.data.courses.length, 2);
});

test('progress: completing a lesson updates progress and XP', async () => {
  const { data: { course } } = await req('GET', '/api/courses/1', { jar: 'siswa' });
  assert.ok(course.modules.length >= 2);
  assert.ok(course.modules[0].quiz, 'module has a quiz');
  const lesson = course.modules.flatMap((m) => m.lessons).find((l) => !l.completed);
  const before = course.progress;
  const res = await req('POST', `/api/lessons/${lesson.id}/complete`, { jar: 'siswa' });
  assert.equal(res.status, 200);
  assert.ok(res.data.progress > before, `progress ${before} -> ${res.data.progress}`);
  assert.equal(res.data.xpEarned, 10);
  const again = await req('POST', `/api/lessons/${lesson.id}/complete`, { jar: 'siswa' });
  assert.equal(again.data.xpEarned, 0, 'no double XP for same lesson');

  const notEnrolled = await req('POST', `/api/lessons/${lesson.id}/complete`, { jar: 'baru' });
  // 'baru' may be enrolled in course 1 via free enrol; if so use a different course lesson
  if (notEnrolled.status === 200) {
    const { data: { course: other } } = await req('GET', '/api/courses/4', { jar: 'admin' });
    const otherLesson = other.modules[0].lessons[0].id;
    const denied = await req('POST', `/api/lessons/${otherLesson}/complete`, { jar: 'baru' });
    assert.equal(denied.status, 403);
  } else assert.equal(notEnrolled.status, 403);
});

test('quiz scoring: wrong answers fail, correct answers pass with score, retake allowed', async () => {
  // Course 1 module 2 quiz answers from seed: [1, 2, 1]
  const { data: { course } } = await req('GET', '/api/courses/1', { jar: 'siswa' });
  const quizId = course.modules[1].quiz.id;

  const quiz = await req('GET', `/api/quizzes/${quizId}`, { jar: 'siswa' });
  assert.equal(quiz.data.quiz.questions.length, 3);
  assert.ok(quiz.data.quiz.questions.every((q) => q.answer_index === undefined),
    'answers must not leak to the client');

  const incomplete = await req('POST', `/api/quizzes/${quizId}/submit`,
    { jar: 'siswa', body: { answers: [1] } });
  assert.equal(incomplete.status, 400);

  const failRes = await req('POST', `/api/quizzes/${quizId}/submit`,
    { jar: 'siswa', body: { answers: [0, 0, 0] } });
  assert.equal(failRes.data.score, 0);
  assert.equal(failRes.data.passed, false);

  const passRes = await req('POST', `/api/quizzes/${quizId}/submit`,
    { jar: 'siswa', body: { answers: [1, 2, 1] } });
  assert.equal(passRes.data.score, 100);
  assert.equal(passRes.data.passed, true);
  assert.equal(passRes.data.correct, 3);
  assert.deepEqual(passRes.data.correctAnswers, [1, 2, 1]);

  // Partial score: 2 of 3 correct = 67, below pass mark 70
  const partial = await req('POST', `/api/quizzes/${quizId}/submit`,
    { jar: 'siswa', body: { answers: [1, 2, 0] } });
  assert.equal(partial.data.score, 67);
  assert.equal(partial.data.passed, false);
});

test('certificate auto-issued at 100% + quizzes passed, public verify by code', async () => {
  // Fresh student finishes free course 6 (Desain Grafis & Branding untuk UMKM)
  await req('POST', '/api/auth/register', {
    jar: 'finisher',
    body: { name: 'Sinta Maharani', email: 'sinta@contoh.id', password: 'belajarku-sinta' },
  });
  const enrol = await req('POST', '/api/courses/6/enroll', { jar: 'finisher' });
  assert.equal(enrol.status, 201);

  const { data: { course } } = await req('GET', '/api/courses/6', { jar: 'finisher' });
  const lessons = course.modules.flatMap((m) => m.lessons);
  let last;
  for (const lesson of lessons) {
    last = await req('POST', `/api/lessons/${lesson.id}/complete`, { jar: 'finisher' });
    assert.equal(last.status, 200);
  }
  assert.equal(last.data.progress, 100);
  assert.equal(last.data.certificate, null, 'no certificate before quizzes are passed');

  // Course 6 quiz answers from seed: module 1 [1,1,1], module 2 [0,1,1]
  const q1 = await req('POST', `/api/quizzes/${course.modules[0].quiz.id}/submit`,
    { jar: 'finisher', body: { answers: [1, 1, 1] } });
  assert.equal(q1.data.score, 100);
  assert.equal(q1.data.passed, true);
  assert.equal(q1.data.certificate, null, 'still one quiz left');

  const q2 = await req('POST', `/api/quizzes/${course.modules[1].quiz.id}/submit`,
    { jar: 'finisher', body: { answers: [0, 1, 0] } }); // 2/3 = 67 -> fail, no cert
  assert.equal(q2.data.score, 67);
  assert.equal(q2.data.passed, false);
  assert.equal(q2.data.certificate, null);

  const q2retry = await req('POST', `/api/quizzes/${course.modules[1].quiz.id}/submit`,
    { jar: 'finisher', body: { answers: [0, 1, 1] } });
  assert.equal(q2retry.data.score, 100);
  assert.equal(q2retry.data.passed, true);
  const cert = q2retry.data.certificate;
  assert.ok(cert, 'certificate issued immediately on final quiz pass');
  assert.equal(cert.newlyIssued, true);
  assert.match(cert.code, /^BK-2026-[A-Z0-9]{6}$/);
  assert.equal(cert.score, 100);
  assert.equal(cert.pointsEarned, 500, 'completing a course awards 500 points');
  assert.equal(cert.pointsBalance, 500);
  assert.equal(cert.studentName, 'Sinta Maharani');
  assert.match(cert.courseTitle, /Branding/);
  assert.ok(cert.issuedAt, 'certificate carries an issue date');

  // Public verification (no login) + invalid code
  const verify = await req('GET', `/api/certificates/verify/${cert.code}`);
  assert.equal(verify.status, 200);
  assert.equal(verify.data.valid, true);
  assert.equal(verify.data.certificate.student_name, 'Sinta Maharani');
  assert.equal(verify.data.certificate.score, 100);
  assert.equal((await req('GET', '/api/certificates/verify/BK-2026-XXXXXX')).status, 404);
  const demoCert = await req('GET', '/api/certificates/verify/BK-2026-DEMO01');
  assert.equal(demoCert.status, 200);
  assert.equal(demoCert.data.certificate.score, 92);

  const mine = await req('GET', '/api/certificates', { jar: 'finisher' });
  assert.equal(mine.data.certificates.length, 1);
  assert.equal(mine.data.certificates[0].code, cert.code);
});

test('wishlist, review, assignment, notifications, participants', async () => {
  const wish = await req('POST', '/api/courses/2/wishlist', { jar: 'finisher' });
  assert.equal(wish.data.wishlisted, true);
  const unwish = await req('POST', '/api/courses/2/wishlist', { jar: 'finisher' });
  assert.equal(unwish.data.wishlisted, false);

  const review = await req('POST', '/api/courses/6/reviews',
    { jar: 'finisher', body: { rating: 5, comment: 'Materinya praktis untuk UMKM!' } });
  assert.equal(review.status, 201);
  assert.ok(review.data.courseRating >= 4);
  const notEnrolledReview = await req('POST', '/api/courses/4/reviews',
    { jar: 'finisher', body: { rating: 5, comment: 'x' } });
  assert.equal(notEnrolledReview.status, 403);

  const { data: { course } } = await req('GET', '/api/courses/6', { jar: 'finisher' });
  const submit = await req('POST',
    `/api/courses/6/assignments/${course.assignments[0].id}/submit`,
    { jar: 'finisher', body: { content: 'https://contoh.id/proyek-brand-saya' } });
  assert.equal(submit.status, 201);
  assert.equal(submit.data.xpEarned, 30);

  const participants = await req('GET', '/api/courses/6/participants', { jar: 'finisher' });
  assert.equal(participants.status, 200);
  assert.equal(participants.data.participants[0].role, 'mentor');
  assert.ok(participants.data.participants.some((p) => p.name === 'Sinta Maharani'));

  const notifs = await req('GET', '/api/notifications', { jar: 'finisher' });
  assert.ok(notifs.data.notifications.some((n) => n.title.includes('Sertifikat')));
  await req('POST', '/api/notifications/read-all', { jar: 'finisher' });
  const after = await req('GET', '/api/notifications', { jar: 'finisher' });
  assert.equal(after.data.unread, 0);
});

test('mentor creates course + module/lesson/quiz, admin moderates to published', async () => {
  const cats = await req('GET', '/api/categories');
  const programming = cats.data.categories.find((c) => c.name === 'Programming');
  const created = await req('POST', '/api/mentor/courses', {
    jar: 'mentor',
    body: {
      title: 'TypeScript untuk Developer JavaScript',
      subtitle: 'Naik kelas dengan type safety.',
      description: 'Kursus TypeScript praktis.',
      categoryId: programming.id, level: 'Menengah', price: 199000,
    },
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.course.status, 'pending');
  const courseId = created.data.course.id;

  // Pending course is not in the public catalog yet
  const catalog = await req('GET', '/api/courses?search=TypeScript');
  assert.equal(catalog.data.courses.length, 0);
  // Students cannot create courses
  assert.equal((await req('POST', '/api/mentor/courses', {
    jar: 'siswa', body: { title: 'Kursus Ilegal Siswa', categoryId: programming.id, price: 0 },
  })).status, 403);

  const mod = await req('POST', `/api/mentor/courses/${courseId}/modules`,
    { jar: 'mentor', body: { title: 'Dasar TypeScript' } });
  assert.equal(mod.status, 201);
  const lesson = await req('POST',
    `/api/mentor/courses/${courseId}/modules/${mod.data.module.id}/lessons`,
    { jar: 'mentor', body: { title: 'Tipe dasar & interface', type: 'video', durationMin: 14, content: 'Materi…' } });
  assert.equal(lesson.status, 201);
  const quiz = await req('POST',
    `/api/mentor/courses/${courseId}/modules/${mod.data.module.id}/quiz`,
    { jar: 'mentor', body: { title: 'Kuis: Dasar TypeScript', questions: [
      { question: 'Ekstensi file TypeScript adalah…?', options: ['.js', '.ts', '.py'], answerIndex: 1 },
    ] } });
  assert.equal(quiz.status, 201);

  const stats = await req('GET', '/api/mentor/stats', { jar: 'mentor' });
  assert.ok(stats.data.stats.revenue > 0, 'simulated mentor revenue from seed payments');
  assert.equal(stats.data.stats.mentorShare, Math.round(stats.data.stats.revenue * 0.7));
  const students = await req('GET', '/api/mentor/students', { jar: 'mentor' });
  assert.ok(students.data.students.length > 0);

  // Admin publishes -> appears in catalog; admin also moderates a review + category
  const publish = await req('PATCH', `/api/admin/courses/${courseId}/status`,
    { jar: 'admin', body: { status: 'published' } });
  assert.equal(publish.data.course.status, 'published');
  const catalog2 = await req('GET', '/api/courses?search=TypeScript');
  assert.equal(catalog2.data.courses.length, 1);

  const reviews = await req('GET', '/api/admin/reviews', { jar: 'admin' });
  const first = reviews.data.reviews[0];
  const hide = await req('PATCH', `/api/admin/reviews/${first.id}`,
    { jar: 'admin', body: { status: 'hidden' } });
  assert.equal(hide.status, 200);
  await req('PATCH', `/api/admin/reviews/${first.id}`, { jar: 'admin', body: { status: 'visible' } });

  const newCat = await req('POST', '/api/admin/categories',
    { jar: 'admin', body: { name: 'Kesehatan' } });
  assert.equal(newCat.status, 201);
  const delUsed = await req('DELETE', `/api/admin/categories/${programming.id}`, { jar: 'admin' });
  assert.equal(delUsed.status, 409, 'category in use cannot be deleted');
  const delNew = await req('DELETE', `/api/admin/categories/${newCat.data.category.id}`, { jar: 'admin' });
  assert.equal(delNew.status, 200);
});


test('points: demo balance/ledger seeded from completed courses', async () => {
  const pts = await req('GET', '/api/me/points', { jar: 'siswa' });
  assert.equal(pts.status, 200);
  assert.equal(pts.data.balance, 1000);
  assert.equal(pts.data.pointsPerCourse, 500);
  assert.deepEqual(pts.data.vouchers, [
    { denomination: 10000, points: 500 },
    { denomination: 25000, points: 1200 },
    { denomination: 50000, points: 2300 },
  ]);
  assert.equal(pts.data.ledger.filter((l) => l.type === 'earn').length, 2);
  assert.ok(pts.data.ledger.every((l) => l.amount === 500));
  assert.equal(pts.data.simulated, true);
});

test('redeem GoPay voucher with PIN + TOTP; wrong PIN/2FA/insufficient rejected', async () => {
  // finisher earned 500 points from completing course 6 (certificate test)
  const before = await req('GET', '/api/me/points', { jar: 'finisher' });
  assert.equal(before.data.balance, 500);
  assert.equal(before.data.security.pinSet, false);

  // Redeem before security setup is rejected
  const noSec = await req('POST', '/api/points/redeem', { jar: 'finisher', body: {
    wallet: 'GoPay', denomination: 10000, phone: '081234567890', pin: '246810', totpCode: '123456',
  } });
  assert.equal(noSec.status, 403);

  // Set PIN (6 digits) + enable real TOTP 2FA
  assert.equal((await req('POST', '/api/me/security/pin',
    { jar: 'finisher', body: { pin: '12345' } })).status, 400);
  assert.equal((await req('POST', '/api/me/security/pin',
    { jar: 'finisher', body: { pin: '246810' } })).status, 200);
  const setup = await req('POST', '/api/me/security/2fa/setup', { jar: 'finisher' });
  assert.match(setup.data.secret, /^[A-Z2-7]+$/);
  assert.match(setup.data.otpauthUri, /^otpauth:\/\/totp\/BelajarKu%3A/);
  const goodCode = totpLib.totp(setup.data.secret);
  const badCode = goodCode === '000000' ? '111111' : '000000';
  assert.equal((await req('POST', '/api/me/security/2fa/enable',
    { jar: 'finisher', body: { code: badCode } })).status, 401);
  assert.equal((await req('POST', '/api/me/security/2fa/enable',
    { jar: 'finisher', body: { code: totpLib.totp(setup.data.secret) } })).status, 200);

  const redeem = (over) => req('POST', '/api/points/redeem', { jar: 'finisher', body: {
    wallet: 'GoPay', denomination: 10000, phone: '081234567890',
    pin: '246810', totpCode: totpLib.totp(setup.data.secret), ...over,
  } });
  assert.equal((await redeem({ phone: '12345' })).status, 400, 'invalid Indonesian phone rejected');
  const wrongPin = await redeem({ pin: '111111' });
  assert.equal(wrongPin.status, 401);
  assert.match(wrongPin.data.error, /PIN salah/);
  const wrongTotp = await redeem({ totpCode: badCode });
  assert.equal(wrongTotp.status, 401);
  assert.match(wrongTotp.data.error, /2FA/);
  // Balance untouched by rejections
  assert.equal((await req('GET', '/api/me/points', { jar: 'finisher' })).data.balance, 500);

  const ok = await redeem({});
  assert.equal(ok.status, 201);
  assert.match(ok.data.redemption.voucherCode, /^BK-GOPAY-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal(ok.data.redemption.wallet, 'GoPay');
  assert.equal(ok.data.redemption.denomination, 10000);
  assert.equal(ok.data.redemption.pointsCost, 500);
  assert.equal(ok.data.balance, 0, 'points deducted');
  assert.equal(ok.data.simulated, true);

  const after = await req('GET', '/api/me/points', { jar: 'finisher' });
  assert.equal(after.data.balance, 0);
  assert.equal(after.data.redemptions.length, 1);
  assert.equal(after.data.redemptions[0].voucherCode, ok.data.redemption.voucherCode);
  assert.ok(after.data.ledger.some((l) => l.type === 'redeem' && l.amount === -500));

  const insufficient = await redeem({ wallet: 'DANA' });
  assert.equal(insufficient.status, 400);
  assert.match(insufficient.data.error, /Poin tidak cukup/);

  const sec = await req('GET', '/api/me/security', { jar: 'finisher' });
  assert.equal(sec.data.pinSet, true);
  assert.equal(sec.data.totpEnabled, true);
  assert.ok(sec.data.events.some((e) => e.event === 'redeem_success'));
  assert.ok(sec.data.events.some((e) => e.event === 'redeem_rejected'));
});

test('PIN lockout after 5 wrong attempts', async () => {
  await req('POST', '/api/auth/register', { jar: 'lockuser', body: {
    name: 'Pengguna Kunci', email: 'kunci@contoh.id', password: 'belajarku-kunci',
  } });
  await req('POST', '/api/me/security/pin', { jar: 'lockuser', body: { pin: '135790' } });
  let last;
  for (let i = 0; i < 5; i++) {
    last = await req('POST', '/api/me/security/pin',
      { jar: 'lockuser', body: { pin: '999999', currentPin: '000000' } });
  }
  assert.equal(last.status, 423, 'locked after 5 wrong PINs');
  const correctWhileLocked = await req('POST', '/api/me/security/pin',
    { jar: 'lockuser', body: { pin: '999999', currentPin: '135790' } });
  assert.equal(correctWhileLocked.status, 423, 'even correct PIN rejected while locked');
});

function pkce() {
  const verifier = crypto.randomBytes(36).toString('base64url');
  const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge, state: crypto.randomBytes(16).toString('base64url') };
}
async function ssoConsent(jar, decision = 'allow') {
  const { verifier, challenge, state } = pkce();
  const consent = await req('POST', '/sso/consent', { jar, body: {
    decision, client_id: 'belajarku', redirect_uri: '/sso/callback', response_type: 'code',
    scope: 'openid profile email points', state,
    code_challenge: challenge, code_challenge_method: 'S256',
  } });
  return { consent, verifier, state };
}

test('ChainlySSO SSO: authorize page, wrong password, consent cancel, PKCE/state', async () => {
  const { verifier, challenge, state } = pkce();
  const page = await fetch(`${base}/sso/authorize?client_id=belajarku&redirect_uri=/sso/callback` +
    `&response_type=code&scope=openid%20profile%20email%20points&state=${state}` +
    `&code_challenge=${challenge}&code_challenge_method=S256`);
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /Chainly/);
  assert.match(html, /Satu akun untuk semua aplikasi Chainly/);
  // Missing state / PKCE is rejected at the authorize endpoint
  const noState = await fetch(`${base}/sso/authorize?client_id=belajarku&redirect_uri=/sso/callback&code_challenge=${challenge}`);
  assert.equal(noState.status, 400);
  const callbackJs = await (await fetch(base + '/sso-callback.js')).text();
  assert.match(callbackJs, /expectedState/, 'callback validates state (anti-CSRF)');

  const wrong = await req('POST', '/sso/login',
    { jar: 'chainly', body: { email: 'chainly@chainly.id', password: 'salah-password' } });
  assert.equal(wrong.status, 401);
  const loginOk = await req('POST', '/sso/login',
    { jar: 'chainly', body: { email: 'chainly@chainly.id', password: 'chainly-demo' } });
  assert.equal(loginOk.status, 200);
  assert.equal(loginOk.data.user.email, 'chainly@chainly.id');

  const missingState = await req('POST', '/sso/consent', { jar: 'chainly', body: {
    decision: 'allow', client_id: 'belajarku', redirect_uri: '/sso/callback',
    code_challenge: challenge, code_challenge_method: 'S256',
  } });
  assert.equal(missingState.status, 400, 'consent without state rejected');

  const { consent: cancel, state: cancelState } = await ssoConsent('chainly', 'cancel');
  assert.equal(cancel.status, 200);
  assert.match(cancel.data.redirectUrl, /error=access_denied/);
  assert.ok(cancel.data.redirectUrl.includes(`state=${cancelState}`));
});

test('ChainlySSO SSO end-to-end: code -> JWT -> auto-provision -> returning -> revoke', async () => {
  const { consent, verifier, state } = await ssoConsent('chainly', 'allow');
  assert.equal(consent.status, 200);
  const url = new URL(consent.data.redirectUrl, base);
  const code = url.searchParams.get('code');
  assert.ok(code);
  assert.equal(url.searchParams.get('state'), state);

  const badVerifier = await req('POST', '/sso/token', { body: {
    grant_type: 'authorization_code', code, client_id: 'belajarku',
    redirect_uri: '/sso/callback', code_verifier: 'verifier-yang-salah-sama-sekali-1234567890',
  } });
  assert.equal(badVerifier.status, 400);
  assert.match(badVerifier.data.error, /PKCE/);

  const tokens = await req('POST', '/sso/token', { body: {
    grant_type: 'authorization_code', code, client_id: 'belajarku',
    redirect_uri: '/sso/callback', code_verifier: verifier,
  } });
  assert.equal(tokens.status, 200);
  assert.equal(tokens.data.token_type, 'Bearer');
  const claims = JSON.parse(Buffer.from(tokens.data.id_token.split('.')[1], 'base64url').toString());
  assert.equal(claims.iss, 'https://chainlyid.demo');
  assert.equal(claims.aud, 'belajarku');
  assert.equal(claims.email, 'chainly@chainly.id');
  assert.ok(claims.exp > claims.iat);

  const reuse = await req('POST', '/sso/token', { body: {
    grant_type: 'authorization_code', code, client_id: 'belajarku',
    redirect_uri: '/sso/callback', code_verifier: verifier,
  } });
  assert.equal(reuse.status, 400, 'authorization code is single-use');

  const userinfo = await fetch(base + '/sso/userinfo', {
    headers: { Authorization: `Bearer ${tokens.data.access_token}` },
  });
  assert.equal((await userinfo.json()).email, 'chainly@chainly.id');

  // First SSO login auto-provisions + links a BelajarKu account
  const first = await req('POST', '/api/auth/sso',
    { jar: 'ssouser', body: { idToken: tokens.data.id_token } });
  assert.equal(first.status, 200);
  assert.equal(first.data.provisioned, true);
  assert.equal(first.data.user.role, 'siswa');
  assert.equal(first.data.user.email, 'chainly@chainly.id');
  const linked = await req('GET', '/api/me/sso', { jar: 'ssouser' });
  assert.equal(linked.data.linked.email, 'chainly@chainly.id');
  assert.deepEqual(linked.data.connectedApps.map((a) => a.name),
    ['BelajarKu', 'Chainly SuperApp', 'ChainlyVerify']);
  assert.ok(linked.data.connectedApps.every((a) => a.connected));

  // Returning SSO login goes straight into the same account
  const again = await ssoConsent('chainly', 'allow');
  const code2 = new URL(again.consent.data.redirectUrl, base).searchParams.get('code');
  const tokens2 = await req('POST', '/sso/token', { body: {
    grant_type: 'authorization_code', code: code2, client_id: 'belajarku',
    redirect_uri: '/sso/callback', code_verifier: again.verifier,
  } });
  const second = await req('POST', '/api/auth/sso',
    { jar: 'ssouser2', body: { idToken: tokens2.data.id_token } });
  assert.equal(second.data.provisioned, false);
  assert.equal(second.data.user.id, first.data.user.id);

  // Revoke connection
  assert.equal((await req('POST', '/api/me/sso/revoke', { jar: 'ssouser' })).status, 200);
  const afterRevoke = await req('GET', '/api/me/sso', { jar: 'ssouser' });
  assert.equal(afterRevoke.data.linked, null);
});

test('ChainlySSO register new identity then SSO provision', async () => {
  const reg = await req('POST', '/sso/register', { jar: 'chainly2', body: {
    name: 'Laras Ayu', email: 'laras@chainly.id', password: 'chainly-laras',
  } });
  assert.equal(reg.status, 201);
  const { consent, verifier } = await ssoConsent('chainly2', 'allow');
  const code = new URL(consent.data.redirectUrl, base).searchParams.get('code');
  const tokens = await req('POST', '/sso/token', { body: {
    grant_type: 'authorization_code', code, client_id: 'belajarku',
    redirect_uri: '/sso/callback', code_verifier: verifier,
  } });
  const session = await req('POST', '/api/auth/sso',
    { jar: 'ssouser3', body: { idToken: tokens.data.id_token } });
  assert.equal(session.data.provisioned, true);
  assert.equal(session.data.user.name, 'Laras Ayu');
  const tampered = await req('POST', '/api/auth/sso',
    { body: { idToken: tokens.data.id_token.slice(0, -4) + 'AAAA' } });
  assert.equal(tampered.status, 401, 'tampered JWT rejected');
});

test('frontend shell is served (Moodle-style layout markers)', async () => {
  const res = await fetch(base + '/');
  const html = await res.text();
  assert.equal(res.status, 200);
  assert.match(html, /BelajarKu/);
  assert.match(html, /drawer/);
  assert.match(html, /My courses/);
  const js = await (await fetch(base + '/app.js')).text();
  assert.match(js, /courseOverview|Course overview/);
  assert.match(js, /Skor|yourScore/);
  assert.match(js, /pointsWallet|Poin & Voucher/);
  assert.match(js, /loginChainly|ChainlySSO/);
});
