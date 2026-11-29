import { fields } from '../content.js';
import { validateBackup } from '../backup.js';

export const categories = { sheet: 'fichas', review: 'avaliacoes', idea: 'ideias', reflection: 'decisoes', favorite: 'favoritos' };
export const kinds = Object.keys(categories);
export const emptyRecords = () => Object.fromEntries(kinds.map(k => [k, []]));
export const keyOf = r => r.kind + ':' + r.id;
export const canonical = value => JSON.stringify(normalize(value));
function normalize(value) {
    if (Array.isArray(value)) return value.map(normalize);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, normalize(value[k])]));
    return value;
}
const meta = ['id', 'schemaVersion', 'createdAt', 'updatedAt'];
const allowed = {
    sheet: [...meta, 'title', ...fields.map(([k]) => k), 'category', 'finish', 'ideaId', 'palette'],
    review: [...meta, 'title', 'date', 'worked', 'next', 'free', 'scores'],
    idea: [...meta, 'title', 'category', 'idea'],
    reflection: [...meta, 'checks', 'note', 'sheetId'],
    favorite: meta
};
const stamp = s => typeof s === 'string' && Number.isFinite(Date.parse(s));
const identity = s => typeof s === 'string' && s.length > 0 && s.length <= 300 && !/[\u0000-\u001f]/.test(s);
export function validateContent(kind, content) {
    if (!kinds.includes(kind) || !content || Object.keys(content).some(k => !allowed[kind].includes(k))) throw Error('Campos incompatíveis com a sincronização.');
    const records = emptyRecords();
    records[kind] = [content];
    validateBackup({ application: 'Ateliê ARTHEUS', schemaVersion: 1, records, preferences: {} });
    if (!identity(content.id)) throw Error('Identificador inválido.');
    return content;
}
export function validateRecord(r) {
    const keys = ['id', 'kind', 'schemaVersion', 'createdAt', 'updatedAt', 'revision', 'parents', 'deviceId', 'deleted', 'content'];
    if (!r || Object.keys(r).some(k => !keys.includes(k)) || r.schemaVersion !== 1 || !kinds.includes(r.kind) || !identity(r.id) || !identity(r.revision) || !identity(r.deviceId) || !stamp(r.createdAt) || !stamp(r.updatedAt) || typeof r.deleted !== 'boolean' || !Array.isArray(r.parents) || r.parents.length > 100 || !r.parents.every(identity) || new Set(r.parents).size !== r.parents.length || r.parents.includes(r.revision)) throw Error('Registro de sincronização inválido.');
    if (canonical(r).length > 500000) throw Error('Registro maior que o limite de sincronização.');
    if (r.deleted) { if (r.content !== null) throw Error('Exclusão lógica inválida.'); }
    else {
        validateContent(r.kind, r.content);
        if (r.content.id !== r.id || r.content.createdAt !== r.createdAt || r.content.updatedAt !== r.updatedAt) throw Error('Identidade ou datas divergentes.');
    }
    return r;
}
export function makeRecord(kind, content, deviceId, previous, deleted = false, parents) {
    const now = new Date().toISOString();
    return validateRecord({ id: content?.id || previous.id, kind, schemaVersion: 1,
        createdAt: content?.createdAt || previous.createdAt, updatedAt: deleted ? now : content.updatedAt,
        revision: crypto.randomUUID(), parents: parents || (previous ? [previous.revision] : []), deviceId, deleted, content: deleted ? null : content });
}
export const sameContent = (a, b) => a?.deleted === b?.deleted && canonical(a?.content) === canonical(b?.content);
export function heads(records) {
    const byRevision = new Map();
    for (const r of records) {
        validateRecord(r);
        const existing = byRevision.get(r.revision);
        if (existing && canonical(existing) !== canonical(r)) throw Error('Revisão remota duplicada e divergente.');
        byRevision.set(r.revision, r);
    }
    const referenced = new Set(records.flatMap(r => r.parents));
    const result = [...byRevision.values()].filter(r => !referenced.has(r.revision));
    if (records.length && !result.length) throw Error('Histórico remoto circular.');
    return result;
}
export async function digest(value) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
    return [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
}
