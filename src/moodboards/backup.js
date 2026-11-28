import { assetIds, validateBoard, duplicateBoard, limits, validId } from './model.js';
import { inspect, decode, hashBlob } from './images.js';
const MAGIC = 'ARTHMB1\n', MAX_HEADER = 2 * 1024 ** 2, MAX_BACKUP = 300 * 1024 ** 2;
export async function createBackup(board, store) {
    validateBoard(board);
    const assets = [];
    for (const id of assetIds(board)) { const asset = await store.get('assets', id); if (!asset) throw Error('Uma referência está ausente; não é possível gerar backup completo.'); assets.push(asset); }
    const header = new TextEncoder().encode(JSON.stringify({ application: 'Ateliê ARTHEUS Moodboard', version: 1, board, assets: assets.map(a => ({ id: a.id, mime: a.mime, width: a.width, height: a.height, length: a.blob.size })) }));
    if (header.length > MAX_HEADER) throw Error('Documento grande demais para o backup.');
    const size = new Uint8Array(4); new DataView(size.buffer).setUint32(0, header.length, true);
    const blob = new Blob([MAGIC, size, header, ...assets.map(a => a.blob)], { type: 'application/octet-stream' });
    if (blob.size > MAX_BACKUP) throw Error('Backup maior que 300 MB. Divida as referências em mais moodboards.');
    return blob;
}
export async function parseBackup(blob) {
    if (!(blob instanceof Blob) || blob.size < 12 || blob.size > MAX_BACKUP) throw Error('Use um backup de moodboard de até 300 MB.');
    const prefix = new Uint8Array(await blob.slice(0, 12).arrayBuffer());
    if (new TextDecoder().decode(prefix.slice(0, 8)) !== MAGIC) throw Error('Este arquivo não é um backup editável do moodboard. PNG/JPEG são exportações visuais.');
    const length = new DataView(prefix.buffer).getUint32(8, true);
    if (!length || length > MAX_HEADER || length + 12 > blob.size) throw Error('Cabeçalho de backup inválido.');
    let header; try { header = JSON.parse(await blob.slice(12, 12 + length).text()); } catch { throw Error('Documento do backup inválido.'); }
    if (header.application !== 'Ateliê ARTHEUS Moodboard' || header.version !== 1 || !Array.isArray(header.assets) || header.assets.length > limits.elements) throw Error('Versão de backup incompatível.');
    validateBoard(header.board);
    const ids = assetIds(header.board);
    if (new Set(header.assets.map(a => a.id)).size !== header.assets.length || header.assets.length !== ids.length || header.assets.some(a => !validId(a.id) || !ids.includes(a.id))) throw Error('Recursos ausentes ou duplicados no backup.');
    const assets = []; let offset = length + 12;
    for (const a of header.assets) {
        if (!Number.isSafeInteger(a.length) || a.length < 1 || a.length > limits.sourceBytes || offset + a.length > blob.size || !['image/png', 'image/jpeg', 'image/webp'].includes(a.mime)) throw Error('Recurso binário inválido.');
        const image = blob.slice(offset, offset + a.length, a.mime); offset += a.length;
        const meta = await inspect(image);
        if (meta.width !== a.width || meta.height !== a.height || await hashBlob(image) !== a.id) throw Error('A integridade de uma referência não foi confirmada.');
        const decoded = await decode(image); decoded.close?.();
        assets.push({ id: a.id, blob: image, mime: a.mime, width: a.width, height: a.height, bytes: a.length, createdAt: new Date().toISOString() });
    }
    if (offset !== blob.size) throw Error('Backup contém dados extras não reconhecidos.');
    return { board: header.board, assets };
}
export async function importBackup(blob, store, maxBytes) {
    const result = await parseBackup(blob);
    // Validate the complete package before any writes; preserve current boards by importing a copy.
    return store.importBoard(duplicateBoard(result.board), result.assets, maxBytes);
}
