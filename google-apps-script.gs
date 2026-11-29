/**
 * Google Apps Script untuk menyimpan & menampilkan Wishes (Buku Tamu)
 * dari Undangan Pernikahan Tiara & Panji ke Google Sheets.
 *
 * Cara Setup:
 * 1. Buat Google Sheet baru di https://sheets.google.com
 * 2. Klik menu: Extensions (Ekstensi) -> Apps Script
 * 3. Hapus kode default, lalu tempel seluruh kode di file ini dan Simpan (Ctrl+S)
 * 4. Klik "Deploy" -> "New deployment"
 * 5. Pilih type: "Web app"
 *    - Description: Wishes Undangan Tiara & Panji
 *    - Execute as: Me (Saya)
 *    - Who has access: Anyone (Siapa saja)
 * 6. Klik "Deploy", izinkan akses (Authorize access), lalu salin "Web app URL"
 * 7. Tempel URL tersebut ke variabel GOOGLE_SHEET_WEBAPP_URL di file index.html
 */

const SHEET_NAME = 'Wishes';

function getOrCreateSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.getActiveSheet();
    sheet.setName(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(['Timestamp', 'Nama', 'Ucapan']);
    sheet.getRange(1, 1, 1, 3).setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function createJsonResponse_(payload) {
  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  try {
    const sheet = getOrCreateSheet_();
    const lastRow = sheet.getLastRow();
    const wishes = [];

    if (lastRow > 1) {
      const values = sheet.getRange(2, 1, lastRow - 1, 3).getValues();
      for (let i = values.length - 1; i >= 0; i--) {
        const timestamp = values[i][0];
        const name = String(values[i][1] || '').trim();
        const message = String(values[i][2] || '').trim();
        if (name && message) {
          wishes.push({
            timestamp: timestamp instanceof Date ? timestamp.toISOString() : String(timestamp || ''),
            name: name,
            message: message
          });
        }
      }
    }

    return createJsonResponse_({
      status: 'success',
      wishes: wishes
    });
  } catch (err) {
    return createJsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : 'Gagal membaca data'
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    let data = {};

    if (e && e.postData && e.postData.contents) {
      const raw = e.postData.contents;
      try {
        data = JSON.parse(raw);
      } catch (parseErr) {
        if (e.parameter) {
          data = e.parameter;
        }
      }
    } else if (e && e.parameter) {
      data = e.parameter;
    }

    const name = String(data.name || data['guestbook-name'] || '').trim();
    const message = String(data.message || data['guestbook-message'] || '').trim();

    if (!name || !message) {
      return createJsonResponse_({
        status: 'error',
        message: 'Nama dan ucapan wajib diisi.'
      });
    }

    const sheet = getOrCreateSheet_();
    const now = new Date();
    sheet.appendRow([now, name, message]);

    return createJsonResponse_({
      status: 'success',
      data: {
        timestamp: now.toISOString(),
        name: name,
        message: message
      }
    });
  } catch (err) {
    return createJsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : 'Gagal menyimpan ucapan'
    });
  } finally {
    lock.releaseLock();
  }
}
