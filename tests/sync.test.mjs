import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backend, fresh, putLocal, initializeLocal, dumpState } from '../src/sync/storage.js';
import { canonical, emptyRecords, makeRecord, keyOf, validateRecord, heads, digest } from '../src/sync/records.js';
import { SyncEngine } from '../src/sync/engine.js';
import { preview, migrate, mergeRecovery } from '../src/sync/migration.js';
import { resolveConflict, preserveCopy } from '../src/sync/conflicts.js';
import { SyncDrive } from '../src/sync/drive.js';
import { validateBackup } from '../src/backup.js';
import { useBackend, captureDB } from '../src/data.js';

class MemoryStore {
    constructor(disk = new Map()) { this.disk = disk; this.tail = Promise.resolve(); }
    transaction(accounts, fn) {
        const task = this.tail.then(() => {
            const states = Object.fromEntries(accounts.map(a => [a, structuredClone(this.disk.get(a) || fresh())]));
            const result = fn(states);
            for (const a of accounts) this.disk.set(a, states[a]);
            return result;
        });
        this.tail = task.catch(() => {}); return task;
    }
    update(a, fn) { return this.transaction([a], states => fn(states[a])); }
    read(a) { return this.update(a, s => structuredClone(s)); }
}
class MockDrive {
    files = new Map(); reads = 0; writes = 0; fail = false; afterCommit; beforeWrite;
    async list() { return [...this.files].map(([id, f]) => ({ id, version: f.version })); }
    async read(f) { this.reads++; return structuredClone(this.files.get(f.id).record); }
    async allocate() { return crypto.randomUUID(); }
    async write(record, id) {
        if (this.fail) throw Error('rede');
        await this.beforeWrite?.(record);
        this.writes++;
        this.files.set(id, { version: '1', record: structuredClone(record) });
        await this.afterCommit?.(record);
        return { id, version: '1' };
    }
}
const row = (id = 'ficha', title = 'Luz') => ({ id, title, schemaVersion: 1, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z', palette: ['#AABBCC'] });
const setup = async (drive = new MockDrive(), store = new MemoryStore(), account = 'google:one') => {
    await store.update(account, s => { s.enabled = true; });
    const data = backend(store, account, 'device-1');
    const engine = new SyncEngine({ store, account, drive, online: () => true });
    return { store, drive, data, engine, account };
};
const entry = async t => (await t.store.read(t.account)).entries['sheet:ficha'];

test('validação estrita e ID estável entre exportação e sincronização', async () => {
    const r = makeRecord('sheet', row(), 'device');
    assert.equal(validateRecord(JSON.parse(JSON.stringify(r))).id, 'ficha');
    assert.equal(await digest(keyOf(r)), await digest('sheet:ficha'));
    for (const change of [r => r.schemaVersion = 99, r => r.content.token = 'segredo', r => r.content.palette = ['ruim'], r => r.id = 'outra', r => r.deleted = true, r => r.parents = [r.revision], r => r.content.title = '', r => r.kind = 'laboratorio']) {
        const bad = structuredClone(r); change(bad); assert.throws(() => validateRecord(bad));
    }
});
test('migração preserva backup v1, IDs e é idempotente; ausências não excluem remotos', async () => {
    const store = new MemoryStore(), records = emptyRecords(); records.sheet.push(row());
    await initializeLocal(store, records, { theme: 'paper' }, 'device');
    const local = await store.read('local');
    const remote = makeRecord('sheet', row('remota'), 'ipad');
    assert.deepEqual(preview(local, [remote]).categories.sheet, { local: 1, remote: 1 });
    await migrate(store, 'google:one', canonical(local.entries), { theme: 'paper' }, 'device');
    await migrate(store, 'google:one', canonical(local.entries), {}, 'device');
    const state = await store.read('google:one');
    assert.equal(Object.keys(state.entries).length, 1);
    assert.equal(validateBackup(state.migrationBackup).records.sheet[0].id, 'ficha');
    const drive = new MockDrive(); await drive.write(remote, 'remote-file');
    const t = await setup(drive, store);
    await t.engine.run(); assert.equal((await t.data.list('sheet')).length, 2);
    assert.equal((await store.read('local')).entries['sheet:ficha'], undefined);
});
test('prévia detecta divergência de mesmo ID e migração recusa snapshot desatualizado', async () => {
    const store = new MemoryStore(), records = emptyRecords(); records.sheet.push(row());
    await initializeLocal(store, records, {}, 'device');
    const local = await store.read('local');
    assert.equal(preview(local, [makeRecord('sheet', row('ficha', 'iPad'), 'ipad')]).divergent, 1);
    await backend(store, 'local', 'device').save('sheet', row('nova'));
    await assert.rejects(migrate(store, 'google:one', canonical(local.entries), {}, 'device'), /mudaram/);
    assert.equal((await store.read('google:one')).enabled, false);
});
test('fila persistente recupera após reabertura; offline não chama Drive', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    const reopened = new MemoryStore(t.store.disk);
    assert.equal((await reopened.read(t.account)).entries['sheet:ficha'].pending, true);
    const offline = new SyncEngine({ store: reopened, account: t.account, drive: t.drive, online: () => false });
    await assert.rejects(offline.run(), /Sem internet/); assert.equal(t.drive.writes, 0);
    await t.engine.run(); assert.equal((await entry(t)).pending, false);
});
test('sincronização incremental não reenvia nem relê JSON inalterado e não cria ciclos', async () => {
    const t = await setup(); await t.data.save('sheet', row()); await t.engine.run();
    const reads = t.drive.reads, writes = t.drive.writes;
    await t.engine.run(); await t.engine.run();
    assert.equal(t.drive.reads, reads); assert.equal(t.drive.writes, writes);
    const other = await setup(t.drive, new MemoryStore()); await other.engine.run();
    assert.equal((await other.data.list('sheet'))[0].title, 'Luz');
    assert.equal((await entry(other)).pending, false);
    await other.engine.run(); assert.equal(t.drive.writes, writes);
});
test('falha antes de enviar mantém fila; resposta perdida não duplica registro', async () => {
    const t = await setup(); await t.data.save('sheet', row()); t.drive.fail = true;
    await assert.rejects(t.engine.run(), /rede/); assert.equal((await entry(t)).pending, true);
    t.drive.fail = false;
    t.drive.afterCommit = () => { throw Error('resposta perdida'); };
    await assert.rejects(t.engine.run()); assert.equal((await entry(t)).pending, true);
    t.drive.afterCommit = null; await t.engine.run();
    assert.equal(t.drive.files.size, 1); assert.equal((await entry(t)).pending, false);
});
test('edições em dois dispositivos geram conflito e preservam escolha/cópia', async () => {
    const a = await setup(); await a.data.save('sheet', row()); await a.engine.run();
    const b = await setup(a.drive, new MemoryStore()); await b.engine.run();
    await a.data.save('sheet', { ...(await a.data.list('sheet'))[0], title: 'Computador' });
    await b.data.save('sheet', { ...(await b.data.list('sheet'))[0], title: 'iPad' });
    await a.engine.run(); await b.engine.run();
    const e = await entry(b); assert.equal(e.record.content.title, 'iPad'); assert.equal(e.conflict[0].content.title, 'Computador');
    await b.store.update(b.account, s => {
        preserveCopy(s, 'sheet:ficha', e.conflict[0].revision, 'ipad', putLocal);
        resolveConflict(s, 'sheet:ficha', e.record.revision, 'ipad');
    });
    await b.engine.run(); await a.engine.run();
    assert.equal((await a.data.list('sheet')).length, 2);
    assert.equal((await entry(a)).record.content.title, 'iPad');
    assert.ok((await b.store.read(b.account)).recovery[0].versions.length >= 2);
});
test('duas gravações simultâneas geram ramos imutáveis sem perder conteúdo', async () => {
    const a = await setup(); await a.data.save('sheet', row()); await a.engine.run();
    const b = await setup(a.drive, new MemoryStore()); await b.engine.run();
    await a.data.save('sheet', { ...row(), title: 'A' }); await b.data.save('sheet', { ...row(), title: 'B' });
    let arrivals = 0, release; const barrier = new Promise(r => release = r);
    a.drive.beforeWrite = async () => { if (++arrivals === 2) release(); await barrier; };
    await Promise.all([a.engine.run(), b.engine.run()]); a.drive.beforeWrite = null;
    await a.engine.run(); await b.engine.run();
    assert.equal(a.drive.files.size, 3); assert.equal((await entry(a)).conflict.length, 2);
    const chosen = (await entry(a)).conflict[0];
    await a.store.update(a.account, s => resolveConflict(s, 'sheet:ficha', chosen.revision, 'a'));
    await a.engine.run(); assert.equal((await entry(a)).conflict, undefined);
});
test('edição durante envio continua pendente e referencia a revisão confirmada', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    t.drive.afterCommit = async () => { t.drive.afterCommit = null; await t.data.save('sheet', { ...row(), title: 'Durante o envio' }); };
    await t.engine.run(); assert.equal((await entry(t)).pending, true);
    await t.engine.run(); assert.equal((await entry(t)).pending, false);
    assert.equal(heads([...t.drive.files.values()].map(f => f.record)).length, 1);
});
test('exclusão lógica se propaga; edição offline antiga conflita sem ressuscitar', async () => {
    const a = await setup(); await a.data.save('sheet', row()); await a.engine.run();
    const b = await setup(a.drive, new MemoryStore()); await b.engine.run();
    await a.data.remove('sheet', 'ficha'); await a.engine.run(); await b.engine.run();
    assert.equal((await b.data.list('sheet')).length, 0);
    assert.equal((await entry(b)).record.deleted, true);
    assert.equal(a.drive.files.size, 2);
    const stale = await setup(a.drive, new MemoryStore());
    await stale.data.save('sheet', row()); await stale.engine.run();
    assert.equal((await entry(stale)).conflict[0].deleted, true);
});
test('exclusão preserva invariantes de vínculos e favoritos em uma transação', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    await t.data.save('reflection', { id: 'current', checks: Array(5).fill(false), note: '', sheetId: 'ficha' });
    await t.data.remove('sheet', 'ficha'); assert.equal((await t.data.list('reflection'))[0].sheetId, '');
    await t.data.save('idea', { id: 'idea', title: 'Ideia', category: 'Livre', idea: 'Cor' });
    await t.data.save('favorite', { id: 'idea-idea' }); await t.data.remove('idea', 'idea');
    assert.equal((await t.data.list('favorite')).length, 0);
});
test('captura de conta impede que salvamento atrasado migre para outra conta', async () => {
    const store = new MemoryStore();
    useBackend(backend(store, 'google:a', 'device')); const oldView = captureDB();
    useBackend(backend(store, 'google:b', 'device')); const newView = captureDB();
    await oldView.save('sheet', row());
    assert.equal((await newView.list('sheet')).length, 0);
    assert.equal((await oldView.list('sheet')).length, 1); useBackend(null);
});
test('formulário aberto antes de alteração remota gera conflito local', async () => {
    const t = await setup(); await t.data.save('sheet', row()); await t.engine.run();
    const view = t.data.scope(); const rows = await view.list('sheet');
    const other = await setup(t.drive, new MemoryStore()); await other.engine.run();
    await other.data.save('sheet', { ...row(), title: 'Novo remoto' }); await other.engine.run(); await t.engine.run();
    await view.save('sheet', { ...rows[0], title: 'Formulário antigo' });
    assert.equal((await entry(t)).conflict[0].content.title, 'Novo remoto');
});
test('expiração interrompe operações e preserva fila para a mesma conta', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    t.engine.authorized = () => false;
    await assert.rejects(t.engine.run(), /expirada/); assert.equal(t.drive.writes, 0);
    assert.equal((await entry(t)).pending, true);
    t.engine.authorized = () => true; await t.engine.run(); assert.equal(t.drive.files.size, 1);
});
test('ciclos concorrentes compartilham a mesma promessa', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    const first = t.engine.run(); assert.equal(t.engine.run(), first); await first; assert.equal(t.drive.writes, 1);
});
test('backup tradicional continua válido e recuperação mescla sem apagar', async () => {
    const t = await setup(); await t.data.save('sheet', row());
    const records = await t.data.dump();
    validateBackup({ application: 'Ateliê ARTHEUS', schemaVersion: 1, records, preferences: { theme: 'night' } });
    const restored = emptyRecords(); restored.sheet.push(row('ficha', 'Versão antiga'), row('outra'));
    await t.store.update(t.account, s => mergeRecovery(s, restored, 'device'));
    assert.equal((await t.data.list('sheet')).length, 2); assert.ok((await entry(t)).conflict);
    await t.data.restore(emptyRecords()); assert.equal((await t.data.list('sheet')).length, 0);
    assert.equal(Object.values((await t.store.read(t.account)).entries).filter(e => e.record.deleted).length, 2);
});
test('revisão remota modificada ou ausente bloqueia atualização sem apagar local', async () => {
    const t = await setup(); await t.data.save('sheet', row()); await t.engine.run();
    const id = [...t.drive.files.keys()][0]; t.drive.files.get(id).version = '2';
    await assert.rejects(t.engine.run(), /imutável/);
    t.drive.files.delete(id); await assert.rejects(t.engine.run(), /removida/);
    assert.equal((await t.data.list('sheet')).length, 1);
});
test('identificação usa permissionId da conta e sessão única, sem ampliar escopo', async () => {
    const controller = new AbortController(); const calls = [];
    const session = { connected: true, signal: controller.signal, request: async (url, options, owner) => {
        calls.push(String(url)); assert.equal(owner, controller.signal);
        return Response.json({ user: { permissionId: '12345', emailAddress: 'teste@example.test' } });
    } };
    const drive = new SyncDrive(session);
    assert.equal((await drive.account()).id, 'google:12345'); assert.match(calls[0], /about\?fields=user/);
    controller.abort(); assert.throws(() => drive.guard());
});
test('adaptador rejeita pastas compartilhadas e ambíguas e não cria na prévia', async () => {
    const session = { connected: true, signal: new AbortController().signal };
    const drive = new SyncDrive(session);
    const file = { id: 'one', parents: ['parent'], mimeType: 'application/vnd.google-apps.folder', ownedByMe: true, shared: false, appProperties: { atelier: 'app', role: 'folder' } };
    drive.api.list = async () => []; drive.api.create = () => assert.fail('prévia não cria');
    assert.equal(await drive.folder('parent', 'app', 'folder', 'Nome', false), null);
    drive.api.list = async () => [file, { ...file, id: 'two' }];
    await assert.rejects(drive.folder('parent', 'app', 'folder', 'Nome', false), /duplicadas/);
    drive.api.list = async () => [{ ...file, shared: true }];
    await assert.rejects(drive.folder('parent', 'app', 'folder', 'Nome', false), /privada/);
});

test('resolução remota limpa conflito já visto em outro dispositivo', async () => {
    const a = await setup(); await a.data.save('sheet', row()); await a.engine.run();
    const base = (await entry(a)).record;
    const one = makeRecord('sheet', row('ficha', 'Um'), 'a', base);
    const two = makeRecord('sheet', row('ficha', 'Dois'), 'b', base);
    await a.drive.write(one, 'one'); await a.drive.write(two, 'two'); await a.engine.run();
    const b = await setup(a.drive, new MemoryStore()); await b.engine.run();
    await a.store.update(a.account, s => resolveConflict(s, 'sheet:ficha', one.revision, 'a'));
    await a.engine.run(); await b.engine.run();
    assert.equal((await entry(b)).conflict, undefined); assert.equal((await entry(b)).record.content.title, 'Um');
});
test('recuperação de exclusão é explícita, preserva ID e cria descendente da exclusão', async () => {
    const { restoreDeleted, deletedVersions } = await import('../src/sync/conflicts.js');
    const t = await setup(); await t.data.save('sheet', row()); await t.engine.run();
    await t.data.remove('sheet', 'ficha'); await t.engine.run(); const tombstone = (await entry(t)).record;
    await t.store.update(t.account, s => restoreDeleted(s, 'sheet:ficha', deletedVersions(s, 'sheet:ficha')[0].revision, 'a'));
    assert.ok((await entry(t)).record.parents.includes(tombstone.revision));
    await t.engine.run(); assert.equal((await t.data.list('sheet'))[0].id, 'ficha');
    assert.equal(heads([...t.drive.files.values()].map(f => f.record)).length, 1);
});
test('filtro aberto vazio não sobrescreve reflexão recebida enquanto o formulário estava aberto', async () => {
    const t = await setup(), view = t.data.scope(); await view.list('reflection');
    await t.data.save('reflection', { id: 'current', checks: Array(5).fill(true), note: 'Outra tela', sheetId: '' });
    await view.save('reflection', { id: 'current', checks: Array(5).fill(false), note: 'Meu rascunho', sheetId: '' });
    const e = (await t.store.read(t.account)).entries['reflection:current'];
    assert.equal(e.conflict[0].content.note, 'Outra tela'); assert.deepEqual(e.record.parents, []);
});
test('upload multipart idempotente mantém ID persistido e nunca altera permissões', async () => {
    const calls = [], files = new Map(), controller = new AbortController(); let lost = true;
    const session = { connected: true, signal: controller.signal, request: async (url, options = {}) => {
        url = String(url); calls.push({ url, method: options.method || 'GET' });
        assert.ok(!url.includes('permissions'));
        if (options.method === 'POST') {
            const parts = options.body.split('\r\n\r\n');
            const metadata = JSON.parse(parts[1].split('\r\n--')[0]);
            const payload = JSON.parse(parts[2].split('\r\n--')[0]);
            files.set(metadata.id, { metadata: { ...metadata, ownedByMe: true, shared: false, version: '1' }, payload });
            if (lost) { lost = false; throw Error('resposta perdida'); }
        }
        const id = new URL(url).pathname.split('/').at(-1), file = files.get(id);
        if (!file) return new Response('', { status: 404 });
        return Response.json(url.includes('alt=media') ? file.payload : file.metadata);
    } };
    const drive = new SyncDrive(session), payload = makeRecord('sheet', row(), 'a');
    const metadata = { name: 'teste.json', parents: ['folder'], appProperties: { atelier: 'artheus-sync-1', role: 'record' } };
    await assert.rejects(drive.createJSON('reserved', metadata, payload));
    const retry = await drive.createJSON('reserved', metadata, payload);
    assert.equal(retry.id, 'reserved'); assert.equal(files.size, 1);
    assert.equal(calls.filter(c => c.method === 'POST').length, 1);
});
test('alternar favorito repetidamente na mesma tela não produz conflito contra a própria exclusão', async () => {
    const t = await setup(), view = t.data.scope();
    await view.list('favorite');
    await view.save('favorite', { id: 'book-1' });
    await view.remove('favorite', 'book-1');
    await view.save('favorite', { id: 'book-1' });
    const e = (await t.store.read(t.account)).entries['favorite:book-1'];
    assert.equal(e.conflict, undefined); assert.equal(e.record.deleted, false);
});
