// WhatsApp linked with a QR code (like WhatsApp Web), through the Baileys library.
// This is NOT Meta's official way: WhatsApp can block a number that sends automated messages, so use a
// number the shop can afford to lose. Meta's Cloud API (services/whatsapp.js) is used instead whenever
// WHATSAPP_TOKEN and WHATSAPP_PHONE_NUMBER_ID are set.
//
// The admin starts the link (Admin > WhatsApp Log > Connect), scans the QR code with the phone
// (WhatsApp > Linked devices > Link a device), and the login is kept in the database, so the API
// reconnects by itself after a restart. "Unlink" logs the device out and deletes the login.
import WhatsAppLinkKey from '../models/WhatsAppLinkKey.js';

const QR_WAIT_MS = 3 * 60e3;       // stop offering QR codes after 3 minutes nobody scanned
const OPEN_WAIT_MS = 25e3;         // how long a send waits for the connection to come up

let baileys = null;                // the library, loaded on first use (the API runs without it too)
let sock = null;
let state = 'off';                 // off | connecting | qr | open | logged-out | unavailable
let qr = '';
let me = '';                       // linked number, digits only
let lastError = '';
let linked = false;                // a phone has scanned the code and its login is saved
let stopping = false;
let retryTimer = null;
let qrTimer = null;
let retries = 0;
const waiters = new Set();

const log = (event, extra = '') => console.log(`[whatsapp-link] ${event}${extra ? ` ${extra}` : ''}`);

// Baileys wants a pino-style logger; keep it quiet except for errors.
const quietLogger = {
  level: 'silent',
  child() { return quietLogger; },
  trace() {}, debug() {}, info() {}, warn() {},
  error() {}, fatal() {}
};

async function loadLibrary() {
  if (baileys) return baileys;
  try {
    baileys = await import('@whiskeysockets/baileys');
    return baileys;
  } catch (err) {
    state = 'unavailable';
    lastError = 'The WhatsApp QR package is not installed on the server (run NPM Install for the API app).';
    throw new Error(lastError);
  }
}

// Login storage in MongoDB, the same shape as Baileys' own file storage.
async function databaseAuthState() {
  const { BufferJSON, initAuthCreds, proto } = baileys;
  const read = async (id) => {
    const doc = await WhatsAppLinkKey.findById(id).lean();
    return doc ? JSON.parse(doc.value, BufferJSON.reviver) : null;
  };
  const write = (id, type, value) => WhatsAppLinkKey.updateOne(
    { _id: id },
    { $set: { type, value: JSON.stringify(value, BufferJSON.replacer) } },
    { upsert: true }
  );
  const decode = (type, value) => (type === 'app-state-sync-key' && value ? proto.Message.AppStateSyncKeyData.fromObject(value) : value);
  const creds = (await read('creds')) || initAuthCreds();
  return {
    state: {
      creds,
      keys: {
        get: async (type, ids) => {
          const docs = await WhatsAppLinkKey.find({ _id: { $in: ids.map((id) => `${type}:${id}`) } }).lean();
          const out = {};
          for (const d of docs) out[d._id.slice(type.length + 1)] = decode(type, JSON.parse(d.value, BufferJSON.reviver));
          return out;
        },
        set: async (data) => {
          const jobs = [];
          for (const type of Object.keys(data)) {
            for (const id of Object.keys(data[type])) {
              const value = data[type][id];
              jobs.push(value ? write(`${type}:${id}`, type, value) : WhatsAppLinkKey.deleteOne({ _id: `${type}:${id}` }));
            }
          }
          await Promise.all(jobs);
        },
        clear: async () => { await WhatsAppLinkKey.deleteMany({ _id: { $ne: 'creds' } }); },
        list: async function* (type) {
          for await (const d of WhatsAppLinkKey.find({ type }).lean().cursor()) {
            yield [d._id.slice(type.length + 1), decode(type, JSON.parse(d.value, BufferJSON.reviver))];
          }
        },
        listIds: async function* (type) {
          for await (const d of WhatsAppLinkKey.find({ type }).select('_id').lean().cursor()) yield d._id.slice(type.length + 1);
        }
      }
    },
    saveCreds: () => write('creds', 'creds', creds)
  };
}

function settle(ok) {
  for (const w of waiters) w(ok);
  waiters.clear();
}

function clearTimers() {
  clearTimeout(retryTimer);
  clearTimeout(qrTimer);
  retryTimer = null;
  qrTimer = null;
}

async function forgetLogin() {
  await WhatsAppLinkKey.deleteMany({});
  linked = false;
  me = '';
}

async function connect() {
  await loadLibrary();
  const { default: makeWASocket, DisconnectReason, Browsers, makeCacheableSignalKeyStore } = baileys;
  const auth = await databaseAuthState();
  stopping = false;
  state = 'connecting';
  const socket = makeWASocket({
    auth: { creds: auth.state.creds, keys: makeCacheableSignalKeyStore(auth.state.keys, quietLogger) },
    logger: quietLogger,
    browser: Browsers.ubuntu('Chrome'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    generateHighQualityLinkPreview: false
  });
  sock = socket;
  socket.ev.on('creds.update', () => { auth.saveCreds().catch((err) => log('save-failed', err.message)); });
  socket.ev.on('connection.update', async (u) => {
    if (sock !== socket) return;
    if (u.qr) {
      qr = u.qr;
      state = 'qr';
      if (!qrTimer) {
        qrTimer = setTimeout(() => {
          qrTimer = null;
          if (!linked && state !== 'open') {
            log('qr-expired');
            stopping = true;
            clearTimeout(retryTimer);
            state = 'off';
            qr = '';
            lastError = 'No phone scanned the QR code in 3 minutes. Press Connect to try again.';
            try { sock?.end(undefined); } catch { /* already closed */ }
            // Nothing was scanned: drop the half-made login, so a later Connect starts clean.
            if (!linked) forgetLogin().catch(() => {});
          }
        }, QR_WAIT_MS);
      }
    }
    if (u.connection === 'open') {
      clearTimers();
      state = 'open';
      qr = '';
      retries = 0;
      lastError = '';
      linked = true;
      me = String(socket.user?.id || '').split(':')[0].split('@')[0];
      log('open', `number=${me.slice(0, 4)}•••${me.slice(-3)}`);
      settle(true);
    }
    if (u.connection === 'close') {
      const code = u.lastDisconnect?.error?.output?.statusCode;
      qr = '';
      settle(false);
      if (code === DisconnectReason.loggedOut) {
        log('logged-out');
        clearTimers();
        state = 'logged-out';
        lastError = 'The phone unlinked this device. Connect again and scan a new QR code.';
        await forgetLogin().catch(() => {});
        return;
      }
      if (stopping) { if (state !== 'logged-out') state = 'off'; return; }
      // Restart requested after the first scan, or a dropped connection: come back with the saved login.
      retries += 1;
      const delay = code === DisconnectReason.restartRequired ? 500 : Math.min(60e3, 2000 * 2 ** Math.min(retries, 5));
      state = 'connecting';
      lastError = code ? `Connection closed (${code}), reconnecting.` : 'Connection closed, reconnecting.';
      log('closed', `code=${code} retry-in=${delay}ms`);
      retryTimer = setTimeout(() => { connect().catch((err) => { lastError = err.message; state = 'off'; }); }, delay);
    }
  });
  return socket;
}

// Called once at start-up: reconnect if a login was saved earlier.
export async function startWhatsAppLink() {
  // Local test servers that share a database with a real site must never take over its linked number.
  if (process.env.WHATSAPP_LINK_DISABLED === 'true') { log('disabled', '(WHATSAPP_LINK_DISABLED)'); return; }
  try {
    // WhatsApp saves a login before anything is scanned; only one with a number ("me") is a real link.
    const doc = await WhatsAppLinkKey.findById('creds').select('value').lean();
    linked = Boolean(doc && JSON.parse(doc.value)?.me?.id);
  } catch { linked = false; }
  if (!linked) return;
  try {
    await connect();
  } catch (err) {
    log('start-failed', err.message);
  }
}

// Admin pressed Connect: show a QR code (or reconnect with the saved login).
export async function beginLink() {
  if (process.env.WHATSAPP_LINK_DISABLED === 'true') throw new Error('WhatsApp linking is switched off on this server.');
  if (state === 'open' || state === 'qr' || state === 'connecting') return linkStatus();
  clearTimers();
  retries = 0;
  lastError = '';
  await connect();
  return linkStatus();
}

// Admin pressed Unlink: log out of WhatsApp and delete the saved login.
export async function unlink() {
  stopping = true;
  clearTimers();
  try { if (sock && state === 'open') await sock.logout(); } catch { /* already gone */ }
  try { sock?.end(undefined); } catch { /* ignore */ }
  sock = null;
  state = 'off';
  qr = '';
  await forgetLogin();
  return linkStatus();
}

export function linkReady() { return linked; }
export function linkedNumber() { return me; }

export async function linkStatus() {
  let qrImage = '';
  if (state === 'qr' && qr) {
    const QRCode = (await import('qrcode')).default;
    qrImage = await QRCode.toDataURL(qr, { margin: 1, width: 280 });
  }
  return { state, linked, number: me ? `${me.slice(0, 4)}•••${me.slice(-3)}` : '', qrImage, lastError };
}

function waitForOpen(ms) {
  if (state === 'open') return Promise.resolve(true);
  return new Promise((resolve) => {
    const t = setTimeout(() => { waiters.delete(done); resolve(false); }, ms);
    const done = (ok) => { clearTimeout(t); resolve(ok); };
    waiters.add(done);
  });
}

// Send one plain text message. Errors carry `permanent` when trying again cannot help.
export async function sendLinkedText(to, text) {
  if (!linked) {
    const e = new Error('No WhatsApp number is linked.');
    e.permanent = true;
    throw e;
  }
  if (process.env.WHATSAPP_LINK_DISABLED === 'true') throw new Error('WhatsApp linking is switched off on this server.');
  if (state !== 'open' && state !== 'connecting') await connect();
  if (!(await waitForOpen(OPEN_WAIT_MS))) {
    const e = new Error('WhatsApp is not connected right now.');
    e.code = 'NOT_CONNECTED';
    throw e;
  }
  const [found] = (await sock.onWhatsApp(to)) || [];
  if (!found?.exists) {
    const e = new Error('This number is not on WhatsApp.');
    e.code = 'NOT_ON_WHATSAPP';
    e.permanent = true;
    throw e;
  }
  const sent = await sock.sendMessage(found.jid, { text });
  // A short pause between messages, so a burst never looks like spam.
  await new Promise((r) => setTimeout(r, 1500));
  return { id: sent?.key?.id || '' };
}
