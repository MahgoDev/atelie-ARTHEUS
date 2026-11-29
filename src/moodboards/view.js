import { esc, heading } from '../ui.js';
import { store } from './storage.js';
import { categories, duplicateBoard, dimensions } from './model.js';
import { templates, fromTemplate } from './templates.js';
import { Editor } from './editor.js';
import { importBackup } from './backup.js';
import { exportImage } from './export.js';
export function mountMoodboards(root, id) {
    let alive = true, editor, urls = [], rendering = 0;
    const revoke = () => { urls.forEach(url => URL.revokeObjectURL(url)); urls = []; };
    const fail = e => { if (!alive) return; const status = root.querySelector('[data-library-status]'); if (status) status.textContent = e.message; else root.textContent = e.message || 'Não foi possível abrir seus moodboards.'; };
    const run = fn => fn().catch(fail);
    const thumbnail = async board => {
        try { const blob = await exportImage(board, store, { width: 384, height: 288, area: 'all' }); await store.thumbnail(board.id, board.revision, blob); } catch { /* Missing thumbnail never hides the document. */ }
    };
    async function library() {
        const rows = await store.list(); if (!alive) return;
        root.className = 'page mb-library';
        root.innerHTML = heading('Mesa de referências', 'Moodboards', 'Reúna imagens, palavras e cores para encontrar a atmosfera da sua próxima criação.') + `<section class="panel"><div class="actions"><button class="btn primary" data-new>Novo moodboard</button><label class="btn file-input">Recuperar backup editável<input data-import type="file" accept=".artheus-board,application/octet-stream"></label></div><p class="hint">Seus moodboards e referências ficam neste dispositivo. Exporte o backup editável para preservá-los; PNG e JPEG são imagens para levar ao Procreate.</p><div class="mb-library-filters"><label>Pesquisar título<input type="search" data-search placeholder="Qual atmosfera você procura?"></label><label>Categoria<select data-category><option value="">Todas as categorias</option></select></label><label class="mb-toggle"><input type="checkbox" data-favorites>Somente favoritos</label></div><p data-library-status role="status"></p></section><div data-drafts></div><section class="mb-grid" data-boards aria-label="Biblioteca de moodboards"></section><dialog class="mb-create" aria-label="Criar moodboard"></dialog>`;
        const category = root.querySelector('[data-category]');
        [...new Set([...categories, ...rows.map(b => b.category)])].sort().forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; category.append(o); });
        const refresh = async () => {
            const generation = ++rendering, rows = await store.list(); if (!alive || generation !== rendering) return;
            revoke(); const search = root.querySelector('[data-search]').value.toLocaleLowerCase('pt-BR'), cat = category.value, favorites = root.querySelector('[data-favorites]').checked;
            const filtered = rows.filter(b => b.title.toLocaleLowerCase('pt-BR').includes(search) && (!cat || b.category === cat) && (!favorites || b.favorite));
            root.querySelector('[data-boards]').innerHTML = filtered.map(b => `<article class="mb-card"><a class="mb-preview" href="#/moodboards/${b.id}" aria-label="Editar ${esc(b.title)}"><span aria-hidden="true">✧</span><img data-thumb="${b.id}" alt="" hidden></a><div class="mb-card-copy"><h2><a href="#/moodboards/${b.id}">${esc(b.title)}</a></h2><p>${esc(b.category)}</p><p>${esc(b.description.slice(0, 140))}</p><small>Alterado em ${esc(new Date(b.updatedAt).toLocaleString('pt-BR'))}</small><div class="actions"><button class="btn" data-favorite="${b.id}" aria-pressed="${b.favorite}">${b.favorite ? '★ Favorito' : '☆ Favoritar'}</button><button class="btn" data-duplicate="${b.id}">Duplicar</button><button class="btn" data-delete="${b.id}">Excluir</button></div></div></article>`).join('') || '<p class="panel">Sua mesa de referências começa aqui. Crie um moodboard ou recupere um backup editável.</p>';
            // Limit simultaneous Blob URLs to the visible library; revoke them on filtering/navigation.
            for (const b of filtered) {
                let thumb = await store.get('thumbnails', b.id); if (!alive || generation !== rendering) return;
                if (thumb?.revision !== b.revision) { await thumbnail(b); thumb = await store.get('thumbnails', b.id); }
                if (!alive || generation !== rendering) return;
                if (thumb?.revision === b.revision) { const img = root.querySelector(`[data-thumb="${b.id}"]`), url = URL.createObjectURL(thumb.blob); urls.push(url); img.src = url; img.hidden = false; }
            }
            const drafts = await store.all('drafts'); if (!alive || generation !== rendering) return;
            const area = root.querySelector('[data-drafts]');
            area.innerHTML = drafts.length ? `<section class="panel"><h2>Edições recuperáveis</h2><p>Estas edições não foram consolidadas, por interrupção, falha de armazenamento ou outra aba. Recupere como cópia para preservar as versões atuais.</p>${drafts.map(d => `<div class="mb-draft"><span>${esc(d.board.title)} · ${esc(new Date(d.at).toLocaleString('pt-BR'))}</span><button class="btn" data-recover="${d.id}">Recuperar como cópia</button><button class="btn" data-discard="${d.id}">Descartar rascunho</button></div>`).join('')}</section>` : '';
        };
        for (const selector of ['[data-search]', '[data-category]', '[data-favorites]']) root.querySelector(selector).addEventListener('input', () => run(refresh));
        root.querySelector('[data-new]').onclick = () => {
            const dialog = root.querySelector('dialog');
            dialog.innerHTML = `<h2>Uma nova mesa de referências</h2><form><label>Título<input name="title" required maxlength="180" value="Meu moodboard"></label><label>Descrição<textarea name="description" maxlength="6000"></textarea></label><label>Categoria<input name="category" list="mb-new-categories" maxlength="100" value="Moodboard livre"></label><datalist id="mb-new-categories">${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist><label>Ponto de partida<select name="template">${Object.keys(templates).map(t => `<option>${esc(t)}</option>`).join('')}</select></label><label>Formato<select data-size><option value="2048,2732">iPad vertical · 2048 × 2732</option><option value="2732,2048">iPad horizontal · 2732 × 2048</option><option value="1920,1080">Desktop Full HD</option><option value="3840,2160">Desktop 4K</option><option value="1080,1350">Instagram retrato</option><option value="1080,1920">Stories</option><option value="2048,2048">Quadrado</option><option value="custom">Personalizado</option></select></label><div class="mb-fields"><label>Largura (px)<input name="width" type="number" min="64" max="8192" required value="2048"></label><label>Altura (px)<input name="height" type="number" min="64" max="8192" required value="2732"></label></div><p>O quadro define a exportação; a mesa continua expansível. Confira a resolução do seu aparelho.</p><div class="actions"><button class="btn primary" type="submit">Criar moodboard</button><button class="btn" type="button" data-cancel>Cancelar</button></div><p role="status"></p></form>`;
            const size=dialog.querySelector('[data-size]'), form=dialog.querySelector('form');
            size.onchange=()=>{ if(size.value!=='custom') { const [w,h]=size.value.split(','); form.elements.width.value=w; form.elements.height.value=h; } };
            for(const name of ['width','height']) form.elements[name].oninput=()=>size.value='custom';
            dialog.querySelector('[data-cancel]').onclick = () => dialog.close();
            dialog.querySelector('form').onsubmit = async e => {
                e.preventDefault(); const submit = dialog.querySelector('[type=submit]'); submit.disabled = true;
                try {
                    const values = Object.fromEntries(new FormData(e.target)), board = await store.save(fromTemplate(values.template, { title: values.title.trim(), description: values.description, category: values.category || categories[0], ...dimensions(Number(values.width),Number(values.height)) }));
                    await thumbnail(board); if (!alive) return; dialog.close(); location.hash = '/moodboards/' + board.id;
                } catch (error) { dialog.querySelector('[role=status]').textContent = error.message; submit.disabled = false; }
            }; dialog.showModal();
        };
        root.querySelector('[data-import]').onchange = async e => {
            const file = e.target.files[0]; e.target.value = ''; if (!file) return;
            root.querySelector('[data-library-status]').textContent = 'Validando documento e referências do backup…';
            await run(async () => { const board = await importBackup(file, store, (await store.setting('storageMB', 256)) * 1024 ** 2); await thumbnail(board); if (!alive) return; await refresh(); root.querySelector('[data-library-status]').textContent = 'Backup recuperado como cópia. Os moodboards existentes foram preservados.'; });
        };
        root.addEventListener('click', e => run(async () => {
            const target = e.target.closest('button'); if (!target || target.disabled) return;
            let changed = false;
            if (target.dataset.favorite) {
                const board = await store.get('boards', target.dataset.favorite); board.favorite = !board.favorite; const saved = await store.save(board, board.revision); await thumbnail(saved); changed = true;
            }
            if (target.dataset.duplicate) { const copy = await store.duplicate(target.dataset.duplicate); await thumbnail(copy); changed = true; }
            if (target.dataset.delete && confirm('Excluir este moodboard? Exporte o backup editável antes de continuar. As imagens compartilhadas por outros moodboards serão preservadas.')) { await store.remove(target.dataset.delete); changed = true; }
            if (target.dataset.recover) { const draft = await store.get('drafts', target.dataset.recover); const saved = await store.save(duplicateBoard(draft.board)); await thumbnail(saved); await store.dropDraft(draft.id); changed = true; }
            if (target.dataset.discard && confirm('Descartar somente este rascunho recuperável?')) { await store.dropDraft(target.dataset.discard); changed = true; }
            if (changed && alive) await refresh();
        }));
        await refresh();
    }
    run(async () => {
        if (!id) return library();
        const board = await store.get('boards', id); if (!alive) return;
        if (!board) { root.innerHTML = '<p class="panel">Moodboard não encontrado. <a href="#/moodboards">Voltar à biblioteca</a></p>'; return; }
        editor = new Editor(root, board, store); editor.mount();
    });
    return () => { alive = false; ++rendering; editor?.dispose(); revoke(); root.querySelector('dialog')?.close(); };
}
