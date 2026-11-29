import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newBoard, element, validateBoard, duplicateBoard, dimensions, presets, color, reorder, ordered } from '../src/moodboards/model.js';
import { toDocument, toScreen, zoomAt, worldPoint, localPoint, contains, align, fit } from '../src/moodboards/geometry.js';
import { History } from '../src/moodboards/history.js';
import { fromTemplate, templates } from '../src/moodboards/templates.js';
import { createBackup, parseBackup } from '../src/moodboards/backup.js';
import { identify, inspect } from '../src/moodboards/images.js';
import { Autosave } from '../src/moodboards/autosave.js';
import { DATABASE } from '../src/moodboards/storage.js';
import { exportSyncRecord, importSyncRecord } from '../src/moodboards/integration.js';
const close = (a, b) => assert.ok(Math.abs(a - b) < .000001, `${a} != ${b}`);

test('criação mantém IDs estáveis, versão, datas, categoria livre e vínculos opcionais', () => {
    const b = newBoard({ category: 'Minha categoria', links: { projectIds: ['projeto-1'] } });
    const restored = validateBoard(JSON.parse(JSON.stringify(b)));
    assert.deepEqual(restored, b); assert.equal(restored.id, b.id); assert.equal(b.schemaVersion, 1);
});
test('duplicação gera novos IDs de documento/elementos e conserva recursos compartilhados', () => {
    const b = newBoard({ elements: [element('image', { assetId: 'sha256-a' }), element('note', { z: 1 })] });
    const duplicate = duplicateBoard(b);
    assert.notEqual(b.id, duplicate.id); assert.notEqual(b.elements[0].id, duplicate.elements[0].id);
    assert.equal(b.elements[0].assetId, duplicate.elements[0].assetId);
    duplicate.elements[1].text = 'Outro'; assert.notEqual(duplicate.elements[1].text, b.elements[1].text);
});
for (const [name, mutate] of [
    ['esquema futuro', b => b.schemaVersion = 8], ['ID inválido', b => b.id = '../arquivo'],
    ['campo desconhecido', b => b.token = 'segredo'], ['NaN', b => b.elements[0].x = NaN],
    ['dimensão excessiva', b => b.width = 50000], ['imagem externa', b => b.elements = [element('image', { assetId: 'https://externo.invalid/image.jpg' })]],
    ['camadas duplicadas', b => b.elements.push(element('shape'))], ['cor inválida', b => b.elements[0].color = 'red'],
    ['opacidade inválida', b => b.elements[0].opacity = 2], ['paleta vazia', b => b.elements = [element('palette', { colors: [] })]],
    ['rotação inválida', b => b.elements[0].rotation = Infinity]
]) test('validação rejeita ' + name, () => { const b = newBoard({ elements: [element('shape')] }); mutate(b); assert.throws(() => validateBoard(b)); });
test('todos os modelos são documentos válidos sem referências externas', () => {
    for (const name of Object.keys(templates)) { const b = validateBoard(fromTemplate(name)); assert.ok(b.elements.every(e => e.type !== 'image')); }
});
test('coordenadas do documento independem do zoom e o ponto ancorado não se move', () => {
    const view = { x: 42, y: -91, zoom: .36 }, p = { x: 1300, y: 800 }, screen = toScreen(p, view);
    const roundTrip = toDocument(screen, view); close(roundTrip.x, p.x); close(roundTrip.y, p.y);
    const next = zoomAt(view, screen, 2); const after = toDocument(screen, next); close(after.x, p.x); close(after.y, p.y);
    assert.ok(fit(newBoard(), 390, 400).zoom > 0);
});
test('transformação rotacionada e hit testing são inversíveis', () => {
    const e = element('shape', { x: 30, y: 60, width: 420, height: 180, rotation: 73 });
    const p = { x: 105, y: 46 }, world = worldPoint(p, e), local = localPoint(world, e);
    close(local.x, p.x); close(local.y, p.y); assert.ok(contains(world, e)); assert.equal(contains({ x: -1000, y: -1000 }, e), false);
});
test('alinhamento considera rotação e respeita elementos bloqueados', () => {
    const a = element('shape', { x: 10, width: 200, rotation: 90 }), b = element('shape', { x: 400, width: 100 }), locked = element('shape', { x: 900, locked: true });
    align([a, b, locked], 'left', newBoard()); assert.equal(locked.x, 900);
    const leftA = worldPoint({ x: 0, y: a.height }, a).x; close(leftA, b.x);
});
test('ordenação traz grupo para frente e move uma camada por vez', () => {
    const b = newBoard({ elements: [0, 1, 2, 3].map(z => element('shape', { z })) });
    const ids = b.elements.map(e => e.id);
    reorder(b, [ids[0], ids[1]], 'front'); assert.deepEqual(ordered(b).map(e => e.id), [ids[2], ids[3], ids[0], ids[1]]);
    reorder(b, [ids[1]], 'down'); assert.deepEqual(ordered(b).map(e => e.id), [ids[2], ids[3], ids[1], ids[0]]); validateBoard(b);
});
test('histórico desfaz/refaz, limita memória e elimina ramo abandonado', () => {
    const b = newBoard(), h = new History(b, 2);
    h.commit({ ...b, title: 'A' }); h.commit({ ...b, title: 'B' }); h.commit({ ...b, title: 'C' });
    assert.equal(h.past.length, 2); assert.equal(h.undo().title, 'B'); assert.equal(h.redo().title, 'C');
    h.undo(); h.commit({ ...b, title: 'D' }); assert.equal(h.future.length, 0);
});
test('cores HEX e todos os presets de exportação são validados', () => {
    assert.equal(color(' #aabbcc '), '#AABBCC'); assert.throws(() => color('#ABC')); assert.throws(() => color('url(...)'));
    for (const [w, h] of Object.values(presets)) assert.deepEqual(dimensions(w, h), { width: w, height: h });
    assert.throws(() => dimensions(8192, 8192)); assert.throws(() => dimensions(3200.5, 2400));
});
test('assinatura, MIME real, tamanho e dimensões de imagem são verificados antes da decodificação', async () => {
    const bytes = new Uint8Array(24); bytes.set([137, 80, 78, 71], 0); bytes.set([73, 72, 68, 82], 12);
    const v = new DataView(bytes.buffer); v.setUint32(16, 20); v.setUint32(20, 10);
    assert.equal(identify(bytes).mime, 'image/png'); await inspect(new Blob([bytes], { type: 'image/png' }));
    await assert.rejects(inspect(new Blob([bytes], { type: 'image/jpeg' })), /tipo declarado/);
    v.setUint32(16, 40000); assert.throws(() => identify(bytes), /milhões/);
    await assert.rejects(inspect(new Blob(['não é uma imagem'])), /inválida/);
});
test('backup binário preserva documento editável e rejeita truncamento e dados extras', async () => {
    const board = newBoard({ elements: [element('palette')] }), store = { get: () => assert.fail('sem imagens') };
    const blob = await createBackup(board, store), restored = await parseBackup(blob);
    assert.deepEqual(restored.board, board); assert.deepEqual(restored.assets, []);
    await assert.rejects(parseBackup(blob.slice(0, blob.size - 3))); await assert.rejects(parseBackup(new Blob([blob, 'extra'])));
    await assert.rejects(parseBackup(new Blob(['arquivo visual png inválido'])));
});
test('banco próprio e contrato de sincronização não modificam esquema do acervo', async () => {
    assert.equal(DATABASE, 'artheus-moodboards-v1');
    const board = newBoard(), record = exportSyncRecord(board); let expected;
    await importSyncRecord(record, { save: (b, rev) => { expected = rev; assert.equal(b.id, board.id); } }, 4); assert.equal(expected, 4);
    await assert.rejects(importSyncRecord({ ...record, id: 'outro' }, {}, 0));
});
test('autosave registra rascunho imediatamente, consolida e preserva falhas', async () => {
    let draft, disk, fail = false;
    const store = { async draft(id, board) { draft = structuredClone(board); }, async save(board, expected) { if (fail) throw Error('cota'); disk = { ...board, revision: expected + 1 }; return disk; } };
    const b = newBoard(), states = [], save = new Autosave(store, b, message => states.push(message));
    save.change({ ...b, title: 'Pendente' }); await save.serial; assert.equal(draft.title, 'Pendente');
    await save.flush(); assert.equal(disk.title, 'Pendente'); assert.equal(save.latest, null);
    fail = true; save.change({ ...b, title: 'Preservar' }); await assert.rejects(save.flush()); assert.equal(draft.title, 'Preservar'); assert.equal(save.latest.title, 'Preservar');
    clearTimeout(save.timer);
});
