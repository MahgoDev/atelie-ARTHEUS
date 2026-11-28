import { kinds, emptyRecords, keyOf, makeRecord, validateContent, canonical } from './records.js';

export const databaseName = 'artheus-sync-v1';
export const fresh = () => ({ enabled: false, auto: true, entries: {}, remote: {}, lastSync: null, migrationBackup: null, initialized: false });
/** Each callback is synchronous; records and outbox commit in the same transaction. */
export class SyncStore {
    async open() {
        if (!this.opening) this.opening = new Promise((resolve, reject) => {
            const r = indexedDB.open(databaseName, 1);
            r.onupgradeneeded = () => r.result.createObjectStore('accounts');
            r.onerror = () => { this.opening = null; reject(r.error); };
            r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.opening = null; }; resolve(r.result); };
        });
        return this.opening;
    }
    async transaction(accounts, change) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('accounts', 'readwrite'), store = tx.objectStore('accounts');
            const states = {}; let remaining = accounts.length, result, failure;
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(failure || tx.error || Error('Falha no armazenamento da sincronização.'));
            for (const account of accounts) {
                const r = store.get(account);
                r.onsuccess = () => {
                    states[account] = r.result || fresh();
                    if (--remaining) return;
                    try { result = change(states); for (const key of accounts) store.put(states[key], key); }
                    catch (e) { failure = e; tx.abort(); }
                };
            }
        });
    }
    update(account, change) { return this.transaction([account], states => change(states[account])); }
    read(account) { return this.update(account, state => structuredClone(state)); }
}
export function putLocal(state, kind, data, device, { exact = false } = {}) {
    const now = new Date().toISOString(), id = data.id || crypto.randomUUID();
    const key = kind + ':' + id, old = state.entries[key];
    const row = exact ? data : { ...data, id, schemaVersion: 1, createdAt: old?.record.createdAt || now, updatedAt: now };
    validateContent(kind, row);
    if (old && !old.record.deleted && canonical(row) === canonical(old.record.content)) return row;
    const parents = old?.pending ? old.record.parents : old ? [old.record.revision] : [];
    const record = makeRecord(kind, row, device, old?.record, false, parents);
    state.entries[key] = { ...old, record, pending: true, uploadId: null };
    return row;
}
export function removeLocal(state, kind, id, device) {
    const key = kind + ':' + id, old = state.entries[key];
    if (!old || old.record.deleted) return;
    state.recovery ||= [];
    state.recovery.push({ at: new Date().toISOString(), key, versions: [old.record] });
    state.entries[key] = { ...old, record: makeRecord(kind, null, device, old.record, true, old.pending ? old.record.parents : [old.record.revision]), pending: true, uploadId: null };
    if (kind === 'idea') removeLocal(state, 'favorite', 'idea-' + id, device);
    if (kind === 'sheet') for (const e of Object.values(state.entries)) {
        if (e.record.kind === 'reflection' && e.record.content?.sheetId === id) putLocal(state, 'reflection', { ...e.record.content, sheetId: '' }, device);
    }
}
export function dumpState(state) {
    const records = emptyRecords();
    for (const e of Object.values(state.entries)) if (!e.record.deleted) records[e.record.kind].push(e.record.content);
    return records;
}
export function backend(store, account, device, changed = () => {}) {
    const expected = new Map(), loadedKinds = new Set();
    const write = async fn => { const result = await store.update(account, fn); changed(); return result; };
    return {
        scope() { return backend(store, account, device, changed); },
        async list(kind) {
            const state = await store.read(account);
            loadedKinds.add(kind);
            for (const [key, e] of Object.entries(state.entries)) if (e.record.kind === kind) expected.set(key, e.record.revision);
            return dumpState(state)[kind].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        },
        async dump() { return dumpState(await store.read(account)); },
        save(kind, row) { return write(state => {
            const key = kind + ':' + row.id, previous = state.entries[key];
            const stale = previous && loadedKinds.has(kind) && expected.get(key) !== previous.record.revision;
            const saved = putLocal(state, kind, row, device);
            const entry = state.entries[kind + ':' + saved.id];
            if (stale) {
                entry.record.parents = expected.has(key) ? [expected.get(key)] : [];
                entry.conflict = [...(previous.conflict || []), previous.record];
            }
            expected.set(kind + ':' + saved.id, entry.record.revision);
            return saved;
        }); },
        remove(kind, id) { return write(state => {
            const key = kind + ':' + id, previous = state.entries[key];
            removeLocal(state, kind, id, device);
            if (previous && loadedKinds.has(kind) && expected.get(key) !== previous.record.revision) {
                state.entries[key].record.parents = expected.has(key) ? [expected.get(key)] : [];
                state.entries[key].conflict = [...(previous.conflict || []), previous.record];
            }
            if (state.entries[key]) expected.set(key, state.entries[key].record.revision);
            const favorite = state.entries['favorite:idea-' + id];
            if (kind === 'idea' && favorite) expected.set('favorite:idea-' + id, favorite.record.revision);
        }); },
        // Existing explicit backup replacement remains local-first and produces tombstones.
        restore(records) { return write(state => {
            for (const kind of kinds) {
                for (const e of Object.values(state.entries)) if (e.record.kind === kind && !records[kind].some(r => r.id === e.record.id)) removeLocal(state, kind, e.record.id, device);
                for (const row of records[kind]) putLocal(state, kind, row, device, { exact: true });
            }
        }); }
    };
}
export async function initializeLocal(store, records, preferences, device) {
    await store.update('local', state => {
        if (state.initialized) return;
        state.migrationBackup = { application: 'Ateliê ARTHEUS', schemaVersion: 1, exportedAt: new Date().toISOString(), records, preferences };
        for (const kind of kinds) for (const row of records[kind]) putLocal(state, kind, row, device, { exact: true });
        state.initialized = true;
    });
}
