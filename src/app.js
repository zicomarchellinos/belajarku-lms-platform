'use strict';
const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { openDb } = require('./db');
const { seed } = require('./seed');
const auth = require('./auth');
const totpLib = require('./totp');

const LEVELS = ['Pemula', 'Menengah', 'Lanjutan', 'Semua Level'];
const PAY_METHODS = ['QRIS', 'Transfer Bank', 'E-Wallet', 'Kartu Kredit'];

function createApp(dbPath) {
  const db = openDb(dbPath);
  seed(db);
  const app = express();
  app.disable('x-powered-by');

  /* ---------- security headers + rate limiting ---------- */
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy',
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'");
    next();
  });
  const buckets = new Map();
  function rateLimit(limit, windowMs) {
    return (req, res, next) => {
      const key = `${req.ip}:${req.path}`;
      const now = Date.now();
      const hits = (buckets.get(key) || []).filter((t) => now - t < windowMs);
      if (hits.length >= limit) return res.status(429).json({ error: 'Terlalu banyak permintaan, coba lagi nanti.' });
      hits.push(now); buckets.set(key, hits);
      next();
    };
  }
  app.use('/api/', rateLimit(900, 60 * 1000));
  app.use(express.json({ limit: '100kb' }));

  /* ---------- helpers ---------- */
  const fail = (res, status, error) => res.status(status).json({ error });
  const isEmail = (s) => typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 120;
  const cleanStr = (s, max) => (typeof s === 'string' ? s.trim().slice(0, max) : '');
  const publicUser = (u) => u && ({
    id: u.id, name: u.name, email: u.email, role: u.role,
    headline: u.headline, xp: u.xp, streak: u.streak,
  });
  const notify = (userId, title, body) =>
    db.prepare('INSERT INTO notifications (user_id,title,body) VALUES (?,?,?)').run(userId, title, body);
  const addXp = (userId, amount) =>
    db.prepare('UPDATE users SET xp = xp + ? WHERE id = ?').run(amount, userId);

  /* ---------- points (500 per completed course) ---------- */
  const POINTS_PER_COURSE = 500;
  const VOUCHERS = { 10000: 500, 25000: 1200, 50000: 2300 }; // denomination IDR -> points
  const WALLETS = ['GoPay', 'DANA', 'OVO'];
  const pointsBalance = (userId) =>
    db.prepare('SELECT COALESCE(SUM(amount),0) AS bal FROM points_ledger WHERE user_id=?')
      .get(userId).bal;
  function addPoints(userId, type, amount, description, ref = null) {
    const balanceAfter = pointsBalance(userId) + amount;
    db.prepare(`INSERT INTO points_ledger (user_id,type,amount,balance_after,description,ref)
      VALUES (?,?,?,?,?,?)`).run(userId, type, amount, balanceAfter, description, ref);
    return balanceAfter;
  }
  const securityEvent = (userId, event, detail = '') =>
    db.prepare('INSERT INTO security_events (user_id,event,detail) VALUES (?,?,?)')
      .run(userId, event, detail);
  const getSecurity = (userId) => {
    db.prepare('INSERT OR IGNORE INTO user_security (user_id) VALUES (?)').run(userId);
    return db.prepare('SELECT * FROM user_security WHERE user_id=?').get(userId);
  };

  function touchStreak(userId) {
    const u = db.prepare('SELECT streak,last_active FROM users WHERE id=?').get(userId);
    if (!u) return;
    const today = new Date(); const iso = (d) => d.toISOString().slice(0, 10);
    const yesterday = new Date(today.getTime() - 86400000);
    let streak = u.streak;
    if (u.last_active === iso(today)) streak = Math.max(streak, 1);
    else if (u.last_active === iso(yesterday)) streak += 1;
    else streak = 1;
    db.prepare('UPDATE users SET streak=?, last_active=? WHERE id=?').run(streak, iso(today), userId);
  }

  function attachUser(req, res, next) {
    const session = auth.readSession(req);
    req.user = session
      ? db.prepare('SELECT * FROM users WHERE id=?').get(session.uid) || null
      : null;
    next();
  }
  app.use('/api/', attachUser);
  const requireAuth = (req, res, next) =>
    req.user ? next() : fail(res, 401, 'Silakan masuk terlebih dahulu.');
  const requireRole = (...roles) => (req, res, next) => {
    if (!req.user) return fail(res, 401, 'Silakan masuk terlebih dahulu.');
    if (!roles.includes(req.user.role)) return fail(res, 403, 'Akses ditolak untuk peran kamu.');
    next();
  };

  const COURSE_SELECT = `
    SELECT c.*, cat.name AS category, u.name AS mentor_name, u.headline AS mentor_headline,
      COALESCE((SELECT ROUND(AVG(rating),1) FROM reviews WHERE course_id=c.id AND status='visible'),0) AS rating,
      (SELECT COUNT(*) FROM reviews WHERE course_id=c.id AND status='visible') AS review_count,
      c.students_baseline + (SELECT COUNT(*) FROM enrollments WHERE course_id=c.id) AS students,
      (SELECT COUNT(*) FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=c.id) AS lesson_count,
      COALESCE((SELECT SUM(l.duration_min) FROM lessons l JOIN modules m ON m.id=l.module_id WHERE m.course_id=c.id),0) AS duration_min
    FROM courses c JOIN categories cat ON cat.id=c.category_id JOIN users u ON u.id=c.mentor_id`;
  const shapeCourse = (c) => ({
    id: c.id, title: c.title, subtitle: c.subtitle, description: c.description,
    category: c.category, categoryId: c.category_id, level: c.level,
    price: c.price, originalPrice: c.original_price, isFree: c.price === 0,
    color: c.color, color2: c.color2, glyph: c.glyph, status: c.status,
    mentorId: c.mentor_id, mentorName: c.mentor_name, mentorHeadline: c.mentor_headline,
    rating: c.rating, reviewCount: c.review_count, students: c.students,
    lessonCount: c.lesson_count, durationMin: c.duration_min,
    ...(c.progress !== undefined && c.progress !== null ? { progress: c.progress } : {}),
  });
  const shapeCert = (cert, courseId, userId) => {
    if (!cert) return null;
    const course = getCourse(courseId);
    const student = db.prepare('SELECT name FROM users WHERE id=?').get(userId);
    return { code: cert.code, score: cert.score, issuedAt: cert.issued_at,
      courseTitle: course ? course.title : '', mentorName: course ? course.mentor_name : '',
      studentName: student ? student.name : '' };
  };
  const getCourse = (id) => db.prepare(`${COURSE_SELECT} WHERE c.id=?`).get(id);
  const isEnrolled = (userId, courseId) =>
    !!db.prepare('SELECT 1 FROM enrollments WHERE user_id=? AND course_id=?').get(userId, courseId);

  function recalcProgress(userId, courseId) {
    const total = db.prepare(`SELECT COUNT(*) n FROM lessons l JOIN modules m ON m.id=l.module_id
      WHERE m.course_id=?`).get(courseId).n;
    const done = db.prepare(`SELECT COUNT(*) n FROM lesson_progress lp
      JOIN lessons l ON l.id=lp.lesson_id JOIN modules m ON m.id=l.module_id
      WHERE lp.user_id=? AND m.course_id=?`).get(userId, courseId).n;
    const progress = total ? Math.round((done / total) * 100) : 0;
    db.prepare('UPDATE enrollments SET progress=? WHERE user_id=? AND course_id=?')
      .run(progress, userId, courseId);
    return { progress, done, total };
  }

  function maybeIssueCertificate(userId, courseId) {
    const existing = db.prepare('SELECT * FROM certificates WHERE user_id=? AND course_id=?')
      .get(userId, courseId);
    if (existing) return { certificate: existing, newlyIssued: false, pointsEarned: 0, pointsBalance: pointsBalance(userId) };
    if (!isEnrolled(userId, courseId)) return { certificate: null, newlyIssued: false, pointsEarned: 0, pointsBalance: pointsBalance(userId) };
    const { progress, total } = recalcProgress(userId, courseId);
    if (!total || progress < 100) return { certificate: null, newlyIssued: false, pointsEarned: 0, pointsBalance: pointsBalance(userId) };
    const quizzes = db.prepare(`SELECT q.id FROM quizzes q JOIN modules m ON m.id=q.module_id
      WHERE m.course_id=?`).all(courseId);
    const allPassed = quizzes.every((q) => db.prepare(
      'SELECT 1 FROM quiz_attempts WHERE user_id=? AND quiz_id=? AND passed=1').get(userId, q.id));
    if (!allPassed) return { certificate: null, newlyIssued: false, pointsEarned: 0, pointsBalance: pointsBalance(userId) };
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code;
    do {
      code = 'BK-2026-' + Array.from(crypto.randomBytes(6), (b) => chars[b % chars.length]).join('');
    } while (db.prepare('SELECT 1 FROM certificates WHERE code=?').get(code));
    // Certificate score = average of the best score of each module quiz.
    const bestScores = quizzes.map((q) => db.prepare(
      'SELECT MAX(score) AS best FROM quiz_attempts WHERE user_id=? AND quiz_id=?')
      .get(userId, q.id).best || 0);
    const certScore = bestScores.length
      ? Math.round(bestScores.reduce((a, b) => a + b, 0) / bestScores.length) : 100;
    const info = db.prepare('INSERT INTO certificates (user_id,course_id,code,score) VALUES (?,?,?,?)')
      .run(userId, courseId, code, certScore);
    db.prepare("UPDATE enrollments SET completed_at=datetime('now') WHERE user_id=? AND course_id=?")
      .run(userId, courseId);
    addXp(userId, 200);
    const course = getCourse(courseId);
    let pointsEarned = 0;
    try {
      addPoints(userId, 'earn', POINTS_PER_COURSE,
        `Selesai kursus: ${course.title}`, `course-complete:${courseId}`);
      pointsEarned = POINTS_PER_COURSE;
    } catch { /* already awarded for this course — idempotent */ }
    notify(userId, 'Sertifikat terbit!',
      `Selamat! Sertifikat "${course.title}" (${code}) sudah terbit. Kamu mendapat ${pointsEarned} poin.`);
    return {
      certificate: db.prepare('SELECT * FROM certificates WHERE id=?').get(info.lastInsertRowid),
      newlyIssued: true,
      pointsEarned,
      pointsBalance: pointsBalance(userId),
    };
  }

  /* ---------- health & catalog ---------- */
  app.get('/api/health', (req, res) => res.json({ ok: true, app: 'BelajarKu', time: new Date().toISOString() }));

  app.get('/api/categories', (req, res) => {
    const rows = db.prepare(`SELECT cat.*,
      (SELECT COUNT(*) FROM courses WHERE category_id=cat.id AND status='published') AS course_count
      FROM categories cat ORDER BY cat.id`).all();
    res.json({ categories: rows.map((c) => ({
      id: c.id, name: c.name, slug: c.slug, icon: c.icon, color: c.color, courseCount: c.course_count })) });
  });

  app.get('/api/courses', (req, res) => {
    const search = cleanStr(req.query.search, 80);
    const category = cleanStr(req.query.category, 40);
    const level = cleanStr(req.query.level, 30);
    const price = cleanStr(req.query.price, 10);
    const sort = cleanStr(req.query.sort, 20);
    const where = ["c.status='published'"], params = [];
    if (search) { where.push('(c.title LIKE ? OR c.subtitle LIKE ? OR u.name LIKE ?)'); const q = `%${search}%`; params.push(q, q, q); }
    if (category && category !== 'Semua') { where.push('cat.name=?'); params.push(category); }
    if (level && LEVELS.includes(level)) { where.push('c.level=?'); params.push(level); }
    if (price === 'free') where.push('c.price=0');
    if (price === 'paid') where.push('c.price>0');
    const order = { popular: 'students DESC', rating: 'rating DESC', cheapest: 'c.price ASC', newest: 'c.id DESC' }[sort] || 'students DESC';
    const rows = db.prepare(`${COURSE_SELECT} WHERE ${where.join(' AND ')} ORDER BY ${order}`).all(...params);
    let wishlistIds = new Set(), enrolledIds = new Set();
    if (req.user) {
      wishlistIds = new Set(db.prepare('SELECT course_id FROM wishlist WHERE user_id=?').all(req.user.id).map((r) => r.course_id));
      enrolledIds = new Set(db.prepare('SELECT course_id FROM enrollments WHERE user_id=?').all(req.user.id).map((r) => r.course_id));
    }
    res.json({ courses: rows.map((c) => ({
      ...shapeCourse(c), wishlisted: wishlistIds.has(c.id), enrolled: enrolledIds.has(c.id) })) });
  });

  app.get('/api/courses/:id', (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course) return fail(res, 404, 'Kursus tidak ditemukan.');
    const isOwner = req.user && (req.user.id === course.mentor_id || req.user.role === 'admin');
    if (course.status !== 'published' && !isOwner) return fail(res, 404, 'Kursus tidak ditemukan.');
    const enrolled = req.user ? isEnrolled(req.user.id, course.id) : false;
    const canLearn = enrolled || isOwner;
    const modules = db.prepare('SELECT * FROM modules WHERE course_id=? ORDER BY sort,id').all(course.id)
      .map((m) => {
        const lessons = db.prepare('SELECT * FROM lessons WHERE module_id=? ORDER BY sort,id').all(m.id)
          .map((l) => ({
            id: l.id, title: l.title, type: l.type, durationMin: l.duration_min,
            content: canLearn ? l.content : undefined,
            completed: req.user ? !!db.prepare(
              'SELECT 1 FROM lesson_progress WHERE user_id=? AND lesson_id=?').get(req.user.id, l.id) : false,
          }));
        const quizRow = db.prepare('SELECT * FROM quizzes WHERE module_id=?').get(m.id);
        let quiz = null;
        if (quizRow) {
          const best = req.user ? db.prepare(
            'SELECT MAX(score) AS best, MAX(passed) AS passed FROM quiz_attempts WHERE user_id=? AND quiz_id=?')
            .get(req.user.id, quizRow.id) : null;
          quiz = {
            id: quizRow.id, title: quizRow.title, passScore: quizRow.pass_score,
            questionCount: db.prepare('SELECT COUNT(*) n FROM quiz_questions WHERE quiz_id=?').get(quizRow.id).n,
            bestScore: best && best.best !== null ? best.best : null,
            passed: !!(best && best.passed),
          };
        }
        return { id: m.id, title: m.title, lessons, quiz };
      });
    const assignments = db.prepare('SELECT * FROM assignments WHERE course_id=?').all(course.id)
      .map((a) => ({
        id: a.id, title: a.title, description: a.description,
        submission: req.user ? db.prepare(
          'SELECT content,status,created_at FROM submissions WHERE user_id=? AND assignment_id=?')
          .get(req.user.id, a.id) || null : null,
      }));
    const reviews = db.prepare(`SELECT r.rating,r.comment,r.created_at,u.name AS user_name
      FROM reviews r JOIN users u ON u.id=r.user_id
      WHERE r.course_id=? AND r.status='visible' ORDER BY r.id DESC`).all(course.id);
    const enrollment = req.user ? db.prepare(
      'SELECT progress,enrolled_at,completed_at FROM enrollments WHERE user_id=? AND course_id=?')
      .get(req.user.id, course.id) : null;
    const certificate = req.user ? db.prepare(
      'SELECT code,score,issued_at FROM certificates WHERE user_id=? AND course_id=?')
      .get(req.user.id, course.id) || null : null;
    res.json({
      course: {
        ...shapeCourse(course), modules, assignments, reviews,
        enrolled, progress: enrollment ? enrollment.progress : null,
        wishlisted: req.user ? !!db.prepare('SELECT 1 FROM wishlist WHERE user_id=? AND course_id=?')
          .get(req.user.id, course.id) : false,
        certificate,
        myReview: req.user ? db.prepare(
          'SELECT rating,comment FROM reviews WHERE user_id=? AND course_id=?')
          .get(req.user.id, course.id) || null : null,
      },
    });
  });

  /* ---------- auth ---------- */
  app.post('/api/auth/register', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const name = cleanStr(req.body.name, 80);
    const email = cleanStr(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 3) return fail(res, 400, 'Nama minimal 3 karakter.');
    if (!isEmail(email)) return fail(res, 400, 'Format email tidak valid.');
    if (password.length < 8) return fail(res, 400, 'Kata sandi minimal 8 karakter.');
    if (db.prepare('SELECT 1 FROM users WHERE email=?').get(email)) {
      return fail(res, 409, 'Email sudah terdaftar, silakan masuk.');
    }
    const info = db.prepare(
      "INSERT INTO users (name,email,password_hash,role,streak,last_active) VALUES (?,?,?,'siswa',1,?)")
      .run(name, email, auth.hashPassword(password), new Date().toISOString().slice(0, 10));
    const user = db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
    notify(user.id, 'Selamat datang di BelajarKu!', 'Pilih kursus pertamamu dan mulai belajar hari ini.');
    auth.setSessionCookie(res, user);
    res.status(201).json({ user: publicUser(user) });
  });

  app.post('/api/auth/login', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const email = cleanStr(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    const user = db.prepare('SELECT * FROM users WHERE email=?').get(email);
    if (!user || !auth.verifyPassword(password, user.password_hash)) {
      return fail(res, 401, 'Email atau kata sandi salah.');
    }
    touchStreak(user.id);
    auth.setSessionCookie(res, user);
    res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)) });
  });

  app.post('/api/auth/logout', (req, res) => { auth.clearSessionCookie(res); res.json({ ok: true }); });
  app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));

  /* ---------- enroll & checkout (simulasi) ---------- */
  function enrollUser(userId, courseId) {
    db.prepare('INSERT INTO enrollments (user_id,course_id) VALUES (?,?)').run(userId, courseId);
    const course = getCourse(courseId);
    notify(userId, 'Pendaftaran berhasil', `Kamu terdaftar di kursus "${course.title}". Selamat belajar!`);
  }
  app.post('/api/courses/:id/enroll', requireRole('siswa'), (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course || course.status !== 'published') return fail(res, 404, 'Kursus tidak ditemukan.');
    if (isEnrolled(req.user.id, course.id)) return fail(res, 409, 'Kamu sudah terdaftar di kursus ini.');
    if (course.price > 0) return fail(res, 402, 'Kursus berbayar: selesaikan checkout terlebih dahulu.');
    enrollUser(req.user.id, course.id);
    res.status(201).json({ enrolled: true, courseId: course.id, progress: 0 });
  });

  app.post('/api/courses/:id/checkout', requireRole('siswa'), (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course || course.status !== 'published') return fail(res, 404, 'Kursus tidak ditemukan.');
    if (isEnrolled(req.user.id, course.id)) return fail(res, 409, 'Kamu sudah terdaftar di kursus ini.');
    if (course.price === 0) return fail(res, 400, 'Kursus ini gratis, langsung daftar saja.');
    const method = cleanStr(req.body.method, 30);
    if (!PAY_METHODS.includes(method)) return fail(res, 400, 'Metode pembayaran tidak valid.');
    let code;
    do { code = `PAY-2026-${crypto.randomInt(100000, 999999)}`; }
    while (db.prepare('SELECT 1 FROM payments WHERE code=?').get(code));
    db.prepare('INSERT INTO payments (user_id,course_id,amount,method,code) VALUES (?,?,?,?,?)')
      .run(req.user.id, course.id, course.price, method, code);
    enrollUser(req.user.id, course.id);
    res.status(201).json({
      enrolled: true, courseId: course.id,
      payment: { code, amount: course.price, method, status: 'paid', simulated: true },
    });
  });

  /* ---------- learning: progress, quiz, assignment ---------- */
  app.post('/api/lessons/:id/complete', requireRole('siswa'), (req, res) => {
    const lesson = db.prepare(`SELECT l.*, m.course_id FROM lessons l
      JOIN modules m ON m.id=l.module_id WHERE l.id=?`).get(Number(req.params.id));
    if (!lesson) return fail(res, 404, 'Pelajaran tidak ditemukan.');
    if (!isEnrolled(req.user.id, lesson.course_id)) return fail(res, 403, 'Daftar kursusnya dulu untuk belajar.');
    const info = db.prepare('INSERT OR IGNORE INTO lesson_progress (user_id,lesson_id) VALUES (?,?)')
      .run(req.user.id, lesson.id);
    const xpEarned = info.changes ? 10 : 0;
    if (xpEarned) addXp(req.user.id, xpEarned);
    touchStreak(req.user.id);
    const { progress, done, total } = recalcProgress(req.user.id, lesson.course_id);
    const { certificate, newlyIssued, pointsEarned, pointsBalance: bal } = maybeIssueCertificate(req.user.id, lesson.course_id);
    res.json({
      completed: true, progress, lessonsDone: done, lessonsTotal: total, xpEarned,
      certificate: certificate ? { ...shapeCert(certificate, lesson.course_id, req.user.id), newlyIssued, pointsEarned, pointsBalance: bal } : null,
    });
  });

  app.get('/api/quizzes/:id', requireAuth, (req, res) => {
    const quiz = db.prepare(`SELECT q.*, m.course_id, m.title AS module_title FROM quizzes q
      JOIN modules m ON m.id=q.module_id WHERE q.id=?`).get(Number(req.params.id));
    if (!quiz) return fail(res, 404, 'Kuis tidak ditemukan.');
    const course = getCourse(quiz.course_id);
    const allowed = isEnrolled(req.user.id, quiz.course_id) ||
      req.user.id === course.mentor_id || req.user.role === 'admin';
    if (!allowed) return fail(res, 403, 'Daftar kursusnya dulu untuk mengerjakan kuis.');
    const questions = db.prepare(
      'SELECT id,question,options FROM quiz_questions WHERE quiz_id=? ORDER BY sort,id').all(quiz.id)
      .map((q) => ({ id: q.id, question: q.question, options: JSON.parse(q.options) }));
    res.json({ quiz: { id: quiz.id, title: quiz.title, passScore: quiz.pass_score,
      courseId: quiz.course_id, moduleTitle: quiz.module_title, questions } });
  });

  app.post('/api/quizzes/:id/submit', requireRole('siswa'), (req, res) => {
    const quiz = db.prepare(`SELECT q.*, m.course_id FROM quizzes q
      JOIN modules m ON m.id=q.module_id WHERE q.id=?`).get(Number(req.params.id));
    if (!quiz) return fail(res, 404, 'Kuis tidak ditemukan.');
    if (!isEnrolled(req.user.id, quiz.course_id)) return fail(res, 403, 'Daftar kursusnya dulu untuk mengerjakan kuis.');
    const questions = db.prepare(
      'SELECT * FROM quiz_questions WHERE quiz_id=? ORDER BY sort,id').all(quiz.id);
    const answers = req.body.answers;
    if (!Array.isArray(answers) || answers.length !== questions.length ||
        answers.some((a, i) => !Number.isInteger(a) || a < 0 || a >= JSON.parse(questions[i].options).length)) {
      return fail(res, 400, 'Jawaban tidak lengkap atau tidak valid.');
    }
    const correct = questions.filter((q, i) => answers[i] === q.answer_index).length;
    const score = Math.round((correct / questions.length) * 100);
    const passed = score >= quiz.pass_score;
    const hadPassed = !!db.prepare(
      'SELECT 1 FROM quiz_attempts WHERE user_id=? AND quiz_id=? AND passed=1').get(req.user.id, quiz.id);
    db.prepare('INSERT INTO quiz_attempts (user_id,quiz_id,score,correct,total,passed) VALUES (?,?,?,?,?,?)')
      .run(req.user.id, quiz.id, score, correct, questions.length, passed ? 1 : 0);
    const xpEarned = passed && !hadPassed ? 50 : 0;
    if (xpEarned) addXp(req.user.id, xpEarned);
    touchStreak(req.user.id);
    const { certificate, newlyIssued, pointsEarned, pointsBalance: bal } = passed
      ? maybeIssueCertificate(req.user.id, quiz.course_id)
      : { certificate: null, newlyIssued: false, pointsEarned: 0, pointsBalance: pointsBalance(req.user.id) };
    res.json({
      score, correct, total: questions.length, passed, passScore: quiz.pass_score, xpEarned,
      correctAnswers: questions.map((q) => q.answer_index),
      certificate: certificate ? { ...shapeCert(certificate, quiz.course_id, req.user.id), newlyIssued, pointsEarned, pointsBalance: bal } : null,
    });
  });

  app.post('/api/courses/:id/assignments/:assignmentId/submit', requireRole('siswa'), (req, res) => {
    const courseId = Number(req.params.id);
    const assignment = db.prepare('SELECT * FROM assignments WHERE id=? AND course_id=?')
      .get(Number(req.params.assignmentId), courseId);
    if (!assignment) return fail(res, 404, 'Tugas tidak ditemukan.');
    if (!isEnrolled(req.user.id, courseId)) return fail(res, 403, 'Daftar kursusnya dulu untuk mengumpulkan tugas.');
    const content = cleanStr(req.body.content, 2000);
    if (content.length < 10) return fail(res, 400, 'Isi pengumpulan minimal 10 karakter.');
    const isNew = !db.prepare('SELECT 1 FROM submissions WHERE user_id=? AND assignment_id=?')
      .get(req.user.id, assignment.id);
    db.prepare(`INSERT INTO submissions (user_id,assignment_id,content) VALUES (?,?,?)
      ON CONFLICT(user_id,assignment_id) DO UPDATE SET content=excluded.content, status='terkirim'`)
      .run(req.user.id, assignment.id, content);
    if (isNew) addXp(req.user.id, 30);
    res.status(isNew ? 201 : 200).json({ submitted: true, xpEarned: isNew ? 30 : 0 });
  });

  /* ---------- wishlist, reviews, notifications ---------- */
  app.post('/api/courses/:id/wishlist', requireRole('siswa'), (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course) return fail(res, 404, 'Kursus tidak ditemukan.');
    const existing = db.prepare('SELECT id FROM wishlist WHERE user_id=? AND course_id=?')
      .get(req.user.id, course.id);
    if (existing) {
      db.prepare('DELETE FROM wishlist WHERE id=?').run(existing.id);
      return res.json({ wishlisted: false });
    }
    db.prepare('INSERT INTO wishlist (user_id,course_id) VALUES (?,?)').run(req.user.id, course.id);
    res.status(201).json({ wishlisted: true });
  });

  app.post('/api/courses/:id/reviews', requireRole('siswa'), (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course) return fail(res, 404, 'Kursus tidak ditemukan.');
    if (!isEnrolled(req.user.id, course.id)) return fail(res, 403, 'Hanya siswa terdaftar yang bisa memberi ulasan.');
    const rating = Number(req.body.rating);
    const comment = cleanStr(req.body.comment, 500);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail(res, 400, 'Rating harus 1–5.');
    db.prepare(`INSERT INTO reviews (user_id,course_id,rating,comment) VALUES (?,?,?,?)
      ON CONFLICT(user_id,course_id) DO UPDATE SET rating=excluded.rating, comment=excluded.comment, status='visible'`)
      .run(req.user.id, course.id, rating, comment);
    const fresh = getCourse(course.id);
    res.status(201).json({ review: { rating, comment }, courseRating: fresh.rating, reviewCount: fresh.review_count });
  });

  app.get('/api/notifications', requireAuth, (req, res) => {
    const rows = db.prepare(
      'SELECT id,title,body,is_read,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50')
      .all(req.user.id);
    res.json({
      notifications: rows.map((n) => ({ ...n, isRead: !!n.is_read })),
      unread: rows.filter((n) => !n.is_read).length,
    });
  });
  app.post('/api/notifications/read-all', requireAuth, (req, res) => {
    db.prepare('UPDATE notifications SET is_read=1 WHERE user_id=?').run(req.user.id);
    res.json({ ok: true });
  });

  /* ---------- student dashboard & certificates ---------- */
  app.get('/api/me/courses', requireRole('siswa'), (req, res) => {
    const rows = db.prepare(`${COURSE_SELECT}
      JOIN enrollments e ON e.course_id=c.id AND e.user_id=?
      ORDER BY e.progress DESC, e.enrolled_at DESC`).all(req.user.id);
    // COURSE_SELECT has no e.progress column selected; fetch progress separately
    const progressMap = new Map(db.prepare(
      'SELECT course_id,progress,completed_at FROM enrollments WHERE user_id=?')
      .all(req.user.id).map((r) => [r.course_id, r]));
    res.json({ courses: rows.map((c) => ({
      ...shapeCourse(c),
      progress: progressMap.get(c.id).progress,
      completedAt: progressMap.get(c.id).completed_at,
    })) });
  });

  app.get('/api/me/dashboard', requireRole('siswa'), (req, res) => {
    const uid = req.user.id;
    const myCourses = db.prepare('SELECT course_id,progress FROM enrollments WHERE user_id=?').all(uid)
      .map((e) => ({ ...shapeCourse(getCourse(e.course_id)), progress: e.progress }));
    const wishlist = db.prepare('SELECT course_id FROM wishlist WHERE user_id=? ORDER BY id DESC').all(uid)
      .map((w) => shapeCourse(getCourse(w.course_id)));
    const certificates = db.prepare(`SELECT cert.code, cert.score, cert.issued_at, c.title AS course_title, c.id AS course_id
      FROM certificates cert JOIN courses c ON c.id=cert.course_id WHERE cert.user_id=? ORDER BY cert.id DESC`)
      .all(uid);
    const leaderboard = db.prepare(
      "SELECT id,name,xp,streak FROM users WHERE role='siswa' ORDER BY xp DESC LIMIT 10").all()
      .map((u, i) => ({ rank: i + 1, name: u.name, xp: u.xp, streak: u.streak, isMe: u.id === uid }));
    const notifications = db.prepare(
      'SELECT id,title,body,is_read,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 20')
      .all(uid).map((n) => ({ ...n, isRead: !!n.is_read }));
    res.json({
      user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(uid)),
      pointsBalance: pointsBalance(uid),
      stats: {
        enrolled: myCourses.length,
        completed: certificates.length,
        lessonsDone: db.prepare('SELECT COUNT(*) n FROM lesson_progress WHERE user_id=?').get(uid).n,
        quizzesPassed: db.prepare(
          'SELECT COUNT(DISTINCT quiz_id) n FROM quiz_attempts WHERE user_id=? AND passed=1').get(uid).n,
      },
      myCourses, wishlist, certificates, leaderboard, notifications,
    });
  });

  app.get('/api/certificates', requireRole('siswa'), (req, res) => {
    const rows = db.prepare(`SELECT cert.code, cert.score, cert.issued_at, c.title AS course_title,
        c.id AS course_id, u.name AS mentor_name
      FROM certificates cert JOIN courses c ON c.id=cert.course_id
      JOIN users u ON u.id=c.mentor_id WHERE cert.user_id=? ORDER BY cert.id DESC`).all(req.user.id);
    res.json({ certificates: rows, studentName: req.user.name });
  });

  app.get('/api/certificates/verify/:code', (req, res) => {
    const code = cleanStr(req.params.code, 30).toUpperCase();
    const row = db.prepare(`SELECT cert.code, cert.score, cert.issued_at, c.title AS course_title,
        s.name AS student_name, u.name AS mentor_name
      FROM certificates cert JOIN courses c ON c.id=cert.course_id
      JOIN users s ON s.id=cert.user_id JOIN users u ON u.id=c.mentor_id
      WHERE cert.code=?`).get(code);
    if (!row) return fail(res, 404, 'Sertifikat tidak ditemukan. Periksa kembali kodenya.');
    res.json({ valid: true, certificate: row });
  });

  // Participants list (Moodle-style): enrolled students + mentor, visible to members.
  app.get('/api/courses/:id/participants', requireAuth, (req, res) => {
    const course = getCourse(Number(req.params.id));
    if (!course) return fail(res, 404, 'Kursus tidak ditemukan.');
    const allowed = isEnrolled(req.user.id, course.id) ||
      req.user.id === course.mentor_id || req.user.role === 'admin';
    if (!allowed) return fail(res, 403, 'Hanya peserta kursus yang bisa melihat daftar peserta.');
    const students = db.prepare(`SELECT u.name, e.progress, e.enrolled_at
      FROM enrollments e JOIN users u ON u.id=e.user_id
      WHERE e.course_id=? ORDER BY u.name`).all(course.id);
    res.json({
      participants: [
        { name: course.mentor_name, role: 'mentor', progress: null, enrolledAt: null },
        ...students.map((s) => ({ name: s.name, role: 'siswa', progress: s.progress, enrolledAt: s.enrolled_at })),
      ],
    });
  });

  /* ---------- points, vouchers, PIN + 2FA security ---------- */
  const shapeLedger = (rows) => rows.map((r) => ({
    id: r.id, type: r.type, amount: r.amount, balanceAfter: r.balance_after,
    description: r.description, createdAt: r.created_at,
  }));
  const shapeRedemptions = (rows) => rows.map((r) => ({
    id: r.id, wallet: r.wallet, denomination: r.denomination, pointsCost: r.points_cost,
    phone: r.phone, voucherCode: r.voucher_code, status: r.status, createdAt: r.created_at,
  }));

  app.get('/api/me/points', requireRole('siswa'), (req, res) => {
    const uid = req.user.id;
    const sec = getSecurity(uid);
    res.json({
      balance: pointsBalance(uid),
      pointsPerCourse: POINTS_PER_COURSE,
      vouchers: Object.entries(VOUCHERS).map(([denomination, points]) =>
        ({ denomination: Number(denomination), points })),
      wallets: WALLETS,
      ledger: shapeLedger(db.prepare(
        'SELECT * FROM points_ledger WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid)),
      redemptions: shapeRedemptions(db.prepare(
        'SELECT * FROM redemptions WHERE user_id=? ORDER BY id DESC LIMIT 50').all(uid)),
      security: { pinSet: !!sec.pin_hash, totpEnabled: !!sec.totp_enabled },
      simulated: true,
    });
  });

  app.get('/api/me/security', requireRole('siswa', 'mentor', 'admin'), (req, res) => {
    const sec = getSecurity(req.user.id);
    res.json({
      pinSet: !!sec.pin_hash,
      totpEnabled: !!sec.totp_enabled,
      lockedUntil: sec.pin_locked_until > Date.now() ? sec.pin_locked_until : null,
      events: db.prepare(
        'SELECT event,detail,created_at FROM security_events WHERE user_id=? ORDER BY id DESC LIMIT 30')
        .all(req.user.id),
      redemptions: shapeRedemptions(db.prepare(
        'SELECT * FROM redemptions WHERE user_id=? ORDER BY id DESC LIMIT 20').all(req.user.id)),
    });
  });

  // Verify PIN with attempt limit + lockout. Returns {ok} or {status,error}.
  function verifyPin(userId, pin) {
    const sec = getSecurity(userId);
    if (!sec.pin_hash) return { status: 403, error: 'PIN belum diatur. Atur PIN di halaman Keamanan terlebih dahulu.' };
    if (sec.pin_locked_until > Date.now()) {
      return { status: 423, error: 'Akun terkunci sementara karena terlalu banyak percobaan PIN salah. Coba lagi nanti.' };
    }
    if (!/^\d{6}$/.test(String(pin || '')) || !auth.verifyPassword(String(pin), sec.pin_hash)) {
      const attempts = sec.pin_attempts + 1;
      const lockedUntil = attempts >= 5 ? Date.now() + 15 * 60 * 1000 : 0;
      db.prepare('UPDATE user_security SET pin_attempts=?, pin_locked_until=? WHERE user_id=?')
        .run(lockedUntil ? 0 : attempts, lockedUntil, userId);
      securityEvent(userId, lockedUntil ? 'pin_lockout' : 'pin_wrong',
        lockedUntil ? 'Terkunci 15 menit setelah 5 percobaan PIN salah' : `Percobaan PIN salah ke-${attempts}`);
      return lockedUntil
        ? { status: 423, error: 'PIN salah 5 kali. Akun terkunci 15 menit.' }
        : { status: 401, error: `PIN salah. Sisa percobaan: ${5 - attempts}.` };
    }
    db.prepare('UPDATE user_security SET pin_attempts=0, pin_locked_until=0 WHERE user_id=?').run(userId);
    return { ok: true };
  }

  app.post('/api/me/security/pin', requireAuth, rateLimit(30, 15 * 60 * 1000), (req, res) => {
    const pin = String(req.body.pin || '');
    if (!/^\d{6}$/.test(pin)) return fail(res, 400, 'PIN harus tepat 6 digit angka.');
    const sec = getSecurity(req.user.id);
    if (sec.pin_hash) {
      const check = verifyPin(req.user.id, req.body.currentPin);
      if (!check.ok) return fail(res, check.status, check.error);
    }
    db.prepare(`UPDATE user_security SET pin_hash=?, pin_attempts=0, pin_locked_until=0,
      updated_at=datetime('now') WHERE user_id=?`).run(auth.hashPassword(pin), req.user.id);
    securityEvent(req.user.id, sec.pin_hash ? 'pin_changed' : 'pin_set', 'PIN keamanan diatur');
    res.json({ pinSet: true });
  });

  app.post('/api/me/security/2fa/setup', requireAuth, (req, res) => {
    const secret = totpLib.generateSecret();
    db.prepare(`UPDATE user_security SET totp_pending_secret=?, updated_at=datetime('now')
      WHERE user_id=?`).run(secret, req.user.id);
    res.json({
      secret,
      otpauthUri: totpLib.otpauthUri({ secret, account: req.user.email }),
      issuer: 'BelajarKu', digits: 6, period: 30, algorithm: 'SHA1',
    });
  });

  app.post('/api/me/security/2fa/enable', requireAuth, rateLimit(30, 15 * 60 * 1000), (req, res) => {
    const sec = getSecurity(req.user.id);
    if (!sec.totp_pending_secret) return fail(res, 400, 'Mulai pengaturan 2FA terlebih dahulu.');
    if (!totpLib.verifyTotp(sec.totp_pending_secret, req.body.code)) {
      securityEvent(req.user.id, '2fa_enable_failed', 'Kode TOTP tidak valid saat aktivasi');
      return fail(res, 401, 'Kode 2FA salah atau kedaluwarsa. Periksa aplikasi authenticator kamu.');
    }
    db.prepare(`UPDATE user_security SET totp_secret=totp_pending_secret, totp_pending_secret=NULL,
      totp_enabled=1, updated_at=datetime('now') WHERE user_id=?`).run(req.user.id);
    securityEvent(req.user.id, '2fa_enabled', 'Autentikasi dua faktor (TOTP) diaktifkan');
    res.json({ totpEnabled: true });
  });

  app.post('/api/me/security/2fa/disable', requireAuth, rateLimit(30, 15 * 60 * 1000), (req, res) => {
    const sec = getSecurity(req.user.id);
    if (!sec.totp_enabled) return fail(res, 400, '2FA belum aktif.');
    const check = verifyPin(req.user.id, req.body.pin);
    if (!check.ok) return fail(res, check.status, check.error);
    if (!totpLib.verifyTotp(sec.totp_secret, req.body.code)) {
      return fail(res, 401, 'Kode 2FA salah atau kedaluwarsa.');
    }
    db.prepare(`UPDATE user_security SET totp_secret=NULL, totp_pending_secret=NULL, totp_enabled=0,
      updated_at=datetime('now') WHERE user_id=?`).run(req.user.id);
    securityEvent(req.user.id, '2fa_disabled', 'Autentikasi dua faktor dinonaktifkan');
    res.json({ totpEnabled: false });
  });

  app.post('/api/points/redeem', requireRole('siswa'), rateLimit(30, 15 * 60 * 1000), (req, res) => {
    const uid = req.user.id;
    const wallet = cleanStr(req.body.wallet, 20);
    const denomination = Number(req.body.denomination);
    const phone = String(req.body.phone || '').replace(/[\s-]/g, '');
    if (!WALLETS.includes(wallet)) return fail(res, 400, 'Pilih e-wallet: GoPay, DANA, atau OVO.');
    if (!VOUCHERS[denomination]) return fail(res, 400, 'Nominal voucher tidak valid (Rp10.000 / Rp25.000 / Rp50.000).');
    if (!/^(\+62|62|0)8\d{7,11}$/.test(phone)) {
      return fail(res, 400, 'Nomor HP tujuan tidak valid. Gunakan format Indonesia, contoh 081234567890.');
    }
    const sec = getSecurity(uid);
    if (!sec.pin_hash) return fail(res, 403, 'Atur PIN 6 digit dulu di halaman Keamanan sebelum menukar poin.');
    if (!sec.totp_enabled) return fail(res, 403, 'Aktifkan 2FA (TOTP) dulu di halaman Keamanan sebelum menukar poin.');
    const pinCheck = verifyPin(uid, req.body.pin);
    if (!pinCheck.ok) {
      securityEvent(uid, 'redeem_rejected', `PIN ditolak untuk voucher ${wallet} Rp${denomination}`);
      return fail(res, pinCheck.status, pinCheck.error);
    }
    if (!totpLib.verifyTotp(sec.totp_secret, req.body.totpCode)) {
      securityEvent(uid, 'redeem_rejected', `Kode 2FA ditolak untuk voucher ${wallet} Rp${denomination}`);
      return fail(res, 401, 'Kode 2FA salah atau kedaluwarsa. Penukaran dibatalkan.');
    }
    const cost = VOUCHERS[denomination];
    const balance = pointsBalance(uid);
    if (balance < cost) {
      securityEvent(uid, 'redeem_rejected', `Poin tidak cukup: saldo ${balance}, butuh ${cost}`);
      return fail(res, 400, `Poin tidak cukup. Saldo kamu ${balance} poin, voucher ini butuh ${cost} poin.`);
    }
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const segment = () => Array.from(crypto.randomBytes(4), (b) => chars[b % chars.length]).join('');
    let voucherCode;
    do { voucherCode = `BK-${wallet.toUpperCase()}-${segment()}-${segment()}`; }
    while (db.prepare('SELECT 1 FROM redemptions WHERE voucher_code=?').get(voucherCode));
    const balanceAfter = addPoints(uid, 'redeem', -cost,
      `Tukar voucher ${wallet} Rp${denomination.toLocaleString('id-ID')} (simulasi)`, `redeem:${voucherCode}`);
    const info = db.prepare(`INSERT INTO redemptions
      (user_id,wallet,denomination,points_cost,phone,voucher_code) VALUES (?,?,?,?,?,?)`)
      .run(uid, wallet, denomination, cost, phone, voucherCode);
    securityEvent(uid, 'redeem_success',
      `Voucher ${wallet} Rp${denomination.toLocaleString('id-ID')} ke ${phone} (${voucherCode})`);
    notify(uid, 'Voucher e-wallet terbit (simulasi)',
      `Kode voucher ${wallet} Rp${denomination.toLocaleString('id-ID')}: ${voucherCode}. Ini simulasi/demo, bukan uang sungguhan.`);
    res.status(201).json({
      redemption: shapeRedemptions([db.prepare('SELECT * FROM redemptions WHERE id=?')
        .get(info.lastInsertRowid)])[0],
      balance: balanceAfter,
      simulated: true,
    });
  });

  /* ---------- mentor studio ---------- */
  const ownCourse = (req, res) => {
    const course = db.prepare('SELECT * FROM courses WHERE id=?').get(Number(req.params.id));
    if (!course) { fail(res, 404, 'Kursus tidak ditemukan.'); return null; }
    if (req.user.role !== 'admin' && course.mentor_id !== req.user.id) {
      fail(res, 403, 'Ini bukan kursus kamu.'); return null;
    }
    return course;
  };
  function validateCourseInput(body) {
    const title = cleanStr(body.title, 140);
    const categoryId = Number(body.categoryId);
    const level = cleanStr(body.level, 30) || 'Pemula';
    const price = Number(body.price ?? 0);
    if (title.length < 8) return { error: 'Judul kursus minimal 8 karakter.' };
    if (!db.prepare('SELECT 1 FROM categories WHERE id=?').get(categoryId)) return { error: 'Kategori tidak valid.' };
    if (!LEVELS.includes(level)) return { error: 'Level tidak valid.' };
    if (!Number.isInteger(price) || price < 0 || price > 100000000) return { error: 'Harga tidak valid.' };
    return {
      title, categoryId, level, price,
      subtitle: cleanStr(body.subtitle, 200), description: cleanStr(body.description, 2000),
    };
  }

  app.get('/api/mentor/courses', requireRole('mentor', 'admin'), (req, res) => {
    const rows = db.prepare(`${COURSE_SELECT} WHERE c.mentor_id=? ORDER BY c.id DESC`).all(req.user.id);
    res.json({ courses: rows.map(shapeCourse) });
  });

  app.post('/api/mentor/courses', requireRole('mentor'), (req, res) => {
    const v = validateCourseInput(req.body);
    if (v.error) return fail(res, 400, v.error);
    const glyph = v.title.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    const info = db.prepare(`INSERT INTO courses
      (mentor_id,category_id,title,subtitle,description,level,price,original_price,glyph,status)
      VALUES (?,?,?,?,?,?,?,?,?,'pending')`)
      .run(req.user.id, v.categoryId, v.title, v.subtitle, v.description, v.level, v.price,
        v.price ? Math.round(v.price * 2) : 0, glyph);
    res.status(201).json({ course: shapeCourse(getCourse(info.lastInsertRowid)),
      message: 'Kursus dibuat dan menunggu moderasi admin sebelum tayang.' });
  });

  app.put('/api/mentor/courses/:id', requireRole('mentor', 'admin'), (req, res) => {
    const course = ownCourse(req, res); if (!course) return;
    const v = validateCourseInput({ ...req.body, categoryId: req.body.categoryId ?? course.category_id });
    if (v.error) return fail(res, 400, v.error);
    db.prepare(`UPDATE courses SET title=?,subtitle=?,description=?,category_id=?,level=?,price=?
      WHERE id=?`).run(v.title, v.subtitle, v.description, v.categoryId, v.level, v.price, course.id);
    res.json({ course: shapeCourse(getCourse(course.id)) });
  });

  app.post('/api/mentor/courses/:id/modules', requireRole('mentor', 'admin'), (req, res) => {
    const course = ownCourse(req, res); if (!course) return;
    const title = cleanStr(req.body.title, 140);
    if (title.length < 3) return fail(res, 400, 'Judul modul minimal 3 karakter.');
    const sort = db.prepare('SELECT COUNT(*) n FROM modules WHERE course_id=?').get(course.id).n;
    const info = db.prepare('INSERT INTO modules (course_id,title,sort) VALUES (?,?,?)')
      .run(course.id, title, sort);
    res.status(201).json({ module: { id: info.lastInsertRowid, title } });
  });

  app.post('/api/mentor/courses/:id/modules/:moduleId/lessons', requireRole('mentor', 'admin'), (req, res) => {
    const course = ownCourse(req, res); if (!course) return;
    const mod = db.prepare('SELECT * FROM modules WHERE id=? AND course_id=?')
      .get(Number(req.params.moduleId), course.id);
    if (!mod) return fail(res, 404, 'Modul tidak ditemukan.');
    const title = cleanStr(req.body.title, 140);
    const type = req.body.type === 'teks' ? 'teks' : 'video';
    const durationMin = Math.min(240, Math.max(1, Number(req.body.durationMin) || 10));
    if (title.length < 3) return fail(res, 400, 'Judul pelajaran minimal 3 karakter.');
    const sort = db.prepare('SELECT COUNT(*) n FROM lessons WHERE module_id=?').get(mod.id).n;
    const info = db.prepare(
      'INSERT INTO lessons (module_id,title,type,duration_min,content,sort) VALUES (?,?,?,?,?,?)')
      .run(mod.id, title, type, durationMin, cleanStr(req.body.content, 5000), sort);
    res.status(201).json({ lesson: { id: info.lastInsertRowid, title, type, durationMin } });
  });

  app.post('/api/mentor/courses/:id/modules/:moduleId/quiz', requireRole('mentor', 'admin'), (req, res) => {
    const course = ownCourse(req, res); if (!course) return;
    const mod = db.prepare('SELECT * FROM modules WHERE id=? AND course_id=?')
      .get(Number(req.params.moduleId), course.id);
    if (!mod) return fail(res, 404, 'Modul tidak ditemukan.');
    const title = cleanStr(req.body.title, 140) || `Kuis: ${mod.title}`;
    const questions = req.body.questions;
    if (!Array.isArray(questions) || questions.length < 1 || questions.length > 20) {
      return fail(res, 400, 'Kuis harus punya 1–20 pertanyaan.');
    }
    for (const q of questions) {
      if (!q || cleanStr(q.question, 300).length < 5 || !Array.isArray(q.options) ||
          q.options.length < 2 || q.options.length > 6 ||
          q.options.some((o) => cleanStr(o, 200).length < 1) ||
          !Number.isInteger(q.answerIndex) || q.answerIndex < 0 || q.answerIndex >= q.options.length) {
        return fail(res, 400, 'Format pertanyaan kuis tidak valid.');
      }
    }
    const passScore = Math.min(100, Math.max(1, Number(req.body.passScore) || 70));
    const info = db.prepare('INSERT INTO quizzes (module_id,title,pass_score) VALUES (?,?,?)')
      .run(mod.id, title, passScore);
    questions.forEach((q, i) => db.prepare(
      'INSERT INTO quiz_questions (quiz_id,question,options,answer_index,sort) VALUES (?,?,?,?,?)')
      .run(info.lastInsertRowid, cleanStr(q.question, 300),
        JSON.stringify(q.options.map((o) => cleanStr(o, 200))), q.answerIndex, i));
    res.status(201).json({ quiz: { id: info.lastInsertRowid, title, questionCount: questions.length } });
  });

  app.get('/api/mentor/students', requireRole('mentor', 'admin'), (req, res) => {
    const rows = db.prepare(`SELECT u.name AS student_name, u.email AS student_email,
        c.title AS course_title, e.progress, e.enrolled_at
      FROM enrollments e JOIN courses c ON c.id=e.course_id JOIN users u ON u.id=e.user_id
      WHERE c.mentor_id=? ORDER BY e.enrolled_at DESC LIMIT 100`).all(req.user.id);
    res.json({ students: rows });
  });

  app.get('/api/mentor/stats', requireRole('mentor', 'admin'), (req, res) => {
    const uid = req.user.id;
    const revenue = db.prepare(`SELECT COALESCE(SUM(p.amount),0) AS total, COUNT(*) AS sales
      FROM payments p JOIN courses c ON c.id=p.course_id WHERE c.mentor_id=?`).get(uid);
    const students = db.prepare(`SELECT COUNT(*) n FROM enrollments e
      JOIN courses c ON c.id=e.course_id WHERE c.mentor_id=?`).get(uid).n;
    const perCourse = db.prepare(`SELECT c.id, c.title, c.price, c.status,
        (SELECT COUNT(*) FROM enrollments WHERE course_id=c.id) AS students,
        COALESCE((SELECT SUM(amount) FROM payments WHERE course_id=c.id),0) AS revenue,
        COALESCE((SELECT ROUND(AVG(rating),1) FROM reviews WHERE course_id=c.id AND status='visible'),0) AS rating
      FROM courses c WHERE c.mentor_id=? ORDER BY revenue DESC`).all(uid);
    const recentPayments = db.prepare(`SELECT p.code,p.amount,p.method,p.created_at,
        c.title AS course_title, u.name AS student_name
      FROM payments p JOIN courses c ON c.id=p.course_id JOIN users u ON u.id=p.user_id
      WHERE c.mentor_id=? ORDER BY p.id DESC LIMIT 10`).all(uid);
    res.json({
      stats: {
        courses: perCourse.length, students,
        revenue: revenue.total, sales: revenue.sales,
        mentorShare: Math.round(revenue.total * 0.7), // simulasi bagi hasil 70%
      },
      perCourse, recentPayments,
    });
  });

  /* ---------- admin ---------- */
  app.get('/api/admin/stats', requireRole('admin'), (req, res) => {
    const one = (sql) => db.prepare(sql).get().n;
    res.json({ stats: {
      users: one('SELECT COUNT(*) n FROM users'),
      students: one("SELECT COUNT(*) n FROM users WHERE role='siswa'"),
      mentors: one("SELECT COUNT(*) n FROM users WHERE role='mentor'"),
      courses: one('SELECT COUNT(*) n FROM courses'),
      pendingCourses: one("SELECT COUNT(*) n FROM courses WHERE status='pending'"),
      enrollments: one('SELECT COUNT(*) n FROM enrollments'),
      certificates: one('SELECT COUNT(*) n FROM certificates'),
      revenue: db.prepare('SELECT COALESCE(SUM(amount),0) n FROM payments').get().n,
      reviews: one('SELECT COUNT(*) n FROM reviews'),
    } });
  });

  app.get('/api/admin/courses', requireRole('admin'), (req, res) => {
    const rows = db.prepare(`${COURSE_SELECT} ORDER BY CASE c.status WHEN 'pending' THEN 0 ELSE 1 END, c.id DESC`).all();
    res.json({ courses: rows.map(shapeCourse) });
  });
  app.patch('/api/admin/courses/:id/status', requireRole('admin'), (req, res) => {
    const status = cleanStr(req.body.status, 20);
    if (!['published', 'pending', 'rejected'].includes(status)) return fail(res, 400, 'Status tidak valid.');
    const info = db.prepare('UPDATE courses SET status=? WHERE id=?').run(status, Number(req.params.id));
    if (!info.changes) return fail(res, 404, 'Kursus tidak ditemukan.');
    res.json({ course: shapeCourse(getCourse(Number(req.params.id))) });
  });

  app.get('/api/admin/reviews', requireRole('admin'), (req, res) => {
    const rows = db.prepare(`SELECT r.id,r.rating,r.comment,r.status,r.created_at,
        u.name AS user_name, c.title AS course_title
      FROM reviews r JOIN users u ON u.id=r.user_id JOIN courses c ON c.id=r.course_id
      ORDER BY r.id DESC LIMIT 100`).all();
    res.json({ reviews: rows });
  });
  app.patch('/api/admin/reviews/:id', requireRole('admin'), (req, res) => {
    const status = cleanStr(req.body.status, 20);
    if (!['visible', 'hidden'].includes(status)) return fail(res, 400, 'Status tidak valid.');
    const info = db.prepare('UPDATE reviews SET status=? WHERE id=?').run(status, Number(req.params.id));
    if (!info.changes) return fail(res, 404, 'Ulasan tidak ditemukan.');
    res.json({ ok: true, status });
  });

  app.post('/api/admin/categories', requireRole('admin'), (req, res) => {
    const name = cleanStr(req.body.name, 40);
    if (name.length < 3) return fail(res, 400, 'Nama kategori minimal 3 karakter.');
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    try {
      const info = db.prepare('INSERT INTO categories (name,slug,icon,color) VALUES (?,?,?,?)')
        .run(name, slug, cleanStr(req.body.icon, 20) || 'book', cleanStr(req.body.color, 10) || '#6D28D9');
      res.status(201).json({ category: { id: info.lastInsertRowid, name, slug } });
    } catch { fail(res, 409, 'Kategori sudah ada.'); }
  });
  app.delete('/api/admin/categories/:id', requireRole('admin'), (req, res) => {
    const id = Number(req.params.id);
    const used = db.prepare('SELECT COUNT(*) n FROM courses WHERE category_id=?').get(id).n;
    if (used > 0) return fail(res, 409, 'Kategori masih dipakai kursus, tidak bisa dihapus.');
    const info = db.prepare('DELETE FROM categories WHERE id=?').run(id);
    if (!info.changes) return fail(res, 404, 'Kategori tidak ditemukan.');
    res.json({ ok: true });
  });

  /* ---------- ChainlySSO SSO (demo IdP, OAuth2/OIDC authorization code + PKCE) ----------
     Simulated identity provider hosted by this same server. No real external IdP.
     BelajarKu is the client (client_id "belajarku"); ChainlySSO issues signed JWT
     id_token/access_token after login + consent. */
  const { signJwt, verifyJwt } = require('./jwt');
  const SSO_ISSUER = 'https://chainlyid.demo';
  const SSO_CLIENT_ID = 'belajarku';
  const SSO_REDIRECT_URI = '/sso/callback';
  const CHAINLY_COOKIE = 'chainlyid_session';

  function setChainlyCookie(res, chainlyUser) {
    const token = auth.signToken({ cid: chainlyUser.id, exp: Date.now() + 7 * 24 * 3600 * 1000 });
    res.setHeader('Set-Cookie',
      `${CHAINLY_COOKIE}=${token}; HttpOnly; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax` +
      (process.env.NODE_ENV === 'production' ? '; Secure' : ''));
  }
  function readChainlyUser(req) {
    const header = req.headers.cookie || '';
    for (const part of header.split(';')) {
      const [name, ...rest] = part.trim().split('=');
      if (name === CHAINLY_COOKIE) {
        const payload = auth.unsignToken(decodeURIComponent(rest.join('=')));
        if (payload) return db.prepare('SELECT * FROM chainly_users WHERE id=?').get(payload.cid) || null;
      }
    }
    return null;
  }
  function validateAuthRequest(src) {
    if (src.client_id !== SSO_CLIENT_ID) return 'client_id tidak dikenal.';
    if (src.redirect_uri !== SSO_REDIRECT_URI) return 'redirect_uri tidak terdaftar untuk client ini.';
    if (src.response_type && src.response_type !== 'code') return 'response_type harus "code".';
    if (!src.state || String(src.state).length < 8) return 'Parameter state wajib ada (anti-CSRF).';
    if (!src.code_challenge || String(src.code_challenge).length < 43) return 'PKCE code_challenge wajib ada.';
    if ((src.code_challenge_method || 'S256') !== 'S256') return 'code_challenge_method harus S256.';
    return null;
  }

  app.get('/sso/authorize', (req, res) => {
    const error = validateAuthRequest(req.query);
    if (error) return res.status(400).send(`ChainlySSO: permintaan otorisasi tidak valid — ${error}`);
    res.sendFile(path.join(__dirname, '..', 'public', 'sso.html'));
  });
  app.get('/sso/callback', (req, res) =>
    res.sendFile(path.join(__dirname, '..', 'public', 'sso-callback.html')));

  app.get('/sso/me', (req, res) => {
    const user = readChainlyUser(req);
    res.json({ user: user ? { id: user.id, name: user.name, email: user.email } : null });
  });

  app.post('/sso/login', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const email = cleanStr(req.body.email, 120).toLowerCase();
    const user = db.prepare('SELECT * FROM chainly_users WHERE email=?').get(email);
    if (!user || !auth.verifyPassword(String(req.body.password || ''), user.password_hash)) {
      return fail(res, 401, 'Email atau kata sandi ChainlySSO salah.');
    }
    setChainlyCookie(res, user);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  app.post('/sso/register', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const name = cleanStr(req.body.name, 80);
    const email = cleanStr(req.body.email, 120).toLowerCase();
    const password = String(req.body.password || '');
    if (name.length < 3) return fail(res, 400, 'Nama minimal 3 karakter.');
    if (!isEmail(email)) return fail(res, 400, 'Format email tidak valid.');
    if (password.length < 8) return fail(res, 400, 'Kata sandi minimal 8 karakter.');
    if (db.prepare('SELECT 1 FROM chainly_users WHERE email=?').get(email)) {
      return fail(res, 409, 'Email ChainlySSO sudah terdaftar, silakan masuk.');
    }
    const info = db.prepare('INSERT INTO chainly_users (name,email,password_hash) VALUES (?,?,?)')
      .run(name, email, auth.hashPassword(password));
    const user = db.prepare('SELECT * FROM chainly_users WHERE id=?').get(info.lastInsertRowid);
    setChainlyCookie(res, user);
    res.status(201).json({ user: { id: user.id, name: user.name, email: user.email } });
  });

  app.post('/sso/logout', (req, res) => {
    res.setHeader('Set-Cookie', `${CHAINLY_COOKIE}=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax`);
    res.json({ ok: true });
  });

  app.post('/sso/consent', (req, res) => {
    const chainlyUser = readChainlyUser(req);
    if (!chainlyUser) return fail(res, 401, 'Masuk ke ChainlySSO terlebih dahulu.');
    const error = validateAuthRequest(req.body);
    if (error) return fail(res, 400, error);
    const { state, scope } = req.body;
    if (req.body.decision !== 'allow') {
      return res.json({
        redirectUrl: `${SSO_REDIRECT_URI}?error=access_denied&state=${encodeURIComponent(state)}`,
      });
    }
    const code = crypto.randomBytes(24).toString('base64url');
    db.prepare(`INSERT INTO sso_codes
      (code,chainly_user_id,client_id,redirect_uri,scope,code_challenge,code_challenge_method,expires_at)
      VALUES (?,?,?,?,?,?,?,?)`)
      .run(code, chainlyUser.id, SSO_CLIENT_ID, SSO_REDIRECT_URI,
        cleanStr(scope, 200) || 'openid profile email points',
        String(req.body.code_challenge), 'S256', Date.now() + 5 * 60 * 1000);
    res.json({
      redirectUrl: `${SSO_REDIRECT_URI}?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`,
    });
  });

  app.post('/sso/token', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const { grant_type, code, client_id, redirect_uri, code_verifier } = req.body;
    if (grant_type !== 'authorization_code') return fail(res, 400, 'grant_type harus authorization_code.');
    if (client_id !== SSO_CLIENT_ID) return fail(res, 401, 'client_id tidak dikenal.');
    const row = db.prepare('SELECT * FROM sso_codes WHERE code=?').get(String(code || ''));
    if (!row || row.used || row.expires_at < Date.now()) {
      return fail(res, 400, 'Kode otorisasi tidak valid, sudah dipakai, atau kedaluwarsa.');
    }
    if (redirect_uri !== row.redirect_uri) return fail(res, 400, 'redirect_uri tidak cocok dengan permintaan awal.');
    const challenge = crypto.createHash('sha256').update(String(code_verifier || ''))
      .digest('base64url');
    if (!code_verifier || challenge !== row.code_challenge) {
      return fail(res, 400, 'PKCE code_verifier tidak cocok dengan code_challenge.');
    }
    db.prepare('UPDATE sso_codes SET used=1 WHERE code=?').run(row.code);
    const chainlyUser = db.prepare('SELECT * FROM chainly_users WHERE id=?').get(row.chainly_user_id);
    const baseClaims = {
      iss: SSO_ISSUER, aud: SSO_CLIENT_ID, sub: String(chainlyUser.id),
      email: chainlyUser.email, name: chainlyUser.name, scope: row.scope,
    };
    res.json({
      access_token: signJwt({ ...baseClaims, token_use: 'access' }, { expiresInSeconds: 3600 }),
      id_token: signJwt({ ...baseClaims, token_use: 'id' }, { expiresInSeconds: 900 }),
      token_type: 'Bearer', expires_in: 3600, scope: row.scope,
    });
  });

  app.get('/sso/userinfo', (req, res) => {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const claims = verifyJwt(token);
    if (!claims || claims.iss !== SSO_ISSUER || claims.token_use !== 'access') {
      return fail(res, 401, 'Access token tidak valid.');
    }
    res.json({ sub: claims.sub, email: claims.email, name: claims.name, scope: claims.scope });
  });

  // BelajarKu side: exchange a verified id_token for a local session,
  // auto-provisioning + linking the account on first SSO login.
  app.post('/api/auth/sso', rateLimit(60, 15 * 60 * 1000), (req, res) => {
    const claims = verifyJwt(String(req.body.idToken || ''));
    if (!claims || claims.iss !== SSO_ISSUER || claims.aud !== SSO_CLIENT_ID ||
        claims.token_use !== 'id') {
      return fail(res, 401, 'id_token ChainlySSO tidak valid.');
    }
    const chainlyId = Number(claims.sub);
    let user = db.prepare(`SELECT u.* FROM sso_links l JOIN users u ON u.id=l.user_id
      WHERE l.chainly_user_id=?`).get(chainlyId);
    let provisioned = false;
    if (!user) {
      user = db.prepare('SELECT * FROM users WHERE email=?').get(claims.email);
      if (!user) {
        const info = db.prepare(
          "INSERT INTO users (name,email,password_hash,role,streak,last_active) VALUES (?,?,?,'siswa',1,?)")
          .run(claims.name, claims.email,
            auth.hashPassword(crypto.randomBytes(24).toString('hex')),
            new Date().toISOString().slice(0, 10));
        user = db.prepare('SELECT * FROM users WHERE id=?').get(info.lastInsertRowid);
        provisioned = true;
        notify(user.id, 'Selamat datang di BelajarKu!',
          'Akunmu dibuat otomatis lewat ChainlySSO. Selesaikan kursus untuk mendapat 500 poin per kursus.');
      }
      db.prepare('INSERT INTO sso_links (user_id,chainly_user_id) VALUES (?,?)')
        .run(user.id, chainlyId);
      securityEvent(user.id, 'sso_linked', `Terhubung dengan ChainlySSO (${claims.email})`);
    }
    touchStreak(user.id);
    auth.setSessionCookie(res, user);
    res.json({
      user: publicUser(db.prepare('SELECT * FROM users WHERE id=?').get(user.id)),
      provisioned, linkedChainlyId: claims.email,
    });
  });

  app.get('/api/me/sso', requireAuth, (req, res) => {
    const link = db.prepare(`SELECT l.linked_at, c.name, c.email FROM sso_links l
      JOIN chainly_users c ON c.id=l.chainly_user_id WHERE l.user_id=?`).get(req.user.id);
    res.json({
      linked: link ? { name: link.name, email: link.email, linkedAt: link.linked_at } : null,
      connectedApps: [
        { name: 'BelajarKu', connected: !!link },
        { name: 'Chainly SuperApp', connected: !!link },
        { name: 'ChainlyVerify', connected: !!link },
      ],
      simulated: true,
    });
  });

  app.post('/api/me/sso/revoke', requireAuth, (req, res) => {
    const info = db.prepare('DELETE FROM sso_links WHERE user_id=?').run(req.user.id);
    if (!info.changes) return fail(res, 404, 'Tidak ada koneksi ChainlySSO yang terhubung.');
    securityEvent(req.user.id, 'sso_revoked', 'Koneksi ChainlySSO dicabut');
    res.json({ ok: true });
  });

  /* ---------- static frontend ---------- */
  app.use(express.static(path.join(__dirname, '..', 'public'), { index: 'index.html' }));
  app.use('/api/', (req, res) => fail(res, 404, 'Endpoint tidak ditemukan.'));
  app.get('*', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'index.html')));
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    if (err.type === 'entity.parse.failed') return fail(res, 400, 'Body JSON tidak valid.');
    console.error(err);
    fail(res, 500, 'Terjadi kesalahan di server.');
  });

  return { app, db };
}

module.exports = { createApp };
