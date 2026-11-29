import { GOOGLE_CLIENT_ID, validClientId } from './config.js';
import { session, loadIdentity } from './auth.js';
import { DriveApi } from './api.js';
import { Collection, states } from './collection.js';
import { observeImages, resizeImage, validateFile, prepareThumbnail, persistRemoteThumbnail, loadOriginal } from './images.js';
import { esc, heading } from '../ui.js';
import { icon } from '../icons.js';
import { writeSnapshot, readSnapshot } from './cache.js';

const idKey = 'atelier-drive-client-id';
const button = (action, label, primary = false) => `<button type="button" class="btn ${primary ? 'primary' : ''}" data-action="${action}">${esc(label)}</button>`;
const attrs = (value, selected) => value === selected ? ' selected' : '';
const option = (v, label, selected) => `<option value="${esc(v)}"${attrs(v, selected)}>${esc(label)}</option>`;

function configuredId() {
    try {
        return GOOGLE_CLIENT_ID || localStorage.getItem(idKey) || '';
    }
    catch {
        return GOOGLE_CLIENT_ID;
    }
}
const explain = err => err instanceof TypeError ? 'Não foi possível alcançar o Google Drive. Confira a conexão e atualize o acervo.' : (err.message || 'Não foi possível concluir a operação.');

export function mountAcervo(root) {
    let alive = true, generation = 0, collection = null, data = { galleries: [], works: [], warnings: [] }, galleryId = '';
    let synced = 0, busy = false, identityReady = !!globalThis.google?.accounts?.oauth2, loadError = '';
    let unwatch = () => { }, modal = null;
    let batchLastTags = null;
    let search = '', status = '', favorites = false, order = 'desc';
    const subscriptions = new AbortController();
    const on = (el, event, fn) => el.addEventListener(event, fn, { signal: subscriptions.signal });
    const current = g => alive && generation === g;
    const selected = () => data.galleries.find(x => x.id === galleryId);
    const btns = (html) => '<div class="actions">' + html + '</div>';
    const showStatus = (text, error = false) => {
        const p = root.querySelector('[data-status]');
        if (p) {
            p.textContent = text;
            p.classList.toggle('error', error);
        }
    };
    const summary = () => heading('Acervo artístico', 'Meu Acervo', 'Suas galerias de ilustração, guardadas no seu Google Drive.');

    function closeModal() {
        if (!modal)
            return;
        if (modal.batchRunning && session.connected) {
            modal.el.querySelector('[data-feedback]').textContent =
                'Aguarde o envio atual ou utilize o botão de interrupção.';
            return;
        }
        const old = modal;
        modal = null;
        old.alive = false;
        old.dispose();
        old.el.close();
        old.el.remove();
    }

    function clear() {
        generation++;
        batchLastTags = null;
        if (modal)
            modal.batchRunning = false;
        closeModal();
        unwatch();
        collection = null;
        data = { galleries: [], works: [], warnings: [] };
        galleryId = '';
        search = '';
        status = '';
        favorites = false;
        order = 'desc';
        busy = false;
        synced = 0;
        root.replaceChildren();
    }

    function loggedOut() {
        const id = configuredId();
        root.innerHTML = summary() + `<section class="panel drive-connect"><span class="drive-sigil" aria-hidden="true">${icon('prism', 36)}</span>
      <h2>Conecte sua coleção</h2><p>Abra suas obras e capas em qualquer dispositivo que você autorizar com a mesma conta.</p>
      <details ${id ? '' : 'open'}><summary>Configuração do cliente Google</summary><label>Client ID público<input id="drive-client" value="${esc(id)}" autocomplete="off" placeholder="…apps.googleusercontent.com" ${GOOGLE_CLIENT_ID ? 'readonly' : ''}></label></details>
      ${btns(button('connect', 'Conectar ao Google Drive', true))}
      <p data-status role="status"></p></section>`;
        showStatus(session.message || loadError || (!navigator.onLine ? 'Sem internet. As ferramentas locais continuam disponíveis.' : 'Desconectado.'));
    }

    async function prepareGIS() {
        if (identityReady || !navigator.onLine)
            return;
        try {
            await loadIdentity();
            identityReady = true;
            loadError = '';
        }
        catch (err) {
            loadError = explain(err);
            if (alive && !session.connected)
                showStatus(loadError, true);
        }
    }

    async function connect() {
        const id = root.querySelector('#drive-client')?.value.trim() || configuredId();
        if (!validClientId(id)) {
            root.querySelector('details').open = true;
            root.querySelector('#drive-client').focus();
            throw Error('Informe o Client ID público do cliente Web do Ateliê.');
        }
        if (!GOOGLE_CLIENT_ID)
            try {
                localStorage.setItem(idKey, id);
            }
            catch { }
        if (!navigator.onLine)
            throw Error('Conecte o dispositivo à internet.');
        if (!identityReady) {
            showStatus('Carregando a autorização do Google…');
            await prepareGIS();
            if (alive && identityReady)
                showStatus('Google pronto. Toque em Conectar ao Google Drive para abrir a janela.');
            return;
        }
        session.authorize(id, undefined, '');
    }

    function frame() {
        unwatch();
        root.innerHTML = summary() + `<div class="drive-bar"><span class="drive-state">Drive conectado</span><div class="actions">${button('refresh', 'Atualizar acervo')}${button('switch', 'Trocar de conta')}${button('disconnect', 'Desconectar')}</div></div><p data-status role="status"></p><div data-warnings></div><div data-content></div>`;
        const warnings = root.querySelector('[data-warnings]');
        warnings.textContent = data.warnings.join(' ');
    }

    function cardImage(work, label) {
        return work ? `<img alt="${esc(label)}" data-preview="${esc(work.id)}">` : icon('prism', 36);
    }

    function paint() {
        if (!alive || !session.connected)
            return;
        frame();
        const target = root.querySelector('[data-content]');
        const g = selected();
        if (!g) {
            galleryId = '';
            target.innerHTML = `<div class="section-title"><h2>Galerias</h2>${button('new-gallery', 'Criar galeria', true)}</div><div class="drive-grid">${data.galleries.map(g => {
                const works = data.works.filter(w => w.parents[0] === g.id);
                const cover = works.find(w => w.id === g.appProperties.cover) || works[0];
                return `<button class="drive-card" data-action="open-gallery" data-id="${esc(g.id)}"><span class="drive-cover">${cardImage(cover, 'Capa de ' + g.name)}</span><strong>${esc(g.name)}</strong><small>${works.length} ${works.length === 1 ? 'obra' : 'obras'}</small></button>`;
            }).join('')}</div>`;
        }
        else {
            target.innerHTML = `<div class="actions">${button('back', '← Galerias')}${button('edit-gallery', 'Editar galeria')}</div>
        <div class="section-title drive-title"><div><h2>${esc(g.name)}</h2><p>${esc(g.description || '')}</p></div><div class="actions">
    ${button('batch-upload', 'Adicionar obra', true)}
</div></div>
        <div class="drive-filters"><label>Pesquisar<input id="drive-search" type="search" value="${esc(search)}" placeholder="Título ou tag"></label><label>Status<select id="drive-filter"><option value="">Todos</option>${states.map(s => option(s, s, status)).join('')}</select></label><label>Data da obra<select id="drive-order">${option('desc', 'Mais recentes', order)}${option('asc', 'Mais antigas', order)}</select></label><label class="check"><input type="checkbox" id="drive-favs" ${favorites ? 'checked' : ''}>Favoritas</label></div><div data-works></div>`;
            paintWorks();
            return;
        }
        watch();
        syncLabel();
    }

    function syncLabel() {
        if (busy) {
            showStatus(synced
                ? 'Sincronizando acervo com o Google Drive…'
                : 'Carregando acervo…');
            return;
        }
        if (synced) {
            const time = new Date(synced)
                .toLocaleTimeString('pt-BR', {
                hour: '2-digit',
                minute: '2-digit'
            });
            showStatus('Acervo atualizado às ' + time + '.');
            return;
        }
        showStatus('');
    }

    function watch() {
        unwatch();
        if (!collection || busy)
            return;
        const g = generation;
        unwatch = observeImages(root, data.works, collection, () => current(g) && session.connected);
    }

    function paintWorks() {
        const wrap = root.querySelector('[data-works]');
        if (!wrap)
            return;
        const normalize = s => s.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
        const rows = data.works.filter(w => w.parents[0] === galleryId && (!status || w.info.status === status) && (!favorites || w.info.favorite) && normalize([w.name, ...w.info.tags].join(' ')).includes(normalize(search)))
            .sort((a, b) => (order === 'asc' ? 1 : -1) * (a.info.date.localeCompare(b.info.date) || a.name.localeCompare(b.name, 'pt-BR')));
        wrap.innerHTML = rows.length ? `<div class="drive-grid">${rows.map(w => `<article class="drive-card"><button class="drive-cover" data-action="view" data-id="${esc(w.id)}" aria-label="Ampliar ${esc(w.name)}">${cardImage(w, w.name)}</button><strong>${w.info.favorite ? '★ ' : ''}${esc(w.name)}</strong><small>${esc(w.info.status)} · ${esc(w.info.date)}</small>${w.damaged ? '<small>Metadados precisam de revisão.</small>' : ''}<button class="textlink" data-action="edit-work" data-id="${esc(w.id)}">Editar obra</button></article>`).join('')}</div>` : '<p class="panel">Nenhuma obra nesta seleção.</p>';
        watch();
        syncLabel();
    }

    async function refresh() {
        if (!session.connected || busy || !alive)
            return;
        const gen = generation;
        busy = true;
        showStatus('Consultando o Drive…');
        const api = collection?.api || new DriveApi(session);
        const valid = () => current(gen) &&
            session.connected &&
            !api.signal.aborted;
        try {
            if (!collection) {
                // Recupera os metadados armazenados no IndexedDB.
                const cached = await readSnapshot(api);
                if (!valid())
                    return;
                if (cached) {
                    data = cached.data;
                    synced = cached.saved;
                    // Exibe os dados anteriores enquanto consulta o Drive.
                    paint();
                }
                // Inicializa a conexão com a estrutura do acervo.
                const c = new Collection(api);
                await c.initialize();
                if (!valid())
                    return;
                collection = c;
            }
            // Consulta os dados atualizados do Google Drive.
            const next = await collection.snapshot();
            if (!valid())
                return;
            // Substitui os dados antigos pelos atualizados.
            data = next;
            synced = Date.now();
            busy = false;
            paint();
            // Atualiza o cache sem bloquear a interface.
            void writeSnapshot(api, next);
        }
        catch (err) {
            if (valid()) {
                busy = false;
                // Não mantém metadados antigos visíveis
                // quando a atualização falha.
                collection = null;
                data = {
                    galleries: [],
                    works: [],
                    warnings: []
                };
                synced = 0;
                paint();
                showStatus(explain(err), true);
            }
        }
    }

    function changed() {
        if (!alive)
            return;
        clear();
        if (!session.connected) {
            loggedOut();
            return;
        }
        frame();
        void refresh();
    }

    function dialog(title, html, wide = false) {
        closeModal();
        const el = document.createElement('dialog');
        el.className = wide ? 'drive-dialog drive-full' : 'drive-dialog';
        el.setAttribute('aria-label', title);
        el.innerHTML = `<div class="section-title"><h2>${esc(title)}</h2><button type="button" class="icon-btn" aria-label="Fechar" data-close>${icon('close', 18)}</button></div>${html}<p role="status" data-feedback></p>`;
        root.append(el);
        const d = { el, alive: true, dispose: () => { }, saving: false };
        modal = d;
        el.querySelector('[data-close]').onclick = closeModal;
        el.oncancel = e => { e.preventDefault(); closeModal(); };
        el.showModal();
        return d;
    }

    async function commit(d, operation) {
        if (!d.alive || d.saving)
            return;
        const g = generation;
        d.saving = true;
        const feedback = d.el.querySelector('[data-feedback]');
        feedback.textContent = 'Salvando no Drive…';
        try {
            await operation(feedback);
            if (!current(g))
                return;
            if (d === modal)
                closeModal();
            // A foreground refresh may be in flight. Wait for it, then fetch the committed result.
            while (busy && current(g))
                await new Promise(resolve => setTimeout(resolve, 60));
            if (current(g))
                await refresh();
        }
        catch (err) {
            if (d.alive)
                feedback.textContent = explain(err);
        }
        finally {
            d.saving = false;
        }
    }

    function galleryForm(g) {
        const works = data.works.filter(w => w.parents[0] === g?.id);
        const d = dialog(g ? 'Editar galeria' : 'Criar galeria', `<form><label>Nome da galeria<input name="title" maxlength="180" required value="${esc(g?.name)}"></label>
      <label>Descrição<textarea name="description" maxlength="3000">${esc(g?.description)}</textarea></label>
      ${g ? `<label>Capa<select name="cover"><option value="">Primeira obra disponível</option>${works.map(w => option(w.id, w.name, g.appProperties.cover)).join('')}</select></label>` : ''}
      <div class="actions"><button class="btn primary">Salvar galeria</button>${g ? button('remove-gallery', 'Excluir galeria') : ''}</div></form>`);
        const f = d.el.querySelector('form');
        f.onsubmit = e => { e.preventDefault(); const vals = new FormData(f); void commit(d, () => g ? collection.editGallery(g, vals.get('title'), vals.get('description'), vals.get('cover')) : collection.createGallery(vals.get('title'), vals.get('description'))); };
        if (g)
            d.el.querySelector('[data-action=remove-gallery]').onclick = () => {
                if (works.length) {
                    d.el.querySelector('[data-feedback]').textContent = 'Para excluir esta galeria, use Editar obra para mover cada ilustração ou enviá-la individualmente à lixeira.';
                    return;
                }
                if (confirm('Retirar esta galeria vazia do acervo? A pasta será preservada no Drive.'))
                    void commit(d, () => collection.removeGallery(g));
            };
    }


    function mountTagEditor(d, initialTags = []) {
        let tags = [...initialTags];

        const tagInput = d.el.querySelector('[data-edit-tag-input]');
        const tagChips = d.el.querySelector('[data-edit-tag-chips]');
        const tagHistory = d.el.querySelector('#edit-tag-history');
        const feedback = d.el.querySelector('[data-edit-tag-feedback]');
        const lastButton = d.el.querySelector('[data-edit-tag-last]');

        const newest = [...data.works].sort((a, b) =>
            String(b.createdTime || '').localeCompare(
                String(a.createdTime || '')
            )
        )[0];

        const lastTags =
            batchLastTags ?? newest?.info?.tags ?? [];

        const known = new Set(
            data.works.flatMap(w => w.info?.tags || [])
        );

        const tagKey = t => t.toLocaleLowerCase('pt-BR');

        function renderTags() {
            tagChips.replaceChildren();

            tags.forEach(tag => {
                const chip = document.createElement('button');

                chip.type = 'button';
                chip.className = 'batch-chip';
                chip.textContent = tag + ' ×';

                chip.setAttribute(
                    'aria-label',
                    'Remover tag ' + tag
                );

                chip.onclick = () => {
                    tags = tags.filter(t => t !== tag);
                    feedback.textContent = '';
                    renderTags();
                };

                tagChips.append(chip);
            });

            tagHistory.replaceChildren(
                ...[...known]
                    .sort((a, b) => a.localeCompare(b, 'pt-BR'))
                    .map(tag => {
                        const option = document.createElement('option');
                        option.value = tag;
                        return option;
                    })
            );

            lastButton.disabled = !lastTags.length;
        }

        function addTags(values) {
            const next = [...tags];

            for (const value of values) {
                const tag = value.trim();

                if (!tag) continue;

                if (next.some(t => tagKey(t) === tagKey(tag)))
                    continue;

                if (tag.length > 60 || next.length >= 30) {
                    feedback.textContent =
                        'Limite de 30 tags, com até 60 caracteres cada.';

                    return false;
                }

                next.push(tag);
            }

            tags = next;
            tags.forEach(tag => known.add(tag));

            feedback.textContent = '';
            renderTags();

            return true;
        }

        function commitTag() {
            if (!addTags(tagInput.value.split(',')))
                return false;

            tagInput.value = '';
            return true;
        }

        d.el.querySelector('[data-edit-tag-add]').onclick =
            commitTag;

        tagInput.onkeydown = e => {
            if (e.key === 'Enter') {
                e.preventDefault();
                commitTag();
            }
        };

        lastButton.onclick = () => addTags(lastTags);

        renderTags();

        return {
            read() {
                if (!commitTag()) return null;
                return [...tags];
            }
        };
    }



    function workForm(work) {
        const info = work?.info || {}, today = new Date();
        const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const d = dialog(work ? 'Editar obra' : 'Adicionar obra', `<form>
      ${work ? '' : `<label>Imagem · até 32 MB<input required type="file" name="file" accept="image/png,image/jpeg,image/webp"></label><img class="upload-preview" hidden alt="Pré-visualização da obra"><label>Arquivo a enviar<select name="mode"><option value="original">Imagem original</option><option value="optimized">Otimizada · até 2560 px</option></select></label>`}
      <div class="fields"><label>Título<input name="title" required maxlength="180" value="${esc(work?.name)}"></label><label>Galeria<select name="gallery">${data.galleries.map(g => option(g.id, g.name, work?.parents[0] || galleryId)).join('')}</select></label></div>
      <label>Descrição<textarea name="description" maxlength="3000">${esc(info.description)}</textarea></label>
      
      <div class="batch-tags">
          <label>Tags da ilustração</label>

          <div class="actions" data-edit-tag-chips></div>

          <div class="actions">
              <input
                  type="text"
                  data-edit-tag-input
                  list="edit-tag-history"
                  placeholder="Adicionar nova tag..."
                  aria-label="Nova tag"
                  maxlength="60"
                  autocomplete="off"
              >

              <datalist id="edit-tag-history"></datalist>

              <button
                  type="button"
                  class="btn"
                  data-edit-tag-add
              >Adicionar</button>
          </div>

          <button
              type="button"
              class="btn"
              data-edit-tag-last
          >Reutilizar últimas tags</button>

          <small
              data-edit-tag-feedback
              role="status"
          ></small>
      </div>

      <div class="fields"><label>Data de criação<input type="date" name="date" required value="${esc(info.date || localDate)}"></label><label>Status<select name="status">${states.map(s => option(s, s, info.status || 'ideia')).join('')}</select></label></div>
      <label class="check"><input type="checkbox" name="favorite" ${info.favorite ? 'checked' : ''}>Favorita</label>
      <label>Anotações pessoais<textarea name="notes" maxlength="6000">${esc(info.notes)}</textarea></label>
      <div class="actions"><button class="btn primary">${work ? 'Salvar alterações' : 'Enviar ao Drive'}</button>${work ? button('remove', 'Enviar à lixeira') : ''}</div></form>`);
        let preview = '', selection = 0;
        d.dispose = () => {
            if (preview)
                URL.revokeObjectURL(preview);
        };
        const form = d.el.querySelector('form'), file = form.elements.file;
        const tagEditor = mountTagEditor(d, info.tags || []);
        if (file)
            file.onchange = async () => {
                const n = ++selection;
                const img = d.el.querySelector('.upload-preview');
                img.hidden = true;
                img.removeAttribute('src');
                if (preview)
                    URL.revokeObjectURL(preview);
                preview = '';
                const item = file.files[0];
                if (!item)
                    return;
                try {
                    await validateFile(item);
                    if (!d.alive || selection !== n)
                        return;
                    preview = URL.createObjectURL(item);
                    img.src = preview;
                    await img.decode();
                    if (!d.alive || selection !== n)
                        return;
                    img.hidden = false;
                    if (!form.elements.title.value)
                        form.elements.title.value = item.name.replace(/\.[^.]+$/, '');
                    d.el.querySelector('[data-feedback]').textContent = '';
                }
                catch (err) {
                    if (d.alive && selection === n) {
                        file.value = '';
                        d.el.querySelector('[data-feedback]').textContent = explain(err);
                    }
                }
            };
        form.onsubmit = e => {
            e.preventDefault();
            
            const tags = tagEditor.read();
            if (tags === null)
                return;
            const f = Object.fromEntries(new FormData(form));

            f.tags = tags;
            f.favorite = form.elements.favorite.checked;
            if (work?.damaged && !confirm('Os metadados da obra estão incompletos. Substituí-los pelos valores deste formulário?'))
                return;
            void commit(d, async (feedback) => {
                if (work)
                    return collection.edit(work, f);
                const service = collection;
                await validateFile(f.file);
                const blob = f.mode === 'optimized' ? await resizeImage(f.file, 2560) : f.file;
                if (!d.alive)
                    return;
                const saved = await service.add(blob, f, p => feedback.textContent = 'Enviando… ' + Math.round(p * 100) + '%');
                // O original já foi salvo. Uma falha na miniatura não deve induzir novo upload.
                try {
                    feedback.textContent = 'Preparando miniatura…';
                    const thumb = await prepareThumbnail(service, saved, blob);
                    await persistRemoteThumbnail(service, saved, thumb);
                }
                catch { /* A próxima visualização tentará novamente. */ }
            });
        };
        if (work)
            d.el.querySelector('[data-action=remove]').onclick = () => {
                if (confirm('Enviar esta obra para a lixeira do Google Drive?'))
                    void commit(d, () => collection.remove(work));
            };
    }

    function batchForm() {
        const today = new Date();
        const localDate = new Date(today.getTime() -
            today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const d = dialog('Importar ilustrações', `
            <form class="batch-form">
                <button type="button" class="batch-drop" data-drop>
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 18H6a4 4 0 0 1-.5-8A6.5 6.5 0 0 1 18 9a4.5 4.5 0 0 1 1 9h-2M12 21V12m-4 4 4-4 4 4"/></svg>
                    <strong>Selecione ou arraste suas ilustrações</strong>
                    <span>PNG, JPEG e WebP · Até 32 MB por arquivo</span>
                    <small data-batch-count aria-live="polite">Nenhum arquivo selecionado</small>
                </button>
                <input type="file" name="files" accept="image/png,image/jpeg,image/webp" multiple hidden>

                <h3>Configurações em comum</h3>
                <div class="batch-fields">
                    <label>Galeria<select name="gallery">${data.galleries.map(g => option(g.id, g.name, galleryId)).join('')}</select></label>
                    <label>Status<select name="status">${states.map(s => option(s, s.charAt(0).toUpperCase() + s.slice(1), 'finalizada')).join('')}</select></label>
                </div>
                <div class="batch-quality">
                    <span>Qualidade do arquivo</span>
                    <div><label><input type="radio" name="mode" value="original" checked> Original</label><label><input type="radio" name="mode" value="optimized"> Otimizada</label></div>
                </div>
                <div class="batch-tags">
                    <label for="batch-tag-input">Tags aplicadas a todas as obras</label>
                    <div data-tag-chips></div>
                    <div class="batch-tag-entry"><input id="batch-tag-input" maxlength="60" list="batch-tag-history" placeholder="Adicionar nova tag" autocomplete="off"><button type="button" data-tag-add aria-label="Adicionar tag">+</button></div>
                    <datalist id="batch-tag-history"></datalist>
                    <button type="button" class="batch-history" data-tag-last>↶ &nbsp; Usar todas as últimas tags</button>
                </div>
                <hr>
                <h3>Obras selecionadas</h3>
                <div data-batch-list></div>
                <progress data-batch-progress max="100" value="0" hidden></progress>
                <button type="submit" class="btn primary batch-submit" disabled>Importar 0 ilustrações</button>
                <button type="button" class="btn" data-batch-stop hidden>Parar após envio atual</button>
            </form>
        `);
        d.el.classList.add('drive-batch');
        const style = document.createElement('style');
        style.textContent = `
.drive-dialog.drive-batch{box-sizing:border-box;width:min(520px,96vw);max-width:96vw;max-height:96dvh;padding:13px;background:#1a1521;color:#eee8ee;border:1px solid #514259;border-radius:14px;font:13px/1.4 system-ui,sans-serif;overflow:auto}
.drive-batch *{box-sizing:border-box}.drive-batch .batch-kicker{font-size:11px;color:#d7b676;margin:0 0 9px}.drive-batch .section-title{display:flex;justify-content:space-between;align-items:center;margin:0 0 8px}.drive-batch .section-title h2{font:700 18px/1.3 system-ui,sans-serif;margin:0;color:#eee8ee}.drive-batch .batch-form{display:grid;gap:11px;margin:0}.drive-batch h3{font:700 13px/1.4 system-ui,sans-serif;margin:0;color:#eee8ee}.drive-batch .batch-drop{display:flex;flex-direction:column;gap:6px;align-items:center;justify-content:center;width:100%;min-height:124px;padding:12px;border:1px solid #80618e;border-radius:10px;background:transparent;color:#eee8ee;text-align:center;cursor:pointer}.drive-batch .batch-drop svg{color:#d1b1e4}.drive-batch .batch-drop span{font-size:11px;color:#d0c8d3}.drive-batch .batch-drop small{font-size:10px;background:#352e3b;border-radius:20px;padding:2px 7px}.drive-batch .batch-drop.is-dragging{background:#392b48;border-color:#d5b6e7;outline:2px solid #d5b6e7}.drive-batch .batch-fields{display:grid;grid-template-columns:1fr 1fr;gap:10px}.drive-batch label,.drive-batch .batch-quality>span{font-size:11px;color:#d1cbd4;font-weight:600;display:block;margin:0}.drive-batch input:not([type=radio]):not([type=file]),.drive-batch select{width:100%;min-width:0;min-height:32px;padding:5px 13px;border:1px solid #514656;border-radius:22px;background:#1a1521;color:#eee8ee;font:12px system-ui,sans-serif;margin:0}.drive-batch .batch-fields select{margin-top:3px}.drive-batch .batch-quality>div{display:flex;gap:16px;margin-top:8px}.drive-batch .batch-quality label{display:flex;align-items:center;gap:6px;font:13px system-ui,sans-serif;color:#eee8ee}.drive-batch input[type=radio]{width:16px;height:16px;margin:0;accent-color:#e0c8ed}.drive-batch .batch-tags{display:grid;gap:9px}.drive-batch [data-tag-chips]{display:flex;gap:5px;flex-wrap:wrap}.drive-batch .batch-chip{border:0;border-radius:20px;background:#44334f;color:#f0e6f4;padding:4px 9px;font-size:11px}.drive-batch .batch-tag-entry{display:flex;gap:7px}.drive-batch [data-tag-add]{border:0;border-radius:50%;background:#2a2232;color:#e6d7eb;min-width:40px}.drive-batch .batch-history{background:none;border:0;padding:2px 0;text-align:left;color:#d4b6e6;font:11px system-ui,sans-serif}.drive-batch hr{border:0;border-top:1px solid #50415b;margin:7px 0}.drive-batch [data-batch-list]{display:grid;gap:9px}.drive-batch .batch-row{display:flex;align-items:center;gap:9px;min-width:0}.drive-batch .batch-thumb{position:relative;display:grid;place-items:center;flex:0 0 45px;height:45px;border-radius:5px;background:#34273f;color:#d6b5e9;overflow:hidden}.drive-batch .batch-thumb img{position:absolute;width:100%;height:100%;object-fit:cover}.drive-batch .batch-row-body{flex:1;min-width:0;display:grid;gap:2px}.drive-batch .batch-row-body small{font-size:11px;color:#d0c8d3;overflow-wrap:anywhere}.drive-batch .batch-state:empty{display:none}.drive-batch .batch-remove{border:0;background:transparent;color:#c8b6d1;padding:5px;flex:0 0 auto}.drive-batch .batch-submit{width:100%;background:#d3b4e4;color:#231a29;border:0;border-radius:6px;min-height:40px;font:600 13px system-ui,sans-serif}.drive-batch button:disabled{opacity:.55;cursor:default}.drive-batch [data-feedback]{font-size:11px;text-align:center;margin:8px 0 0}.drive-batch [data-feedback]:empty{display:none}.drive-batch [hidden]{display:none!important}.drive-batch progress{width:100%;accent-color:#d3b4e4}.drive-batch button:focus-visible{outline:2px solid #d3b4e4;outline-offset:2px}
`;
        d.el.append(style);
        d.el.querySelector('.section-title').insertAdjacentHTML('beforebegin', '<p class="batch-kicker">ACERVO ARTÍSTICO</p>');
        const form = d.el.querySelector('form');
        const input = form.elements.files;
        const list = d.el.querySelector('[data-batch-list]');
        const count = d.el.querySelector('[data-batch-count]');
        const submit = form.querySelector('[type="submit"]');
        const stop = d.el.querySelector('[data-batch-stop]');
        const feedback = d.el.querySelector('[data-feedback]');
        const source = collection;
        const gen = generation;
        let items = [];
        let stopped = false;
        let locked = false;
        const valid = () => current(gen) &&
            session.connected &&
            collection === source &&
            !source.api.signal.aborted;
        const drop = d.el.querySelector('[data-drop]');
        const tagInput = d.el.querySelector('#batch-tag-input');
        const tagChips = d.el.querySelector('[data-tag-chips]');
        const tagHistory = d.el.querySelector('#batch-tag-history');
        const progressBar = d.el.querySelector('[data-batch-progress]');
        let started = false;
        let tags = [];
        const newest = [...data.works].sort((a, b) => String(b.createdTime || '').localeCompare(String(a.createdTime || '')))[0];
        let lastTags = batchLastTags ?? newest?.info?.tags ?? [];
        const known = new Set(data.works.flatMap(w => w.info?.tags || []));
        const tagKey = t => t.toLocaleLowerCase('pt-BR');

        function renderTags() {
            tagChips.replaceChildren();
            tags.forEach(tag => {
                const chip = document.createElement('button');
                chip.type = 'button';
                chip.className = 'batch-chip';
                chip.textContent = tag + ' ×';
                chip.setAttribute('aria-label', 'Remover tag ' + tag);
                chip.disabled = locked;
                chip.onclick = () => { tags = tags.filter(t => t !== tag); renderTags(); };
                tagChips.append(chip);
            });
            tagHistory.replaceChildren(...[...known].sort((a, b) => a.localeCompare(b, 'pt-BR')).map(t => {
                const o = document.createElement('option'); o.value = t; return o;
            }));
            d.el.querySelector('[data-tag-last]').disabled = locked || !lastTags.length;
        }

        function addTag(value) {
            const tag = value.trim();
            if (!tag || locked) return;
            if (tag.length > 60 || tags.length >= 30) {
                feedback.textContent = 'Limite de 30 tags, com até 60 caracteres cada.';
                return;
            }
            if (!tags.some(t => tagKey(t) === tagKey(tag))) tags.push(tag);
            known.add(tag);
            renderTags();
        }

        function commitTag() {
            addTag(tagInput.value);
            tagInput.value = '';
        }
        d.el.querySelector('[data-tag-add]').onclick = commitTag;
        tagInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); commitTag(); } };
        d.el.querySelector('[data-tag-last]').onclick = () => lastTags.forEach(addTag);

        function updateProgress() {
            progressBar.hidden = !started;
            progressBar.value = items.length ? items.reduce((n, i) => n + (i.progress || 0), 0) / items.length : 0;
        }

        function renderItems() {
            list.replaceChildren();
            items.forEach(item => {
                const row = document.createElement('div');
                row.className = 'batch-row';
                const thumb = document.createElement('div');
                thumb.className = 'batch-thumb';
                thumb.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m3 17 5-5 4 4 4-5 5 6"/></svg>';
                if (item.url) {
                    const img = document.createElement('img');
                    img.alt = ''; img.loading = 'lazy'; img.src = item.url;
                    img.onerror = () => img.remove();
                    thumb.append(img);
                }
                const body = document.createElement('div');
                body.className = 'batch-row-body';
                const title = document.createElement('input');
                title.value = item.title;
                title.maxLength = 180;
                title.required = true;
                title.setAttribute('aria-label', 'Título de ' + item.file.name);
                title.disabled = locked || item.state !== 'pending';
                title.oninput = () => { item.title = title.value; };
                const details = document.createElement('small');
                details.textContent = form.elements.gallery.selectedOptions[0]?.textContent + ' · ' + form.elements.status.value;
                const state = document.createElement('small');
                state.className = 'batch-state';
                state.textContent = item.state === 'pending' && !started ? '' : item.message;
                body.append(title, details, state);
                row.append(thumb, body);
                if (!locked && ['pending', 'failed'].includes(item.state)) {
                    const remove = document.createElement('button');
                    remove.type = 'button'; remove.className = 'batch-remove'; remove.textContent = '×';
                    remove.setAttribute('aria-label', 'Remover ' + item.title);
                    remove.onclick = () => { URL.revokeObjectURL(item.url); items = items.filter(i => i !== item); renderItems(); };
                    row.append(remove);
                }
                list.append(row);
                item.statusElement = state;
            });
            count.textContent = items.length ? items.filter(i=>i.state==='pending').length + ' pendente(s) · ' + items.filter(i=>i.state==='saved').length + ' salva(s)' : 'Nenhum arquivo selecionado';
            const pending = items.filter(i => i.state === 'pending').length;
            submit.textContent = 'Importar ' + pending + (pending === 1 ? ' ilustração' : ' ilustrações');
            submit.disabled = locked || !pending;
            drop.disabled = locked;
            updateProgress();
        }

        function setItem(item, state, message) {
            item.state = state; item.message = message;
            if (state === 'saved') item.progress = 100;
            if (item.statusElement) item.statusElement.textContent = message;
            updateProgress();
        }

        function setLocked(value) {
            locked = value;
            d.batchRunning = value;
            for (const field of form.elements) field.disabled = value;
            input.disabled = value;
            stop.hidden = !value;
            stop.disabled = false;
            renderTags();
            renderItems();
        }

        function addFiles(files) {
            if (locked || !d.alive) return;
            const rejected = [];
            for (const file of files) {
                if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || !file.size || file.size > 32 * 1024 * 1024) { rejected.push(file.name + ': ' + (!file.size ? 'arquivo vazio' : file.size > 32 * 1024 * 1024 ? 'excede 32 MB' : 'formato não reconhecido (' + (file.type || 'sem MIME') + ')')); continue; }
                if (items.some(i => i.file.name === file.name && i.file.size === file.size && i.file.lastModified === file.lastModified)) continue;
                items.push({file, title: (file.name.replace(/\.[^.]+$/, '').trim() || 'Ilustração').slice(0, 180), url: URL.createObjectURL(file), state: 'pending', message: 'Aguardando envio.', progress: 0});
            }
            feedback.textContent = rejected.join(' · ');
            renderItems();
        }
        drop.onclick = () => input.click();
        input.onchange = () => { addFiles(input.files); input.value = ''; };
        d.el.addEventListener('dragover', e => { e.preventDefault(); if (!locked) drop.classList.add('is-dragging'); });
        d.el.addEventListener('dragleave', e => { if (!d.el.contains(e.relatedTarget)) drop.classList.remove('is-dragging'); });
        d.el.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('is-dragging'); if (drop.contains(e.target)) addFiles(e.dataTransfer?.files || []); });
        form.elements.gallery.onchange = renderItems;
        form.elements.status.onchange = renderItems;
        renderTags();
        stop.onclick = () => {
            stopped = true;
            stop.disabled = true;
            feedback.textContent =
                'O lote será interrompido após o envio atual.';
        };
        d.dispose = () => {
            stopped = true;
            items.forEach(item => URL.revokeObjectURL(item.url));
        };
        form.onsubmit = async (e) => {
            e.preventDefault();
            if (locked || !valid() || busy)
                return;
            if (tagInput.value.trim()) commitTag();
            const fields = Object.fromEntries(new FormData(form));
            const common = {
                gallery: fields.gallery,
                description: '',
                tags: [...tags],
                date: localDate,
                status: fields.status,
                favorite: false,
                notes: '' 
            };
            if (common.tags.length > 30) {
                feedback.textContent =
                    'Utilize no máximo 30 tags.';
                return;
            }
            stopped = false;
            started = true;
            setLocked(true);
            try {
                for (const item of items) {
                    if (stopped || !valid() || !d.alive)
                        break;
                    if (item.state !== 'pending')
                        continue;
                    try {
                        setItem(item, 'processing', 'Validando imagem…');
                        await validateFile(item.file);
                        const blob = fields.mode === 'optimized'
                            ? await resizeImage(item.file, 2560)
                            : item.file;
                        if (stopped ||
                            !valid() ||
                            !d.alive) {
                            setItem(item, 'pending', 'Envio pendente.');
                            break;
                        }
                        setItem(item, 'uploading', 'Enviando ao Google Drive…');
                        const saved = await source.add(blob, {
                            ...common,
                            title: item.title
                        }, progress => {
                            item.progress = Math.round(progress * 100);
                            setItem(item, 'uploading', 'Enviando… ' +
                                Math.round(progress * 100) +
                                '%');
                        });
                        if (valid()) { batchLastTags = [...common.tags]; lastTags = batchLastTags; }
                        setItem(item, 'saved', 'Original salvo. Preparando miniatura…');
                        if (!valid())
                            break;
                        try {
                            const thumb = await prepareThumbnail(source, saved, blob);
                            await persistRemoteThumbnail(source, saved, thumb);
                            setItem(item, 'saved', 'Importação concluída.');
                        }
                        catch {
                            setItem(item, 'saved', 'Original salvo. Miniatura pendente.');
                        }
                    }
                    catch (err) {
                        const uncertain = item.state === 'uploading';
                        setItem(item, uncertain
                            ? 'verify'
                            : 'failed', uncertain
                            ? 'Confira o Drive antes de reenviar. ' +
                                explain(err)
                            : 'Validação ou preparação: ' + explain(err));
                    }
                }
            }
            finally {
                if (d.alive && valid()) {
                    setLocked(false);
                    // Permitir outro lote sem reenviar itens já concluídos.
                    input.disabled = false;
                    drop.querySelector('strong').textContent = 'Adicionar mais imagens';
                    const saved = items.filter(item => item.state === 'saved').length;
                    const remaining = items.filter(item => item.state === 'pending').length;
                    const failed = items.filter(item => item.state === 'failed').length;
                    const verify = items.filter(item => item.state === 'verify').length;
                    feedback.textContent =
                        saved + ' obra(s) salva(s). ' +
                            remaining + ' pendente(s). ' +
                            failed + ' falha(s). ' +
                            verify + ' envio(s) a conferir no Drive.';
                    if (remaining) submit.textContent = 'Continuar ' + remaining + ' envio(s) pendente(s)';
                    if (valid()) {
                        while (busy && valid())
                            await new Promise(resolve => setTimeout(resolve, 60));
                        if (valid() && !d.alive)
                            await refresh();
                    }
                }
                else if (valid()) {
                    while (busy && valid())
                        await new Promise(resolve => setTimeout(resolve, 60));
                    if (valid())
                        await refresh();
                }
            }
        };
        d.el.addEventListener('close', () => {
            if (!locked && valid() && items.some(item => item.state === 'saved' || item.state === 'verify')) {
                void refresh();
            }
        }, { once: true });
        renderItems();
    }

    async function viewWork(w) {
        const source = collection;
        const owner = source.api.signal;
        const d = dialog(w.name, `<img class="drive-large" alt="${esc(w.name)}" hidden><p>${esc(w.info.description)}</p><button type="button" class="btn" data-retry hidden>Tentar novamente</button>`, true);
        const feedback = d.el.querySelector('[data-feedback]');
        const img = d.el.querySelector('img');
        const retry = d.el.querySelector('[data-retry]');
        let url = '', full = false, failed = false, loading = false;
        const valid = () => d.alive && !owner.aborted && collection === source;
        d.dispose = () => { img.removeAttribute('src'); if (url)
            URL.revokeObjectURL(url); url = ''; };
        async function display(blob, original) {
            if (!valid() || (!original && full))
                return;
            const next = URL.createObjectURL(blob);
            try {
                const decoded = new Image();
                decoded.src = next;
                await decoded.decode();
                if (!valid() || (!original && full))
                    return;
                const previous = url;
                url = next;
                img.src = next;
                img.hidden = false;
                if (original)
                    full = true;
                if (previous)
                    URL.revokeObjectURL(previous);
            }
            finally {
                if (url !== next)
                    URL.revokeObjectURL(next);
            }
        }
        async function original() {
            if (!valid() || loading || full)
                return;
            loading = true;
            failed = false;
            retry.hidden = true;
            feedback.textContent = 'Carregando original em alta resolução…';
            try {
                await display(await loadOriginal(source, w), true);
                if (valid())
                    feedback.textContent = '';
            }
            catch (err) {
                failed = true;
                if (valid()) {
                    feedback.textContent = explain(err);
                    retry.hidden = false;
                }
            }
            finally {
                loading = false;
            }
        }
        retry.onclick = () => void original();
        // A prévia não deve atrasar nem substituir um original já exibido.
        void (async () => {
            try {
                const thumb = await prepareThumbnail(source, w);
                await display(thumb, false);
                if (valid() && !full && !failed)
                    feedback.textContent = 'Prévia · carregando original em alta resolução…';
                if (valid())
                    void persistRemoteThumbnail(source, w, thumb);
            }
            catch { /* O original continua sendo carregado. */ }
        })();
        await original();
    }

    root.onclick = async (e) => {
        if (e.target.closest('dialog'))
            return;
        const b = e.target.closest('[data-action]');
        if (!b)
            return;
        try {
            const a = b.dataset.action;
            // Conectar ao Google Drive.
            if (a === 'connect')
                return await connect();
            // Desconectar a conta atual.
            if (a === 'disconnect')
                return session.clear('Conta desconectada.', true);
            // Trocar de conta Google.
            if (a === 'switch') {
                const id = configuredId();
                if (!identityReady) {
                    showStatus('Carregando a autorização do Google…');
                    await prepareGIS();
                    if (alive)
                        showStatus(identityReady
                            ? 'Google pronto. Toque novamente em Trocar de conta.'
                            : loadError, !identityReady);
                    return;
                }
                return session.authorize(id, undefined, 'select_account');
            }
            // Verifica se a sessão permanece conectada.
            if (!session.connected) {
                session.clear('Reconecte ao Google Drive.');
                return;
            }
            // Atualização manual do acervo.
            if (a === 'refresh')
                return await refresh();
            // Permite navegar mesmo durante a sincronização.
            if (a === 'back' || a === 'open-gallery') {
                galleryId = a === 'back'
                    ? ''
                    : b.dataset.id;
                search = '';
                status = '';
                favorites = false;
                paint();
                return;
            }
            // Bloqueia operações que dependem
            // de informações atualizadas do Drive.
            if (!collection || busy) {
                showStatus('Aguarde a sincronização do acervo.');
                return;
            }
            // Criar ou editar galeria.
            if (a === 'new-gallery' || a === 'edit-gallery')
                return galleryForm(a === 'edit-gallery'
                    ? selected()
                    : null);
            // Adicionar nova ilustração.
            if (a === 'upload')
                return workForm(null);
            if (a === 'batch-upload')
                return batchForm();
            // Localizar a obra selecionada.
            const w = data.works.find(x => x.id === b.dataset.id);
            if (!w)
                return;
            // Editar informações da obra.
            if (a === 'edit-work')
                workForm(w);
            // Abrir a ilustração ampliada.
            if (a === 'view')
                await viewWork(w);
        }
        catch (err) {
            if (alive)
                showStatus(explain(err), true);
        }
    };

    root.oninput = e => {
        if (e.target.closest('dialog'))
            return;
        if (e.target.id === 'drive-search')
            search = e.target.value;
        else if (e.target.id === 'drive-filter')
            status = e.target.value;
        else if (e.target.id === 'drive-order')
            order = e.target.value;
        else if (e.target.id === 'drive-favs')
            favorites = e.target.checked;
        else
            return;
        paintWorks();
    };
    const resume = () => {
        if (document.hidden)
            return;
        if (!session.connected) {
            if (collection)
                session.clear('Reconecte ao Google Drive.');
            return;
        }
        if (!modal && Date.now() - synced > 15000)
            void refresh();
    };
    on(session, 'change', changed);
    on(window, 'focus', resume);
    on(document, 'visibilitychange', resume);
    on(window, 'online', () => { void prepareGIS(); resume(); });
    on(window, 'offline', () => showStatus('Sem internet. A sessão válida será preservada.', true));
    changed();
    void prepareGIS();
    return () => { alive = false; clear(); subscriptions.abort(); root.onclick = null; root.oninput = null; };
}
