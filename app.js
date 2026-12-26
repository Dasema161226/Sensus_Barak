const STORAGE_KEYS = {
  WEB_APP_URL: 'sensus_web_app_url',
  OFFICER_NAME: 'sensus_officer_name',
  OFFICER_ROLE: 'sensus_officer_role',
  DIVISION: 'sensus_division'
};

const DEMO_RECORDS = [
  {
    houseNo: '001',
    block: 'Blok A',
    occupant: 'Budi Santoso',
    status: 'Ada',
    checklist: { socket: true, lamp: true, gas: true, electronic: true, locked: true },
    checklistCount: 5,
    checklistLengkap: true,
    notes: '',
    photos: [],
    photoItems: []
  },
  {
    houseNo: '002',
    block: 'Blok A',
    occupant: 'Siti Aminah',
    status: 'Kosong',
    checklist: { socket: true, lamp: true, gas: true, electronic: true, locked: true },
    checklistCount: 5,
    checklistLengkap: true,
    notes: 'Unit kosong terawat',
    photos: [],
    photoItems: []
  },
  {
    houseNo: '003',
    block: 'Blok A',
    occupant: 'Ahmad Rizki',
    status: 'Rusak',
    checklist: { socket: true, lamp: true, gas: false, electronic: true, locked: true },
    checklistCount: 4,
    checklistLengkap: false,
    notes: 'Keran air kamar mandi bocor',
    photos: [],
    photoItems: []
  }
];

let state = {
  records: [],
  division: localStorage.getItem(STORAGE_KEYS.DIVISION) || '2',
  activePage: 'dashboard',
  unitFilter: '',
  currentStep: 1,
  editingHouseNo: null,
  newPhotos: [],       // { name, dataUrl }
  existingPhotos: [],  // [{ id, url, thumbUrl }]
  spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${window.APP_CONFIG.SPREADSHEET_ID}/edit`,
  photoFolderUrl: ''
};

// INIT
let deferredInstallPrompt = null;

document.addEventListener('DOMContentLoaded', () => {
  initSplash();
  initNavigation();
  initFilters();
  initUppercaseInputs();
  initPhotoDragAndDrop();
  initPwa();
  loadProfileUI();
  updateGreeting();
});

function initPwa() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  const installBtn = document.getElementById('installAppBtn');
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installBtn) installBtn.classList.remove('hidden');
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredInstallPrompt) return;
      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      deferredInstallPrompt = null;
      installBtn.classList.add('hidden');
    });
  }

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    if (installBtn) installBtn.classList.add('hidden');
    showToast('Aplikasi Sensus Barak berhasil diinstal.');
  });
}

function initUppercaseInputs() {
  ['houseNo', 'occupant'].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener('input', () => {
      const start = input.selectionStart;
      const end = input.selectionEnd;
      input.value = input.value.toUpperCase();
      if (typeof start === 'number' && typeof end === 'number') {
        input.setSelectionRange(start, end);
      }
      if (id === 'houseNo') validateHouseNoDuplicate();
    });
  });
}

function isDuplicateHouseNo(no) {
  const normalized = String(no || '').trim().toUpperCase();
  if (!normalized) return false;
  if (state.editingHouseNo && state.editingHouseNo.toUpperCase() === normalized) {
    return false;
  }
  return state.records.some(r => String(r.houseNo || '').trim().toUpperCase() === normalized);
}

function validateHouseNoDuplicate() {
  const input = document.getElementById('houseNo');
  const wrap = document.getElementById('houseNoWrap');
  const errEl = document.getElementById('houseNoError');
  if (!input || !wrap || !errEl) return false;

  const val = input.value.trim().toUpperCase();
  const dup = isDuplicateHouseNo(val);
  wrap.classList.toggle('is-error', dup);
  errEl.classList.toggle('hidden', !dup);
  errEl.textContent = dup ? `Nomor rumah ${val} sudah pernah diinput (tidak boleh ganda).` : '';
  return dup;
}

function sortByHouseNo(list) {
  return [...list].sort((a, b) =>
    String(a.houseNo || '').localeCompare(String(b.houseNo || ''), undefined, {
      numeric: true,
      sensitivity: 'base'
    })
  );
}

function initSplash() {
  document.getElementById('enterAppBtn').addEventListener('click', () => {
    document.getElementById('splashScreen').classList.add('hidden');
    document.getElementById('divisionScreen').classList.remove('hidden');
  });
  window.addEventListener('resize', () => updateNavMorph(state.activePage));
  updateDivisionBadges();
}

function backToSplash() {
  document.getElementById('divisionScreen').classList.add('hidden');
  document.getElementById('splashScreen').classList.remove('hidden');
}

function openDivisionPicker() {
  document.getElementById('appShell').classList.add('hidden');
  document.getElementById('divisionScreen').classList.remove('hidden');
}

function updateDivisionBadges() {
  const label = `Divisi ${state.division}`;
  const badge = document.getElementById('divisionBadge');
  const repLabel = document.getElementById('reportDivisionLabel');
  if (badge) badge.textContent = label;
  if (repLabel) repLabel.textContent = label;
}

function selectDivision(div) {
  state.division = String(div || '2');
  localStorage.setItem(STORAGE_KEYS.DIVISION, state.division);
  updateDivisionBadges();
  resetForm();
  document.getElementById('divisionScreen').classList.add('hidden');
  document.getElementById('appShell').classList.remove('hidden');
  go('dashboard');
  requestAnimationFrame(() => updateNavMorph(state.activePage));
  loadData();
}

function updateNavMorph(page) {
  const sideNav = document.getElementById('sideNav');
  const sidePill = document.getElementById('sideMorphPill');
  if (sideNav && sidePill) {
    const activeSide = sideNav.querySelector(`.nav-item[data-page="${page}"]`);
    if (activeSide) {
      sidePill.style.opacity = '1';
      sidePill.style.height = `${activeSide.offsetHeight}px`;
      sidePill.style.transform = `translateY(${activeSide.offsetTop}px)`;
    } else {
      sidePill.style.opacity = '0';
    }
  }

  const mobileNav = document.getElementById('mobileNav');
  const mobilePill = document.getElementById('mobileMorphPill');
  if (mobileNav && mobilePill) {
    const activeMobile = mobileNav.querySelector(`.nav-item[data-page="${page}"]`);
    if (activeMobile) {
      mobilePill.style.opacity = '1';
      mobilePill.style.width = `${activeMobile.offsetWidth}px`;
      mobilePill.style.transform = `translateX(${activeMobile.offsetLeft}px)`;
    } else {
      mobilePill.style.opacity = '0';
    }
  }
}

function initNavigation() {
  document.querySelectorAll('[data-page]').forEach(btn => {
    btn.addEventListener('click', () => go(btn.dataset.page));
  });
  document.getElementById('backBtn').addEventListener('click', () => go('dashboard'));
}

function initFilters() {
  document.querySelectorAll('#filterPills .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.unitFilter = chip.dataset.filter;
      document.querySelectorAll('#filterPills .chip').forEach(c => c.classList.toggle('active', c === chip));
      renderUnits();
    });
  });
}

function getWebAppUrl() {
  return (localStorage.getItem(STORAGE_KEYS.WEB_APP_URL) || window.APP_CONFIG.WEB_APP_URL || '').trim();
}

function getOfficerProfile() {
  return {
    name: localStorage.getItem(STORAGE_KEYS.OFFICER_NAME) || window.APP_CONFIG.DEFAULT_OFFICER_NAME,
    role: localStorage.getItem(STORAGE_KEYS.OFFICER_ROLE) || window.APP_CONFIG.DEFAULT_OFFICER_ROLE
  };
}

function updateGreeting() {
  const hour = new Date().getHours();
  let greeting = 'Selamat Malam,';
  if (hour >= 4 && hour < 11) greeting = 'Selamat Pagi,';
  else if (hour >= 11 && hour < 15) greeting = 'Selamat Siang,';
  else if (hour >= 15 && hour < 18) greeting = 'Selamat Sore,';

  const officer = getOfficerProfile();
  const initials = officer.name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('') || 'PS';

  document.getElementById('officerInitials').textContent = initials;
  if (state.activePage === 'dashboard') {
    document.getElementById('headerGreeting').textContent = greeting;
    document.getElementById('headerTitle').textContent = `${officer.name} 👋`;
    document.getElementById('headerSub').textContent = officer.role;
  }
}

function go(page) {
  state.activePage = page;
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === `page-${page}`));
  document.querySelectorAll('.nav-item[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === page));

  const pageMeta = {
    dashboard: { showBack: false },
    units: { title: 'Daftar Unit Barak', sub: 'Cari dan kelola data unit', showBack: true },
    form: { title: 'Input Sensus', sub: 'Lengkapi data pemeriksaan unit', showBack: true },
    export: { title: 'Preview Ekspor', sub: 'Laporan sensus & dokumentasi foto', showBack: true },
    profile: { title: 'Profil & Pengaturan', sub: 'Konfigurasi petugas & koneksi database', showBack: true }
  };

  const meta = pageMeta[page] || { title: 'Sensus Barak', sub: '', showBack: true };
  document.getElementById('backBtn').classList.toggle('hidden', !meta.showBack);

  if (page === 'dashboard') {
    updateGreeting();
  } else {
    document.getElementById('headerGreeting').textContent = 'SISTEM SENSUS BARAK';
    document.getElementById('headerTitle').textContent = meta.title;
    document.getElementById('headerSub').textContent = meta.sub;
  }

  if (page === 'units') renderUnits();
  if (page === 'export') renderExport();
  if (page === 'profile') loadProfileUI();
  requestAnimationFrame(() => updateNavMorph(page));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setSyncStatus(status, title, subtitle) {
  const dot = document.getElementById('syncDot');
  dot.className = 'dot ' + (status === 'ok' ? 'ok' : status === 'err' ? 'err' : '');
  document.getElementById('syncTitle').textContent = title;
  document.getElementById('syncSubtitle').textContent = subtitle;
}

async function loadData(showNotify = false) {
  const url = getWebAppUrl();
  if (!url) {
    state.records = [...DEMO_RECORDS];
    setSyncStatus('err', 'Mode Demo', 'Isi Web App URL di Profil');
    renderAll();
    if (showNotify) showToast('Mode demo aktif. Isi Web App URL di menu Profil.');
    return;
  }

  setSyncStatus('', 'Menyinkronkan...', 'Memuat data...');
  try {
    const res = await fetch(`${url}?action=getData&division=${encodeURIComponent(state.division)}&t=${Date.now()}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Gagal memuat data');

    state.records = data.records || [];
    if (data.spreadsheetUrl) state.spreadsheetUrl = data.spreadsheetUrl;
    if (data.photoFolderUrl) state.photoFolderUrl = data.photoFolderUrl;

    setSyncStatus('ok', `Divisi ${state.division} Terhubung`, `${state.records.length} unit tersinkron`);
    renderAll();
    updateDbLinks();
    if (showNotify) showToast(`Data Divisi ${state.division} berhasil diperbarui.`);
  } catch (err) {
    setSyncStatus('err', 'Gagal Terhubung', 'Periksa Web App URL');
    showToast('Gagal memuat data: ' + err.message);
    if (!state.records.length) {
      state.records = [...DEMO_RECORDS];
      renderAll();
    }
  }
}

function renderAll() {
  renderDashboard();
  renderUnits();
  renderExport();
}

function renderDashboard() {
  const records = state.records;
  const ada = records.filter(r => r.status === 'Ada').length;
  const kosong = records.filter(r => r.status === 'Kosong').length;
  const rusak = records.filter(r => r.status === 'Rusak').length;
  const pending = records.filter(r => !r.checklistLengkap).length;

  document.getElementById('totalCount').textContent = records.length;
  document.getElementById('adaCount').textContent = ada;
  document.getElementById('kosongCount').textContent = kosong;
  document.getElementById('rusakCount').textContent = rusak;
  document.getElementById('pendingCount').textContent = `${pending} Unit`;

  const recent = sortByHouseNo(records).slice(0, 4);
  const recentEl = document.getElementById('recentList');
  recentEl.innerHTML = recent.length
    ? recent.map(unitCardHtml).join('')
    : '<div class="empty-state">Belum ada data sensus. Tekan "+ Input Sensus" untuk memulai.</div>';
}

function filterUnitsAndGo(filter) {
  state.unitFilter = filter;
  document.querySelectorAll('#filterPills .chip').forEach(c => {
    c.classList.toggle('active', c.dataset.filter === filter);
  });
  go('units');
}

function renderUnits() {
  const q = (document.getElementById('searchInput').value || '').trim().toLowerCase();
  const f = state.unitFilter;

  const filtered = sortByHouseNo(
    state.records.filter(r => {
      const matchFilter = !f
        ? true
        : f === 'BELUM_LENGKAP'
          ? !r.checklistLengkap
          : r.status === f;
      const text = `${r.houseNo} ${r.occupant || ''}`.toLowerCase();
      return matchFilter && text.includes(q);
    })
  );

  const el = document.getElementById('unitList');
  el.innerHTML = filtered.length
    ? filtered.map(unitCardHtml).join('')
    : '<div class="card empty-state">Tidak ada unit barak yang cocok dengan filter.</div>';
}

const photoDataCache = {};

function getPhotoSrc(p) {
  if (!p) return '';
  if (p.id && photoDataCache[p.id]) return photoDataCache[p.id];
  if (p.id) return `https://lh3.googleusercontent.com/d/${p.id}=w800`;
  return p.thumbUrl || p.url || '';
}

async function handleImgError(img, fileId) {
  if (!img || !fileId) return;
  const step = Number(img.dataset.errStep || 0);
  if (step === 0) {
    img.dataset.errStep = '1';
    img.src = `https://drive.google.com/thumbnail?id=${fileId}&sz=w800`;
    return;
  }
  if (step === 1) {
    img.dataset.errStep = '2';
    if (photoDataCache[fileId]) {
      img.src = photoDataCache[fileId];
      return;
    }
    const url = getWebAppUrl();
    if (!url) return;
    try {
      const res = await fetch(`${url}?action=getPhoto&id=${encodeURIComponent(fileId)}`);
      const data = await res.json();
      if (data.success && data.dataUrl) {
        photoDataCache[fileId] = data.dataUrl;
        img.src = data.dataUrl;
      }
    } catch (_) {}
  }
}

function unitCardHtml(r) {
  const first = r.photoItems && r.photoItems[0];
  const thumb = first
    ? `<img src="${escAttr(getPhotoSrc(first))}" alt="Foto No. ${escAttr(r.houseNo)}" referrerpolicy="no-referrer" onerror="handleImgError(this,'${escAttr(first.id || '')}')" loading="lazy">`
    : '🏠';
  const sub = [r.block || 'Barak', r.occupant || 'Belum ada penghuni', `Checklist ${r.checklistCount}/5`].join(' • ');
  return `
    <div class="unit-card" onclick="editUnit('${escAttr(r.houseNo)}')">
      <div class="unit-thumb">${thumb}</div>
      <div class="unit-info">
        <strong>No. ${esc(r.houseNo)}</strong>
        <small>${esc(sub)}</small>
      </div>
      <span class="pill ${escAttr(r.status)}">${esc(r.status)}</span>
      <span class="chevron">›</span>
    </div>
  `;
}

// WIZARD & FORM
function startNewCensus(step = 1) {
  resetForm();
  go('form');
  goStep(step);
}

function editUnit(houseNo) {
  const r = state.records.find(item => item.houseNo === houseNo);
  if (!r) return;

  resetForm();
  state.editingHouseNo = String(r.houseNo || '').trim().toUpperCase();
  document.getElementById('houseNo').value = state.editingHouseNo;
  document.getElementById('occupant').value = String(r.occupant || '').toUpperCase();
  document.getElementById('notes').value = r.notes || '';

  const statusRadio = document.querySelector(`input[name="status"][value="${r.status}"]`);
  if (statusRadio) statusRadio.checked = true;

  const chk = r.checklist || {};
  document.getElementById('chkSocket').checked = !!chk.socket;
  document.getElementById('chkLamp').checked = !!chk.lamp;
  document.getElementById('chkGas').checked = !!chk.gas;
  document.getElementById('chkElectronic').checked = !!chk.electronic;
  document.getElementById('chkLocked').checked = !!chk.locked;

  state.existingPhotos = (r.photoItems || []).slice(0, 5);
  renderPhotoPreviews();

  go('form');
  goStep(1);
}

function resetForm() {
  state.editingHouseNo = null;
  document.getElementById('houseNo').value = '';
  document.getElementById('occupant').value = '';
  document.getElementById('notes').value = '';
  const wrap = document.getElementById('houseNoWrap');
  const errEl = document.getElementById('houseNoError');
  if (wrap) wrap.classList.remove('is-error');
  if (errEl) { errEl.classList.add('hidden'); errEl.textContent = ''; }
  document.querySelector('input[name="status"][value="Ada"]').checked = true;
  ['chkSocket', 'chkLamp', 'chkGas', 'chkElectronic', 'chkLocked'].forEach(id => {
    document.getElementById(id).checked = false;
  });
  state.newPhotos = [];
  state.existingPhotos = [];
  const cam = document.getElementById('cameraInput');
  const gal = document.getElementById('galleryInput');
  if (cam) cam.value = '';
  if (gal) gal.value = '';
  renderPhotoPreviews();
}

function goStep(step) {
  const no = document.getElementById('houseNo').value.trim().toUpperCase();
  const totalPhotos = state.existingPhotos.length + state.newPhotos.length;

  if (step > 1 && !no) {
    showToast('Nomor Rumah / Pintu wajib diisi terlebih dahulu.');
    document.getElementById('houseNo').focus();
    step = 1;
  } else if (step > 1 && validateHouseNoDuplicate()) {
    showToast(`Nomor rumah ${no} sudah pernah diinput (tidak boleh ganda).`);
    document.getElementById('houseNo').focus();
    step = 1;
  } else if (step > 3 && totalPhotos === 0) {
    showToast('Dokumentasi foto wajib diisi minimal 1 foto.');
    step = 3;
  }

  state.currentStep = step;
  document.querySelectorAll('.wizard-pane').forEach((pane, idx) => {
    pane.classList.toggle('active', idx + 1 === step);
  });
  document.querySelectorAll('.step-pill').forEach((pill, idx) => {
    pill.classList.toggle('active', idx + 1 === step);
  });

  if (step === 4) renderSummary();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function initPhotoDragAndDrop() {
  const dropZone = document.getElementById('galleryDropZone');
  if (!dropZone) return;

  ['dragenter', 'dragover'].forEach(evt => {
    dropZone.addEventListener(evt, e => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.add('is-dragover');
    });
  });

  ['dragleave', 'drop'].forEach(evt => {
    dropZone.addEventListener(evt, e => {
      e.preventDefault();
      e.stopPropagation();
      dropZone.classList.remove('is-dragover');
    });
  });

  dropZone.addEventListener('drop', async e => {
    const files = e.dataTransfer?.files;
    if (files && files.length) {
      await processPhotoFiles(files);
    }
  });
}

// IMAGE COMPRESSION & PREVIEW
async function handlePhotos(event) {
  await processPhotoFiles(event.target.files);
  event.target.value = '';
}

async function processPhotoFiles(fileList) {
  const files = Array.from(fileList || []).filter(f => f.type.startsWith('image/'));
  if (!files.length) return;

  const totalCount = state.existingPhotos.length + state.newPhotos.length;
  const available = Math.max(0, 5 - totalCount);

  if (available === 0) {
    showToast('Maksimal 5 foto per unit.');
    return;
  }

  for (const file of files.slice(0, available)) {
    const compressed = await compressImage(file, 1280, 0.78);
    state.newPhotos.push({ name: file.name, dataUrl: compressed });
  }

  renderPhotoPreviews();
}

function compressImage(file, maxSize, quality) {
  return new Promise(resolve => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = Math.round(height * (maxSize / width));
            width = maxSize;
          } else {
            width = Math.round(width * (maxSize / height));
            height = maxSize;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function renderPhotoPreviews() {
  const total = state.existingPhotos.length + state.newPhotos.length;
  document.getElementById('photoCounter').textContent = `${total} / 5 Foto`;

  const existingHtml = state.existingPhotos.map((p, i) => `
    <div class="photo-thumb">
      <img src="${escAttr(getPhotoSrc(p))}" alt="Foto tersimpan" referrerpolicy="no-referrer" onerror="handleImgError(this,'${escAttr(p.id || '')}')">
      <button class="photo-remove" onclick="removeExistingPhoto(${i})" title="Hapus foto">×</button>
    </div>
  `).join('');

  const newHtml = state.newPhotos.map((p, i) => `
    <div class="photo-thumb">
      <img src="${p.dataUrl}" alt="${escAttr(p.name)}">
      <button class="photo-remove" onclick="removeNewPhoto(${i})" title="Hapus foto">×</button>
    </div>
  `).join('');

  document.getElementById('photoPreviewGrid').innerHTML = existingHtml + newHtml;
}

function removeExistingPhoto(idx) {
  state.existingPhotos.splice(idx, 1);
  renderPhotoPreviews();
}

function removeNewPhoto(idx) {
  state.newPhotos.splice(idx, 1);
  renderPhotoPreviews();
}

function collectFormPayload() {
  const checklist = {
    socket: document.getElementById('chkSocket').checked,
    lamp: document.getElementById('chkLamp').checked,
    gas: document.getElementById('chkGas').checked,
    electronic: document.getElementById('chkElectronic').checked,
    locked: document.getElementById('chkLocked').checked
  };

  return {
    houseNo: document.getElementById('houseNo').value.trim().toUpperCase(),
    originalHouseNo: state.editingHouseNo || '',
    isEdit: !!state.editingHouseNo,
    occupant: document.getElementById('occupant').value.trim().toUpperCase(),
    status: document.querySelector('input[name="status"]:checked').value,
    notes: document.getElementById('notes').value.trim(),
    checklist,
    existingPhotos: state.existingPhotos.map(p => p.url),
    photos: state.newPhotos
  };
}

function renderSummary() {
  const p = collectFormPayload();
  const checkCount = Object.values(p.checklist).filter(Boolean).length;
  const totalPhotos = state.existingPhotos.length + state.newPhotos.length;
  const firstThumb = (state.existingPhotos[0] ? getPhotoSrc(state.existingPhotos[0]) : '') || state.newPhotos[0]?.dataUrl || '';

  const thumbPreview = firstThumb ? `<img src="${escAttr(firstThumb)}" alt="Preview" referrerpolicy="no-referrer">` : '🏠';
  const allThumbs = [
    ...state.existingPhotos.map(x => `<img src="${escAttr(getPhotoSrc(x))}" alt="Foto" referrerpolicy="no-referrer" onerror="handleImgError(this,'${escAttr(x.id || '')}')">`),
    ...state.newPhotos.map(x => `<img src="${x.dataUrl}" alt="Foto">`)
  ].join('');

  document.getElementById('summaryContent').innerHTML = `
    <div class="summary-header">
      <div class="unit-thumb">${thumbPreview}</div>
      <div class="unit-info">
        <strong>No. ${esc(p.houseNo)}</strong>
        <small>${esc(p.block || 'Unit Barak')}</small>
      </div>
      <span class="pill ${escAttr(p.status)}">${esc(p.status)}</span>
    </div>

    <div class="summary-row">
      <span>👤</span>
      <div><strong>Data Penghuni</strong>${esc(p.occupant || '-')}</div>
    </div>
    <div class="summary-row">
      <span>✅</span>
      <div><strong>Checklist Keamanan</strong>${checkCount} / 5 ${checkCount === 5 ? 'Lengkap' : 'Belum Lengkap'}</div>
    </div>
    <div class="summary-row">
      <span>📝</span>
      <div><strong>Catatan Khusus</strong>${esc(p.notes || '-')}</div>
    </div>
    <div class="summary-row">
      <span>🖼️</span>
      <div>
        <strong>Foto Dokumentasi</strong>${totalPhotos} Foto
        ${allThumbs ? `<div class="table-photos" style="margin-top:8px">${allThumbs}</div>` : ''}
      </div>
    </div>
  `;
}

async function submitCensus() {
  const payload = collectFormPayload();
  if (!payload.houseNo) {
    showToast('Nomor rumah/pintu wajib diisi.');
    goStep(1);
    return;
  }
  if (isDuplicateHouseNo(payload.houseNo)) {
    validateHouseNoDuplicate();
    showToast(`Nomor rumah ${payload.houseNo} sudah pernah diinput (tidak boleh ganda).`);
    goStep(1);
    return;
  }
  if (state.existingPhotos.length + state.newPhotos.length === 0) {
    showToast('Dokumentasi foto wajib diisi minimal 1 foto.');
    goStep(3);
    return;
  }

  const url = getWebAppUrl();
  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = 'Mengirim...';

  if (!url) {
    // Mode demo lokal jika backend belum dihubungkan
    const checkCount = Object.values(payload.checklist).filter(Boolean).length;
    const demoItem = {
      ...payload,
      checklistCount: checkCount,
      checklistLengkap: checkCount === 5,
      photoItems: state.newPhotos.map(p => ({ url: p.dataUrl, thumbUrl: p.dataUrl }))
    };
    const idx = state.records.findIndex(r => r.houseNo === payload.houseNo);
    if (idx >= 0) state.records[idx] = demoItem;
    else state.records.push(demoItem);

    btn.disabled = false;
    btn.textContent = 'Kirim Data →';
    renderAll();
    showToast('Tersimpan di Mode Demo. Hubungkan Web App URL untuk simpan ke Sheets & Drive.');
    resetForm();
    go('dashboard');
    return;
  }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'saveCensus', division: state.division, payload })
    });
    const result = await res.json();
    if (!result.success) throw new Error(result.message || 'Gagal menyimpan data');

    showToast(result.message || 'Data sensus berhasil disimpan!');
    resetForm();
    await loadData();
    go('dashboard');
  } catch (err) {
    showToast('Gagal mengirim: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Kirim Data →';
  }
}

const CHECKLIST_ITEMS = [
  { key: 'socket', label: 'Stop kontak dicabut' },
  { key: 'lamp', label: 'Kondisi lampu mati' },
  { key: 'gas', label: 'Kompor gas kondisi mati' },
  { key: 'electronic', label: 'Elektronik kondisi mati' },
  { key: 'locked', label: 'Rumah terkunci aman' }
];

function renderExportChecklistHtml(r) {
  const chk = r.checklist || {};
  const itemsHtml = CHECKLIST_ITEMS.map(item => {
    const checked = !!chk[item.key];
    const boxHtml = `<span class="exp-chk-box${checked ? ' checked' : ''}" aria-hidden="true">${checked ? '✓' : ''}</span>`;
    return `<div class="exp-chk-item">${boxHtml}<span>${esc(item.label)}</span></div>`;
  }).join('');

  const noteText = r.notes ? esc(r.notes) : '<span class="exp-note-placeholder">Catatan khusus...</span>';
  return `<div class="exp-chk-list">${itemsHtml}<div class="exp-chk-note">${noteText}</div></div>`;
}

// EXPORT
function renderExport() {
  const sorted = sortByHouseNo(state.records);
  const total = sorted.length;
  const safeCount = sorted.filter(r => r.checklistLengkap).length;
  const warnCount = total - safeCount;
  const safePct = total ? Math.round((safeCount / total) * 100) : 0;
  const warnPct = total ? 100 - safePct : 0;

  document.getElementById('exportTotalBadge').textContent = `${total} Unit`;
  document.getElementById('reportOfficerName').textContent = getOfficerProfile().name;
  const exportDateEl = document.getElementById('reportExportDate');
  if (exportDateEl) {
    exportDateEl.textContent = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }

  const statsEl = document.getElementById('reportStats');
  if (statsEl) {
    statsEl.innerHTML = `
      <div class="report-stats-top">
        <div class="report-stats-title">
          <span>STATISTIK PENGECEKAN RUMAH</span>
        </div>
        <div class="report-stats-summary">Total: ${total} Unit | Aman: ${safeCount} (${safePct}%)</div>
      </div>
      <div class="report-progress-bar">
        <div class="report-progress-safe" style="width:${safePct}%"></div>
      </div>
      <div class="report-stats-legend">
        <div class="legend-item"><span class="legend-dot safe"></span>Kondisi Aman: ${safeCount} (${safePct}%)</div>
        <div class="legend-item"><span class="legend-dot warn"></span>Kondisi Kurang Aman: ${warnCount} (${warnPct}%)</div>
      </div>
    `;
  }

  const wrap = document.getElementById('exportTableWrap');
  if (!sorted.length) {
    wrap.innerHTML = '<div class="empty-state">Belum ada data untuk diekspor.</div>';
    return;
  }

  wrap.innerHTML = `
    <table class="data-table">
      <thead>
        <tr>
          <th>NO</th>
          <th>NAMA / NO. PINTU</th>
          <th>STATUS PENGHUNI</th>
          <th>CHECKLIST KEAMANAN &amp; KETERANGAN</th>
          <th>DOKUMENTASI FOTO (MULTI-FOTO)</th>
        </tr>
      </thead>
      <tbody>
        ${sorted.map((r, i) => `
          <tr>
            <td>${i + 1}</td>
            <td>
              <strong>${esc(r.occupant || '-')}</strong><br>
              <small>(${esc(r.houseNo)})${r.block ? ' · ' + esc(r.block) : ''}</small>
            </td>
            <td><span class="pill ${escAttr(r.status)}">${esc(r.status)}</span></td>
            <td>${renderExportChecklistHtml(r)}</td>
            <td>
              ${(r.photoItems && r.photoItems.length)
                ? `<div class="table-photos">${r.photoItems.map(p =>
                    `<a href="${escAttr(p.url)}" target="_blank" rel="noopener"><img src="${escAttr(getPhotoSrc(p))}" alt="Foto" referrerpolicy="no-referrer" onerror="handleImgError(this,'${escAttr(p.id || '')}')" loading="lazy"></a>`
                  ).join('')}</div>`
                : '<small>-</small>'}
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

async function preloadPhotosForPdf() {
  const url = getWebAppUrl();
  if (!url) return;

  const ids = [];
  state.records.forEach(r => {
    (r.photoItems || []).forEach(p => {
      if (p.id && !photoDataCache[p.id]) ids.push(p.id);
    });
  });
  if (!ids.length) return;

  // Cek 1 foto dulu; jika backend belum mendukung getPhoto, langsung lewati agar tidak lambat
  try {
    const testRes = await fetch(`${url}?action=getPhoto&id=${encodeURIComponent(ids[0])}`);
    const testData = await testRes.json();
    if (!testData.success && String(testData.message || '').includes('tidak dikenal')) {
      return;
    }
    if (testData.success && testData.dataUrl) {
      photoDataCache[ids[0]] = testData.dataUrl;
    }
  } catch (_) {
    return;
  }

  // Muat sisa foto secara bertahap (maks 4 paralel) agar cepat dan tidak kena limit Apps Script
  const rest = ids.slice(1);
  for (let i = 0; i < rest.length; i += 4) {
    const batch = rest.slice(i, i + 4);
    await Promise.all(batch.map(async id => {
      try {
        const res = await fetch(`${url}?action=getPhoto&id=${encodeURIComponent(id)}`);
        const data = await res.json();
        if (data.success && data.dataUrl) {
          photoDataCache[id] = data.dataUrl;
        }
      } catch (_) {}
    }));
  }

  renderExport();
}

function getExportFileName(ext) {
  const div = String(state.division || '2');
  const blockCode = div === '2' ? 'G5' : 'G10';
  return `Siaga Karhutla di Perumahan Divisi ${div} ${blockCode} Karyawan KKPA-3.${ext}`;
}

async function exportPdf() {
  if (!state.records.length) {
    showToast('Belum ada data untuk diekspor.');
    return;
  }

  if (typeof html2canvas === 'undefined' || !window.jspdf?.jsPDF) {
    window.print();
    return;
  }

  const btn = document.getElementById('exportPdfBtn');
  if (btn) {
    btn.disabled = true;
    btn.textContent = 'Menyiapkan PDF...';
  }

  const area = document.getElementById('exportReportArea');
  const noPrints = Array.from(area.querySelectorAll('.no-print'));
  const tableWrap = area.querySelector('.table-wrap');
  const dataTable = area.querySelector('.data-table');
  const origTbody = dataTable ? dataTable.querySelector('tbody') : null;
  const origThead = dataTable ? dataTable.querySelector('thead') : null;

  const prevWidth = area.style.width;
  const prevPadding = area.style.padding;
  const prevBorder = area.style.border;
  const prevShadow = area.style.boxShadow;
  const prevWrapOverflow = tableWrap ? tableWrap.style.overflow : '';
  const prevTableMinWidth = dataTable ? dataTable.style.minWidth : '';

  let tempHost = null;

  try {
    await preloadPhotosForPdf();

    noPrints.forEach(el => { el.style.display = 'none'; });
    if (tableWrap) tableWrap.style.overflow = 'visible';
    if (dataTable) dataTable.style.minWidth = '0';

    area.style.width = '700px';
    area.style.padding = '10px';
    area.style.border = '0';
    area.style.boxShadow = 'none';

    // Pastikan semua gambar selesai dimuat sebelum mengukur tinggi baris agar hasil konsisten
    const imgs = Array.from(area.querySelectorAll('img'));
    await Promise.all(imgs.map(img => {
      if (img.complete) return Promise.resolve();
      return new Promise(res => {
        img.addEventListener('load', res, { once: true });
        img.addEventListener('error', res, { once: true });
        setTimeout(res, 2500);
      });
    }));

    const pageMaxH = 1000;
    const headerEl = area.querySelector('.report-header');
    const statsEl = area.querySelector('.report-stats');
    const titleEl = area.querySelector('.report-table-title');
    const sigEl = area.querySelector('.report-signature');

    const topH = (headerEl?.offsetHeight || 0) + (statsEl?.offsetHeight || 0) + (titleEl?.offsetHeight || 0) + 38;
    const theadH = origThead ? (origThead.offsetHeight || 38) : 0;
    const allRows = origTbody ? Array.from(origTbody.querySelectorAll('tr')) : [];

    const pages = [];
    let currentRows = [];
    let usedH = topH + theadH;

    allRows.forEach(tr => {
      const rowH = tr.offsetHeight || 90;
      if (currentRows.length > 0 && usedH + rowH > pageMaxH) {
        pages.push(currentRows);
        currentRows = [tr];
        usedH = theadH + rowH + 12;
      } else {
        currentRows.push(tr);
        usedH += rowH;
      }
    });
    if (currentRows.length || !pages.length) pages.push(currentRows);

    tempHost = document.createElement('div');
    tempHost.style.width = '700px';
    tempHost.style.background = '#ffffff';
    tempHost.style.margin = '0 auto';

    const pageElements = [];

    pages.forEach((rows, pIdx) => {
      const pageEl = document.createElement('div');
      pageEl.style.width = '700px';
      pageEl.style.padding = '10px';
      pageEl.style.background = '#ffffff';

      if (pIdx === 0) {
        if (headerEl) pageEl.appendChild(headerEl.cloneNode(true));
        if (statsEl) pageEl.appendChild(statsEl.cloneNode(true));
        if (titleEl) pageEl.appendChild(titleEl.cloneNode(true));
      }

      if (origThead && rows.length) {
        const tbl = document.createElement('table');
        tbl.className = 'data-table';
        tbl.style.minWidth = '0';
        tbl.style.width = '100%';
        tbl.appendChild(origThead.cloneNode(true));

        const tb = document.createElement('tbody');
        rows.forEach(r => tb.appendChild(r.cloneNode(true)));
        tbl.appendChild(tb);
        pageEl.appendChild(tbl);
      }

      tempHost.appendChild(pageEl);
      pageElements.push(pageEl);
    });

    if (sigEl) {
      const lastPage = pageElements[pageElements.length - 1];
      const sigClone = sigEl.cloneNode(true);
      sigClone.style.marginTop = '12px';
      const sigSpace = sigClone.querySelector('.sig-space');
      if (sigSpace) sigSpace.style.height = '34px';
      lastPage.appendChild(sigClone);
    }

    area.style.display = 'none';
    area.parentNode.insertBefore(tempHost, area.nextSibling);
    window.scrollTo(0, 0);
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    // Cek tinggi nyata halaman terakhir (maksimal A4 = 1014px pada lebar 700px)
    if (sigEl && pageElements.length > 0) {
      const lastPage = pageElements[pageElements.length - 1];
      const sigClone = lastPage.querySelector('.report-signature');
      if (sigClone && lastPage.offsetHeight > 1014) {
        // Rapatkan lagi tanda tangan agar tetap muat tanpa mengecilkan tabel
        sigClone.style.marginTop = '6px';
        const sigSpace = sigClone.querySelector('.sig-space');
        if (sigSpace) sigSpace.style.height = '24px';
        lastPage.style.padding = '6px 10px';

        // Jika masih tetap lewat batas A4, pindahkan ke halaman baru
        if (lastPage.offsetHeight > 1014) {
          lastPage.removeChild(sigClone);
          sigClone.style.marginTop = '16px';
          if (sigSpace) sigSpace.style.height = '42px';
          const sigPage = document.createElement('div');
          sigPage.style.width = '700px';
          sigPage.style.padding = '10px';
          sigPage.style.background = '#ffffff';
          sigPage.appendChild(sigClone);
          tempHost.appendChild(sigPage);
          pageElements.push(sigPage);
        }
      }
    }

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });
    const imgW = 194;
    const maxH = 281;

    for (let i = 0; i < pageElements.length; i++) {
      const canvas = await html2canvas(pageElements[i], {
        scale: 1.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        scrollX: 0,
        scrollY: 0
      });
      const imgData = canvas.toDataURL('image/jpeg', 0.92);
      const rawH = (canvas.height * imgW) / canvas.width;
      const drawW = rawH > maxH ? imgW * (maxH / rawH) : imgW;
      const drawH = Math.min(rawH, maxH);
      const offsetX = 8 + (imgW - drawW) / 2;
      if (i > 0) pdf.addPage();
      pdf.addImage(imgData, 'JPEG', offsetX, 8, drawW, drawH);
    }

    const pdfBlob = pdf.output('blob');
    const filename = getExportFileName('pdf');
    await saveExportFile(pdfBlob, filename, 'application/pdf');
  } catch (err) {
    showToast('Gagal membuat PDF otomatis, membuka mode cetak...');
    window.print();
  } finally {
    if (tempHost && tempHost.parentNode) tempHost.parentNode.removeChild(tempHost);
    area.style.display = '';
    noPrints.forEach(el => { el.style.display = ''; });
    if (tableWrap) tableWrap.style.overflow = prevWrapOverflow;
    if (dataTable) dataTable.style.minWidth = prevTableMinWidth;
    area.style.width = prevWidth;
    area.style.padding = prevPadding;
    area.style.border = prevBorder;
    area.style.boxShadow = prevShadow;
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'Export PDF';
    }
  }
}

function exportExcel() {
  if (!state.records.length) {
    showToast('Belum ada data untuk diekspor.');
    return;
  }

  const sorted = sortByHouseNo(state.records);

  const rowsHtml = sorted.map((r, i) => {
    const chk = r.checklist || {};
    const checklistHtml = CHECKLIST_ITEMS.map(item =>
      `${chk[item.key] ? '☑' : '☐'} ${esc(item.label)}`
    ).join('<br style="mso-data-placement:same-cell;">') +
      '<br style="mso-data-placement:same-cell;">────────────────<br style="mso-data-placement:same-cell;">' +
      (r.notes ? `Catatan: ${esc(r.notes)}` : 'Catatan khusus...');

    const statusBg = r.status === 'Ada' ? '#ecfdf5' : r.status === 'Rusak' ? '#fef2f2' : '#f1f5f9';
    const statusColor = r.status === 'Ada' ? '#047857' : r.status === 'Rusak' ? '#dc2626' : '#475569';

    const photoLinks = (r.photoItems && r.photoItems.length)
      ? r.photoItems.map((p, idx) =>
          `<div style="margin-bottom:6px;">` +
          `<img src="${escAttr(p.thumbUrl)}" width="140" height="105" alt="Foto ${idx + 1}" style="display:block;width:140px;height:105px;object-fit:cover;">` +
          `<br style="mso-data-placement:same-cell;"><a href="${escAttr(p.url)}">Buka Foto ${idx + 1}</a>` +
          `</div>`
        ).join('')
      : '-';

    const rowHeight = (r.photoItems && r.photoItems.length) ? Math.max(125, r.photoItems.length * 130) : 95;

    return `
      <tr style="height:${rowHeight}px;">
        <td style="text-align:center;vertical-align:top;border:1px solid #cbd5e1;padding:8px;">${i + 1}</td>
        <td style="vertical-align:top;border:1px solid #cbd5e1;padding:8px;">
          <b>${esc(r.occupant || '-')}</b><br style="mso-data-placement:same-cell;">
          (${esc(r.houseNo)})${r.block ? ' · ' + esc(r.block) : ''}
        </td>
        <td style="text-align:center;vertical-align:top;border:1px solid #cbd5e1;padding:8px;background:${statusBg};color:${statusColor};font-weight:bold;">
          ${esc(r.status)}
        </td>
        <td style="vertical-align:top;border:1px solid #cbd5e1;padding:8px;">${checklistHtml}</td>
        <td style="vertical-align:top;border:1px solid #cbd5e1;padding:8px;">${photoLinks}</td>
      </tr>
    `;
  }).join('');

  const excelHtml = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office"
          xmlns:x="urn:schemas-microsoft-com:office:excel"
          xmlns="http://www.w3.org/TR/REC-html40">
    <head>
      <meta charset="UTF-8">
      <style>
        table { border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt; }
        th { background-color: #173b70; color: #ffffff; font-weight: bold; border: 1px solid #173b70; padding: 10px 8px; text-align: left; }
        td { mso-number-format: "\\@"; }
      </style>
    </head>
    <body>
      <table style="margin-bottom:10px;border:0;">
        <tr>
          <td style="border:0;width:64px;vertical-align:middle;padding:4px;">
            <img src="https://dasema161226.github.io/Sensus_Barak/logo.png" width="56" height="56" alt="Logo">
          </td>
          <td colspan="4" style="border:0;vertical-align:middle;padding:4px 8px;">
            <div style="font-size:15pt;font-weight:bold;color:#0f172a;">PT Sajang Heulang (KP3) — Divisi ${esc(state.division)}</div>
            <div style="font-size:10pt;color:#64748b;">Sistem Manajemen Pengawasan &amp; Keselamatan Lingkungan</div>
          </td>
        </tr>
      </table>
      <table>
        <colgroup>
          <col style="width:45px">
          <col style="width:180px">
          <col style="width:120px">
          <col style="width:260px">
          <col style="width:320px">
        </colgroup>
        <thead>
          <tr>
            <th style="text-align:center;">NO</th>
            <th>NAMA / NO. PINTU</th>
            <th style="text-align:center;">STATUS PENGHUNI</th>
            <th>CHECKLIST KEAMANAN &amp; KETERANGAN</th>
            <th>DOKUMENTASI FOTO (MULTI-FOTO)</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const filename = getExportFileName('xls');
  saveExportFile(blob, filename, 'application/vnd.ms-excel');
}

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64 = result.split(',')[1] || '';
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function saveExportFile(blob, filename, mimeType) {
  const isNative = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  const Plugins = window.Capacitor && window.Capacitor.Plugins ? window.Capacitor.Plugins : {};

  if (isNative) {
    if (Plugins.Filesystem) {
      try {
        const base64 = await blobToBase64(blob);
        const saved = await Plugins.Filesystem.writeFile({
          path: filename,
          data: base64,
          directory: 'DOCUMENTS'
        });
        showToast(`Tersimpan di folder Documents: ${filename}`);
        if (Plugins.Share && saved && saved.uri) {
          await Plugins.Share.share({
            title: filename,
            url: saved.uri,
            dialogTitle: 'Simpan atau Bagikan Laporan'
          });
        }
        return;
      } catch (e) {
        showToast('Gagal menyimpan ke penyimpanan HP: ' + (e.message || e));
        return;
      }
    }

    // Fallback jika APK belum memiliki plugin Filesystem
    if (navigator.canShare) {
      try {
        const file = new File([blob], filename, { type: mimeType });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: filename });
          return;
        }
      } catch (_) {}
    }

    showToast('APK perlu diperbarui sekali dari GitHub Actions agar bisa simpan file langsung ke HP.');
    return;
  }

  // Browser / PWA (Chrome, Edge, Desktop)
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  showToast(`File ${filename} berhasil diunduh.`);
}

// PROFILE & SETTINGS
function loadProfileUI() {
  const officer = getOfficerProfile();
  document.getElementById('cfgOfficerName').value = officer.name;
  document.getElementById('cfgOfficerRole').value = officer.role;
  document.getElementById('cfgWebAppUrl').value = getWebAppUrl();
  updateDbLinks();
}

function updateDbLinks() {
  // Tautan database eksternal disembunyikan sesuai pengaturan UI
}

function saveSettings() {
  const name = document.getElementById('cfgOfficerName').value.trim() || window.APP_CONFIG.DEFAULT_OFFICER_NAME;
  const role = document.getElementById('cfgOfficerRole').value.trim() || window.APP_CONFIG.DEFAULT_OFFICER_ROLE;
  const url = document.getElementById('cfgWebAppUrl').value.trim();

  localStorage.setItem(STORAGE_KEYS.OFFICER_NAME, name);
  localStorage.setItem(STORAGE_KEYS.OFFICER_ROLE, role);
  if (url) localStorage.setItem(STORAGE_KEYS.WEB_APP_URL, url);
  else localStorage.removeItem(STORAGE_KEYS.WEB_APP_URL);

  const btn = document.getElementById('saveSettingsBtn');
  if (btn) {
    btn.classList.remove('is-saved');
    btn.classList.add('is-saving');
    btn.textContent = 'Menyimpan...';
    setTimeout(() => {
      btn.classList.remove('is-saving');
      btn.classList.add('is-saved');
      btn.textContent = 'Tersimpan';
      setTimeout(() => {
        btn.classList.remove('is-saved');
        btn.textContent = 'Simpan Pengaturan';
      }, 1600);
    }, 220);
  }

  updateGreeting();
  showToast('Pengaturan disimpan.');
  loadData();
}

async function testConnection() {
  const url = document.getElementById('cfgWebAppUrl').value.trim();
  if (!url) {
    showToast('Masukkan Web App URL terlebih dahulu.');
    return;
  }

  try {
    const res = await fetch(`${url}?action=ping&t=${Date.now()}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.message || 'Gagal ping');
    if (data.spreadsheetUrl) state.spreadsheetUrl = data.spreadsheetUrl;
    if (data.photoFolderUrl) state.photoFolderUrl = data.photoFolderUrl;
    updateDbLinks();
    showToast(data.message || 'Koneksi berhasil!');
  } catch (err) {
    showToast('Koneksi gagal: ' + err.message);
  }
}

// UTILS
function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function escAttr(v) {
  return esc(v).replace(/`/g, '&#96;');
}
