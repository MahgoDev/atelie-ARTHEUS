import { validateBoard, duplicateBoard, assetIds, limits } from './model.js';
export const DATABASE = 'artheus-moodboards-v1';
export class MoodboardStore {
    async open() {
        if (!this.opening) this.opening = new Promise((resolve, reject) => {
            const request = indexedDB.open(DATABASE, 1);
            request.onupgradeneeded = () => {
                for (const name of ['boards', 'assets', 'thumbnails', 'preferences', 'drafts']) request.result.createObjectStore(name, { keyPath: 'id' });
            };
            request.onerror = () => { this.opening = null; reject(request.error); };
            request.onblocked = () => reject(Error('Feche outras abas do Ateliê para atualizar o banco de moodboards.'));
            request.onsuccess = () => { const db = request.result; db.onversionchange = () => { db.close(); this.opening = null; }; resolve(db); };
        });
        return this.opening;
    }
    async transaction(names, mode, fn) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const tx = db.transaction(names, mode); let result, failure;
            tx.oncomplete = () => resolve(result);
            tx.onabort = () => reject(failure || (tx.error?.name === 'QuotaExceededError' ? Error('Armazenamento cheio. Exporte um backup e libere espaço; sua edição continua aberta.') : tx.error || Error('Não foi possível salvar o moodboard.')));
            const fail = error => { failure = error; tx.abort(); };
            try { fn(tx, value => { result = value; }, fail); } catch (error) { fail(error); }
        });
    }
    async get(store, id) { return this.transaction([store], 'readonly', (tx, done) => { tx.objectStore(store).get(id).onsuccess = e => done(e.target.result); }); }
    async all(store) { return this.transaction([store], 'readonly', (tx, done) => { tx.objectStore(store).getAll().onsuccess = e => done(e.target.result); }); }
    list() { return this.all('boards').then(rows => rows.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))); }
    async setting(key, fallback) { return (await this.get('preferences', key))?.value ?? fallback; }
    setSetting(id, value) { return this.transaction(['preferences'], 'readwrite', tx => tx.objectStore('preferences').put({ id, value })); }
    async addAssets(assets, maxBytes = limits.storageBytes) {
        return this.transaction(['assets'], 'readwrite', (tx, done, fail) => {
            const store = tx.objectStore('assets');
            store.getAll().onsuccess = e => {
                const rows = new Map(e.target.result.map(a => [a.id, a]));
                for (const a of assets) rows.set(a.id, a);
                if ([...rows.values()].reduce((n, a) => n + a.blob.size, 0) > maxBytes) return fail(Error('Limite de armazenamento de referências atingido. Ajuste o limite ou exporte seus moodboards.'));
                assets.forEach(a => store.put(a));
            };
        });
    }
    draft(id, board, baseRevision) {
        validateBoard(board);
        return this.transaction(['drafts'], 'readwrite', tx => tx.objectStore('drafts').put({ id, boardId: board.id, baseRevision, board: structuredClone(board), at: new Date().toISOString() }));
    }
    async save(board, expectedRevision = 0, draftId) {
        validateBoard(board);
        return this.transaction(['boards', 'assets', 'drafts'], 'readwrite', (tx, done, fail) => {
            const store = tx.objectStore('boards');
            store.get(board.id).onsuccess = event => {
                const previous = event.target.result;
                if ((previous?.revision ?? 0) !== expectedRevision || !previous && expectedRevision !== 0) return fail(Error('Este moodboard mudou em outra aba. Sua edição foi preservada como rascunho. Abra a biblioteca para recuperá-la como cópia.'));
                const ids = assetIds(board); let remaining = ids.length;
                const write = () => {
                    const saved = { ...structuredClone(board), revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
                    store.put(saved); if (draftId) tx.objectStore('drafts').delete(draftId); done(saved);
                };
                if (!remaining) return write();
                for (const id of ids) tx.objectStore('assets').get(id).onsuccess = e => {
                    if (!e.target.result) return fail(Error('Uma imagem necessária não está disponível. Importe novamente a referência.'));
                    if (--remaining === 0) write();
                };
            };
        });
    }
    async importBoard(board, assets, maxBytes = limits.storageBytes) {
        validateBoard(board);
        return this.transaction(['boards', 'assets'], 'readwrite', (tx, done, fail) => {
            const boards = tx.objectStore('boards'), images = tx.objectStore('assets');
            boards.get(board.id).onsuccess = event => {
                if (event.target.result) return fail(Error('Já existe um moodboard com este identificador. Importe como cópia.'));
                images.getAll().onsuccess = e => {
                    const available = new Map(e.target.result.map(a => [a.id, a]));
                    assets.forEach(a => available.set(a.id, a));
                    if ([...available.values()].reduce((n, a) => n + a.blob.size, 0) > maxBytes) return fail(Error('O backup excede o limite local de imagens. Ajuste o limite nas configurações do editor.'));
                    if (assetIds(board).some(id => !available.has(id))) return fail(Error('O backup não contém todas as referências.'));
                    const saved = { ...structuredClone(board), revision: 1, updatedAt: new Date().toISOString() };
                    assets.forEach(a => images.put(a)); boards.put(saved); done(saved);
                };
            };
        });
    }
    async duplicate(id) { const board = await this.get('boards', id); if (!board) throw Error('Moodboard não encontrado.'); return this.save(duplicateBoard(board)); }
    async remove(id) {
        return this.transaction(['boards', 'thumbnails', 'drafts'], 'readwrite', tx => {
            tx.objectStore('boards').delete(id); tx.objectStore('thumbnails').delete(id);
            const request = tx.objectStore('drafts').openCursor(); request.onsuccess = e => { const c = e.target.result; if (!c) return; if (c.value.boardId === id) c.delete(); c.continue(); };
            // Assets are deliberately retained: other boards, drafts and undo histories may use them.
        });
    }
    thumbnail(id, revision, blob) {
        return this.transaction(['boards', 'thumbnails'], 'readwrite', tx => {
            tx.objectStore('boards').get(id).onsuccess = e => { if (e.target.result?.revision === revision) tx.objectStore('thumbnails').put({ id, revision, blob }); };
        });
    }
    dropDraft(id) { return this.transaction(['drafts'], 'readwrite', tx => tx.objectStore('drafts').delete(id)); }
}
export const store = new MoodboardStore();
