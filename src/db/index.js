import { JsonStore } from './jsonStore.js';
import { createFirestoreStore } from './firestoreStore.js';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

let instance = null;

export function getDb() {
  if (instance) return instance;
  if (config.dbDriver === 'json') {
    instance = new JsonStore({ dir: config.dataDir, strict: config.dbStrict, logger });
    return instance;
  }
  throw new Error(
    `DB_DRIVER='${config.dbDriver}' requires async init. Call await initDb() at startup before using getDb().`,
  );
}

/** Async initializer — call once at startup. */
export async function initDb() {
  if (instance) return instance;
  if (config.dbDriver === 'json') {
    instance = new JsonStore({ dir: config.dataDir, strict: config.dbStrict, logger });
    return instance;
  }
  if (config.dbDriver === 'firestore') {
    instance = await createFirestoreStore();
    return instance;
  }
  throw new Error(`Unsupported DB_DRIVER '${config.dbDriver}' (supported: json, firestore)`);
}

/** Test helper: swap the singleton. */
export function setDb(db) {
  instance = db;
}

/** Reset the singleton (useful for tests). */
export function resetDb() {
  instance = null;
}
