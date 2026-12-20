'use strict';
const { hashPassword } = require('./auth');

/* BelajarKu seed data — every person, course and review below is fictional. */

// Quiz question shorthand: "Pertanyaan?|Opsi A|Opsi B|Opsi C|Opsi D|indexJawabanBenar"
const COURSES = [
  {
    title: 'JavaScript Dasar untuk Pemula: Dari Nol sampai Bikin Website',
    subtitle: 'Fondasi pemrograman web modern dengan proyek nyata di setiap modul.',
    category: 'Programming', mentor: 'nadia', level: 'Pemula', price: 0, original: 0,
    color: '#F59E0B', color2: '#B45309', glyph: 'JS', students: 48210,
    desc: 'Mulai dari variabel dan fungsi, lalu bangun halaman web interaktif pertamamu. Cocok untuk yang belum pernah ngoding sama sekali.',
    modules: [
      ['Fondasi JavaScript', ['Kenalan dengan JavaScript & cara menjalankannya', 'Variabel, tipe data, dan operator', 'Percabangan dan perulangan'],
        ['Kata kunci mana yang dipakai untuk variabel yang nilainya tidak berubah?|var|let|const|static|2',
         'Hasil dari typeof "BelajarKu" adalah…|text|string|char|object|1',
         'Perulangan yang pasti berjalan minimal satu kali adalah…|for|while|do...while|forEach|2']],
      ['DOM & Interaksi Halaman', ['Memilih dan mengubah elemen DOM', 'Event: klik, input, dan submit form', 'Proyek mini: aplikasi daftar tugas'],
        ['Metode untuk memilih elemen berdasarkan id adalah…|querySelectorAll|getElementById|getElementsByClassName|createElement|1',
         'Event yang terjadi saat form dikirim adalah…|click|change|submit|hover|2',
         'Untuk mencegah reload halaman saat submit form, gunakan…|event.stop()|event.preventDefault()|return false saja|location.reload()|1']],
    ],
    assignment: ['Proyek Mini: Aplikasi Daftar Tugas', 'Bangun aplikasi to-do list dengan tambah, coret, dan hapus tugas. Tempel tautan repositori atau demo kamu.'],
  },
  {
    title: 'React & Next.js: Membangun Aplikasi Web Modern',
    subtitle: 'Komponen, hooks, routing, dan deployment aplikasi production.',
    category: 'Programming', mentor: 'nadia', level: 'Menengah', price: 299000, original: 599000,
    color: '#7C3AED', color2: '#0B1F4A', glyph: 'Re', students: 21540,
    desc: 'Kuasai React dari komponen sampai state management, lalu lanjut ke Next.js untuk routing, data fetching, dan SEO.',
    modules: [
      ['React Inti', ['Komponen dan props', 'State dengan useState & useEffect', 'Form, list, dan conditional rendering'],
        ['Hook untuk menyimpan state lokal komponen adalah…|useEffect|useState|useRef saja|useMemo|1',
         'Props di React bersifat…|bisa diubah komponen anak|read-only|global|tersimpan di localStorage|1',
         'Key pada list React berfungsi untuk…|styling|membantu rekonsiliasi elemen|routing|fetch data|1']],
      ['Next.js Production', ['Routing berbasis file & layout', 'Server Components dan data fetching', 'Deployment dan optimasi performa'],
        ['Di Next.js App Router, folder app/ digunakan untuk…|aset statis|routing berbasis file|konfigurasi webpack|database|1',
         'Server Component berjalan di…|browser pengguna|server|service worker|CDN saja|1',
         'Metadata SEO di Next.js diatur lewat…|export const metadata|file robots saja|tag meta manual di body|next.config.js saja|0']],
    ],
    assignment: ['Proyek: Dashboard Portofolio dengan Next.js', 'Buat dashboard portofolio multi-halaman dengan data fetching dan deploy ke internet.'],
  },
  {
    title: 'Python untuk Analisis Data dengan Pandas',
    subtitle: 'Bersihkan, olah, dan visualisasikan data seperti data analyst.',
    category: 'Data', mentor: 'bimo', level: 'Pemula', price: 249000, original: 499000,
    color: '#0EA5E9', color2: '#0B1F4A', glyph: 'Py', students: 18730,
    desc: 'Dari membaca CSV sampai membuat insight bisnis: pandas, visualisasi, dan studi kasus data penjualan ritel Indonesia.',
    modules: [
      ['Python & Pandas Dasar', ['Setup Python dan Jupyter Notebook', 'DataFrame: membaca dan menjelajahi data', 'Filter, urut, dan agregasi data'],
        ['Struktur data utama pandas untuk tabel adalah…|Series|DataFrame|Array|Dictionary|1',
         'Fungsi membaca file CSV di pandas adalah…|pd.open_csv|pd.read_csv|pd.load|pd.import_csv|1',
         'Untuk melihat 5 baris pertama DataFrame gunakan…|df.top()|df.head()|df.first()|df.show()|1']],
      ['Visualisasi & Insight', ['Membersihkan data kotor', 'Grafik dengan Matplotlib & Seaborn', 'Studi kasus: analisis penjualan UMKM'],
        ['Nilai kosong di pandas ditangani dengan…|dropna() / fillna()|delete()|clear()|remove_null()|0',
         'Grafik yang tepat untuk tren penjualan per bulan adalah…|pie chart|line chart|scatter saja|histogram saja|1',
         'groupby() digunakan untuk…|menggabungkan file|agregasi per kategori|mengurutkan kolom|membuat grafik|1']],
    ],
    assignment: ['Studi Kasus: Laporan Penjualan UMKM', 'Analisis dataset penjualan yang disediakan dan tulis 3 insight bisnis beserta grafiknya.'],
  },
  {
    title: 'Machine Learning Praktis: Model Pertama Kamu',
    subtitle: 'Regresi, klasifikasi, dan evaluasi model dengan scikit-learn.',
    category: 'Data', mentor: 'bimo', level: 'Lanjutan', price: 449000, original: 899000,
    color: '#2563EB', color2: '#1E1B4B', glyph: 'ML', students: 9640,
    desc: 'Pahami alur ML end-to-end: persiapan fitur, training, evaluasi, dan menghindari overfitting, dengan proyek prediksi harga rumah.',
    modules: [
      ['Fondasi Machine Learning', ['Jenis-jenis machine learning', 'Train-test split dan feature engineering', 'Regresi linear untuk prediksi harga'],
        ['Belajar dari data berlabel disebut…|unsupervised|supervised learning|reinforcement|clustering|1',
         'Overfitting terjadi ketika model…|terlalu sederhana|hafal data latih, buruk di data baru|tidak dilatih|terlalu cepat|1',
         'Tujuan train-test split adalah…|mempercepat training|mengukur generalisasi model|menghapus outlier|normalisasi data|1']],
      ['Klasifikasi & Evaluasi', ['Logistic regression dan decision tree', 'Confusion matrix, precision, dan recall', 'Proyek: prediksi churn pelanggan'],
        ['Metrik yang mengukur ketepatan prediksi positif adalah…|recall|precision|akurasi saja|RMSE|1',
         'Decision tree membagi data berdasarkan…|jarak terdekat|fitur yang paling informatif|urutan baris|nilai acak|1',
         'Untuk data tidak seimbang, metrik yang lebih adil adalah…|akurasi|F1-score|jumlah data|loss saja|1']],
    ],
    assignment: ['Proyek: Prediksi Churn Pelanggan', 'Latih model klasifikasi churn dan laporkan precision, recall, serta F1-score-nya.'],
  },
  {
    title: 'UI/UX Design dengan Figma: Portofolio Siap Kerja',
    subtitle: 'Riset pengguna, wireframe, design system, sampai usability test.',
    category: 'Desain', mentor: 'sari', level: 'Pemula', price: 199000, original: 399000,
    color: '#EC4899', color2: '#6D28D9', glyph: 'UX', students: 27380,
    desc: 'Proses desain produk digital dari awal sampai akhir, menghasilkan satu studi kasus portofolio yang siap dilamar kerja.',
    modules: [
      ['Riset & Wireframe', ['Memahami pengguna: persona dan journey map', 'Information architecture & user flow', 'Wireframe low-fidelity di Figma'],
        ['Persona dalam UX adalah…|pengguna asli|representasi fiktif pengguna target|desainer produk|stakeholder|1',
         'User flow menggambarkan…|warna brand|langkah pengguna mencapai tujuan|struktur database|harga produk|1',
         'Wireframe low-fidelity fokus pada…|detail visual|struktur dan tata letak|animasi|tipografi final|1']],
      ['Visual Design & Testing', ['Design system: warna, tipografi, komponen', 'Prototype interaktif di Figma', 'Usability testing dan iterasi'],
        ['Komponen di Figma berguna untuk…|desain sekali pakai|konsistensi dan reuse elemen|export gambar|kolaborasi saja|1',
         'Kontras teks terhadap latar minimal menurut WCAG AA adalah…|2:1|4.5:1|1:1|10:1|1',
         'Usability testing bertujuan untuk…|menilai estetika|menemukan masalah saat pengguna memakai produk|menentukan harga|membuat logo|1']],
    ],
    assignment: ['Studi Kasus Portofolio: Redesign Aplikasi', 'Pilih satu aplikasi, lakukan riset singkat, dan presentasikan redesign beserta alasannya.'],
  },
  {
    title: 'Desain Grafis & Branding untuk UMKM',
    subtitle: 'Logo, kemasan, dan konten media sosial yang menjual.',
    category: 'Desain', mentor: 'sari', level: 'Semua Level', price: 0, original: 0,
    color: '#F97316', color2: '#9A3412', glyph: 'Br', students: 33920,
    desc: 'Kursus gratis untuk pemilik UMKM: prinsip desain, membuat logo sederhana, dan template konten yang konsisten.',
    modules: [
      ['Prinsip Desain & Identitas Brand', ['Warna, tipografi, dan hierarki visual', 'Membuat logo sederhana yang berkesan', 'Menyusun brand guideline mini'],
        ['Hierarki visual berfungsi untuk…|memenuhi halaman|mengarahkan perhatian ke elemen terpenting|menambah warna|memperbesar file|1',
         'Logo yang baik harus…|rumit dan detail|mudah dikenali dan skalabel|selalu berwarna-warni|berisi banyak teks|1',
         'Brand guideline berisi aturan tentang…|harga jual|penggunaan logo, warna, dan font|jam operasional|stok barang|1']],
      ['Konten yang Menjual', ['Desain kemasan produk', 'Template konten Instagram & TikTok', 'Foto produk dengan HP'],
        ['Elemen wajib pada kemasan makanan adalah…|nama produk dan komposisi|logo besar saja|warna mencolok|foto pemilik|0',
         'Rasio konten vertikal Reels/TikTok adalah…|1:1|9:16|16:9|4:3|1',
         'Pencahayaan foto produk terbaik dengan HP adalah…|lampu flash langsung|cahaya jendela menyamping|ruang gelap|lampu berwarna|1']],
    ],
    assignment: ['Proyek: Identitas Brand Usaha Kamu', 'Buat logo, palet warna, dan 3 template konten untuk usaha (nyata atau fiktif) kamu.'],
  },
  {
    title: 'Digital Marketing: Iklan, Konten & Funnel Penjualan',
    subtitle: 'Meta Ads, Google Ads, dan strategi konten yang terukur.',
    category: 'Bisnis', mentor: 'rizky', level: 'Menengah', price: 279000, original: 549000,
    color: '#059669', color2: '#064E3B', glyph: 'DM', students: 15460,
    desc: 'Susun funnel dari awareness sampai pembelian, jalankan iklan berbayar, dan baca metriknya tanpa menebak-nebak.',
    modules: [
      ['Strategi & Funnel', ['Memetakan customer journey', 'Membuat konten yang mengonversi', 'Landing page yang efektif'],
        ['Tahap pertama funnel penjualan adalah…|purchase|awareness|retention|advocacy|1',
         'CTA yang baik bersifat…|umum dan samar|spesifik dan mengajak bertindak|panjang|tersembunyi|1',
         'Metrik CTR mengukur…|biaya per klik|persentase klik dari impresi|total penjualan|jumlah pengikut|1']],
      ['Iklan Berbayar & Analitik', ['Meta Ads: struktur campaign', 'Google Ads & kata kunci', 'Membaca dashboard dan optimasi'],
        ['ROAS adalah perbandingan antara…|klik dan impresi|pendapatan iklan dan biaya iklan|pengikut dan penjualan|budget dan target|1',
         'Retargeting menargetkan…|orang asing|orang yang pernah berinteraksi dengan brand|kompetitor|karyawan|1',
         'A/B testing membandingkan…|dua produk|dua varian untuk melihat yang lebih efektif|dua platform|dua harga saja|1']],
    ],
    assignment: ['Rencana Campaign 30 Hari', 'Susun rencana campaign lengkap: audiens, konten, budget, dan target metrik.'],
  },
  {
    title: 'Membangun Bisnis Online & Toko di Marketplace',
    subtitle: 'Riset produk, membuka toko, dan mengelola operasional.',
    category: 'Bisnis', mentor: 'rizky', level: 'Pemula', price: 149000, original: 299000,
    color: '#0891B2', color2: '#164E63', glyph: 'Ol', students: 22110,
    desc: 'Langkah demi langkah memulai toko online: validasi produk, foto dan deskripsi, harga, sampai layanan pelanggan.',
    modules: [
      ['Riset & Membuka Toko', ['Menemukan produk yang dicari pasar', 'Membuka dan mengatur toko marketplace', 'Foto produk dan deskripsi yang menjual'],
        ['Validasi produk bertujuan memastikan…|stok banyak|ada permintaan nyata di pasar|harga termurah|logo bagus|1',
         'Judul produk marketplace sebaiknya memuat…|kata kunci yang dicari pembeli|nama toko saja|emoji sebanyak-banyaknya|harga|0',
         'Margin keuntungan dihitung dari…|harga jual dikurangi semua biaya|harga jual saja|ongkir|diskon|0']],
      ['Operasional & Pertumbuhan', ['Mengelola stok dan pengiriman', 'Promosi: voucher, flash sale, live shopping', 'Layanan pelanggan dan ulasan'],
        ['Stok habis saat promosi besar menyebabkan…|rating naik|pembatalan dan rating turun|ongkir gratis|tidak berpengaruh|1',
         'Live shopping efektif karena…|harga selalu termurah|interaksi langsung dan urgensi|tanpa stok|tanpa admin|1',
         'Menanggapi ulasan negatif sebaiknya…|diabaikan|dijawab sopan dan diberi solusi|dihapus|dibalas marah|1']],
    ],
    assignment: ['Rencana Toko Online Kamu', 'Tulis rencana toko: produk, target pasar, harga, dan strategi promosi bulan pertama.'],
  },
  {
    title: 'Bahasa Inggris untuk Karier & Wawancara Kerja',
    subtitle: 'Percakapan profesional, CV, dan simulasi interview.',
    category: 'Bahasa', mentor: 'ayu', level: 'Semua Level', price: 179000, original: 349000,
    color: '#DC2626', color2: '#7F1D1D', glyph: 'En', students: 29870,
    desc: 'Berani bicara bahasa Inggris di tempat kerja: meeting, presentasi, email profesional, dan wawancara kerja.',
    modules: [
      ['English at Work', ['Memperkenalkan diri secara profesional', 'Bahasa meeting dan presentasi', 'Menulis email profesional'],
        ['"Let me introduce myself" artinya…|biarkan saya pergi|izinkan saya memperkenalkan diri|saya setuju|terima kasih|1',
         'Pembuka email formal yang tepat adalah…|Hey bro|Dear Ms. Carter,|Yo|Hi there!!!|1',
         '"Could you please clarify?" digunakan untuk…|menolak|meminta penjelasan|mengakhiri meeting|berterima kasih|1']],
      ['Interview & Karier', ['Menjawab "Tell me about yourself"', 'Metode STAR untuk menjawab pertanyaan', 'Negosiasi gaji dengan sopan'],
        ['Metode STAR terdiri dari…|Situation, Task, Action, Result|Start, Talk, Ask, Reply|Skill, Team, Attitude, Result|Story, Time, Action, Reward|0',
         '"My greatest strength is…" artinya…|kelemahan saya|kekuatan terbesar saya|pengalaman saya|target saya|1',
         'Kalimat sopan menanyakan gaji adalah…|How much money?|Could you share the salary range for this role?|Pay me more|What is your budget, quickly?|1']],
    ],
    assignment: ['Simulasi Interview: Rekaman 3 Menit', 'Rekam jawabanmu untuk 3 pertanyaan interview umum dan unggah tautannya.'],
  },
  {
    title: 'Node.js & API Backend: REST, Database, Deployment',
    subtitle: 'Express, autentikasi, SQLite/PostgreSQL, dan deploy ke cloud.',
    category: 'Programming', mentor: 'dimas', level: 'Menengah', price: 329000, original: 649000,
    color: '#16A34A', color2: '#052E16', glyph: 'No', students: 13280,
    desc: 'Bangun API backend yang aman dan siap production: routing, validasi, autentikasi, database, testing, dan deployment.',
    modules: [
      ['Express & REST API', ['Routing dan middleware di Express', 'Desain endpoint REST yang rapi', 'Validasi input dan penanganan error'],
        ['Middleware di Express berfungsi untuk…|styling|memproses request sebelum handler|membuat database|deploy|1',
         'Status HTTP untuk resource berhasil dibuat adalah…|200|201|404|500|1',
         'Method HTTP untuk menghapus resource adalah…|GET|POST|DELETE|PATCH|2']],
      ['Database, Auth & Deployment', ['Query SQL dan parameterized query', 'Autentikasi dengan session & hashing', 'Deploy dan monitoring aplikasi'],
        ['Parameterized query mencegah…|SQL injection|XSS saja|CORS|rate limit|0',
         'Password sebaiknya disimpan sebagai…|teks biasa|hash dengan salt|base64|terenkripsi dua arah|1',
         'Variabel rahasia di production disimpan di…|kode sumber|environment variable|README|frontend|1']],
    ],
    assignment: ['Proyek: API Aplikasi Catatan', 'Bangun REST API catatan dengan autentikasi, validasi, dan dokumentasi endpoint.'],
  },
];

const MENTORS = {
  nadia: ['Nadia Prameswari', 'mentor@belajarku.id', 'belajarku-mentor', 'Senior Web Developer, 8 tahun membangun produk SaaS'],
  bimo: ['Bimo Aditama', 'bimo@belajarku.id', 'belajarku-mentor', 'Data Analyst & praktisi machine learning'],
  sari: ['Sari Wulandari', 'sari@belajarku.id', 'belajarku-mentor', 'Product Designer, ex-startup unicorn'],
  rizky: ['Rizky Ramadhan', 'rizky@belajarku.id', 'belajarku-mentor', 'Digital marketer & pemilik brand D2C'],
  ayu: ['Ayu Lestari', 'ayu@belajarku.id', 'belajarku-mentor', 'English coach bersertifikat TESOL'],
  dimas: ['Dimas Prasetyo', 'dimas@belajarku.id', 'belajarku-mentor', 'Backend Engineer, spesialis API & cloud'],
};

const STUDENTS = [
  ['Rani Amelia', 'rani@contoh.id', 1890, 12], ['Fajar Nugroho', 'fajar@contoh.id', 1640, 9],
  ['Intan Permata', 'intan@contoh.id', 1520, 8], ['Galih Saputra', 'galih@contoh.id', 1310, 6],
  ['Maya Kusuma', 'maya@contoh.id', 1180, 5], ['Andre Wijaya', 'andre@contoh.id', 990, 4],
  ['Tania Rahmawati', 'tania@contoh.id', 870, 3], ['Bagas Firmansyah', 'bagas@contoh.id', 760, 2],
];

const REVIEW_TEXTS = [
  'Materinya runtut dan mudah diikuti, contohnya relevan dengan pekerjaan sehari-hari.',
  'Penjelasan mentornya jelas, kuisnya membantu mengecek pemahaman.',
  'Sangat worth it untuk harganya. Proyek mininya seru dan aplikatif.',
  'Awalnya ragu, ternyata penyampaiannya enak dan tidak membosankan.',
  'Bagus untuk pemula, tapi saya berharap ada materi lanjutan yang lebih dalam.',
  'Sertifikatnya langsung terbit setelah selesai. Direkomendasikan!',
];

function lessonContent(courseTitle, lessonTitle, type) {
  const kind = type === 'video' ? 'Tonton video pembelajaran ini' : 'Baca materi teks ini';
  return `${kind} untuk memahami "${lessonTitle}" dalam konteks ${courseTitle}.\n\n` +
    `Pada pelajaran ini kamu akan mempelajari konsep inti ${lessonTitle.toLowerCase()} secara bertahap: mulai dari pengertian dasar, contoh penerapan nyata, sampai kesalahan umum yang perlu dihindari.\n\n` +
    `Yang akan kamu kuasai:\n• Konsep dasar dan istilah penting\n• Contoh langkah demi langkah\n• Latihan singkat untuk menguji pemahaman\n\n` +
    `Tips: catat poin penting, lalu tandai pelajaran ini selesai untuk menambah XP dan menjaga streak belajarmu.`;
}

function seed(db) {
  const existing = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (existing > 0) return { seeded: false };
  const today = new Date().toISOString().slice(0, 10);
  const insUser = db.prepare(
    'INSERT INTO users (name,email,password_hash,role,headline,xp,streak,last_active) VALUES (?,?,?,?,?,?,?,?)');
  const userId = {};
  // Demo accounts (fictional)
  userId.siswa = insUser.run('Dewi Anggraini', 'demo@belajarku.id', hashPassword('belajarku-demo'),
    'siswa', 'Siswa demo BelajarKu', 1240, 7, today).lastInsertRowid;
  userId.admin = insUser.run('Admin BelajarKu', 'admin@belajarku.id', hashPassword('belajarku-admin'),
    'admin', 'Administrator platform', 0, 0, today).lastInsertRowid;
  for (const [key, [name, email, pass, headline]] of Object.entries(MENTORS)) {
    userId[key] = insUser.run(name, email, hashPassword(pass), 'mentor', headline, 0, 0, today).lastInsertRowid;
  }
  const studentIds = STUDENTS.map(([name, email, xp, streak]) =>
    insUser.run(name, email, hashPassword('belajarku-siswa'), 'siswa', '', xp, streak, today).lastInsertRowid);

  const catMeta = {
    Programming: ['code', '#7C3AED'], Data: ['chart', '#0EA5E9'], Desain: ['palette', '#EC4899'],
    Bisnis: ['briefcase', '#059669'], Bahasa: ['globe', '#DC2626'],
  };
  const catId = {};
  for (const [name, [icon, color]] of Object.entries(catMeta)) {
    catId[name] = db.prepare('INSERT INTO categories (name,slug,icon,color) VALUES (?,?,?,?)')
      .run(name, name.toLowerCase(), icon, color).lastInsertRowid;
  }

  const insCourse = db.prepare(`INSERT INTO courses
    (mentor_id,category_id,title,subtitle,description,level,price,original_price,color,color2,glyph,students_baseline)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
  const insModule = db.prepare('INSERT INTO modules (course_id,title,sort) VALUES (?,?,?)');
  const insLesson = db.prepare('INSERT INTO lessons (module_id,title,type,duration_min,content,sort) VALUES (?,?,?,?,?,?)');
  const insQuiz = db.prepare('INSERT INTO quizzes (module_id,title,pass_score) VALUES (?,?,70)');
  const insQ = db.prepare('INSERT INTO quiz_questions (quiz_id,question,options,answer_index,sort) VALUES (?,?,?,?,?)');
  const insAssign = db.prepare('INSERT INTO assignments (course_id,title,description) VALUES (?,?,?)');

  const courseIds = [], courseLessons = [], courseQuizzes = [];
  COURSES.forEach((c, ci) => {
    const cid = insCourse.run(userId[c.mentor], catId[c.category], c.title, c.subtitle, c.desc,
      c.level, c.price, c.original, c.color, c.color2, c.glyph, c.students).lastInsertRowid;
    courseIds.push(cid);
    const lessons = [], quizzes = [];
    c.modules.forEach(([modTitle, lessonTitles, quizQs], mi) => {
      const mid = insModule.run(cid, modTitle, mi).lastInsertRowid;
      lessonTitles.forEach((lt, li) => {
        const type = (li + mi) % 3 === 2 ? 'teks' : 'video';
        const lid = insLesson.run(mid, lt, type, 8 + ((ci + li * 3 + mi * 5) % 14),
          lessonContent(c.title, lt, type), li).lastInsertRowid;
        lessons.push(lid);
      });
      const qid = insQuiz.run(mid, `Kuis: ${modTitle}`).lastInsertRowid;
      quizzes.push(qid);
      quizQs.forEach((raw, qi) => {
        const parts = raw.split('|');
        const answer = Number(parts.pop());
        const [question, ...options] = parts;
        insQ.run(qid, question, JSON.stringify(options), answer, qi);
      });
    });
    insAssign.run(cid, c.assignment[0], c.assignment[1]);
    courseLessons.push(lessons);
    courseQuizzes.push(quizzes);
  });

  // Reviews from fictional students (visible), ratings mostly 4–5
  const insReview = db.prepare('INSERT INTO reviews (user_id,course_id,rating,comment) VALUES (?,?,?,?)');
  courseIds.forEach((cid, ci) => {
    for (let r = 0; r < 3; r++) {
      const sid = studentIds[(ci * 3 + r) % studentIds.length];
      try {
        insReview.run(sid, cid, r === 2 && ci % 4 === 3 ? 3 : 5 - (r % 2),
          REVIEW_TEXTS[(ci + r) % REVIEW_TEXTS.length]);
      } catch { /* duplicate reviewer for a course — skip */ }
    }
  });

  // Enrollments + simulated payments (mentor revenue) for fictional students
  const insEnroll = db.prepare('INSERT INTO enrollments (user_id,course_id,progress) VALUES (?,?,?)');
  const insPay = db.prepare('INSERT INTO payments (user_id,course_id,amount,method,code) VALUES (?,?,?,?,?)');
  const methods = ['QRIS', 'Transfer Bank', 'E-Wallet', 'Kartu Kredit'];
  let paySeq = 1000;
  studentIds.forEach((sid, si) => {
    [si % 10, (si + 3) % 10, (si + 6) % 10].forEach((ci) => {
      try {
        insEnroll.run(sid, courseIds[ci], (si * 17 + ci * 11) % 90);
        if (COURSES[ci].price > 0) {
          insPay.run(sid, courseIds[ci], COURSES[ci].price, methods[(si + ci) % 4], `PAY-2026-${paySeq++}`);
        }
      } catch { /* already enrolled */ }
    });
  });

  // Demo student: enrolled in 3 courses with real progress
  const demo = userId.siswa;
  const insProgress = db.prepare('INSERT INTO lesson_progress (user_id,lesson_id) VALUES (?,?)');
  const insAttempt = db.prepare(
    'INSERT INTO quiz_attempts (user_id,quiz_id,score,correct,total,passed) VALUES (?,?,?,?,?,?)');
  const demoPlan = [
    { course: 0, lessonsDone: 4, quizPassed: [0] },   // JavaScript Dasar — 67%
    { course: 2, lessonsDone: 2, quizPassed: [] },    // Python Data — 33%
    { course: 4, lessonsDone: 1, quizPassed: [] },    // UI/UX Figma — 17%
  ];
  for (const plan of demoPlan) {
    const cid = courseIds[plan.course];
    const total = courseLessons[plan.course].length;
    const pct = Math.round((plan.lessonsDone / total) * 100);
    insEnroll.run(demo, cid, pct);
    if (COURSES[plan.course].price > 0) {
      insPay.run(demo, cid, COURSES[plan.course].price, 'QRIS', `PAY-2026-${paySeq++}`);
    }
    courseLessons[plan.course].slice(0, plan.lessonsDone)
      .forEach((lid) => insProgress.run(demo, lid));
    plan.quizPassed.forEach((qi) =>
      insAttempt.run(demo, courseQuizzes[plan.course][qi], 100, 3, 3, 1));
  }
  // Demo student also completed 2 courses earlier: certificates + 500 points each,
  // so the points balance (1.000) is immediately redeemable in the demo.
  const insLedger = db.prepare(
    'INSERT INTO points_ledger (user_id,type,amount,balance_after,description,ref) VALUES (?,?,?,?,?,?)');
  let demoBalance = 0;
  const demoCompleted = [
    { course: 5, code: 'BK-2026-DEMO02' },  // Desain Grafis & Branding untuk UMKM (gratis)
    { course: 8, code: 'BK-2026-DEMO03' },  // Bahasa Inggris untuk Karier (berbayar)
  ];
  for (const done of demoCompleted) {
    const cid = courseIds[done.course];
    db.prepare('INSERT INTO enrollments (user_id,course_id,progress,completed_at) VALUES (?,?,100,datetime(\'now\'))')
      .run(demo, cid);
    if (COURSES[done.course].price > 0) {
      insPay.run(demo, cid, COURSES[done.course].price, 'E-Wallet', `PAY-2026-${paySeq++}`);
    }
    courseLessons[done.course].forEach((lid) => insProgress.run(demo, lid));
    courseQuizzes[done.course].forEach((qid) => insAttempt.run(demo, qid, 100, 3, 3, 1));
    db.prepare('INSERT INTO certificates (user_id,course_id,code,score) VALUES (?,?,?,100)')
      .run(demo, cid, done.code);
    demoBalance += 500;
    insLedger.run(demo, 'earn', 500, demoBalance,
      `Selesai kursus: ${COURSES[done.course].title}`, `course-complete:${cid}`);
  }

  // Wishlist + notifications for the demo student
  const insWish = db.prepare('INSERT INTO wishlist (user_id,course_id) VALUES (?,?)');
  insWish.run(demo, courseIds[1]); insWish.run(demo, courseIds[6]);
  const insNotif = db.prepare('INSERT INTO notifications (user_id,title,body) VALUES (?,?,?)');
  insNotif.run(demo, 'Selamat datang di BelajarKu!', 'Lanjutkan kursus JavaScript Dasar kamu, tinggal 2 pelajaran lagi menuju sertifikat.');
  insNotif.run(demo, 'Streak 7 hari!', 'Kamu belajar 7 hari berturut-turut. Pertahankan streak-mu hari ini.');
  insNotif.run(demo, 'Promo kursus React & Next.js', 'Diskon 50% minggu ini untuk kursus di wishlist kamu.');
  insNotif.run(demo, 'Saldo poin kamu 1.000', 'Dari 2 kursus yang sudah selesai. Tukar poin jadi voucher e-wallet di menu Poin & Voucher (simulasi).');

  // One completed certificate so the public verification page has a demo code
  db.prepare('INSERT INTO certificates (user_id,course_id,code,score) VALUES (?,?,?,?)')
    .run(studentIds[0], courseIds[5], 'BK-2026-DEMO01', 92);

  // ChainlySSO demo identity (fictional) for the SSO simulation.
  db.prepare('INSERT INTO chainly_users (name,email,password_hash) VALUES (?,?,?)')
    .run('Arka Pradana', 'chainly@chainly.id', hashPassword('chainly-demo'));

  return { seeded: true, courses: courseIds.length };
}

if (require.main === module) {
  const { openDb } = require('./db');
  const db = openDb();
  console.log(seed(db));
  db.close();
}

module.exports = { seed, COURSES };
