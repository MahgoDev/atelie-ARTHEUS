import { validateBoard, assetIds } from './model.js';
let source;
/** Future V1.2 bridge supplies local Blobs using its existing authorized session. */
export function registerAcervoSource(provider) {
    if (provider !== null && typeof provider?.select !== 'function') throw Error('Adaptador de acervo inválido.');
    source = provider;
}
export const acervoSource = () => source;
export function exportSyncRecord(board) {
    validateBoard(board);
    return { kind: 'moodboard', schemaVersion: 1, id: board.id, revision: board.revision, updatedAt: board.updatedAt, document: structuredClone(board), assets: assetIds(board) };
}
export async function importSyncRecord(record, store, expectedRevision) {
    if (record?.kind !== 'moodboard' || record.schemaVersion !== 1 || record.id !== record.document?.id || record.revision !== record.document.revision || record.updatedAt !== record.document.updatedAt || JSON.stringify(record.assets) !== JSON.stringify(assetIds(validateBoard(record.document)))) throw Error('Registro de integração inválido.');
    // Binary assets must already be downloaded, validated and privately stored by the integrator.
    // Optimistic revision checking is mandatory; no remote transport or account is inferred here.
    if (!Number.isInteger(expectedRevision)) throw Error('Informe a revisão local esperada.');
    return store.save(record.document, expectedRevision);
}
