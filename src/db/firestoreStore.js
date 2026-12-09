/**
 * Firestore implementation of the adapter in ./adapter.js.
 *
 * Wraps @google-cloud/firestore so that every collection/doc/query/batch
 * operation matches the contract in adapter.js exactly. Application code
 * continues to import getDb() from ./index.js and never touches storage
 * directly.
 *
 * Config via env:
 *   FIRESTORE_PROJECT_ID   (optional — auto-detected on GCP)
 *   GOOGLE_APPLICATION_CREDENTIALS  (path to service account JSON)
 *   FIRESTORE_DATABASE_ID  (optional, defaults to '(default)')
 */
import { Firestore, FieldValue } from '@google-cloud/firestore';
import { DbError } from './adapter.js';
import { ulid } from '../lib/ids.js';

const NAME_RE = /^[A-Za-z0-9_\-]+$/;

function mapError(err) {
  const code = err?.code;
  // gRPC status codes: 5=NOT_FOUND, 6=ALREADY_EXISTS, 3=INVALID_ARGUMENT, 9=FAILED_PRECONDITION
  if (code === 5) return new DbError('not-found', err.message);
  if (code === 6) return new DbError('already-exists', err.message);
  if (code === 3) return new DbError('invalid-argument', err.message);
  if (code === 9) return new DbError('failed-precondition', err.message);
  return err;
}

class DocSnapshot {
  constructor(snap) {
    this._snap = snap;
  }
  get id() {
    return this._snap.id;
  }
  get exists() {
    return this._snap.exists;
  }
  data() {
    return this._snap.data ? this._snap.data() : undefined;
  }
}

class QuerySnapshot {
  constructor(snap) {
    this._snap = snap;
    this.docs = snap.docs.map((d) => new DocSnapshot(d));
  }
  get size() {
    return this._snap.size;
  }
  get empty() {
    return this._snap.empty;
  }
  forEach(fn) {
    this._snap.forEach((d) => fn(new DocSnapshot(d)));
  }
}

class DocRef {
  constructor(ref) {
    this._ref = ref;
    this.id = ref.id;
  }
  get path() {
    return this._ref.path;
  }
  async get() {
    try {
      const snap = await this._ref.get();
      return new DocSnapshot(snap);
    } catch (err) {
      throw mapError(err);
    }
  }
  async set(data, opts = {}) {
    try {
      if (opts.merge) {
        await this._ref.set(data, { merge: true });
      } else {
        await this._ref.set(data);
      }
    } catch (err) {
      throw mapError(err);
    }
  }
  async create(data) {
    try {
      await this._ref.create(data);
    } catch (err) {
      throw mapError(err);
    }
  }
  async update(partial) {
    try {
      await this._ref.update(partial);
    } catch (err) {
      throw mapError(err);
    }
  }
  async delete() {
    try {
      await this._ref.delete();
    } catch (err) {
      throw mapError(err);
    }
  }
}

class Query {
  constructor(q) {
    this._q = q;
  }
  _wrap(q) {
    return new Query(q);
  }
  where(field, op, value) {
    return this._wrap(this._q.where(field, op, value));
  }
  orderBy(field, dir = 'asc') {
    return this._wrap(this._q.orderBy(field, dir));
  }
  limit(n) {
    return this._wrap(this._q.limit(n));
  }
  startAfter(...values) {
    return this._wrap(this._q.startAfter(...values));
  }
  async get() {
    try {
      const snap = await this._q.get();
      return new QuerySnapshot(snap);
    } catch (err) {
      throw mapError(err);
    }
  }
}

class CollectionRef extends Query {
  constructor(col) {
    super(col);
    this._col = col;
  }
  doc(id) {
    if (id === undefined) id = ulid();
    if (typeof id !== 'string' || id.length === 0 || id.includes('/')) {
      throw new DbError('invalid-argument', 'Document id must be a non-empty string without "/"');
    }
    return new DocRef(this._col.doc(id));
  }
  async add(data) {
    const ref = this.doc();
    await ref.create(data);
    return ref;
  }
}

class WriteBatch {
  constructor(batch) {
    this._batch = batch;
  }
  set(ref, data, opts = {}) {
    if (opts.merge) {
      this._batch.set(ref._ref, data, { merge: true });
    } else {
      this._batch.set(ref._ref, data);
    }
    return this;
  }
  update(ref, partial) {
    this._batch.update(ref._ref, partial);
    return this;
  }
  delete(ref) {
    this._batch.delete(ref._ref);
    return this;
  }
  async commit() {
    try {
      await this._batch.commit();
    } catch (err) {
      throw mapError(err);
    }
  }
}

export class FirestoreStore {
  constructor({ projectId, databaseId, keyFilename } = {}) {
    const opts = {};
    if (projectId) opts.projectId = projectId;
    if (databaseId) opts.databaseId = databaseId;
    if (keyFilename) opts.keyFilename = keyFilename;
    this._fs = new Firestore(opts);
    this._closed = false;
  }

  collection(name) {
    if (typeof name !== 'string' || !NAME_RE.test(name)) {
      throw new DbError('invalid-argument', `Invalid collection name '${name}'`);
    }
    return new CollectionRef(this._fs.collection(name));
  }

  batch() {
    return new WriteBatch(this._fs.batch());
  }

  async close() {
    this._closed = true;
    // Firestore client doesn't require explicit close in most cases
  }
}

export async function createFirestoreStore() {
  const projectId = process.env.FIRESTORE_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  const databaseId = process.env.FIRESTORE_DATABASE_ID;
  const keyFilename = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  return new FirestoreStore({ projectId, databaseId, keyFilename });
}
