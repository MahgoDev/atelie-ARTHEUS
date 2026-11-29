// Executed only by sync-browser.test.mjs, with a temporary browser profile and mock Google.
import { localDB, db, captureDB } from '../src/data.js';
import { session } from '../src/drive/auth.js';
import { DRIVE_SCOPE } from '../src/drive/config.js';
import { sync } from '../src/sync/runtime.js';
import { SyncStore, backend } from '../src/sync/storage.js';
const assert = (condition, message) => { if (!condition) throw Error(message); };
async function until(test, label) {
    for (let i = 0; i < 250; i++) { if (await test()) return; await new Promise(r => setTimeout(r, 20)); }
    throw Error('Tempo excedido: ' + label);
}
const report = document.createElement('pre'); report.id = 'browser-result'; document.body.append(report);
const accounts = new Map(); let currentAccount = 'a', online = true;
Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
const files = () => { if (!accounts.has(currentAccount)) accounts.set(currentAccount, new Map()); return accounts.get(currentAccount); };
const recordCount = a => [...(accounts.get(a)?.values() || [])].filter(f => f.appProperties.role === 'record').length;
const decorate = data => ({ ...data, ownedByMe: true, shared: false, trashed: false, createdTime: new Date().toISOString(), version: '1' });
session.request = async (url, options = {}, owner = session.signal) => {
    owner.throwIfAborted(); assert(session.connected && online, 'Sessão ou rede inválida');
    url = new URL(url); const method = options.method || 'GET';
    if (url.pathname.endsWith('/about')) return Response.json({ user: { permissionId: currentAccount, emailAddress: currentAccount + '@example.test' } });
    if (url.pathname.endsWith('/generateIds')) return Response.json({ ids: [crypto.randomUUID()] });
    if (url.pathname.startsWith('/upload/')) {
        const parts = options.body.split('\r\n\r\n');
        const meta = JSON.parse(parts[1].split('\r\n--')[0]);
        const payload = JSON.parse(parts[2].split('\r\n--')[0]);
        const file = decorate({ ...meta, payload }); files().set(file.id, file); return Response.json(file);
    }
    if (url.pathname.endsWith('/files')) {
        if (method === 'POST') {
            const meta = JSON.parse(options.body), file = decorate({ ...meta, id: crypto.randomUUID() });
            files().set(file.id, file); return Response.json(file);
        }
        const q = url.searchParams.get('q');
        const parent = /'([^']+)' in parents/.exec(q)?.[1];
        const props = [...q.matchAll(/key='([^']+)' and value='([^']+)'/g)];
        return Response.json({ files: [...files().values()].filter(f => f.parents.includes(parent) && props.every(([, k, v]) => f.appProperties[k] === v)) });
    }
    const file = files().get(decodeURIComponent(url.pathname.split('/').at(-1)));
    return file ? Response.json(url.searchParams.get('alt') === 'media' ? file.payload : file) : new Response('', { status: 404 });
};
window.confirm = () => true;
const authorize = account => {
    currentAccount = account;
    session.authorize('123.apps.googleusercontent.com', { initTokenClient: config => ({ requestAccessToken: () => config.callback({ access_token: 'mock', expires_in: 3600, scope: DRIVE_SCOPE }) }) });
};
const click = action => { const button = document.querySelector(`[data-sync="${action}"]`); assert(button && !button.disabled, 'Botão disponível: ' + action); button.click(); };
const config = async () => { location.hash = '#/config'; await until(() => document.querySelector('[data-sync="now"], [data-sync="preview"]'), 'configurações'); };
try {
    await localDB.save('sheet', { id: 'legacy', title: 'Ficha anterior', palette: [] });
    await import('../src/app.js');
    await until(async () => (await db.list('sheet')).length === 1, 'importação local');
    assert((await localDB.list('sheet')).length === 1, 'originais preservados');
    await config();
    assert(document.querySelector('h2').textContent === 'Aparência', 'configurações existentes');
    const storage = new SyncStore();
    await storage.update('rollback', s => { s.marker = 1; });
    try { await storage.update('rollback', s => { s.marker = 2; throw Error('abortar'); }); } catch {}
    assert((await new SyncStore().read('rollback')).marker === 1, 'rollback atômico real');
    authorize('a'); await until(() => sync.account?.id === 'google:a', 'identificação da conta');
    await until(() => document.querySelector('[data-sync="preview"]')?.disabled === false, 'prévia habilitada');
    click('preview'); await until(() => document.querySelector('[data-sync="confirm"]'), 'prévia');
    assert(document.querySelector('.sync-preview').textContent.includes('1 registro(s) local'), 'contagem da prévia');
    click('confirm'); await until(() => recordCount('a') === 1 && !sync.working, 'migração');
    assert((await new SyncStore().read('google:a')).migrationBackup.records.sheet.length === 1, 'backup migração');
    assert((await sync.store.read('local')).migrationBackup === null, 'backup privado oculto na área local');
    location.hash = '#/ficha/legacy';
    await until(() => document.querySelector('a[href="#/ficha/legacy/editar"]'), 'consulta');
    document.querySelector('a[href="#/ficha/legacy/editar"]').click();
    await until(() => document.querySelector('#sheet-form'), 'editor');
    const input = document.querySelector('input[name=title]'); input.value = 'Editar no navegador'; input.dispatchEvent(new Event('input', { bubbles: true }));
    await until(async () => (await db.list('sheet'))[0].title === 'Editar no navegador', 'salvamento real');
    await sync.sync(); assert(recordCount('a') === 2, 'edição incremental');
    online = false; window.dispatchEvent(new Event('offline'));
    await db.save('sheet', { ...(await db.list('sheet'))[0], title: 'Offline' });
    await sync.sync(); assert(recordCount('a') === 2, 'offline sem transporte');
    assert((await new SyncStore().read('google:a')).entries['sheet:legacy'].pending, 'fila persistida');
    online = true; window.dispatchEvent(new Event('online'));
    await until(() => recordCount('a') === 3 && !sync.working, 'recuperação online');
    const oldView = captureDB(); await oldView.list('sheet');
    session.clear('Autorização expirada.');
    await until(() => sync.account === null, 'expiração');
    assert((await db.list('sheet')).length === 0, 'dados privados ocultos');
    await oldView.save('sheet', { id: 'late', title: 'Salvamento atrasado' });
    authorize('b'); await until(() => sync.account?.id === 'google:b', 'conta B');
    await config(); await until(() => document.querySelector('[data-sync="preview"]')?.disabled === false, 'prévia B');
    click('preview'); await until(() => document.querySelector('[data-sync="confirm"]'), 'prévia vazia B');
    click('confirm'); await until(() => sync.engine?.account === 'google:b' && !sync.working, 'ativação B');
    assert((await db.list('sheet')).length === 0 && recordCount('b') === 0, 'isolamento entre contas');
    authorize('a'); await until(() => sync.engine?.account === 'google:a', 'reconexão A');
    await until(() => recordCount('a') === 4 && !sync.working, 'fila da conta A');
    await sync.makeBackup();
    const backups = await sync.drive.backups(); assert(backups.length === 1, 'backup remoto');
    await sync.makeBackup(); assert((await sync.drive.backups()).length === 1, 'backup deduplicado');
    await db.remove('sheet', 'legacy'); await sync.sync();
    await config(); await until(() => document.querySelector('[data-restore]'), 'recuperação de exclusões');
    document.querySelector('[data-restore]').click();
    await until(async () => (await db.list('sheet')).some(r => r.id === 'legacy'), 'restauração pela interface');
    await sync.sync();
    await sync.recoverBackup(backups[0].id);
    await until(() => document.querySelector('[data-choose]'), 'conflito na recuperação');
    assert(document.documentElement.scrollWidth <= innerWidth, 'sem transbordamento na tela estreita');
    report.textContent = 'PASS: IndexedDB real, transações, migração, interface, offline, fila, contas, sessão, backups e recuperação';
} catch (error) { report.textContent = 'FAIL: ' + error.message + '\n' + error.stack; }
