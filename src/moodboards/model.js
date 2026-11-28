export const SCHEMA = 1;
export const categories = ['Moodboard livre', 'Design de personagem', 'Direção artística', 'Figurino e moda', 'Composição', 'Iluminação e pintura', 'Ambientação'];
export const presets = { 'iPad horizontal': [3200, 2400], 'iPad vertical': [2400, 3200], Quadrado: [3000, 3000], Widescreen: [3840, 2160], 'A3 vertical': [3508, 4961] };
export const limits = { elements: 250, dimension: 8192, pixels: 20000000, sourceBytes: 32 * 1024 ** 2, sourcePixels: 40000000, storageBytes: 256 * 1024 ** 2 };
export const types = ['image', 'text', 'title', 'note', 'color', 'palette', 'shape'];
const plain = x => x && typeof x === 'object' && !Array.isArray(x);
const text = (x, max) => typeof x === 'string' && x.length <= max;
const number = (x, min, max) => Number.isFinite(x) && x >= min && x <= max;
export const validId = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(x);
export const validColor = x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x);
export function color(value) {
    const result = String(value).trim();
    if (!validColor(result)) throw Error('Use uma cor HEX com seis dígitos, como #D7B8E5.');
    return result.toUpperCase();
}
export function dimensions(width, height) {
    if (!Number.isInteger(width) || !Number.isInteger(height) || !number(width, 64, limits.dimension) || !number(height, 64, limits.dimension) || width * height > limits.pixels) throw Error('Use dimensões entre 64 e 8192 pixels, com no máximo 20 milhões de pixels.');
    return { width, height };
}
export const assetIds = board => [...new Set(board.elements.filter(e => e.type === 'image').map(e => e.assetId))];
export const ordered = board => [...board.elements].sort((a, b) => a.z - b.z);
const known = (obj, keys) => plain(obj) && Object.keys(obj).every(k => keys.includes(k));
const linkKeys = ['workIds', 'projectIds', 'universeIds', 'characterIds', 'sheetIds'];
export function validateBoard(board) {
    if (!known(board, ['id', 'schemaVersion', 'revision', 'title', 'description', 'category', 'favorite', 'createdAt', 'updatedAt', 'width', 'height', 'background', 'elements', 'links']) || board.schemaVersion !== SCHEMA || !validId(board.id) || !Number.isInteger(board.revision) || board.revision < 0 || !text(board.title, 180) || !board.title.trim() || !text(board.description, 6000) || !text(board.category, 100) || typeof board.favorite !== 'boolean' || ![board.createdAt, board.updatedAt].every(s => typeof s === 'string' && Number.isFinite(Date.parse(s))) || !validColor(board.background) && board.background !== 'transparent') throw Error('Documento de moodboard inválido ou incompatível.');
    dimensions(board.width, board.height);
    if (!known(board.links, linkKeys) || Object.values(board.links).some(a => !Array.isArray(a) || a.length > 100 || !a.every(validId))) throw Error('Vínculos de moodboard inválidos.');
    if (!Array.isArray(board.elements) || board.elements.length > limits.elements) throw Error('Use até 250 elementos por moodboard.');
    if (new Set(board.elements.map(e => e.id)).size !== board.elements.length || new Set(board.elements.map(e => e.z)).size !== board.elements.length) throw Error('Elementos ou camadas repetidos.');
    for (const e of board.elements) {
        if (!known(e, ['id', 'type', 'x', 'y', 'width', 'height', 'rotation', 'opacity', 'z', 'locked', 'visible', 'assetId', 'text', 'fontSize', 'font', 'style', 'align', 'color', 'background', 'colors', 'name', 'shape']) || !validId(e.id) || !types.includes(e.type) || !number(e.x, -32768, 32768) || !number(e.y, -32768, 32768) || !number(e.width, 8, 16384) || !number(e.height, 8, 16384) || !number(e.rotation, -36000, 36000) || !number(e.opacity, 0, 1) || !Number.isInteger(e.z) || e.z < 0 || typeof e.locked !== 'boolean' || typeof e.visible !== 'boolean') throw Error('Elemento inválido.');
        if (e.type === 'image' && !validId(e.assetId)) throw Error('Referência de imagem inválida.');
        if (['text', 'title', 'note'].includes(e.type) && (!text(e.text, 12000) || !number(e.fontSize, 8, 512) || !['body', 'display'].includes(e.font) || !['normal', 'bold', 'italic'].includes(e.style) || !['left', 'center', 'right'].includes(e.align))) throw Error('Texto inválido.');
        if (e.type !== 'image' && (!validColor(e.color) || !validColor(e.background) && e.background !== 'transparent')) throw Error('Cor de elemento inválida.');
        if (e.type === 'palette' && (!text(e.name, 180) || !Array.isArray(e.colors) || !e.colors.length || e.colors.length > 24 || !e.colors.every(validColor))) throw Error('Use de 1 a 24 cores por paleta.');
        if (e.type === 'shape' && !['rect', 'ellipse', 'line'].includes(e.shape)) throw Error('Forma inválida.');
    }
    if (JSON.stringify(board).length > 750000) throw Error('O documento contém texto demais. Divida a composição em mais moodboards para preservar memória e backups.');
    return board;
}
export function newBoard(input = {}) {
    const now = new Date().toISOString();
    return validateBoard({ id: crypto.randomUUID(), schemaVersion: SCHEMA, revision: 0, title: 'Novo moodboard', description: '', category: categories[0], favorite: false, createdAt: now, updatedAt: now, width: 3200, height: 2400, background: '#201B28', elements: [], links: {}, ...input });
}
export function element(type, input = {}) {
    const common = { id: crypto.randomUUID(), type, x: 160, y: 160, width: 720, height: 320, rotation: 0, opacity: 1, z: 0, locked: false, visible: true };
    const details = type === 'image' ? {} : { color: '#F4EEE8', background: 'transparent' };
    if (['text', 'title', 'note'].includes(type)) Object.assign(details, { text: type === 'title' ? 'Uma nova atmosfera' : 'Escreva suas referências e intenções…', fontSize: type === 'title' ? 96 : 64, font: type === 'title' ? 'display' : 'body', style: 'normal', align: 'left', ...(type === 'note' ? { background: '#403644' } : {}) });
    if (type === 'palette') Object.assign(details, { name: 'Minha paleta', colors: ['#D7B8E5', '#D4B787', '#403644', '#F4EEE8'] });
    if (type === 'color') Object.assign(details, { color: '#D7B8E5' });
    if (type === 'shape') Object.assign(details, { shape: 'rect', color: '#D4B787' });
    return { ...common, ...details, ...input };
}
export function duplicateBoard(board) {
    const now = new Date().toISOString();
    return validateBoard({ ...structuredClone(board), id: crypto.randomUUID(), revision: 0, title: (board.title.slice(0, 170) + ' (cópia)'), createdAt: now, updatedAt: now, elements: board.elements.map(e => ({ ...structuredClone(e), id: crypto.randomUUID() })) });
}
export function reorder(board, ids, direction) {
    const rows = ordered(board), selected = new Set(ids);
    if (direction === 'front' || direction === 'back') rows.sort((a, b) => (Number(selected.has(a.id)) - Number(selected.has(b.id))) * (direction === 'front' ? 1 : -1));
    else {
        const step = direction === 'up' ? -1 : 1;
        for (let i = step === -1 ? rows.length - 2 : 1; i >= 0 && i < rows.length; i += step) {
            const j = i - step;
            if (selected.has(rows[i].id) && !selected.has(rows[j].id)) [rows[i], rows[j]] = [rows[j], rows[i]];
        }
    }
    rows.forEach((e, i) => e.z = i); board.elements = rows;
}
