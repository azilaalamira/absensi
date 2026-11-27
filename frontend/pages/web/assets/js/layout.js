/* Layout bersama (sidebar + navbar) dan penjaga akses per peran.
   Peran yang boleh membuka halaman: <div id="page" data-roles="ADMIN"> (bawaan: ADMIN). */
(function () {
  const page = document.getElementById("page"),
    user = getUser();
  const next =
      location.pathname.split("/").slice(-2).join("/") + location.search,
    q = nextAman(next) ? "?next=" + encodeURIComponent(next) : "";
  if (!user || !localStorage.getItem("token")) {
    pergi(urlHalaman("login.html") + q);
    return;
  }
  if (user.mustChangePassword) {
    pergi(urlHalaman("ganti-password.html") + q);
    return;
  }
  if (!(page.dataset.roles || "ADMIN").split(",").includes(user.role)) {
    pergi(homeUrl(user.role) || urlHalaman("login.html"));
    return;
  }

  const NAV = {
    ADMIN: [
      [
        "Monitoring",
        [
          ["admin/dashboard.html", "Dashboard", "dashboard"],
          ["admin/rekap.html", "Rekap & Ekspor", "table_chart"],
        ],
      ],
      [
        "Data Master",
        [
          ["admin/siswa.html", "Siswa", "groups"],
          ["admin/guru.html", "Guru", "badge"],
          ["admin/kelas.html", "Kelas", "class"],
          ["admin/mapel.html", "Mata Pelajaran", "menu_book"],
          ["admin/jadwal.html", "Jadwal Pelajaran", "calendar_month"],
          ["admin/tahun-ajaran.html", "Tahun Ajaran", "event"],
          ["admin/hari-libur.html", "Hari Libur", "beach_access"],
        ],
      ],
      [
        "Absensi",
        [
          ["admin/qr.html", "QR Code & Sesi", "qr_code_2"],
          ["admin/pengajuan-siswa.html", "Izin & Sakit", "medical_services"],
        ],
      ],
      [
        "Akun & Pengaturan",
        [
          ["admin/pengguna.html", "Pengguna", "manage_accounts"],
          ["admin/pengaturan.html", "Pengaturan Kehadiran", "tune"],
          ["profil.html", "Profil Saya", "account_circle"],
        ],
      ],
    ],
    GURU: [
      [
        "Menu",
        [
          ["guru/beranda.html", "Beranda", "home"],
          ["guru/jadwal.html", "Jadwal Mengajar", "calendar_month"],
        ],
      ],
      [
        "Absensi",
        [
          ["guru/sesi.html", "Sesi Absensi Mapel", "qr_code_2"],
          ["guru/pengajuan.html", "Izin & Sakit Siswa", "medical_services"],
        ],
      ],
      [
        "Monitoring",
        [
          ["guru/dashboard-kelas.html", "Dashboard Kelas", "dashboard"],
          ["guru/rekap-kelas.html", "Rekap & Ekspor", "table_chart"],
        ],
      ],
      ["Akun", [["profil.html", "Profil Saya", "account_circle"]]],
    ],
    SISWA: [
      [
        "Menu",
        [
          ["siswa/beranda.html", "Beranda", "home"],
          ["siswa/jadwal.html", "Jadwal Pelajaran", "calendar_month"],
        ],
      ],
      [
        "Absensi",
        [
          ["siswa/absen.html", "Jadwal & Absen Mapel", "how_to_reg"],
          ["siswa/izin.html", "Ajukan Izin / Sakit", "medical_services"],
          ["siswa/riwayat.html", "Riwayat", "history"],
        ],
      ],
      ["Akun", [["profil.html", "Profil Saya", "account_circle"]]],
    ],
    KEPSEK: [
      ["Menu", [["kepsek/beranda.html", "Beranda", "home"]]],
      [
        "Monitoring",
        [
          ["kepsek/dashboard-sekolah.html", "Dashboard Sekolah", "dashboard"],
          ["kepsek/rekap-sekolah.html", "Rekap & Ekspor", "table_chart"],
          ["kepsek/peringatan.html", "Peringatan Dini", "warning"],
        ],
      ],
      ["Akun", [["profil.html", "Profil Saya", "account_circle"]]],
    ],
  };
  const LABEL = {
    ADMIN: "Panel Admin",
    GURU: "Panel Guru",
    SISWA: "Panel Siswa",
    KEPSEK: "Panel Kepala Sekolah",
  };
  const h = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const cur = location.pathname.split("/").slice(-2).join("/");
  const links = (NAV[user.role] || [])
    .map(
      ([g, items]) =>
        `<p class="px-3 pt-4 pb-1 text-xs font-bold uppercase text-gray-400">${g}</p>` +
        items
          .map(
            ([href, label, icon]) =>
              `<a href="${urlHalaman(href)}" class="flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-semibold ${cur.endsWith(href) ? "bg-green-100 text-green-700" : "text-gray-600 hover:bg-gray-100"}"><span class="ms">${icon}</span>${label}</a>`,
          )
          .join(""),
    )
    .join("");

  const LOGO_LOKAL = urlHalaman("assets/images/logo-smkn7.png"),
    LOGO_CADANGAN =
      "https://lh3.googleusercontent.com/aida-public/AB6AXuBOSXFqjxT6hD8IN1X0AvL6cShtxTrQ6RZCr4GQ7Bl5qCg31GfoB4N8HY6MEBJaKnbclNuV1KUbPGtuby-7dggwD9QudA6o9BWaHd87BCIa3tLJkBKCULpUTIXLjaRsN9S-ZSiTWqMlRi5868lK7b_eEyKfZ2ZBGamaajSprQS3J13utcwdjkgU9gpRE9E-y7C8wczhzg88t5uLQ8FALHQQR2gXR51EFlOrt6S0VmUY2kic9Hf5pew1qe2NWQrl5UTuAA";
  const logo = (c) =>
    `<img data-logo src="${LOGO_LOKAL}" alt="Logo SMKN 7 Makassar" class="${c}" style="object-fit:contain">`;
  const inisial = String(user.name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join("")
    .toUpperCase();
  const hari = new Date().toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  document.head.insertAdjacentHTML(
    "beforeend",
    `<style>
    .hero{position:relative;overflow:hidden;border-radius:24px;padding:24px 28px;margin-bottom:24px;color:#fff;background:linear-gradient(120deg,#14532D 0%,#16A34A 70%,#4ADE80 130%);box-shadow:0 10px 30px -12px rgba(21,128,61,.6)}
    .hero::before,.hero::after{content:"";position:absolute;border-radius:50%;background:rgba(255,255,255,.08)}
    .hero::before{width:220px;height:220px;right:-50px;top:-90px}.hero::after{width:140px;height:140px;right:110px;bottom:-80px}
    .hero h1{font-size:26px;font-weight:800;line-height:1.2;position:relative}.hero p{opacity:.9;margin-top:4px;position:relative;max-width:640px}
    .hero .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px;position:relative}
    .hero .chips span{display:inline-flex;align-items:center;gap:6px;background:rgba(255,255,255,.16);border:1px solid rgba(255,255,255,.22);padding:4px 12px;border-radius:999px;font-size:12px;font-weight:700}
    .hero .chips .ms{font-size:16px}
    @media(max-width:640px){.hero{padding:18px;border-radius:20px}.hero h1{font-size:21px}}
    #sb a:focus-visible{outline:2px solid #16A34A}
  </style>`,
  );
  document.body.insertAdjacentHTML(
    "afterbegin",
    `
  <div class="flex min-h-screen">
    <aside id="sb" class="fixed inset-y-0 left-0 z-30 w-64 -translate-x-full lg:translate-x-0 lg:sticky lg:top-0 lg:h-screen lg:self-start lg:flex-none overflow-y-auto flex flex-col bg-white border-r border-gray-200 p-4 transition-transform">
      <div class="flex items-center gap-3 px-2 pb-3 border-b border-gray-100">${logo("w-11 h-11 shrink-0")}
        <div><b class="text-lg leading-none">SIHADIR</b><p class="text-xs text-gray-500 mt-0.5">${LABEL[user.role] || ""}</p></div></div>
      <nav class="flex-1">${links}</nav>
      <div class="mt-4 pt-3 border-t border-gray-100 flex items-center gap-3 px-1">
        <span class="w-10 h-10 rounded-full bg-green-100 text-green-700 font-extrabold text-sm flex items-center justify-center shrink-0">${h(inisial)}</span>
        <div class="min-w-0"><p class="text-sm font-bold truncate">${h(user.name)}</p><p class="text-xs text-gray-500">${(LABEL[user.role] || "").replace("Panel ", "")}</p></div></div>
    </aside>
    <div id="ov" class="fixed inset-0 z-20 bg-black/40 hidden lg:hidden"></div>
    <div class="flex-1 min-w-0">
      <header class="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-gray-200 px-4 lg:px-8 h-14 flex items-center justify-between">
        <button id="mn" class="lg:hidden btn" aria-label="Menu"><span class="ms">menu</span></button>
        <span id="ta" class="hidden lg:block text-sm text-gray-500">&nbsp;</span>
        <div class="flex items-center gap-3"><span class="hidden sm:block text-sm font-semibold">${h(user.name)}</span>
          <button id="lo" class="btn"><span class="ms">logout</span>Keluar</button></div>
      </header>
      <main class="p-4 lg:p-8" id="main"></main>
    </div>
  </div><div id="toast" class="fixed bottom-5 right-5 z-50 hidden px-4 py-3 rounded-xl bg-gray-900 text-white text-sm"></div>`,
  );
  // Logo: file lokal assets/images/logo-smkn7.png dulu; bila tidak ada, logo daring; bila gagal juga, ikon.
  document.querySelectorAll("img[data-logo]").forEach((im) => {
    im.onerror = () => {
      if (!im.dataset.c) {
        im.dataset.c = 1;
        im.src = LOGO_CADANGAN;
      } else
        im.outerHTML =
          '<span class="ms text-green-600" style="font-size:36px">school</span>';
    };
  });

  const main = document.getElementById("main");
  main.insertAdjacentHTML(
    "beforeend",
    `<section class="hero"><h1>${page.dataset.title}</h1><p>${page.dataset.desc || ""}</p>
    <div class="chips"><span><span class="ms">event</span>${h(hari)}</span><span><span class="ms">badge</span>${(LABEL[user.role] || "").replace("Panel ", "")}</span><span id="hta"><span class="ms">school</span>SMKN 7 Makassar</span></div></section>`,
  );
  main.appendChild(page);

  const sb = document.getElementById("sb"),
    ov = document.getElementById("ov");
  const drawer = (open) => {
    sb.classList.toggle("-translate-x-full", !open);
    ov.classList.toggle("hidden", !open);
  };
  document.getElementById("mn").onclick = () => drawer(true);
  ov.onclick = () => drawer(false);
  // Keluar mencabut token di server, lalu membersihkan sesi di browser.
  document.getElementById("lo").onclick = async () => {
    try {
      await api("/auth/logout", { method: "POST" });
    } catch (e) {}
    hapusSesi();
    pergi(urlHalaman("login.html"));
  };

  // Tahun ajaran aktif ditampilkan di navbar (peringatan bila belum ada, karena kelas dan impor siswa membutuhkannya).
  api("/tahun-ajaran?limit=100")
    .then((r) => {
      const a = r.data.find((t) => t.aktif),
        el = document.getElementById("ta");
      const hta = document.getElementById("hta");
      if (a && hta)
        hta.innerHTML = `<span class="ms">calendar_month</span>TA ${h(a.nama)} &middot; ${a.semester === "GANJIL" ? "Ganjil" : "Genap"}`;
      el.innerHTML = a
        ? `TA ${h(a.nama)} &middot; ${a.semester === "GANJIL" ? "Ganjil" : "Genap"}`
        : '<span class="text-yellow-700 font-semibold">Belum ada tahun ajaran aktif</span>';
    })
    .catch(() => {});

  let t;
  window.toast = (msg) => {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(t);
    t = setTimeout(() => el.classList.add("hidden"), 2800);
  };
})();
