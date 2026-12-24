/**
 * APLIKASI SENSUS BARAK KARYAWAN — BACKEND API
 * Google Apps Script + Google Sheets + Google Drive
 *
 * Script ID: 1O-izobDlZhqGvO6mvKm3DbqQEhOWOZbJsqZI5x1bThGzJtOvL07Ow-q4
 * Spreadsheet ID: 1bjqXiZLDWsLl-QIBfkFWykoGztrWUncYvccb8h8eD0w
 *
 * Cara Deploy:
 * 1. Buka https://script.google.com/d/1O-izobDlZhqGvO6mvKm3DbqQEhOWOZbJsqZI5x1bThGzJtOvL07Ow-q4/edit
 * 2. Tempelkan kode ini ke file Code.gs
 * 3. Jalankan fungsi setupApp() satu kali dari editor untuk memberi izin akses Sheets & Drive.
 * 4. Klik Deploy > New deployment > Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin Web App URL (akhiran /exec) ke file config.js di repository GitHub Pages Anda.
 */

const APP_CONFIG = {
  SPREADSHEET_ID: '1bjqXiZLDWsLl-QIBfkFWykoGztrWUncYvccb8h8eD0w',
  LEGACY_SHEET_NAME: 'Data Sensus',
  DIVISION_SHEETS: {
    '1': 'Data Divisi 1',
    '2': 'Data Divisi 2',
    '3': 'Data Divisi 3'
  },
  PHOTO_FOLDER_NAME: 'Dokumentasi Sensus Barak',
  HEADERS: [
    'Timestamp',
    'Nomor Rumah',
    'Nama Penghuni',
    'Status Penghuni',
    'Stop kontak dicabut',
    'Kondisi lampu mati',
    'Kompor gas kondisi mati',
    'Elektronik kondisi mati',
    'Rumah terkunci aman',
    'Catatan Khusus',
    'Dokumentasi Foto',
    'Blok'
  ]
};

/**
 * Handler GET untuk mengambil data sensus atau cek status API.
 * Contoh: GET <WEB_APP_URL>?action=getData
 */
function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'getData';

    if (action === 'ping') {
      const setup = ensureSetup_();
      return jsonResponse_({
        success: true,
        message: 'API Sensus Barak aktif.',
        spreadsheetUrl: setup.spreadsheet.getUrl(),
        photoFolderUrl: setup.folder.getUrl()
      });
    }

    if (action === 'getData') {
      const division = (e && e.parameter && e.parameter.division) ? e.parameter.division : '2';
      const data = getAppData(division);
      return jsonResponse_(Object.assign({ success: true }, data));
    }

    if (action === 'getPhoto') {
      const id = String((e && e.parameter && e.parameter.id) || '').trim();
      if (!id) return jsonResponse_({ success: false, message: 'ID foto kosong.' });
      const file = DriveApp.getFileById(id);
      const blob = file.getBlob();
      const base64 = Utilities.base64Encode(blob.getBytes());
      return jsonResponse_({
        success: true,
        id: id,
        dataUrl: 'data:' + blob.getContentType() + ';base64,' + base64
      });
    }

    return jsonResponse_({ success: false, message: 'Action GET tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ success: false, message: err.message || String(err) });
  }
}

/**
 * Handler POST untuk menyimpan atau menghapus data sensus.
 * Frontend mengirim Content-Type: text/plain;charset=utf-8 agar tidak memicu CORS preflight.
 */
function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);
    const action = body.action || 'saveCensus';

    const division = body.division || '2';

    if (action === 'saveCensus') {
      const result = saveCensus(body.payload, division);
      return jsonResponse_(result);
    }

    if (action === 'deleteCensus') {
      const result = deleteCensus(body.houseNo, division);
      return jsonResponse_(result);
    }

    if (action === 'ping') {
      const setup = ensureSetup_();
      return jsonResponse_({
        success: true,
        message: 'Terhubung ke Google Apps Script.',
        spreadsheetUrl: setup.spreadsheet.getUrl(),
        photoFolderUrl: setup.folder.getUrl()
      });
    }

    return jsonResponse_({ success: false, message: 'Action POST tidak dikenal: ' + action });
  } catch (err) {
    return jsonResponse_({ success: false, message: err.message || String(err) });
  }
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Jalankan satu kali secara manual dari editor Apps Script untuk inisialisasi sheet & folder Drive.
 */
function setupApp() {
  const result = ensureSetup_();
  return {
    success: true,
    message: 'Database Spreadsheet & Google Drive siap digunakan.',
    spreadsheetUrl: result.spreadsheet.getUrl(),
    photoFolderUrl: result.folder.getUrl()
  };
}

function resolveSheetName_(division) {
  const key = String(division || '2').replace(/[^123]/g, '') || '2';
  return APP_CONFIG.DIVISION_SHEETS[key] || APP_CONFIG.DIVISION_SHEETS['2'];
}

function initSheetHeaders_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, APP_CONFIG.HEADERS.length).setValues([APP_CONFIG.HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, APP_CONFIG.HEADERS.length)
      .setBackground('#173b70')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
    sheet.autoResizeColumns(1, APP_CONFIG.HEADERS.length);
  } else if (sheet.getLastColumn() < APP_CONFIG.HEADERS.length) {
    sheet.getRange(1, 12).setValue('Blok')
      .setBackground('#173b70')
      .setFontColor('#ffffff')
      .setFontWeight('bold');
  }
}

function ensureSetup_(division) {
  const props = PropertiesService.getScriptProperties();
  const ss = SpreadsheetApp.openById(APP_CONFIG.SPREADSHEET_ID);

  // Migrasi otomatis sheet lama "Data Sensus" -> "Data Divisi 2"
  const legacySheet = ss.getSheetByName(APP_CONFIG.LEGACY_SHEET_NAME);
  const div2Sheet = ss.getSheetByName(APP_CONFIG.DIVISION_SHEETS['2']);
  if (legacySheet && !div2Sheet) {
    legacySheet.setName(APP_CONFIG.DIVISION_SHEETS['2']);
  }

  // Pastikan ketiga sheet Divisi 1, 2, 3 tersedia
  Object.keys(APP_CONFIG.DIVISION_SHEETS).forEach(function (k) {
    const name = APP_CONFIG.DIVISION_SHEETS[k];
    let s = ss.getSheetByName(name);
    if (!s) s = ss.insertSheet(name);
    initSheetHeaders_(s);
  });

  const targetSheetName = resolveSheetName_(division);
  const sheet = ss.getSheetByName(targetSheetName);

  let folderId = props.getProperty('SENSUS_PHOTO_FOLDER_ID');
  let folder = null;
  if (folderId) {
    try {
      folder = DriveApp.getFolderById(folderId);
      if (folder.isTrashed()) folder = null;
    } catch (e) {
      folder = null;
    }
  }
  if (!folder) {
    const existing = DriveApp.getFoldersByName(APP_CONFIG.PHOTO_FOLDER_NAME);
    if (existing.hasNext()) {
      folder = existing.next();
    } else {
      folder = DriveApp.createFolder(APP_CONFIG.PHOTO_FOLDER_NAME);
    }
    props.setProperty('SENSUS_PHOTO_FOLDER_ID', folder.getId());
  }

  return { spreadsheet: ss, sheet: sheet, folder: folder, sheetName: targetSheetName };
}

function getAppData(division) {
  const setup = ensureSetup_(division);
  const values = setup.sheet.getDataRange().getValues();
  const records = [];

  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (!row[1]) continue;
    records.push(rowToObject_(row, i + 1));
  }

  const counts = { total: records.length, ada: 0, kosong: 0, rusak: 0, checklistBelum: 0 };
  records.forEach(function (r) {
    if (r.status === 'Ada') counts.ada++;
    else if (r.status === 'Kosong') counts.kosong++;
    else if (r.status === 'Rusak') counts.rusak++;
    if (!r.checklistLengkap) counts.checklistBelum++;
  });

  return {
    division: String(division || '2'),
    sheetName: setup.sheetName,
    records: records,
    counts: counts,
    spreadsheetUrl: setup.spreadsheet.getUrl(),
    photoFolderUrl: setup.folder.getUrl()
  };
}

function saveCensus(payload, division) {
  if (!payload || !String(payload.houseNo || '').trim()) {
    throw new Error('Nomor rumah/pintu wajib diisi.');
  }
  if (!['Ada', 'Kosong', 'Rusak'].includes(payload.status)) {
    throw new Error('Status penghuni tidak valid.');
  }

  const setup = ensureSetup_(division);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const houseNo = String(payload.houseNo).trim().toUpperCase();
    const safeHouse = houseNo.replace(/[^a-zA-Z0-9_-]/g, '_');

    // Pertahankan foto lama yang masih dipilih user (jika mode edit)
    const keptUrls = Array.isArray(payload.existingPhotos)
      ? payload.existingPhotos.filter(Boolean)
      : [];

    // Unggah foto baru ke Google Drive
    const uploadedUrls = [];
    const newPhotos = Array.isArray(payload.photos) ? payload.photos : [];
    const remainingSlots = Math.max(0, 5 - keptUrls.length);

    newPhotos.slice(0, remainingSlots).forEach(function (photo, index) {
      if (!photo || !photo.dataUrl) return;
      const parts = photo.dataUrl.match(/^data:(.+?);base64,(.+)$/);
      if (!parts) return;

      const contentType = parts[1];
      const bytes = Utilities.base64Decode(parts[2]);
      const ext = contentType.indexOf('png') >= 0 ? 'png' : 'jpg';
      const fileName = safeHouse + '_' + Date.now() + '_' + (index + 1) + '.' + ext;
      const blob = Utilities.newBlob(bytes, contentType, fileName);
      const file = setup.folder.createFile(blob);

      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (shareErr) {
        // Abaikan jika domain membatasi sharing publik
      }

      uploadedUrls.push('https://drive.google.com/file/d/' + file.getId() + '/view');
    });

    const allPhotoUrls = keptUrls.concat(uploadedUrls).slice(0, 5);
    if (allPhotoUrls.length === 0) {
      throw new Error('Dokumentasi foto wajib diisi minimal 1 foto.');
    }
    const checklist = payload.checklist || {};
    const checklistValues = [
      !!checklist.socket,
      !!checklist.lamp,
      !!checklist.gas,
      !!checklist.electronic,
      !!checklist.locked
    ];

    const row = [
      new Date(),
      houseNo,
      String(payload.occupant || '').trim().toUpperCase(),
      payload.status,
      checklistValues[0],
      checklistValues[1],
      checklistValues[2],
      checklistValues[3],
      checklistValues[4],
      String(payload.notes || '').trim(),
      allPhotoUrls.join('\n'),
      String(payload.block || '').trim()
    ];

    const lastRow = setup.sheet.getLastRow();
    let targetRow = 0;
    if (lastRow >= 2) {
      const houseNos = setup.sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues().flat();
      const idx = houseNos.findIndex(function (v) { return v.trim().toUpperCase() === houseNo; });
      if (idx >= 0) targetRow = idx + 2;
    }

    const originalNo = String(payload.originalHouseNo || '').trim().toUpperCase();
    if (targetRow && (!payload.isEdit || originalNo !== houseNo)) {
      throw new Error('Nomor rumah ' + houseNo + ' sudah pernah diinput (tidak boleh ganda).');
    }

    if (targetRow) {
      if (!allPhotoUrls.length && payload.existingPhotos === undefined) {
        const existingPhotos = setup.sheet.getRange(targetRow, 11).getValue();
        if (existingPhotos) row[10] = existingPhotos;
      }
      setup.sheet.getRange(targetRow, 1, 1, row.length).setValues([row]);
    } else {
      setup.sheet.appendRow(row);
    }

    return {
      success: true,
      message: targetRow ? 'Data sensus berhasil diperbarui.' : 'Data sensus berhasil disimpan.',
      photoUrls: allPhotoUrls
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteCensus(houseNo, division) {
  const target = String(houseNo || '').trim();
  if (!target) throw new Error('Nomor rumah/pintu tidak valid.');

  const setup = ensureSetup_(division);
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const lastRow = setup.sheet.getLastRow();
    if (lastRow < 2) return { success: false, message: 'Data tidak ditemukan.' };

    const houseNos = setup.sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues().flat();
    const idx = houseNos.findIndex(function (v) { return v.trim() === target; });
    if (idx < 0) return { success: false, message: 'Unit tidak ditemukan.' };

    setup.sheet.deleteRow(idx + 2);
    return { success: true, message: 'Data unit ' + target + ' berhasil dihapus.' };
  } finally {
    lock.releaseLock();
  }
}

function extractDriveFileId_(url) {
  const match = String(url || '').match(/[-\w]{25,}/);
  return match ? match[0] : '';
}

function rowToObject_(row, rowNumber) {
  const checks = [row[4], row[5], row[6], row[7], row[8]].map(function (v) {
    return v === true || String(v).toLowerCase() === 'true';
  });
  const urls = String(row[10] || '').split(/\n/).map(function (s) { return s.trim(); }).filter(Boolean);
  const photoItems = urls.map(function (u) {
    const id = extractDriveFileId_(u);
    return {
      id: id,
      url: u,
      thumbUrl: id ? 'https://lh3.googleusercontent.com/d/' + id + '=w800' : u
    };
  });

  return {
    rowNumber: rowNumber,
    timestamp: row[0] ? new Date(row[0]).toISOString() : '',
    houseNo: String(row[1] || ''),
    occupant: String(row[2] || ''),
    status: String(row[3] || ''),
    block: String(row[11] || ''),
    checklist: {
      socket: checks[0],
      lamp: checks[1],
      gas: checks[2],
      electronic: checks[3],
      locked: checks[4]
    },
    checklistCount: checks.filter(Boolean).length,
    checklistLengkap: checks.every(Boolean),
    notes: String(row[9] || ''),
    photos: urls,
    photoItems: photoItems
  };
}
