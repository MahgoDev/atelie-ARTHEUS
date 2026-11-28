import { keyOf, heads, validateRecord } from './records.js';
import { reconcile } from './conflicts.js';

export class SyncEngine {
    constructor({ store, account, drive, notify = () => {}, online = () => navigator.onLine, authorized = () => true }) {
        Object.assign(this, { store, account, drive, notify, online, authorized });
        this.running = null;
    }
    guard() {
        if (!this.online()) throw Error('Sem internet.');
        if (!this.authorized()) throw Error('Autorização expirada.');
        this.drive.guard?.();
    }
    async catalog() {
        this.guard();
        const files = await this.drive.list(), state = await this.store.read(this.account), remote = {};
        for (const f of files) {
            this.guard();
            const cached = state.remote[f.id];
            if (cached && cached.version !== f.version) throw Error('Uma revisão imutável foi alterada no Drive. Preserve uma cópia e revise o arquivo.');
            remote[f.id] = cached || { version: f.version, record: validateRecord(await this.drive.read(f)) };
        }
        if (Object.keys(state.remote).some(id => !remote[id])) throw Error('Uma revisão conhecida foi removida ou deixou de ser privada. Nenhum registro local foi apagado.');
        this.guard();
        await this.store.update(this.account, s => { s.remote = remote; });
        const grouped = new Map();
        for (const { record } of Object.values(remote)) {
            const key = keyOf(record);
            grouped.set(key, [...(grouped.get(key) || []), record]);
        }
        return new Map([...grouped].map(([key, rows]) => [key, heads(rows)]));
    }
    run() {
        if (!this.running) this.running = this.cycle().finally(() => { this.running = null; });
        return this.running;
    }
    async cycle() {
        this.guard();
        if (!(await this.store.read(this.account)).enabled) throw Error('Confirme a migração antes de sincronizar.');
        this.notify('Sincronizando');
        let catalog = await this.catalog();
        const keys = new Set([...catalog.keys(), ...Object.keys((await this.store.read(this.account)).entries)]);
        for (const key of keys) {
            this.guard();
            let outgoing;
            await this.store.update(this.account, state => {
                const e = state.entries[key], remote = catalog.get(key) || [];
                // A recovery conflict persists until the user chooses a version.
                if (e?.conflict && !refreshConflict(state, e, remote)) return;
                const action = reconcile(e, remote);
                if (action === 'conflict') {
                    state.entries[key] = { ...(e || { record: remote[0], pending: false }), conflict: remote };
                } else if (action === 'download' || action === 'ack') {
                    state.entries[key] = { record: remote[0], pending: false, uploadId: null };
                } else if (action === 'upload') outgoing = structuredClone(e);
            });
            if (!outgoing) continue;
            // Recheck remote ancestry immediately before publishing a revision.
            catalog = await this.catalog();
            if (reconcile(outgoing, catalog.get(key) || []) !== 'upload') {
                await this.store.update(this.account, s => {
                    const e = s.entries[key];
                    if (e?.record.revision === outgoing.record.revision) e.conflict = catalog.get(key) || [];
                });
                continue;
            }
            let uploadId = outgoing.uploadId;
            if (!uploadId) {
                uploadId = await this.drive.allocate();
                this.guard();
                await this.store.update(this.account, s => {
                    const e = s.entries[key];
                    if (e.record.revision === outgoing.record.revision) e.uploadId = uploadId;
                });
            }
            this.guard();
            await this.drive.write(outgoing.record, uploadId);
            this.guard();
            await this.store.update(this.account, s => {
                const current = s.entries[key];
                if (current.record.revision === outgoing.record.revision) current.pending = false;
                else if (current.pending) {
                    // An edit committed while HTTP was in flight must descend from the sent revision.
                    current.record.parents = [...new Set([...current.record.parents, outgoing.record.revision])];
                }
            });
        }
        // Discover concurrent append-only writes; neither writer overwrites the other.
        catalog = await this.catalog();
        await this.store.update(this.account, s => {
            for (const [key, remote] of catalog) {
                const e = s.entries[key];
                if (e?.conflict && !refreshConflict(s, e, remote)) continue;
                const action = reconcile(e, remote);
                if (action === 'conflict') s.entries[key] = { ...(e || { record: remote[0], pending: false }), conflict: remote };
                else if (action === 'download' || action === 'ack') s.entries[key] = { record: remote[0], pending: false, uploadId: null };
            }
            s.lastSync = new Date().toISOString();
        });
        this.notify('complete');
    }
}

function refreshConflict(state, entry, remote) {
    const history = new Map(Object.values(state.remote).map(v => [v.record.revision, v.record]));
    const ancestors = new Set();
    const visit = revision => {
        if (ancestors.has(revision)) return;
        ancestors.add(revision);
        history.get(revision)?.parents.forEach(visit);
    };
    if (remote.length === 1) visit(remote[0].revision);
    if (!entry.pending && entry.conflict.every(r => ancestors.has(r.revision))) {
        delete entry.conflict; return true;
    }
    entry.conflict = [...new Map([...entry.conflict, ...remote].map(r => [r.revision, r])).values()];
    return false;
}
