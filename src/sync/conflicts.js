import { keyOf, makeRecord, sameContent } from './records.js';

export function reconcile(entry, remoteHeads) {
    if (!remoteHeads.length) return entry ? 'upload' : 'none';
    if (entry?.pending && remoteHeads.length === 1 && remoteHeads[0].revision === entry.record.revision) return 'ack';
    if (remoteHeads.length > 1) return entry?.pending && remoteHeads.every(r => entry.record.parents.includes(r.revision)) ? 'upload' : 'conflict';
    const remote = remoteHeads[0];
    if (!entry?.pending) return 'download';
    if (sameContent(entry.record, remote)) return 'ack';
    return entry.record.parents.includes(remote.revision) ? 'upload' : 'conflict';
}
export function resolveConflict(state, key, revision, device) {
    const entry = state.entries[key];
    if (!entry?.conflict) throw Error('O conflito já foi resolvido. Atualize a lista.');
    const versions = [entry.record, ...entry.conflict];
    const chosen = versions.find(r => r.revision === revision);
    if (!chosen) throw Error('Versão não encontrada.');
    // Both versions remain in recovery history, including a local revision not yet uploaded.
    state.recovery ||= [];
    state.recovery.push({ at: new Date().toISOString(), key, versions });
    const parents = [...new Set([...entry.record.parents, ...entry.conflict.map(r => r.revision)])];
    const content = chosen.deleted ? null : { ...chosen.content, updatedAt: new Date().toISOString() };
    state.entries[key] = { record: makeRecord(chosen.kind, content, device, chosen, chosen.deleted, parents), pending: true, uploadId: null };
}
export function preserveCopy(state, key, revision, device, putLocal) {
    const e = state.entries[key], chosen = [e.record, ...(e.conflict || [])].find(r => r.revision === revision);
    if (!chosen || chosen.deleted || !['sheet', 'idea', 'review'].includes(chosen.kind)) throw Error('Exporte esta versão para preservá-la.');
    const row = { ...chosen.content, id: crypto.randomUUID(), title: chosen.content.title + ' (cópia)' };
    putLocal(state, chosen.kind, row, device);
    return keyOf({ kind: chosen.kind, id: row.id });
}

export function deletedVersions(state, key) {
    return [...new Map([
        ...Object.values(state.remote).map(v => v.record),
        ...(state.recovery || []).flatMap(v => v.versions)
    ].filter(r => keyOf(r) === key && !r.deleted).map(r => [r.revision, r])).values()];
}
export function restoreDeleted(state, key, revision, device) {
    const entry = state.entries[key];
    if (!entry?.record.deleted || entry.conflict) throw Error('Confira os conflitos antes de recuperar este registro.');
    const chosen = deletedVersions(state, key).find(r => r.revision === revision);
    if (!chosen) throw Error('Revisão de recuperação não encontrada.');
    state.entries[key] = { record: makeRecord(chosen.kind, { ...chosen.content, updatedAt: new Date().toISOString() }, device, entry.record), pending: true, uploadId: null };
}
