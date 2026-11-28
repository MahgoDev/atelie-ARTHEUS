import { session } from '../drive/auth.js';
import { localDB, useBackend, preferences } from '../data.js';
import { SyncStore, backend, initializeLocal, dumpState } from './storage.js';
import { SyncDrive } from './drive.js';
import { SyncEngine } from './engine.js';
import { canonical, kinds, keyOf } from './records.js';
import { preview, migrate, mergeRecovery } from './migration.js';
import { validateBackup } from '../backup.js';

export class SyncRuntime extends EventTarget {
    store = new SyncStore();
    account = null;
    engine = null;
    drive = null;
    message = 'Dados locais';
    working = false;
    generation = 0;
    async start() {
        this.device = localStorage.getItem('artheus-sync-device') || crypto.randomUUID();
        localStorage.setItem('artheus-sync-device', this.device);
        if (!(await this.store.read('local')).initialized) await initializeLocal(this.store, await localDB.dump(), preferences(), this.device);
        this.local();
        session.addEventListener('change', () => { this.connection().catch(() => this.fail()); });
        window.addEventListener('online', () => { if (!this.account) this.connection().catch(() => this.fail()); else this.schedule(true); });
        window.addEventListener('offline', () => this.emit());
        document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - (this.lastAttempt || 0) > 60000) this.schedule(true); });
        window.addEventListener('focus', () => { if (Date.now() - (this.lastAttempt || 0) > 60000) this.schedule(true); });
        if ('BroadcastChannel' in globalThis) {
            this.channel = new BroadcastChannel('artheus-sync-events');
            this.channel.onmessage = () => { this.emit(); this.schedule(); };
        }
        this.connection().catch(error => this.fail(error));
    }
    local() { useBackend(backend(this.store, 'local', this.device, () => this.changed())); }
    changed() { this.emit(); this.channel?.postMessage('changed'); this.schedule(); }
    emit() { this.dispatchEvent(new Event('change')); }
    context() { window.dispatchEvent(new Event('sync-context')); this.emit(); }
    fail(error) { this.message = error instanceof TypeError ? 'Falha de sincronização. Confira a conexão e tente novamente.' : error?.message || 'Falha de sincronização. Tente novamente.'; this.emit(); }
    async connection() {
        const generation = ++this.generation;
        clearTimeout(this.timer);
        this.account = null; this.engine = null; this.drive = null; this.plan = null;
        this.local(); this.context();
        if (!session.connected || !navigator.onLine) { this.message = session.message || 'Dados locais'; this.emit(); return; }
        const drive = new SyncDrive(session);
        try {
            const account = await drive.account();
            const state = await this.store.read(account.id);
            if (generation !== this.generation) return;
            this.account = account; this.drive = drive;
            if (state.enabled) this.activate();
            else { this.message = 'Prévia e confirmação necessárias'; this.emit(); }
        } catch (error) { if (generation === this.generation) this.fail(error); }
    }
    activate() {
        const account = this.account.id, drive = this.drive;
        useBackend(backend(this.store, account, this.device, () => this.changed()));
        this.engine = new SyncEngine({ store: this.store, account, drive,
            authorized: () => session.connected && this.account?.id === account && this.drive === drive,
            notify: state => { if (this.drive === drive && this.account?.id === account) { this.message = state === 'complete' ? 'Sincronizado' : state; this.emit(); } } });
        this.context(); this.schedule(true);
    }
    async snapshot() {
        const generation = this.generation, account = this.account;
        let state = await this.store.read(account?.id || 'local');
        if (account && !state.enabled) state = await this.store.read('local');
        if (generation !== this.generation) return this.snapshot();
        const entries = Object.values(state.entries), pending = entries.filter(e => e.pending).length, conflicts = entries.filter(e => e.conflict).length;
        let status = this.message;
        if (!navigator.onLine) status = 'Sem internet';
        else if (!session.connected && /expir/i.test(session.message)) status = 'Autorização expirada';
        else if (this.working) status = 'Sincronizando';
        else if (conflicts) status = 'Conflito encontrado';
        else if (state.enabled && pending && this.message === 'Sincronizado') status = 'Alterações pendentes';
        return { state, pending, conflicts, status, account, connected: session.connected, enabled: state.enabled, working: this.working };
    }
    schedule(immediate = false) {
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.sync(false).catch(error => this.fail(error)), immediate ? 0 : 1600);
    }
    async sync(manual = true) {
        const engine = this.engine;
        if (!engine || this.working) return;
        if (!manual && !(await this.store.read(engine.account)).auto) return;
        if (!navigator.onLine) { this.emit(); return; }
        if (!navigator.locks) throw Error('Este navegador não oferece o bloqueio necessário à sincronização segura. Use uma versão atual.');
        if (engine !== this.engine) return;
        this.working = true; this.lastAttempt = Date.now(); this.emit();
        try {
            await navigator.locks.request('artheus-sync:' + engine.account, { mode: 'exclusive' }, () => engine.run());
            if (this.engine === engine) { this.message = 'Sincronizado'; this.retry = 0; }
        } catch (error) {
            if (this.engine === engine) {
                this.fail(error);
                this.retry = Math.min((this.retry || 7500) * 2, 120000);
                clearTimeout(this.timer);
                this.timer = setTimeout(() => this.sync(false).catch(() => {}), this.retry);
            }
            throw error;
        } finally {
            this.working = false; this.emit();
            if (this.engine && this.engine !== engine) this.schedule(true);
            if (this.engine === engine && !this.retry) {
                const state = await this.store.read(engine.account);
                if (Object.values(state.entries).some(e => e.pending && !e.conflict) && state.auto) this.schedule();
            }
        }
    }
    async prepare() {
        const account = this.account, drive = this.drive;
        if (!account || !drive) throw Error('Conecte ao Google pelo Meu Acervo.');
        const local = await this.store.read('local'), files = await drive.list(), remote = [];
        for (const file of files) remote.push(await drive.read(file));
        drive.guard();
        if (account !== this.account) throw Error('A conta mudou. Gere outra prévia.');
        this.plan = { account: account.id, local: canonical(local.entries), summary: preview(local, remote) };
        return this.plan.summary;
    }
    async confirmMigration() {
        if (!this.plan || this.plan.account !== this.account?.id) throw Error('Gere uma prévia para esta conta.');
        this.drive.guard();
        const account = this.account, drive = this.drive;
        await migrate(this.store, account.id, this.plan.local, preferences(), this.device);
        if (account !== this.account || drive !== this.drive) return;
        drive.guard();
        this.plan = null;
        this.activate();
        await this.sync();
    }
    async makeBackup() {
        const account = this.account, drive = this.drive;
        if (!this.engine) throw Error('Ative a sincronização primeiro.');
        await this.sync();
        drive.guard();
        const state = await this.store.read(account.id);
        const payload = { application: 'Ateliê ARTHEUS Sync', schemaVersion: 1, records: Object.values(state.entries).map(e => e.record), conflicts: Object.values(state.entries).filter(e => e.conflict).map(e => ({ key: keyOf(e.record), versions: e.conflict })), recovery: state.recovery || [] };
        const fingerprint = canonical(payload);
        let task = state.backupTask;
        if (!task || task.fingerprint !== fingerprint) {
            task = { id: await drive.allocate(), fingerprint };
            await this.store.update(account.id, s => { s.backupTask = task; });
        }
        await drive.backup(payload, task.id);
    }
    async recoverBackup(id) {
        const account = this.account, drive = this.drive;
        const payload = await drive.readBackup(id);
        const { validateRecord } = await import('./records.js');
        if (payload.application !== 'Ateliê ARTHEUS Sync' || payload.schemaVersion !== 1 || !Array.isArray(payload.records)) throw Error('Backup incompatível.');
        const records = Object.fromEntries(kinds.map(k => [k, []]));
        for (const r of payload.records) { validateRecord(r); if (!r.deleted) records[r.kind].push(r.content); }
        validateBackup({ application: 'Ateliê ARTHEUS', schemaVersion: 1, records, preferences: {} });
        drive.guard();
        if (account !== this.account) throw Error('A conta mudou.');
        await this.store.update(account.id, s => {
            s.restoreBackup = { records: dumpState(s), at: new Date().toISOString() };
            mergeRecovery(s, records, this.device);
        });
        this.changed();
    }
}
export const sync = new SyncRuntime();
