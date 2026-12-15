/**
 * nisigma200.github.io のお問い合わせフォームを受け取り、
 * スプレッドシートへ保存してメールで通知する。
 *
 * 前提:
 * - このスクリプトは、保存先スプレッドシートに紐付けて使う。
 * - ウェブアプリとしてデプロイし、実行ユーザーは自分、
 *   アクセスできるユーザーは全員にする。
 *
 * スクリプトプロパティ（任意）:
 * - NOTIFY_EMAIL: 通知先メールアドレス。
 *   未設定の場合は下記の既定の通知先へ送る。
 */

const CONTACT_SHEET_NAME = 'お問い合わせ';
const CONTACT_HEADERS = [
  '受付日時',
  'お名前',
  'メールアドレス',
  'お問い合わせ種別',
  'お問い合わせ内容',
  'メール通知'
];
const CONTACT_TYPES = ['ご依頼について', 'サイトについて', 'その他'];
const CONTACT_DEFAULT_NOTIFY_EMAIL = 'nisigma.200@gmail.com';
const CONTACT_MAX_BODY_LENGTH = 20000;
const CONTACT_MIN_FILL_MILLISECONDS = 3000;
const CONTACT_MAX_FILL_MILLISECONDS = 2 * 60 * 60 * 1000;
const CONTACT_DUPLICATE_SECONDS = 10 * 60;

/**
 * 最初に1回だけ実行する。保存用シートと見出しを作る。
 */
function setupContactSheet() {
  const sheet = getContactSheet_();
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, 1, 150);
  sheet.setColumnWidths(2, 1, 160);
  sheet.setColumnWidths(3, 1, 240);
  sheet.setColumnWidths(4, 1, 150);
  sheet.setColumnWidths(5, 1, 520);
  sheet.setColumnWidths(6, 1, 160);
  Logger.log('保存用シート「' + CONTACT_SHEET_NAME + '」を用意しました。');
}

/**
 * 動作確認用。個人情報は返さない。
 */
function doGet() {
  return jsonResponse_({
    ok: true,
    service: 'nisigma-contact-form'
  });
}

/**
 * ホームページのフォームからの送信を受け取る。
 * ブラウザ側はCORSの事前確認を避けるため、JSONをtext/plainで送る。
 */
function doPost(e) {
  try {
    const payload = parsePayload_(e);

    // 人には見えない入力欄。埋まっている送信は保存も通知もしない。
    if (String(payload.website || '').trim()) {
      return jsonResponse_({ ok: true });
    }

    const contact = validateContact_(payload);
    const duplicateKey = duplicateKey_(contact);
    const cache = CacheService.getScriptCache();

    if (cache.get(duplicateKey)) {
      return jsonResponse_({ ok: true, duplicate: true });
    }

    const receivedAt = new Date();
    const row = appendContact_(receivedAt, contact);
    cache.put(duplicateKey, '1', CONTACT_DUPLICATE_SECONDS);

    let mailNotified = true;
    try {
      sendNotificationMail_(receivedAt, contact);
      updateMailStatus_(row, '送信済み');
    } catch (error) {
      mailNotified = false;
      Logger.log('メール通知に失敗しました（行' + row + '）: ' + error);
      updateMailStatus_(row, '失敗: ' + String(error).slice(0, 200));
    }

    return jsonResponse_({
      ok: true,
      mailNotified: mailNotified
    });
  } catch (error) {
    Logger.log('お問い合わせの受付に失敗しました: ' + error);
    return jsonResponse_({
      ok: false,
      message: error && error.userMessage
        ? error.userMessage
        : '送信できませんでした。時間をおいて、もう一度お試しください。'
    });
  }
}

/**
 * 設定確認用。実行すると通知先へテストメールが届く。
 */
function sendContactMailTest() {
  MailApp.sendEmail({
    to: getNotifyEmail_(),
    subject: '[nisigma200.github.io] お問い合わせフォームのメール通知テスト',
    body: 'お問い合わせフォームのメール通知テストです。'
  });
}

function parsePayload_(e) {
  if (!e) {
    throw userError_('送信内容を確認できませんでした。');
  }

  const contents = e.postData && e.postData.contents
    ? String(e.postData.contents)
    : '';

  if (contents.length > CONTACT_MAX_BODY_LENGTH) {
    throw userError_('送信内容が長すぎます。');
  }

  if (contents) {
    try {
      return JSON.parse(contents);
    } catch (error) {
      throw userError_('送信内容を確認できませんでした。');
    }
  }

  return e.parameter || {};
}

function validateContact_(payload) {
  const startedAt = Number(payload.startedAt || 0);
  const elapsed = Date.now() - startedAt;

  if (!startedAt || elapsed < CONTACT_MIN_FILL_MILLISECONDS ||
      elapsed > CONTACT_MAX_FILL_MILLISECONDS) {
    throw userError_(
      '送信できませんでした。ページを再読み込みして、もう一度お試しください。'
    );
  }

  const contact = {
    name: normalizeSingleLine_(payload.name),
    email: normalizeSingleLine_(payload.email).toLowerCase(),
    type: normalizeSingleLine_(payload.type),
    message: String(payload.message || '').trim()
  };

  if (!contact.name || contact.name.length > 100) {
    throw userError_('お名前を100文字以内で入力してください。');
  }

  if (!contact.email || contact.email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email)) {
    throw userError_('メールアドレスを正しく入力してください。');
  }

  if (CONTACT_TYPES.indexOf(contact.type) === -1) {
    throw userError_('お問い合わせ種別を選択してください。');
  }

  if (!contact.message || contact.message.length > 5000) {
    throw userError_('お問い合わせ内容を5000文字以内で入力してください。');
  }

  return contact;
}

function appendContact_(receivedAt, contact) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);

  try {
    const sheet = getContactSheet_();
    sheet.appendRow([
      receivedAt,
      safeCellValue_(contact.name),
      safeCellValue_(contact.email),
      contact.type,
      safeCellValue_(contact.message),
      '未通知'
    ]);
    const row = sheet.getLastRow();
    sheet.getRange(row, 1).setNumberFormat('yyyy/mm/dd hh:mm:ss');
    sheet.getRange(row, 5).setWrap(true);
    return row;
  } finally {
    lock.releaseLock();
  }
}

function updateMailStatus_(row, status) {
  try {
    getContactSheet_().getRange(row, 6).setValue(status);
  } catch (error) {
    Logger.log('メール通知状態の記録に失敗しました（行' + row + '）: ' + error);
  }
}

function getContactSheet_() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();

  if (!spreadsheet) {
    throw new Error(
      '保存先スプレッドシートに紐付けたApps Scriptプロジェクトで実行してください。'
    );
  }

  let sheet = spreadsheet.getSheetByName(CONTACT_SHEET_NAME);

  if (!sheet) {
    sheet = spreadsheet.insertSheet(CONTACT_SHEET_NAME);
  }

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, CONTACT_HEADERS.length)
      .setValues([CONTACT_HEADERS])
      .setFontWeight('bold');
  } else {
    const headers = sheet.getRange(1, 1, 1, CONTACT_HEADERS.length)
      .getValues()[0];
    const matches = CONTACT_HEADERS.every(function (header, index) {
      return headers[index] === header;
    });

    if (!matches) {
      throw new Error(
        'シート「' + CONTACT_SHEET_NAME + '」の1行目が見出しと一致しません。'
      );
    }
  }

  return sheet;
}

function getNotifyEmail_() {
  const properties = PropertiesService.getScriptProperties();
  const notifyEmail = String(
    properties.getProperty('NOTIFY_EMAIL') || CONTACT_DEFAULT_NOTIFY_EMAIL
  ).trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(notifyEmail)) {
    throw new Error('通知先メールアドレスが正しくありません。');
  }

  return notifyEmail;
}

function sendNotificationMail_(receivedAt, contact) {
  const submittedAt = Utilities.formatDate(
    receivedAt,
    'Asia/Tokyo',
    'yyyy/MM/dd HH:mm'
  );

  const body = [
    'nisigma200.github.io のお問い合わせフォームから送信がありました。',
    '',
    '受付日時：' + submittedAt,
    'お名前：' + contact.name,
    'メールアドレス：' + contact.email,
    'お問い合わせ種別：' + contact.type,
    '',
    'お問い合わせ内容：',
    contact.message
  ].join('\n');

  MailApp.sendEmail({
    to: getNotifyEmail_(),
    replyTo: contact.email,
    subject: '[nisigma200.github.io] お問い合わせ（' + contact.type + '）',
    body: body
  });
}

function duplicateKey_(contact) {
  const source = [
    contact.email,
    contact.type,
    contact.message
  ].join('\n');
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    source,
    Utilities.Charset.UTF_8
  );
  const hex = digest.map(function (byte) {
    const value = byte < 0 ? byte + 256 : byte;
    return ('0' + value.toString(16)).slice(-2);
  }).join('');

  return 'contact-duplicate:' + hex;
}

function normalizeSingleLine_(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function safeCellValue_(value) {
  const text = String(value || '');
  return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
}

function userError_(message) {
  const error = new Error(message);
  error.userMessage = message;
  return error;
}

function jsonResponse_(value) {
  return ContentService
    .createTextOutput(JSON.stringify(value))
    .setMimeType(ContentService.MimeType.JSON);
}
