(() => {
  'use strict';

  const DB = {
    users: 'tn_users_v1',
    events: 'tn_events_v1',
    bookings: 'tn_bookings_v1',
    session: 'tn_session_v1'
  };

  const $id = id => document.getElementById(id);
  const read = key => {
    try {
      return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
      return [];
    }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const uid = prefix => prefix + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
  const money = n => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(n) || 0);
  const dateID = d => new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  const dateShort = d => new Date(d + 'T00:00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  const safe = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const session = () => {
    try {
      return JSON.parse(localStorage.getItem(DB.session));
    } catch {
      return null;
    }
  };

  const setSession = user => localStorage.setItem(DB.session, JSON.stringify({ id: user.id, role: user.role }));
  const currentUser = () => {
    const s = session();
    if (!s) return null;
    return read(DB.users).find(u => u.id === s.id) || null;
  };

  const getEvents = () => read(DB.events);
  const getBookings = () => read(DB.bookings);
  const saveBookings = b => write(DB.bookings, b);
  const eventById = id => getEvents().find(e => e.id === id);
  const bookingById = id => getBookings().find(b => b.id === id);
  const endDateTime = e => new Date(`${e.date}T${e.end}:00`);
  const startDateTime = e => new Date(`${e.date}T${e.start}:00`);

  // ===== Format kegiatan, pemateri, dan flyer =====
  const isOnline = e => e.format
    ? e.format === 'online'
    : /online|zoom|meet|webinar/i.test(e.location || '');

  function speakerParts(text) {
    const [name, ...rest] = String(text || '').split(' · ');
    return { name: name.trim(), role: rest.join(' · ').trim() };
  }

  const FLYER_THEME = {
    'Web Development': 'violet',
    'UI/UX Design': 'peach',
    'Data & AI': 'mint',
    'Digital Marketing': 'blue',
    'Cyber Security': 'lilac'
  };

  const CATEGORY_SYMBOL = {
    'Web Development': '&lt;/&gt;',
    'UI/UX Design': '◫',
    'Data & AI': '✳',
    'Digital Marketing': '↗',
    'Cyber Security': '⌑'
  };

  function flyerHTML(e) {
    // Flyer unggahan admin.
    if (e.flyer) {
      return `<div class="flyer flyer-photo"><img src="${safe(e.flyer)}" alt="Flyer ${safe(e.title)}"></div>`;
    }

    // Flyer otomatis dari data workshop.
    const theme = FLYER_THEME[e.category] || 'yellow';
    const sp = speakerParts(e.speaker);

    return `<div class="flyer flyer-${theme}">
      <div class="flyer-top">
        <span class="flyer-brand">TECHNOVA</span>
        <span class="flyer-pill">${isOnline(e) ? 'ONLINE' : 'TATAP MUKA'}</span>
      </div>
      <span class="flyer-symbol">${CATEGORY_SYMBOL[e.category] || '✦'}</span>
      <div class="flyer-main">
        <span class="flyer-cat">${safe(e.category)} · ${safe(e.level)}</span>
        <div class="flyer-title">${safe(e.title)}</div>
        <p class="flyer-speaker">Bersama <b>${safe(sp.name)}</b></p>
      </div>
      <div class="flyer-foot">
        <div><small>TANGGAL</small><b>${dateShort(e.date)}</b></div>
        <div><small>MULAI</small><b>${safe(e.start)} WIB</b></div>
        <div><small>TEMPAT</small><b>${isOnline(e) ? 'Online' : safe(e.location)}</b></div>
      </div>
    </div>`;
  }

  // Mengecilkan gambar flyer supaya hemat penyimpanan browser.
  function compressImage(file, maxW = 720, maxH = 900, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();

        img.onerror = () => reject(new Error('img'));
        img.onload = () => {
          const ratio = Math.min(maxW / img.width, maxH / img.height, 1);
          const w = Math.round(img.width * ratio);
          const h = Math.round(img.height * ratio);

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;

          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);

          resolve(canvas.toDataURL('image/jpeg', quality));
        };

        img.src = reader.result;
      };

      reader.readAsDataURL(file);
    });
  }

  // Pemateri bergelar (data bawaan). Data lama yang belum diubah admin diperbarui otomatis.
  const SPEAKER_UPGRADE = {
    'ev-web-01': ['Raka Pratama, Front-end Engineer', 'Raka Pratama, S.Kom., M.T. · Front-end Engineer'],
    'ev-ui-02': ['Nadia Putri, Product Designer', 'Nadia Putri, S.Ds., M.Ds. · Product Designer'],
    'ev-data-03': ['Dimas Arya, Data Analyst', 'Dimas Arya, S.Stat., S.Kom., M.Kom. · Data Analyst']
  };

  function seed() {
    let users = read(DB.users);

    if (!users.some(u => u.email === 'admin@technova.test')) {
      users.push({
        id: 'admin-root',
        name: 'TECHNOVA Administrator',
        email: 'admin@technova.test',
        phone: '-',
        password: 'admin123',
        role: 'admin'
      });
    }

    // Admin memakai kode pemulihan (nomor WhatsApp admin kosong).
    const adm = users.find(u => u.email === 'admin@technova.test');
    if (adm && !adm.recoveryCode) adm.recoveryCode = 'TECHNOVA-2026';

    write(DB.users, users);

    if (!localStorage.getItem(DB.events)) {
      const today = new Date();
      const plus = days => {
        const d = new Date(today);
        d.setDate(d.getDate() + days);
        return d.toISOString().slice(0, 10);
      };

      const events = [
        {
          id: 'ev-web-01',
          title: 'Front-end Development: From Zero to Website',
          category: 'Web Development',
          level: 'Beginner',
          format: 'offline',
          date: plus(28),
          start: '09:00',
          end: '16:00',
          location: 'Tech Hub Serang',
          price: 75000,
          speaker: 'Raka Pratama, S.Kom., M.T. · Front-end Engineer',
          description: 'Bangun fondasi pengembangan website modern melalui HTML, CSS, dan JavaScript. Peserta akan membuat mini project yang bisa dikembangkan menjadi portofolio.',
          capacity: 30,
          status: 'open',
          createdAt: Date.now(),
          rundown: [
            { time: '08:30', activity: 'Registrasi dan check-in peserta' },
            { time: '09:00', activity: 'Pembukaan dan pengenalan workshop' },
            { time: '09:30', activity: 'HTML5 dan semantic structure' },
            { time: '11:00', activity: 'CSS layout dan responsive design' },
            { time: '12:00', activity: 'Istirahat dan networking' },
            { time: '13:00', activity: 'JavaScript DOM dan event' },
            { time: '15:00', activity: 'Mini project dan sesi tanya jawab' },
            { time: '15:45', activity: 'Penutupan dan dokumentasi' }
          ]
        },
        {
          id: 'ev-ui-02',
          title: 'UI/UX Design: Build Better Digital Experience',
          category: 'UI/UX Design',
          level: 'Beginner',
          format: 'offline',
          date: plus(42),
          start: '09:00',
          end: '15:30',
          location: 'Creative Space, Serang',
          price: 65000,
          speaker: 'Nadia Putri, S.Ds., M.Ds. · Product Designer',
          description: 'Pelajari proses memahami pengguna, menyusun user flow, wireframe, dan membuat prototype antarmuka yang mudah digunakan.',
          capacity: 30,
          status: 'open',
          createdAt: Date.now(),
          rundown: [
            { time: '08:30', activity: 'Registrasi peserta' },
            { time: '09:00', activity: 'Pengenalan UI/UX dan design thinking' },
            { time: '10:30', activity: 'User persona dan user flow' },
            { time: '12:00', activity: 'Istirahat' },
            { time: '13:00', activity: 'Wireframe dan prototyping' },
            { time: '15:00', activity: 'Presentasi hasil dan penutupan' }
          ]
        },
        {
          id: 'ev-data-03',
          title: 'Data Analytics & AI for Everyday Work',
          category: 'Data & AI',
          level: 'Intermediate',
          format: 'online',
          date: plus(55),
          start: '10:00',
          end: '16:00',
          location: 'Online — Zoom Meeting',
          price: 50000,
          speaker: 'Dimas Arya, S.Stat., M.Sc. · Data Analyst',
          description: 'Kenali dasar pengolahan data, visualisasi, dan pemanfaatan AI secara bertanggung jawab untuk mendukung pekerjaan sehari-hari.',
          capacity: 30,
          status: 'open',
          createdAt: Date.now(),
          rundown: [
            { time: '09:30', activity: 'Persiapan ruang virtual' },
            { time: '10:00', activity: 'Data literacy dan pengenalan AI' },
            { time: '11:30', activity: 'Membersihkan dan membaca data' },
            { time: '12:00', activity: 'Istirahat' },
            { time: '13:00', activity: 'Visualisasi data' },
            { time: '15:00', activity: 'Studi kasus dan diskusi' }
          ]
        }
      ];

      write(DB.events, events);
    } else {
      // Perbarui nama pemateri bawaan menjadi bergelar (hanya jika belum diubah admin).
      const evs = getEvents();
      let changed = false;

      evs.forEach(e => {
        const up = SPEAKER_UPGRADE[e.id];
        if (up && e.speaker === up[0]) {
          e.speaker = up[1];
          changed = true;
        }
      });

      if (changed) write(DB.events, evs);
    }

    if (!localStorage.getItem(DB.bookings)) {
      write(DB.bookings, []);
    }

    syncSystem();
  }

  function syncSystem() {
    const now = Date.now();
    let bookings = getBookings();
    let changed = false;

    bookings = bookings.map(b => {
      if (b.status === 'pending' && b.expiresAt && now > b.expiresAt) {
        b.status = 'expired';
        b.updatedAt = now;
        changed = true;
      }
      return b;
    });

    if (changed) saveBookings(bookings);

    let events = getEvents();
    let evChanged = false;

    events = events.map(e => {
      if (e.status !== 'finished' && endDateTime(e).getTime() < now) {
        e.status = 'finished';
        e.finishedAt = now;
        evChanged = true;
      } else if (e.status === 'finished' && startDateTime(e).getTime() > now) {
        e.status = 'open';
        delete e.finishedAt;
        evChanged = true;
      }
      return e;
    });

    if (evChanged) write(DB.events, events);
  }

  function countReserved(eventId) {
    return getBookings()
      .filter(b => b.eventId === eventId && ['pending', 'approved'].includes(b.status))
      .reduce((n, b) => n + (Number(b.quantity) || 1), 0);
  }

  function available(e) {
      return Math.max(0, (Number(e.capacity) || 30) - countReserved(e.id));
  }

  function effectiveStatus(e) {
    if (e.status === 'finished' || endDateTime(e) < new Date()) return 'finished';
    if (startDateTime(e) <= new Date()) return 'ongoing';
    if (available(e) <= 0) return 'full';
    return 'open';
  }

  // ===== Pembayaran Virtual Account =====
  const PAY_BANKS = {
    bca:     { name: 'BCA',     prefix: '39812' },
    mandiri: { name: 'Mandiri', prefix: '88908' },
    bni:     { name: 'BNI',     prefix: '8810' }
  };

  function makeVA(bankKey) {
    const bank = PAY_BANKS[bankKey];
    const used = getBookings().map(b => b.vaNumber);
    let va;

    do {
      let digits = '';
      while (digits.length < 16 - bank.prefix.length) {
        digits += Math.floor(Math.random() * 10);
      }
      va = bank.prefix + digits;
    } while (used.includes(va));

    return va;
  }

  const formatVA = va => String(va || '').replace(/(\d{4})(?=\d)/g, '$1 ').trim();

  const bankName = b => (PAY_BANKS[b.paymentMethod] || {}).name || b.paymentMethod || 'Bank';

  function clock(ms) {
    const t = Math.max(0, Math.floor(ms / 1000));
    const h = String(Math.floor(t / 3600)).padStart(2, '0');
    const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
    const s = String(t % 60).padStart(2, '0');
    return h + ':' + m + ':' + s;
  }

  function deadlineText(ts) {
    const d = new Date(ts);
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long' }) +
      ' pukul ' +
      d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }

  function eventCard(e) {
    const st = effectiveStatus(e);
    const label = {
      open: 'Pendaftaran dibuka',
      full: 'Kuota penuh',
      ongoing: 'Sedang berlangsung',
      finished: 'Selesai'
    }[st];

    const href = 'detail.html?id=' + encodeURIComponent(e.id);

    return `<article class="event-card flyer-card">
      <a class="flyer-link" href="${href}" aria-label="Lihat detail ${safe(e.title)}">${flyerHTML(e)}</a>
      <div class="event-body">
        <div class="flyer-card-row">
          <span class="badge ${st === 'open' ? 'approved' : st === 'full' ? 'pending' : 'expired'}">${label}</span>
          <span class="price">${money(e.price)}</span>
        </div>
        <h3>${safe(e.title)}</h3>
        <div class="event-meta">
          <span>◷ ${dateID(e.date)}</span>
          <span>${e.start}–${e.end} WIB</span>
        </div>
        <a class="btn btn-primary btn-small btn-block" href="${href}">Lihat detail ↗</a>
      </div>
    </article>`;
  }

  function initHome() {
    const box = $id('featuredEvents');
    if (!box) return;

    const list = getEvents()
      .filter(e => effectiveStatus(e) !== 'finished')
      .slice(0, 3);

    box.innerHTML = list.length
      ? list.map(eventCard).join('')
      : '<div class="empty-state">Belum ada workshop aktif. Silakan cek kembali nanti.</div>';
  }

  function initEvents() {
    const box = $id('allEvents');
    if (!box) return;

    syncSystem();

    let list = getEvents();
    const q = ($id('eventSearch').value || '').toLowerCase();
    const cat = $id('categoryFilter').value;
    const st = $id('statusFilter').value;

    list = list.filter(e =>
      (e.title + ' ' + e.category + ' ' + e.description).toLowerCase().includes(q) &&
      (cat === 'all' || e.category === cat) &&
      (st === 'all' || (st === 'open' ? effectiveStatus(e) === 'open' : effectiveStatus(e) === 'full'))
    );

    $id('eventCount').textContent = `${list.length} workshop ditemukan`;
    box.innerHTML = list.length
      ? list.map(eventCard).join('')
      : '<div class="empty-state">Workshop tidak ditemukan. Coba kata kunci atau filter lain.</div>';

    // Pendengar filter dipasang satu kali saja.
    if (!box.dataset.bound) {
      ['eventSearch', 'categoryFilter', 'statusFilter'].forEach(id =>
        $id(id).addEventListener(id === 'eventSearch' ? 'input' : 'change', () => initEvents())
      );
      box.dataset.bound = '1';
    }
  }

  function initDetail() {
    const box = $id('detailContent');
    if (!box) return;

    const id = new URLSearchParams(location.search).get('id');
    const e = eventById(id);

    if (!e) {
      box.innerHTML = '<div class="empty-state">Workshop tidak ditemukan. <a href="events.html">Kembali ke daftar workshop</a></div>';
      return;
    }

    const st = effectiveStatus(e);
    const online = isOnline(e);
    const sp = speakerParts(e.speaker);
    const initials = sp.name.split(/[ ,]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    const left = available(e);
    const cap = Number(e.capacity) || 30;
    const pct = Math.round((left / cap) * 100);

    const quotaNote = left === 0
      ? 'Tiket sudah habis.'
      : left / cap <= 0.2
        ? 'Hampir penuh, segera amankan tiketmu.'
        : 'Masih tersedia untuk kamu.';

    box.innerHTML = `<div class="detail-top">
      <a class="text-link" href="events.html">← Kembali ke workshop</a>
      <span class="badge ${st === 'open' ? 'approved' : st === 'full' ? 'pending' : 'expired'}">${{ open: 'Pendaftaran dibuka', full: 'Kuota penuh', ongoing: 'Sedang berlangsung', finished: 'Selesai' }[st]}</span>
    </div>
    <div class="detail-layout">
      <div>
        <div class="detail-hero">
          <div class="detail-flyer">${flyerHTML(e)}</div>
          <div class="detail-hero-info">
            <span class="category-pill pill-solid">${safe(e.category)} · ${safe(e.level)}</span>
            <h1>${safe(e.title)}</h1>
            <div class="detail-facts">
              <div><small>TANGGAL</small><b>${dateID(e.date)}</b></div>
              <div><small>WAKTU</small><b>${e.start}–${e.end} WIB</b></div>
              <div><small>${online ? 'PLATFORM' : 'LOKASI'}</small><b>${safe(e.location)}</b></div>
              <div><small>FORMAT</small><b>${online ? 'Online' : 'Tatap muka'}</b></div>
            </div>
          </div>
        </div>
        <section class="detail-section">
          <div class="eyebrow">ABOUT THIS WORKSHOP</div>
          <h2>Tentang workshop</h2>
          <p>${safe(e.description)}</p>
        </section>
        <section class="detail-section">
          <div class="eyebrow">MEET THE SPEAKER</div>
          <h2>Pemateri</h2>
          <div class="speaker-row">
            <div class="speaker-avatar">${safe(initials)}</div>
            <div>
              <b>${safe(sp.name)}</b>
              ${sp.role ? `<span>${safe(sp.role)}</span>` : ''}
            </div>
          </div>
        </section>
        <section class="detail-section">
          <div class="eyebrow">EVENT SCHEDULE</div>
          <h2>Jadwal materi</h2>
          <div class="rundown-list">
            ${(e.rundown || []).map(r => `
              <div class="rundown-row">
                <b>${safe(r.time)}</b>
                <span>${safe(r.activity)}</span>
              </div>`).join('') || '<p class="muted">Jadwal materi belum tersedia.</p>'}
          </div>
          <p class="muted" style="font-size:.78rem;margin-top:14px">${online
            ? 'Kegiatan berlangsung secara online. Tautan meeting tersedia di e-ticket setelah pembayaran lunas.'
            : 'Nomor kursi tersedia pada e-ticket setelah pembayaran lunas.'}</p>
        </section>
      </div>
      <aside class="detail-sidebar">
        <div class="eyebrow">WORKSHOP PASS</div>
        <div class="price">${money(e.price)}</div>
        <p class="muted">per peserta</p>
        <div class="quota-box">
          <div class="quota-top"><span>Tiket tersedia</span><b>${left} tiket</b></div>
          <div class="quota-bar"><i style="width:${pct}%"></i></div>
          <small>${quotaNote}</small>
        </div>
        ${st === 'open'
          ? `<a class="btn btn-primary btn-block" href="booking.html?id=${encodeURIComponent(e.id)}">Pesan tiket ↗</a>`
          : `<button class="btn btn-outline btn-block" disabled>${st === 'full' ? 'Tiket sudah habis' : 'Pendaftaran ditutup'}</button>`}
        <p class="muted" style="font-size:.7rem;margin:14px 0 0">Maksimal 2 tiket per transaksi. Pesanan yang belum dibayar akan kedaluwarsa setelah 24 jam.</p>
      </aside>
    </div>`;
  }

  function initRegister() {
    const form = $id('registerForm');
    if (!form) return;

    // Jika sudah login, langsung buka dashboard.
    const loggedIn = session();
    if (loggedIn) {
      location.replace(loggedIn.role === 'admin' ? 'admin.html' : 'participant.html');
      return;
    }

    form.addEventListener('submit', e => {
      e.preventDefault();

      const name = $id('regName').value.trim();
      const email = $id('regEmail').value.trim().toLowerCase();
      const phone = $id('regPhone').value.trim();
      const pass = $id('regPassword').value;
      const confirm = $id('regConfirm').value;
      const msg = $id('registerMessage');

      const users = read(DB.users);

      let error = '';

      if (name.length < 3) error = 'Nama lengkap minimal 3 karakter.';
      else if (users.some(u => u.email.toLowerCase() === email)) {
        error = 'Email ini sudah terdaftar. Silakan masuk menggunakan akun yang sudah ada.';
      }
      else if (pass.length < 6) error = 'Password minimal 6 karakter.';
      else if (pass !== confirm) error = 'Konfirmasi password tidak sama.';
      else if (!$id('agreeTerms').checked) error = 'Silakan setujui syarat pendaftaran.';

      if (error) {
        msg.className = 'form-message error';
        msg.textContent = error;
        return;
      }

      const user = {
        id: uid('USR'),
        name,
        email,
        phone,
        password: pass,
        role: 'participant',
        createdAt: Date.now()
      };

      users.push(user);
      write(DB.users, users);

      // Langsung membuat sesi login setelah akun berhasil dibuat.
      setSession(user);

      msg.className = 'form-message success';
      msg.textContent = 'Pendaftaran berhasil! Mengarahkan ke akun kamu...';

      setTimeout(() => {
        location.replace('participant.html');
      }, 700);
    });
  }

  // ===== Lupa password (verifikasi data akun, lalu buat password baru) =====
  function initForgotPassword() {
    const modal = $id('forgotModal');
    if (!modal) return;

    const step1 = $id('forgotStep1');
    const step2 = $id('forgotStep2');
    const msg = $id('forgotMessage');
    let targetId = null;

    // 08123... dan +62 812... dianggap sama.
    const normPhone = p => {
      let d = String(p || '').replace(/\D/g, '');
      if (d.startsWith('62')) d = '0' + d.slice(2);
      return d;
    };

    const say = (type, text) => {
      msg.className = 'form-message ' + type;
      msg.textContent = text;
    };

    const swap = (from, to) => {
      if (window.jQuery) {
        jQuery(from).hide();
        jQuery(to).fadeIn(200);
      } else {
        from.style.display = 'none';
        to.style.display = '';
      }
    };

    const open = () => {
      targetId = null;
      step1.reset();
      step2.reset();
      step1.style.display = '';
      step2.style.display = 'none';
      say('', '');
      modal.classList.add('open');
      $id('forgotEmail').value = $id('loginEmail').value.trim();
      $id('forgotEmail').focus();
    };

    const close = () => modal.classList.remove('open');

    $id('openForgot').addEventListener('click', e => {
      e.preventDefault();
      open();
    });
    $id('closeForgot').addEventListener('click', close);
    $id('cancelForgot').addEventListener('click', close);
    $id('cancelForgot2').addEventListener('click', close);
    modal.addEventListener('click', ev => {
      if (ev.target === modal) close();
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') close();
    });

    // Langkah 1: cocokkan email dengan WhatsApp (peserta) atau kode pemulihan (admin).
    step1.addEventListener('submit', ev => {
      ev.preventDefault();

      const email = $id('forgotEmail').value.trim().toLowerCase();
      const proof = $id('forgotProof').value.trim();
      const user = read(DB.users).find(u => u.email.toLowerCase() === email);

      let valid = false;

      if (user) {
        valid = user.role === 'admin'
          ? proof.toUpperCase() === String(user.recoveryCode || '').toUpperCase()
          : normPhone(proof) !== '' && normPhone(proof) === normPhone(user.phone);
      }

      if (!valid) {
        say('error', 'Data tidak cocok. Periksa kembali email dan nomor WhatsApp (atau kode pemulihan admin).');
        return;
      }

      targetId = user.id;
      say('success', 'Data cocok. Silakan buat password baru.');
      swap(step1, step2);
    });

    // Langkah 2: simpan password baru.
    step2.addEventListener('submit', ev => {
      ev.preventDefault();

      const pass = $id('forgotNew').value;
      const confirm = $id('forgotConfirm').value;

      if (pass.length < 6) return say('error', 'Password baru minimal 6 karakter.');
      if (pass !== confirm) return say('error', 'Konfirmasi password tidak sama.');

      const users = read(DB.users);
      const idx = users.findIndex(u => u.id === targetId);
      if (idx < 0) return say('error', 'Akun tidak ditemukan. Ulangi dari awal.');

      users[idx].password = pass;
      write(DB.users, users);

      say('success', 'Password berhasil diganti. Silakan masuk dengan password baru.');

      setTimeout(() => {
        close();
        $id('loginEmail').value = users[idx].email;
        $id('loginPassword').value = '';
        $id('loginPassword').focus();

        const lm = $id('loginMessage');
        lm.className = 'form-message success';
        lm.textContent = 'Password diperbarui. Silakan masuk.';
      }, 1200);
    });
  }

  function initLogin() {
    const form = $id('loginForm');
    if (!form) return;

    initForgotPassword();

    // Sesi lama yang akunnya sudah tidak ada dibersihkan.
    const s = session();
    if (s && !currentUser()) localStorage.removeItem(DB.session);

    // Jika sesi masih aktif, langsung ke dashboard sesuai peran.
    if (s && currentUser()) {
      location.replace(s.role === 'admin' ? 'admin.html' : 'participant.html');
      return;
    }

    form.addEventListener('submit', e => {
      e.preventDefault();

      const email = $id('loginEmail').value.trim().toLowerCase();
      const pass = $id('loginPassword').value;
      const msg = $id('loginMessage');

      const user = read(DB.users).find(u =>
        u.email.toLowerCase() === email &&
        u.password === pass
      );

      if (!user) {
        msg.className = 'form-message error';
        msg.textContent = 'Email atau password salah. Periksa kembali data akun kamu.';
        return;
      }

      setSession(user);

      msg.className = 'form-message success';
      msg.textContent = 'Berhasil masuk. Mengarahkan ke akun kamu...';

      setTimeout(() => {
        location.replace(user.role === 'admin' ? 'admin.html' : 'participant.html');
      }, 500);
    });
  }

  function requireRole(role) {
    const s = session();

    if (!s || s.role !== role) {
      location.href = 'login.html';
      return null;
    }

    // Ambil data lengkap pengguna (nama, email, dll), bukan hanya data sesi.
    const u = currentUser();

    if (!u) {
      localStorage.removeItem(DB.session);
      location.href = 'login.html';
      return null;
    }

    return u;
  }

  function logout() {
    localStorage.removeItem(DB.session);
    location.href = 'index.html';
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat pagi';
    if (h < 15) return 'Selamat siang';
    if (h < 18) return 'Selamat sore';
    return 'Selamat malam';
  }

  function timeLeftText(ms) {
    const totalMin = Math.max(0, Math.floor(ms / 60000));
    const d = Math.floor(totalMin / 1440);
    const h = Math.floor((totalMin % 1440) / 60);
    const m = totalMin % 60;

    if (d > 0) return d + ' hari ' + h + ' jam';
    return h + ' jam ' + m + ' menit';
  }

  function initParticipant() {
    const u = requireRole('participant');
    if (!u) return;

    $id('greetText').textContent = greeting();
    $id('participantName').textContent = u.name.split(' ')[0];

    const modal = $id('profileModal');
    const msg = $id('profileMessage');
    const closeModal = () => modal.classList.remove('open');

    function renderProfile(user) {
      const joined = user.createdAt
        ? new Date(user.createdAt).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })
        : '-';

      $id('profileCard').innerHTML = `
        <div class="profile-top">
          <div class="avatar avatar-xl">${safe(user.name.charAt(0).toUpperCase())}</div>
          <div>
            <h3>${safe(user.name)}</h3>
            <em class="role-pill">PESERTA</em>
          </div>
        </div>
        <div class="profile-rows">
          <div><span>Email</span><b>${safe(user.email)}</b></div>
          <div><span>WhatsApp</span><b>${safe(user.phone)}</b></div>
          <div><span>Bergabung</span><b>${joined}</b></div>
        </div>
        <button type="button" class="btn btn-outline btn-block" id="editProfileBtn">Ubah profil</button>`;

      $id('editProfileBtn').addEventListener('click', openProfileModal);
    }

    function openProfileModal() {
      const cur = currentUser();
      if (!cur) return;

      $id('profName').value = cur.name;
      $id('profEmail').value = cur.email;
      $id('profPhone').value = cur.phone || '';
      $id('profOldPass').value = '';
      $id('profNewPass').value = '';
      $id('profConfirmPass').value = '';

      msg.className = 'form-message';
      msg.textContent = '';
      modal.classList.add('open');
    }

    $id('closeProfile').addEventListener('click', closeModal);
    $id('cancelProfile').addEventListener('click', closeModal);
    modal.addEventListener('click', ev => {
      if (ev.target === modal) closeModal();
    });
    document.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') closeModal();
    });

    $id('profileForm').addEventListener('submit', ev => {
      ev.preventDefault();

      const fail = text => {
        msg.className = 'form-message error';
        msg.textContent = text;
      };

      const users = read(DB.users);
      const idx = users.findIndex(x => x.id === u.id);
      if (idx < 0) return fail('Akun tidak ditemukan. Silakan masuk kembali.');

      const name = $id('profName').value.trim();
      const phone = $id('profPhone').value.trim();
      const oldPass = $id('profOldPass').value;
      const newPass = $id('profNewPass').value;
      const confirm = $id('profConfirmPass').value;

      if (name.length < 3) return fail('Nama lengkap minimal 3 karakter.');

      if (oldPass || newPass || confirm) {
        if (oldPass !== users[idx].password) return fail('Password lama tidak sesuai.');
        if (newPass.length < 6) return fail('Password baru minimal 6 karakter.');
        if (newPass !== confirm) return fail('Konfirmasi password baru tidak sama.');
        users[idx].password = newPass;
      }

      users[idx].name = name;
      users[idx].phone = phone;
      write(DB.users, users);

      msg.className = 'form-message success';
      msg.textContent = 'Profil berhasil diperbarui.';

      setTimeout(() => location.reload(), 700);
    });

    renderProfile(u);
    renderParticipant(u);

    // Hitung mundur pembayaran berjalan tiap detik.
    setInterval(() => {
      document.querySelectorAll('.pay-timer[data-expires]').forEach(el => {
        const left = Number(el.dataset.expires) - Date.now();

        if (left <= 0) {
          const cur = currentUser();
          if (cur) renderParticipant(cur);
          return;
        }

        el.textContent = '⏱ ' + clock(left);
      });
    }, 1000);

    // Tombol salin nomor Virtual Account.
    document.addEventListener('click', async ev => {
      const btn = ev.target.closest('[data-copy]');
      if (!btn) return;

      try {
        await navigator.clipboard.writeText(btn.dataset.copy);
        btn.textContent = 'Tersalin ✓';
        btn.classList.add('done');
      } catch {
        btn.textContent = 'Salin manual';
      }

      setTimeout(() => {
        btn.textContent = 'Salin';
        btn.classList.remove('done');
      }, 1800);
    });
  }

  function statusBadge(status) {
    return `<span class="badge ${status}">${({ pending: 'Menunggu pembayaran', approved: 'Lunas', rejected: 'Ditolak', expired: 'Kedaluwarsa' })[status] || status}</span>`;
  }

  function renderParticipant(u) {
    syncSystem();

    const now = Date.now();
    const mine = getBookings().filter(b => b.userId === u.id);
    const withEvent = mine
      .map(b => ({ b, e: eventById(b.eventId) }))
      .filter(x => x.e);

    const active = withEvent.filter(x => effectiveStatus(x.e) !== 'finished');
    const history = withEvent.filter(x => effectiveStatus(x.e) === 'finished');

    const upcoming = active
      .filter(x => x.b.status === 'approved')
      .sort((a, c) => startDateTime(a.e) - startDateTime(c.e));

    const toPay = active
      .filter(x => x.b.status === 'pending' && x.b.vaNumber && x.b.expiresAt > now)
      .sort((a, c) => c.b.createdAt - a.b.createdAt);

    const pendingCount = mine.filter(b => b.status === 'pending').length;
    const doneCount = history.filter(x => x.b.status === 'approved').length;

    // Kartu ringkasan.
    $id('participantStats').innerHTML = `
      <div class="summary-card"><span>Total pesanan</span><strong>${mine.length}</strong></div>
      <div class="summary-card"><span>Tiket aktif</span><strong>${upcoming.length}</strong></div>
      <div class="summary-card"><span>Menunggu pembayaran</span><strong>${pendingCount}</strong></div>
      <div class="summary-card"><span>Workshop selesai</span><strong>${doneCount}</strong></div>
    `;

    // Kartu pembayaran (Virtual Account + hitung mundur).
    $id('payNow').innerHTML = toPay.map(({ b, e }) => {
      const amount = b.amount != null ? b.amount : e.price * (b.quantity || 1);

      return `
        <div class="pay-card">
          <div class="pay-card-top">
            <span class="next-label">SELESAIKAN PEMBAYARAN</span>
            <span class="pay-timer" data-expires="${b.expiresAt}">⏱ ${clock(b.expiresAt - now)}</span>
          </div>
          <h3>${safe(e.title)}</h3>
          <p class="pay-sub">Bayar sebelum ${deadlineText(b.expiresAt)} · ${b.quantity} tiket</p>
          <div class="va-box">
            <div>
              <small>Nomor Virtual Account ${safe(bankName(b))}</small>
              <strong>${formatVA(b.vaNumber)}</strong>
            </div>
            <button type="button" class="copy-btn" data-copy="${safe(b.vaNumber)}">Salin</button>
          </div>
          <div class="pay-card-foot">
            <span>Total pembayaran</span>
            <b>${money(amount)}</b>
          </div>
          <p class="pay-hint">Bayar lewat ATM, m-banking, atau internet banking. Status berubah menjadi Lunas setelah pembayaran dikonfirmasi.</p>
        </div>`;
    }).join('');

    // Workshop berikutnya.
    const next = upcoming[0];

    if (next) {
      const { b, e } = next;
      const diff = startDateTime(e).getTime() - now;
      const count = diff > 0 ? '⏱ ' + timeLeftText(diff) + ' lagi' : '● Sedang berlangsung';

      $id('nextWorkshop').innerHTML = `
        <div class="next-card">
          <div class="next-top">
            <span class="next-label">WORKSHOP BERIKUTNYA</span>
            <span class="next-count">${count}</span>
          </div>
          <h2>${safe(e.title)}</h2>
          <div class="next-meta">
            <span>◷ ${dateID(e.date)} · ${e.start}–${e.end} WIB</span>
            <span>◉ ${safe(e.location)}</span>
            ${isOnline(e) ? '' : `<span>▣ Kursi ${safe((b.seats || []).join(', ') || '-')}</span>`}
          </div>
          <div>
            <a class="btn btn-primary btn-small" href="ticket.html?id=${encodeURIComponent(b.id)}">Lihat e-ticket ↗</a>
          </div>
        </div>`;
    } else {
      $id('nextWorkshop').innerHTML = `
        <div class="next-card empty">
          <div class="next-top"><span class="next-label">WORKSHOP BERIKUTNYA</span></div>
          <h2>Belum ada jadwal workshop</h2>
          <p>Buka menu <b>Workshop</b> untuk memilih kelas. Tiket yang sudah lunas akan muncul di sini lengkap dengan hitung mundur.</p>
        </div>`;
    }

    // Daftar pesanan.
    const row = ({ b, e }) => {
      const amount = b.amount != null ? b.amount : e.price * (b.quantity || 1);

      const note = b.status === 'pending' && b.expiresAt
        ? `<p class="booking-note">⏱ Bayar sebelum ${deadlineText(b.expiresAt)}</p>`
        : '';

      const reason = b.status === 'rejected' && b.rejectReason
        ? `<p class="booking-note bad">Alasan: ${safe(b.rejectReason)}</p>`
        : '';

      return `<article class="booking-item">
        <div>
          <h3>${safe(e.title)}</h3>
          <p>${dateID(e.date)} · ${e.start}–${e.end} · ${safe(e.location)}</p>
          <p>Kode ${safe(b.code)} · ${b.quantity} tiket · ${money(amount)}</p>
          <div style="margin-top:9px">${statusBadge(b.status)}</div>
          ${note}${reason}
        </div>
        <div class="booking-actions">
          ${b.status === 'approved'
            ? `<a class="btn btn-primary btn-small" href="ticket.html?id=${encodeURIComponent(b.id)}">Lihat e-ticket ↗</a>`
            : ''}
        </div>
      </article>`;
    };

    const render = (arr, empty) => arr.length
      ? arr.map(row).join('')
      : `<div class="empty-state">${empty}</div>`;

    $id('myBookings').innerHTML = render(active, 'Belum ada pesanan aktif.');
    $id('myHistory').innerHTML = render(history, 'Belum ada riwayat workshop.');
  }

  function initBooking() {
    const box = $id('bookingContent');
    if (!box) return;

    const u = requireRole('participant');
    if (!u) return;

    const id = new URLSearchParams(location.search).get('id');
    const e = eventById(id);

    if (!e || effectiveStatus(e) !== 'open') {
      box.innerHTML = '<div class="empty-state">Workshop tidak tersedia atau pendaftarannya sudah ditutup. <a href="events.html">Pilih workshop lain</a></div>';
      return;
    }

    if (available(e) <= 0) {
      box.innerHTML = '<div class="empty-state">Maaf, tiket workshop sudah habis.</div>';
      return;
    }

    const methodCards = Object.entries(PAY_BANKS).map(([key, m], i) => `
      <label class="pay-method${i === 0 ? ' active' : ''}">
        <input type="radio" name="payMethod" value="${key}"${i === 0 ? ' checked' : ''}>
        <span class="bank-logo ${key}">${m.name.toUpperCase()}</span>
        <span>${m.name} Virtual Account<small>ATM, m-banking, internet banking</small></span>
      </label>`).join('');

    box.innerHTML = `<div class="page-intro">
      <div class="eyebrow">SECURE YOUR SEAT</div>
      <h1>Pesan <span>tiket workshop.</span></h1>
      <p>Pastikan data peserta sudah benar sebelum membuat pesanan.</p>
    </div>
    <div class="booking-layout">
      <section class="booking-form-card">
        <h2>Data pemesan</h2>
        <p class="muted">Data akun digunakan sebagai identitas utama peserta.</p>
        <form id="bookingForm" class="form-stack">
          <label>Nama lengkap
            <input id="bookName" value="${safe(u.name)}" required minlength="3">
          </label>
          <label>Email
            <input id="bookEmail" type="email" value="${safe(u.email)}" required readonly>
          </label>
          <label>Nomor WhatsApp
            <input id="bookPhone" value="${safe(u.phone)}" required pattern="[0-9+ -]{9,16}">
          </label>
          <label>Jumlah tiket
            <select id="bookQty">
              <option value="1">1 tiket</option>
              <option value="2">2 tiket</option>
            </select>
          </label>

          <div class="pay-section">
            <div class="pay-head">
              <h3>Metode pembayaran</h3>
              <span class="pay-deadline">⏱ Batas bayar 24 jam</span>
            </div>

            <div class="pay-methods">${methodCards}</div>

            <div class="pay-total">
              <span>Total pembayaran</span>
              <strong id="payTotal">${money(e.price)}</strong>
            </div>

            <ol class="pay-steps">
              <li>Buat pesanan, nomor Virtual Account langsung dibuat untukmu.</li>
              <li>Bayar lewat ATM, m-banking, atau internet banking sebelum batas waktu.</li>
              <li>Setelah pembayaran dikonfirmasi, status menjadi Lunas dan e-ticket terbit.</li>
            </ol>
          </div>

          <label class="check-row">
            <input type="checkbox" id="bookAgree" required>
            Saya memastikan data benar dan memahami batas pembayaran 24 jam.
          </label>
          <button class="btn btn-primary btn-block" type="submit">Buat pesanan ↗</button>
          <div id="bookingMessage" class="form-message"></div>
        </form>
      </section>
      <aside class="booking-summary">
        <div class="eyebrow">ORDER SUMMARY</div>
        <h3>${safe(e.title)}</h3>
        <p class="muted">${dateID(e.date)} · ${e.start}–${e.end} WIB</p>
        <div class="summary-line"><span>Harga tiket</span><b>${money(e.price)}</b></div>
        <div class="summary-line"><span>Jumlah tiket</span><b id="sumQty">1 tiket</b></div>
        <div class="summary-line"><span>Biaya admin</span><b>Rp0</b></div>
        <div class="summary-line total"><span>Total</span><b id="bookingTotal">${money(e.price)}</b></div>
        <p class="muted" style="font-size:.72rem;margin-top:16px">Maksimal 2 tiket per transaksi. Pesanan yang belum dibayar akan kedaluwarsa setelah 24 jam.</p>
      </aside>
    </div>`;

    const qty = $id('bookQty');
    const msg = $id('bookingMessage');

    const showError = text => {
      msg.className = 'form-message error';
      msg.textContent = text;
    };

    // Total ikut berubah saat jumlah tiket diganti.
    qty.addEventListener('change', () => {
      const n = Number(qty.value);
      const total = money(e.price * n);
      $id('bookingTotal').textContent = total;
      $id('payTotal').textContent = total;
      $id('sumQty').textContent = n + ' tiket';
    });

    // Kartu bank yang dipilih diberi tanda.
    document.querySelectorAll('input[name="payMethod"]').forEach(radio => {
      radio.addEventListener('change', () => {
        document.querySelectorAll('.pay-method').forEach(card => {
          card.classList.toggle('active', card.contains(radio) && radio.checked);
        });
      });
    });

    $id('bookingForm').addEventListener('submit', ev => {
      ev.preventDefault();
      syncSystem();

      const quantity = Number(qty.value);

      if (quantity > available(e)) {
        showError('Tiket tidak mencukupi. Silakan kurangi jumlah tiket.');
        return;
      }

      if (!e || effectiveStatus(e) !== 'open') {
        showError('Pendaftaran sudah ditutup.');
        return;
      }

      const bookings = getBookings();

      if (bookings.some(b =>
        b.eventId === e.id &&
        b.userId === u.id &&
        ['pending', 'approved'].includes(b.status)
      )) {
        showError('Kamu sudah memiliki pesanan aktif untuk workshop ini.');
        return;
      }

      const bankKey = document.querySelector('input[name="payMethod"]:checked').value;

      const b = {
        id: uid('ORD'),
        code: uid('TECH'),
        eventId: e.id,
        userId: u.id,
        participantName: $id('bookName').value.trim(),
        participantEmail: u.email,
        participantPhone: $id('bookPhone').value.trim(),
        quantity,
        amount: e.price * quantity,
        paymentMethod: bankKey,
        vaNumber: makeVA(bankKey),
        status: 'pending',
        createdAt: Date.now(),
        expiresAt: Date.now() + 24 * 60 * 60 * 1000
      };

      bookings.push(b);
      saveBookings(bookings);
      location.href = 'participant.html';
    });
  }

  function initTicket() {
    const box = $id('ticketContent');
    if (!box) return;

    const u = requireRole('participant');
    if (!u) return;

    const id = new URLSearchParams(location.search).get('id');
    const b = bookingById(id);
    const e = b && eventById(b.eventId);

    if (!b || !e || b.userId !== u.id || b.status !== 'approved') {
      box.innerHTML = '<div class="empty-state">E-ticket belum tersedia. E-ticket terbit setelah pembayaran dikonfirmasi lunas.</div>';
      return;
    }

    const online = isOnline(e);
    const sp = speakerParts(e.speaker);
    const hasLink = /^https?:\/\//i.test(e.meetingLink || '');

    const accessBlock = online
      ? `<div class="seat-number online">
          <span>AKSES WORKSHOP ONLINE</span>
          <strong>${safe(e.location)}</strong>
          ${hasLink
            ? `<a class="btn btn-primary btn-small" href="${safe(e.meetingLink)}" target="_blank" rel="noopener">Buka tautan meeting ↗</a>`
            : '<small>Tautan meeting akan dikirim ke email dan WhatsApp peserta sebelum acara dimulai.</small>'}
        </div>`
      : `<div class="seat-number">
          <span>YOUR SEAT NUMBER</span>
          <strong>${safe((b.seats || []).join(', '))}</strong>
        </div>`;

    box.innerHTML = `<div class="detail-top">
      <a class="text-link" href="participant.html">← Dashboard peserta</a>
      <button class="btn btn-outline btn-small ticket-actions" onclick="window.print()">Cetak tiket ⎙</button>
    </div>
    <div class="ticket-card">
      <div class="ticket-head">
        <div class="eyebrow">OFFICIAL WORKSHOP PASS</div>
        <h2>${safe(e.title)}</h2>
        <p style="color:#aab4cc;margin:0">TECHNOVA · Learn, Build, Connect</p>
      </div>
      <div class="ticket-body">
        <div class="ticket-code">${safe(b.code)}</div>
        <p class="muted">Kode pemesanan resmi</p>
        <div class="ticket-details">
          <div><span>NAMA PESERTA</span><b>${safe(b.participantName)}</b></div>
          <div><span>TANGGAL</span><b>${dateID(e.date)}</b></div>
          <div><span>${online ? 'PLATFORM' : 'LOKASI'}</span><b>${safe(e.location)}</b></div>
          <div><span>WAKTU</span><b>${e.start}–${e.end} WIB</b></div>
          <div><span>PEMATERI</span><b>${safe(sp.name)}</b></div>
          <div><span>JUMLAH TIKET</span><b>${b.quantity} tiket</b></div>
        </div>
        ${accessBlock}
        <section class="detail-section">
          <div class="eyebrow">EVENT TIMELINE</div>
          <h2>Rundown kegiatan</h2>
          <div class="rundown-list">
            ${(e.rundown || []).map(r => `
              <div class="rundown-row">
                <b>${safe(r.time)}</b>
                <span>${safe(r.activity)}</span>
              </div>
            `).join('')}
          </div>
        </section>
        <p class="muted" style="font-size:.72rem;margin:20px 0 0">${online
          ? 'Gunakan e-ticket ini sebagai bukti pendaftaran. Masuk ke ruang meeting dengan nama yang sama seperti nama peserta.'
          : 'Tunjukkan e-ticket ini kepada panitia saat check-in. Nomor kursi berlaku untuk workshop ini saja.'}</p>
      </div>
    </div>`;
  }

    function seatNumbers(eventId, quantity) {
    const cap = Number(eventById(eventId)?.capacity) || 30;

    const used = getBookings()
      .filter(b => b.eventId === eventId && b.status === 'approved')
      .flatMap(b => b.seats || []);

    const seats = [];

    for (let i = 1; seats.length < quantity && i <= cap; i++) {
      const seat = 'A' + String(i).padStart(2, '0');
      if (!used.includes(seat)) seats.push(seat);
    }

    return seats;
  }

  // Flyer yang sedang diatur di formulir admin ('' = memakai flyer otomatis).
  let adminFlyer = '';

  function showFlyerPreview() {
    const box = $id('flyerPreview');
    if (!box) return;

    box.innerHTML = adminFlyer
      ? `<img src="${safe(adminFlyer)}" alt="Pratinjau flyer">`
      : '<span>Flyer otomatis</span>';

    $id('removeFlyerBtn').style.display = adminFlyer ? '' : 'none';
  }

  function toggleMeetingField() {
    $id('meetingLinkWrap').style.display = $id('eventFormat').value === 'online' ? '' : 'none';
  }

   function initAdmin() {
    const u = requireRole('admin');
    if (!u) return;

    $id('adminLogout').addEventListener('click', logout);

    document.querySelectorAll('[data-admin-tab]').forEach(el =>
      el.addEventListener('click', () => showAdminTab(el.dataset.adminTab))
    );

    document.querySelectorAll('[data-open-event-modal]').forEach(el =>
      el.addEventListener('click', () => openEventModal())
    );

    document.querySelectorAll('[data-close-modal]').forEach(el =>
      el.addEventListener('click', closeEventModal)
    );

    document.querySelectorAll('[data-close-booking-modal]').forEach(el =>
      el.addEventListener('click', closeBookingModal)
    );

    $id('bookingFilter').addEventListener('change', renderAdminBookings);
    $id('eventForm').addEventListener('submit', saveEventForm);
    $id('editBookingForm').addEventListener('submit', saveBookingEdit);
    $id('eventFormat').addEventListener('change', toggleMeetingField);

    // Daftar sesi rundown: tambah dan hapus baris.
    $id('addRundownRow').addEventListener('click', () => addRundownRow());

    $id('rundownRows').addEventListener('click', ev => {
      const btn = ev.target.closest('.rd-remove');
      if (!btn) return;

      const rows = $id('rundownRows');

      if (rows.children.length > 1) {
        btn.closest('.rundown-edit-row').remove();
      } else {
        // Baris terakhir hanya dikosongkan.
        rows.querySelectorAll('input').forEach(i => { i.value = ''; });
      }
    });

    // Unggah flyer: gambar dikecilkan otomatis.
    $id('eventFlyerFile').addEventListener('change', async ev => {
      const file = ev.target.files[0];
      if (!file) return;

      if (!file.type.startsWith('image/')) {
        alert('File flyer harus berupa gambar (JPG atau PNG).');
        ev.target.value = '';
        return;
      }

      try {
        adminFlyer = await compressImage(file);
        showFlyerPreview();
      } catch {
        alert('Gambar tidak dapat dibaca. Coba file lain.');
      }
    });

    $id('removeFlyerBtn').addEventListener('click', () => {
      adminFlyer = '';
      $id('eventFlyerFile').value = '';
      showFlyerPreview();
    });

    renderAdmin();
  }

  function showAdminTab(tab) {
    document.querySelectorAll('.admin-panel').forEach(p => p.classList.remove('active'));
    $id('panel-' + tab)?.classList.add('active');

    document.querySelectorAll('.side-link').forEach(a =>
      a.classList.toggle('active', a.dataset.adminTab === tab)
    );

    $id('adminPageTitle').textContent = ({
      overview: 'Overview',
      events: 'Kelola workshop',
      bookings: 'Pesanan peserta',
      settings: 'Pengaturan sistem'
    })[tab] || 'Overview';

    if (tab === 'events') renderAdminEvents();
    if (tab === 'bookings') renderAdminBookings();
  }

  function renderAdmin() {
    syncSystem();

    const ev = getEvents();
    const bs = getBookings();

    $id('adminStats').innerHTML = `
      <div class="summary-card"><span>Total workshop</span><strong>${ev.length}</strong></div>
      <div class="summary-card"><span>Total pemesanan</span><strong>${bs.length}</strong></div>
      <div class="summary-card"><span>Menunggu pembayaran</span><strong>${bs.filter(b => b.status === 'pending').length}</strong></div>
      <div class="summary-card"><span>Tiket lunas</span><strong>${bs.filter(b => b.status === 'approved').reduce((n, b) => n + b.quantity, 0)}</strong></div>
    `;

    $id('overviewEvents').innerHTML = ev
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 4)
      .map(e => `
        <div class="mini-event">
          <div>
            <b>${safe(e.title)}</b>
            <small>${dateID(e.date)} · ${effectiveStatus(e)}</small>
          </div>
          <b>${countReserved(e.id)}/${Number(e.capacity) || 30}</b>
        </div>
      `).join('') || '<div class="empty-state">Belum ada workshop.</div>';

    $id('overviewBookings').innerHTML = bs
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 4)
      .map(b => `
        <div class="mini-booking">
          <div>
            <b>${safe(b.participantName)}</b>
            <small>${safe(eventById(b.eventId)?.title || 'Event dihapus')}</small>
          </div>
          ${statusBadge(b.status)}
        </div>
      `).join('') || '<div class="empty-state">Belum ada pesanan.</div>';

    renderAdminEvents();
    renderAdminBookings();
  }

  function renderAdminEvents() {
    const box = $id('adminEvents');
    if (!box) return;

    const ev = getEvents()
      .slice()
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    box.innerHTML = ev.length
      ? ev.map(e => `
        <article class="admin-event-row">
          <div>
            <span class="badge ${effectiveStatus(e) === 'open' ? 'approved' : effectiveStatus(e) === 'full' ? 'pending' : 'expired'}">
              ${{ open: 'Pendaftaran dibuka', full: 'Kuota penuh', ongoing: 'Berlangsung', finished: 'Selesai' }[effectiveStatus(e)]}
            </span>
            <h3>${safe(e.title)}</h3>
            <p>${dateID(e.date)} · ${e.start}–${e.end} WIB · ${safe(e.location)} · ${isOnline(e) ? 'Online' : 'Tatap muka'}</p>
            <p>${countReserved(e.id)} dari ${Number(e.capacity) || 30} kuota terpakai · ${getBookings().filter(b => b.eventId === e.id && b.status === 'approved').length} pesanan lunas</p>
          </div>
          <div class="admin-row-actions">
            <button class="icon-btn" data-edit-event="${e.id}">Edit</button>
            <button class="icon-btn danger" data-delete-event="${e.id}">Hapus</button>
          </div>
        </article>
      `).join('')
      : '<div class="empty-state">Belum ada workshop. Klik “Buat workshop” untuk menambahkan event pertama.</div>';

    box.querySelectorAll('[data-edit-event]').forEach(btn =>
      btn.addEventListener('click', () => openEventModal(btn.dataset.editEvent))
    );

    box.querySelectorAll('[data-delete-event]').forEach(btn =>
      btn.addEventListener('click', () => deleteEvent(btn.dataset.deleteEvent))
    );
  }

  function renderAdminBookings() {
    const body = $id('adminBookingRows');
    if (!body) return;

    const filter = $id('bookingFilter').value;

    const all = getBookings()
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .filter(b => filter === 'all' || b.status === filter);

    body.innerHTML = all.length
      ? all.map(b => {
          const e = eventById(b.eventId);

          return `<tr>
            <td>
              <b>${safe(b.participantName)}</b><br>
              <small>${safe(b.participantEmail)}<br>${safe(b.participantPhone)}</small>
            </td>
            <td>
              ${safe(e?.title || 'Event dihapus')}<br>
              <small>${e ? dateID(e.date) : ''}</small>
            </td>
            <td>${b.quantity} tiket<br><small>${money(b.amount)}</small></td>
            <td>${b.vaNumber
              ? `<b>${safe(bankName(b))} VA</b><br><small>${formatVA(b.vaNumber)}</small>`
              : safe(b.paymentProof || '—')}</td>
            <td>${statusBadge(b.status)}</td>
            <td>
              <div class="table-actions">
                ${b.status === 'pending' ? `
                  <button class="icon-btn" data-approve="${b.id}">Konfirmasi lunas</button>
                  <button class="icon-btn danger" data-reject="${b.id}">Tolak</button>
                ` : ''}
                <button class="icon-btn" data-edit-booking="${b.id}">Edit</button>
                <button class="icon-btn danger" data-delete-booking="${b.id}">Hapus</button>
              </div>
            </td>
          </tr>`;
        }).join('')
      : '<tr><td colspan="6"><div class="empty-state">Belum ada pesanan dengan status ini.</div></td></tr>';

    body.querySelectorAll('[data-approve]').forEach(btn =>
      btn.addEventListener('click', () => approveBooking(btn.dataset.approve))
    );

    body.querySelectorAll('[data-reject]').forEach(btn =>
      btn.addEventListener('click', () => rejectBooking(btn.dataset.reject))
    );

    body.querySelectorAll('[data-edit-booking]').forEach(btn =>
      btn.addEventListener('click', () => openBookingEdit(btn.dataset.editBooking))
    );

    body.querySelectorAll('[data-delete-booking]').forEach(btn =>
      btn.addEventListener('click', () => deleteBooking(btn.dataset.deleteBooking))
    );
  }

  function approveBooking(id) {
    const bs = getBookings();
    const b = bs.find(x => x.id === id);
    const e = b && eventById(b.eventId);

    if (!b || !e || b.status !== 'pending') return;

    if (new Date() > endDateTime(e)) {
      alert('Workshop sudah selesai. Pesanan tidak dapat dikonfirmasi.');
      return;
    }

    if (!confirm('Konfirmasi bahwa pembayaran ' + b.participantName + ' sudah diterima (lunas)?')) return;

    // Nomor kursi hanya untuk workshop tatap muka.
    let seats = [];

    if (!isOnline(e)) {
      seats = seatNumbers(e.id, b.quantity);

      if (seats.length < b.quantity) {
        alert('Kuota atau nomor kursi tidak mencukupi.');
        return;
      }
    }

    b.status = 'approved';
    b.seats = seats;
    b.paidAt = Date.now();
    b.approvedAt = Date.now();
    b.updatedAt = Date.now();

    saveBookings(bs);
    renderAdmin();

    alert('Pembayaran dikonfirmasi. Status peserta kini Lunas, dan e-ticket tersedia di dashboard-nya.');
  }

  function rejectBooking(id) {
    const reason = prompt('Masukkan alasan penolakan:', 'Pembayaran tidak ditemukan.');
    if (reason === null) return;

    const bs = getBookings();
    const b = bs.find(x => x.id === id);
    if (!b) return;

    b.status = 'rejected';
    b.rejectReason = reason.trim() || 'Tidak memenuhi ketentuan.';
    b.updatedAt = Date.now();

    saveBookings(bs);
    renderAdmin();
  }

  function deleteBooking(id) {
    if (!confirm('Hapus pesanan ini? Kuota reservasi akan dilepas jika pesanan belum lunas.')) return;

    saveBookings(getBookings().filter(b => b.id !== id));
    renderAdmin();
  }

  function openBookingEdit(id) {
    const b = bookingById(id);
    if (!b) return;

    $id('editBookingId').value = id;
    $id('editParticipantName').value = b.participantName;
    $id('editParticipantEmail').value = b.participantEmail;
    $id('editParticipantPhone').value = b.participantPhone;
    $id('editBookingModal').classList.add('open');
  }

  function closeBookingModal() {
    $id('editBookingModal').classList.remove('open');
  }

  function saveBookingEdit(e) {
    e.preventDefault();

    const bs = getBookings();
    const b = bs.find(x => x.id === $id('editBookingId').value);
    if (!b) return;

    b.participantName = $id('editParticipantName').value.trim();
    b.participantEmail = $id('editParticipantEmail').value.trim();
    b.participantPhone = $id('editParticipantPhone').value.trim();
    b.updatedAt = Date.now();

    saveBookings(bs);
    closeBookingModal();
    renderAdmin();
  }

    function addRundownRow(time = '', activity = '') {
    const row = document.createElement('div');
    row.className = 'rundown-edit-row';
    row.innerHTML = `
      <input type="time" class="rd-time" value="${safe(time)}" aria-label="Jam sesi">
      <input class="rd-act" value="${safe(activity)}" placeholder="Nama kegiatan" aria-label="Nama kegiatan">
      <button type="button" class="icon-btn danger rd-remove" aria-label="Hapus sesi">×</button>`;

    $id('rundownRows').appendChild(row);
  }

  function setRundownRows(list) {
    $id('rundownRows').innerHTML = '';

    (list && list.length ? list : [{ time: '', activity: '' }])
      .forEach(r => addRundownRow(r.time, r.activity));
  }

  function openEventModal(id) {
    const e = id ? eventById(id) : null;

    $id('eventForm').reset();
    $id('eventId').value = e?.id || '';
    $id('eventModalTitle').textContent = e ? 'Edit workshop' : 'Buat workshop baru';

    if (e) {
      const sp = speakerParts(e.speaker);

      $id('eventTitle').value = e.title;
      $id('eventCategory').value = e.category;
      $id('eventLevel').value = e.level;
      $id('eventDate').value = e.date;
      $id('eventLocation').value = e.location;
      $id('eventStart').value = e.start;
      $id('eventEnd').value = e.end;
      $id('eventCapacity').value = e.capacity || 30;
      $id('eventPrice').value = e.price;
      $id('eventSpeaker').value = sp.name;
      $id('eventSpeakerRole').value = sp.role;
      $id('eventDescription').value = e.description;
    }

    setRundownRows(e ? e.rundown : []);

    $id('eventFormat').value = e && isOnline(e) ? 'online' : 'offline';
    $id('eventMeetingLink').value = e?.meetingLink || '';
    $id('eventFlyerFile').value = '';
    adminFlyer = e?.flyer || '';

    toggleMeetingField();
    showFlyerPreview();

    $id('eventModal').classList.add('open');
  }

  function closeEventModal() {
    $id('eventModal').classList.remove('open');
  }

  function saveEventForm(ev) {
    ev.preventDefault();

    const id = $id('eventId').value;
    const title = $id('eventTitle').value.trim();
    const date = $id('eventDate').value;
    const start = $id('eventStart').value;
    const end = $id('eventEnd').value;
    const capacity = Math.floor(Number($id('eventCapacity').value));
    const price = Math.floor(Number($id('eventPrice').value));
    const format = $id('eventFormat').value;
    const meetingLink = format === 'online' ? $id('eventMeetingLink').value.trim() : '';

    const spName = $id('eventSpeaker').value.trim();
    const spRole = $id('eventSpeakerRole').value.trim();

    if (end <= start) {
      alert('Waktu selesai harus lebih akhir daripada waktu mulai.');
      return;
    }

    if (new Date(`${date}T${end}:00`) <= new Date()) {
      alert('Jadwal workshop harus berada di masa mendatang.');
      return;
    }

    if (isNaN(price) || price < 0) {
      alert('Harga tiket tidak boleh negatif.');
      return;
    }

    if (!capacity || capacity < 1 || capacity > 500) {
      alert('Kuota peserta harus antara 1 dan 500.');
      return;
    }

    if (id && capacity < countReserved(id)) {
      alert('Kuota tidak boleh lebih kecil dari jumlah tiket yang sudah dipesan (' + countReserved(id) + ' tiket).');
      return;
    }

    if (meetingLink && !/^https?:\/\//i.test(meetingLink)) {
      alert('Tautan meeting harus diawali http:// atau https://');
      return;
    }

    // Baca daftar sesi rundown (baris yang kosong dilewati).
    const rundown = [];
    let incomplete = false;

    document.querySelectorAll('#rundownRows .rundown-edit-row').forEach(row => {
      const time = row.querySelector('.rd-time').value;
      const activity = row.querySelector('.rd-act').value.trim();

      if (!time && !activity) return;

      if (!time || !activity) {
        incomplete = true;
        return;
      }

      rundown.push({ time, activity });
    });

    if (incomplete) {
      alert('Lengkapi jam dan nama kegiatan pada setiap sesi rundown.');
      return;
    }

    if (!rundown.length) {
      alert('Isi minimal satu sesi pada rundown kegiatan.');
      return;
    }

    rundown.sort((a, b) => a.time.localeCompare(b.time));

    const evs = getEvents();
    const existing = id ? evs.find(x => x.id === id) : null;

    const item = {
      id: id || uid('EVT'),
      title,
      category: $id('eventCategory').value,
      level: $id('eventLevel').value,
      format,
      date,
      start,
      end,
      location: $id('eventLocation').value.trim(),
      meetingLink,
      price,
      speaker: spRole ? `${spName} · ${spRole}` : spName,
      description: $id('eventDescription').value.trim(),
      flyer: adminFlyer,
      capacity,
      status: 'open',
      createdAt: existing?.createdAt || Date.now(),
      rundown
    };

    if (existing) {
      Object.assign(existing, item);

      if (existing.status === 'finished' && endDateTime(existing) > new Date()) {
        existing.status = 'open';
      }
    } else {
      evs.push(item);
    }

    try {
      write(DB.events, evs);
    } catch {
      alert('Penyimpanan browser penuh. Gunakan gambar flyer yang lebih kecil atau hapus flyer workshop lain.');
      return;
    }

    closeEventModal();
    renderAdmin();
    showAdminTab('events');
  }

  function deleteEvent(id) {
    const related = getBookings().filter(b => b.eventId === id);

    if (related.length && !confirm('Workshop ini memiliki data pemesanan. Menghapus workshop juga akan menghapus seluruh pesanan terkait. Lanjutkan?')) return;

    if (!related.length && !confirm('Hapus workshop ini?')) return;

    write(DB.events, getEvents().filter(e => e.id !== id));
    saveBookings(getBookings().filter(b => b.eventId !== id));
    renderAdmin();
  }

  function initCommon() {
    document.querySelectorAll('.menu-toggle').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelector('.main-nav')?.classList.toggle('open');
      });
    });

    buildNav();

    if (window.jQuery) {
      jQuery(document)
        .on('mouseenter', '.event-card', function () {
          jQuery(this).find('.flyer').stop().animate({ opacity: .92 }, 140);
        })
        .on('mouseleave', '.event-card', function () {
          jQuery(this).find('.flyer').stop().animate({ opacity: 1 }, 140);
        });
    }
  }

  function buildNav() {
    const user = currentUser();
    const file = (location.pathname.split('/').pop() || 'index.html').toLowerCase();
    const isAdmin = !!user && user.role === 'admin';
    const dashHref = isAdmin ? 'admin.html' : 'participant.html';

    const navLink = (href, label, pages) =>
      `<a class="nav-link${pages.includes(file) ? ' active' : ''}" href="${href}">${label}</a>`;

    let html = '';

    if (user) {
      // TAMPILAN ANGGOTA
      const first = String(user.name || 'Pengguna').split(' ')[0];

      html = isAdmin
        ? navLink('admin.html', 'Panel admin', ['admin.html'])
        : navLink('participant.html', 'Dashboard', ['participant.html', 'ticket.html']) +
          navLink('events.html', 'Workshop', ['events.html', 'detail.html', 'booking.html']);

      const tag = isAdmin ? 'span' : 'a';
      const attrs = isAdmin ? '' : ' href="participant.html#profil" title="Lihat profil"';

      html += `
        <span class="nav-divider"></span>
        <${tag} class="nav-profile"${attrs}>
          <span class="avatar">${safe(first.charAt(0).toUpperCase())}</span>
          <span>${safe(first)}</span>
        </${tag}>
        <button type="button" class="nav-logout-btn">Keluar</button>`;
    } else {
      // TAMPILAN TAMU
      html =
        navLink('index.html', 'Beranda', ['index.html']) +
        navLink('index.html#how', 'Cara kerja', []) +
        navLink('index.html#about', 'Tentang', []) +
        '<span class="nav-divider"></span>';

      if (file !== 'login.html') {
        html += '<a class="btn btn-ghost btn-small" href="login.html">Masuk</a>';
      }
      if (file !== 'register.html') {
        html += '<a class="btn btn-primary btn-small" href="register.html">Daftar ↗</a>';
      }
    }

    document.querySelectorAll('.site-header .main-nav').forEach(nav => {
      nav.innerHTML = html;
    });

    // Logo mengarah ke dashboard jika sudah login.
    document.querySelectorAll('.site-header .brand, .site-footer .brand').forEach(a => {
      a.href = user ? dashHref : 'index.html';
    });

    // Tautan footer menyesuaikan status login.
    document.querySelectorAll('.site-footer a[href="login.html"]').forEach(a => {
      if (user) {
        a.href = dashHref;
        a.textContent = 'Dashboard saya ↗';
      }
    });

    document.addEventListener('click', e => {
      if (e.target.closest('.nav-logout-btn')) logout();
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    seed();

    const page = document.body.dataset.page;
    const user = currentUser();

    // Aturan akses: beranda untuk tamu, halaman workshop untuk anggota.
    if (page === 'home' && user) {
      location.replace(user.role === 'admin' ? 'admin.html' : 'participant.html');
      return;
    }

    if (['events', 'detail'].includes(page) && !user) {
      location.replace('login.html');
      return;
    }

    initCommon();

    ({
      home: initHome,
      events: initEvents,
      detail: initDetail,
      register: initRegister,
      login: initLogin,
      participant: initParticipant,
      booking: initBooking,
      ticket: initTicket,
      admin: initAdmin
    }[page] || (() => {}))();

    setInterval(() => {
      if (['participant', 'admin', 'events', 'home'].includes(page)) {
        syncSystem();

        if (page === 'participant') {
          const u = currentUser();
          if (u) renderParticipant(u);
        }

        if (page === 'admin') renderAdmin();
        if (page === 'events') initEvents();
        if (page === 'home') initHome();
      }
    }, 30000);
  });

})();