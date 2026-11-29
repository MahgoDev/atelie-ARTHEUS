import { DriveApi, quoted, fields } from '../drive/api.js';
import { categories, keyOf, digest, validateRecord, canonical } from './records.js';

const base = 'https://www.googleapis.com/drive/v3/';
const upload = 'https://www.googleapis.com/upload/drive/v3/files';
const folderMime = 'application/vnd.google-apps.folder';
const app = 'artheus-sync-1', legacyApp = 'artheus-acervo-1';
const property = (k, v) => `appProperties has { key=${quoted(k)} and value=${quoted(v)} }`;
function privateFile(file, parent, marker, role, mime) {
    if (!file || file.trashed || file.ownedByMe !== true || file.shared !== false || file.mimeType !== mime || file.appProperties?.atelier !== marker || file.appProperties.role !== role || parent && !file.parents?.includes(parent)) throw Error('Arquivo fora da estrutura privada do Ateliê.');
    return file;
}
async function checked(response) {
    if (!response.ok) throw Error('Falha de sincronização com o Drive (HTTP ' + response.status + ').');
    return response;
}
export class SyncDrive {
    constructor(session) { this.session = session; this.signal = session.signal; this.api = new DriveApi(session); }
    guard() { this.signal.throwIfAborted(); if (this.signal !== this.session.signal || !this.session.connected) throw Error('Autorização expirada.'); }
    async send(path, options) { this.guard(); return this.session.request(path, options, this.signal); }
    async account() {
        const response = await checked(await this.send(base + 'about?fields=user(permissionId,emailAddress,displayName)'));
        const { user } = await response.json();
        if (!user?.permissionId || !/^[\w-]+$/.test(user.permissionId)) throw Error('Não foi possível identificar a conta Google.');
        return { id: 'google:' + user.permissionId, label: user.emailAddress || user.displayName || 'Conta Google autorizada' };
    }
    async folder(parent, marker, role, name, create) {
        const query = `${quoted(parent || 'root')} in parents and ${property('atelier', marker)} and ${property('role', role)}`;
        const all = await this.api.list(query);
        // Ambiguous or shared structures stop sync rather than silently choosing a different tree.
        const found = all.map(f => privateFile(f, parent, marker, role, folderMime));
        if (found.length > 1) throw Error('Pastas de sincronização duplicadas. Revise a estrutura no Drive antes de continuar.');
        if (found[0]) return found[0];
        if (!create) return null;
        await this.api.create({ name, mimeType: folderMime, parents: [parent || 'root'], appProperties: { atelier: marker, role } });
        return this.folder(parent, marker, role, name, false);
    }
    async tree(create = false) {
        const root = await this.folder(null, legacyApp, 'root', 'Ateliê ARTHEUS', create);
        if (!root) return null;
        const data = await this.folder(root.id, legacyApp, 'data', 'Dados', create);
        if (!data) return null;
        const sync = await this.folder(data.id, app, 'sync', 'Sincronizacao', create);
        if (!sync) return null;
        const folders = {};
        for (const [kind, name] of Object.entries({ ...categories, backup: 'Backups' })) {
            folders[kind] = await this.folder(sync.id, app, kind, name, create);
        }
        this.folders = folders;
        return folders;
    }
    async list() {
        const folders = await this.tree(false);
        if (!folders) return [];
        const result = [];
        for (const kind of Object.keys(categories)) {
            const parent = folders[kind]?.id;
            if (!parent) continue;
            const rows = await this.api.list(`${quoted(parent)} in parents and ${property('atelier', app)}`);
            for (const f of rows) {
                privateFile(f, parent, app, 'record', 'application/json');
                if (f.appProperties.kind !== kind || !f.appProperties.revision || !f.appProperties.record) throw Error('Metadados de sincronização inválidos.');
                result.push(f);
            }
        }
        return result;
    }
    async read(file) {
        const current = await this.api.get(file.id), kind = file.appProperties.kind;
        privateFile(current, this.folders[kind]?.id, app, 'record', 'application/json');
        if (current.version !== file.version || Number(current.size) > 1000000) throw Error('Registro remoto mudou durante a leitura ou é grande demais. Tente novamente.');
        const response = await checked(await this.send(base + 'files/' + encodeURIComponent(file.id) + '?alt=media'));
        const text = await response.text();
        if (text.length > 500000) throw Error('Registro remoto grande demais.');
        const r = validateRecord(parseJSON(text));
        if (r.kind !== kind || r.revision !== current.appProperties.revision || await digest(keyOf(r)) !== current.appProperties.record) throw Error('Identidade remota divergente.');
        return r;
    }
    async allocate() { return (await this.api.json('GET', '/generateIds', { count: '1', space: 'drive' })).ids[0]; }
    async createJSON(id, metadata, payload) {
        // Reuse the durable preallocated ID after a lost response, without duplicating files.
        const probe = await this.send(base + 'files/' + encodeURIComponent(id) + '?fields=' + encodeURIComponent(fields));
        if (probe.ok) {
            const file = await probe.json();
            privateFile(file, metadata.parents[0], app, metadata.appProperties.role, 'application/json');
            if (canonical(file.appProperties) !== canonical(metadata.appProperties)) throw Error('Identidade do envio já existente é diferente.');
            const media = await checked(await this.send(base + 'files/' + encodeURIComponent(id) + '?alt=media'));
            if (canonical(await media.json()) !== canonical(payload)) throw Error('Conteúdo do envio já existente é diferente.');
            return file;
        }
        if (probe.status !== 404) await checked(probe);
        const boundary = 'artheus_' + crypto.randomUUID();
        const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ ...metadata, id, mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(payload)}\r\n--${boundary}--`;
        const response = await checked(await this.send(upload + '?uploadType=multipart&fields=' + encodeURIComponent(fields), { method: 'POST', headers: { 'Content-Type': 'multipart/related; boundary=' + boundary }, body }));
        return response.json();
    }
    async write(record, id) {
        validateRecord(record);
        if (!this.folders?.[record.kind]) await this.tree(true);
        return this.createJSON(id, { name: record.revision + '.json', parents: [this.folders[record.kind].id], appProperties: { atelier: app, role: 'record', kind: record.kind, revision: record.revision, record: await digest(keyOf(record)) } }, record);
    }
    async backups() {
        await this.tree(false);
        if (!this.folders?.backup) return [];
        return (await this.api.list(`${quoted(this.folders.backup.id)} in parents and ${property('atelier', app)}`)).map(f => privateFile(f, this.folders.backup.id, app, 'backup', 'application/json'));
    }
    async backup(payload, id) {
        await this.tree(true);
        const checksum = await digest(payload);
        const old = (await this.backups()).find(f => f.appProperties.checksum === checksum);
        if (old) return old;
        return this.createJSON(id, { name: 'backup-' + new Date().toISOString().slice(0, 10) + '.json', parents: [this.folders.backup.id], appProperties: { atelier: app, role: 'backup', checksum } }, payload);
    }
    async readBackup(id) {
        const file = (await this.backups()).find(f => f.id === id);
        if (!file || Number(file.size) > 10000000) throw Error('Backup não encontrado ou maior que 10 MB.');
        const response = await checked(await this.send(base + 'files/' + encodeURIComponent(id) + '?alt=media'));
        const text = await response.text();
        if (text.length > 10000000) throw Error('Backup grande demais.');
        const data = parseJSON(text);
        if (await digest(data) !== file.appProperties.checksum) throw Error('Backup alterado externamente.');
        return data;
    }
}

function parseJSON(text) { try { return JSON.parse(text); } catch { throw Error('O Drive retornou um JSON inválido.'); } }
