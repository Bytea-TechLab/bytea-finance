// Wrapper proprio de IndexedDB (sem Dexie).
// Banco de sessao global: 'financas-session-v1' (guarda sessao ativa e tema).
// Banco de dados do usuario: 'financas-v1-u<userId>' ou 'financas-demo'.

const SESSION_DB_NAME = 'financas-session-v1';
const SESSION_DB_VERSION = 1;
const USER_DB_VERSION = 1;

export const ENTITY_STORES = ['payment_methods', 'categories', 'budgets', 'transactions'];

let sessionDbPromise = null;
let activeUserDb = null;
let activeUserDbName = null;

function openIdb(name, version, onUpgrade) {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, version);
    req.onupgradeneeded = (event) => {
      onUpgrade(req.result, event.oldVersion, req.transaction);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error(`Falha ao abrir IndexedDB: ${name}`));
  });
}

function txDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Erro em transacao IndexedDB'));
    tx.onabort = () => reject(tx.error || new Error('Transacao IndexedDB abortada'));
  });
}

function reqPromise(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Erro em requisicao IndexedDB'));
  });
}

async function getSessionDb() {
  if (!sessionDbPromise) {
    sessionDbPromise = openIdb(SESSION_DB_NAME, SESSION_DB_VERSION, (db) => {
      if (!db.objectStoreNames.contains('kv')) {
        db.createObjectStore('kv', { keyPath: 'key' });
      }
    });
  }
  return sessionDbPromise;
}

export async function getSessionValue(key, defaultValue = null) {
  const db = await getSessionDb();
  const tx = db.transaction('kv', 'readonly');
  const row = await reqPromise(tx.objectStore('kv').get(key));
  return row ? row.value : defaultValue;
}

export async function setSessionValue(key, value) {
  const db = await getSessionDb();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put({ key, value });
  await txDone(tx);
}

export async function removeSessionValue(key) {
  const db = await getSessionDb();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').delete(key);
  await txDone(tx);
}

function upgradeUserDb(db) {
  for (const storeName of ENTITY_STORES) {
    if (!db.objectStoreNames.contains(storeName)) {
      const store = db.createObjectStore(storeName, { keyPath: 'id' });
      store.createIndex('_dirty', '_dirty', { unique: false });
      store.createIndex('updated_at', 'updated_at', { unique: false });
      if (storeName === 'transactions') {
        store.createIndex('occurred_on', 'occurred_on', { unique: false });
        store.createIndex('category_id', 'category_id', { unique: false });
        store.createIndex('payment_method_id', 'payment_method_id', { unique: false });
      }
    }
  }
  if (!db.objectStoreNames.contains('meta')) {
    db.createObjectStore('meta', { keyPath: 'key' });
  }
}

export async function openUserDatabase(dbName) {
  if (activeUserDb && activeUserDbName === dbName) {
    return activeUserDb;
  }
  closeUserDatabase();
  activeUserDb = await openIdb(dbName, USER_DB_VERSION, upgradeUserDb);
  activeUserDbName = dbName;
  return activeUserDb;
}

export function closeUserDatabase() {
  if (activeUserDb) {
    activeUserDb.close();
    activeUserDb = null;
    activeUserDbName = null;
  }
}

export async function deleteDatabaseByName(dbName) {
  if (activeUserDbName === dbName) {
    closeUserDatabase();
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.deleteDatabase(dbName);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error || new Error(`Falha ao apagar banco: ${dbName}`));
    req.onblocked = () => resolve();
  });
}

function requireDb() {
  if (!activeUserDb) {
    throw new Error('Banco de dados do usuario nao esta aberto.');
  }
  return activeUserDb;
}

export async function getMeta(key, defaultValue = null) {
  const db = requireDb();
  const tx = db.transaction('meta', 'readonly');
  const row = await reqPromise(tx.objectStore('meta').get(key));
  return row ? row.value : defaultValue;
}

export async function setMeta(key, value) {
  const db = requireDb();
  const tx = db.transaction('meta', 'readwrite');
  tx.objectStore('meta').put({ key, value });
  await txDone(tx);
}

export async function getAll(storeName) {
  const db = requireDb();
  const tx = db.transaction(storeName, 'readonly');
  return reqPromise(tx.objectStore(storeName).getAll());
}

export async function getById(storeName, id) {
  const db = requireDb();
  const tx = db.transaction(storeName, 'readonly');
  const res = await reqPromise(tx.objectStore(storeName).get(id));
  return res || null;
}

export async function putRecord(storeName, record) {
  const db = requireDb();
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).put(record);
  await txDone(tx);
  return record;
}

export async function putMany(storeName, records) {
  if (!records.length) return;
  const db = requireDb();
  const tx = db.transaction(storeName, 'readwrite');
  const store = tx.objectStore(storeName);
  for (const r of records) {
    store.put(r);
  }
  await txDone(tx);
}

export async function getDirty(storeName) {
  const db = requireDb();
  const tx = db.transaction(storeName, 'readonly');
  const idx = tx.objectStore(storeName).index('_dirty');
  return reqPromise(idx.getAll(1));
}

export async function clearAllStores() {
  const db = requireDb();
  const allNames = [...ENTITY_STORES, 'meta'];
  const tx = db.transaction(allNames, 'readwrite');
  for (const name of allNames) {
    tx.objectStore(name).clear();
  }
  await txDone(tx);
}
