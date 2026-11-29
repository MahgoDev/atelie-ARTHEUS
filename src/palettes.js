import { dominantColors, optimize } from './moodboards/images.js';
import { esc, heading } from './ui.js';
import { validColor } from './moodboards/model.js';

const KEY = 'artheus-palette-library-v1';
const clean = colors => colors.filter(validColor).map(c => c.toUpperCase()).slice(0, 24);
export function readPalettes() {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    if (!Array.isArray(raw) || !raw.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Array.isArray(p.colors) && p.colors.length && p.colors.every(validColor))) throw Error('Biblioteca de paletas inválida. Preserve os dados antes de tentar recuperar.');
    return raw;
}
function writePalettes(rows) { localStorage.setItem(KEY, JSON.stringify(rows)); }
export function openPalettes({ colors = [], name = '', apply, host, onChange }) {
    const dialog = document.createElement(host ? 'section' : 'dialog');
    dialog.className = 'artheus-palettes';
    dialog.setAttribute('aria-label', 'Biblioteca de paletas');
    dialog.innerHTML = `<h2>Minhas paletas</h2><p>Paletas reutilizáveis neste navegador. Aplicar cria uma cópia independente.</p><label>Paletas salvas<select data-library></select></label><div class="actions"><button type="button" class="btn" data-delete>Excluir salva</button><button type="button" class="btn" data-new>Nova</button></div><label>Nome<input data-name maxlength="180" placeholder="Ex.: Bia — cores oficiais"></label><label class="btn file-input">Extrair cores de uma referência<input type="file" data-reference accept="image/png,image/jpeg,image/webp"></label><div data-colors class="palette-library-colors"></div><div class="actions"><button type="button" class="btn" data-add>Adicionar cor</button><button type="button" class="btn" data-save>Salvar nova paleta</button><button type="button" class="btn" data-update>Atualizar selecionada</button><button type="button" class="btn primary" data-apply>Aplicar à ferramenta</button><button type="button" class="btn" data-close>Fechar</button></div><p data-status role="status"></p>`;
    const q = s => dialog.querySelector(s);
    let draft = clean(colors), loadedId = null, busy = false;
    q('[data-name]').value = name;
    const status = message => q('[data-status]').textContent = message;
    function guarded(fn) { return async () => { if (busy) return; busy = true; try { await fn(); } catch (e) { status(e.message || 'Não foi possível concluir.'); } finally { busy = false; } }; }
    function library() {
        const select = q('[data-library]');
        select.replaceChildren(new Option('Escolha uma paleta…', ''), ...readPalettes().map(p => new Option(p.name, p.id)));
        select.value = loadedId || '';
        q('[data-update]').disabled = !loadedId;
    }
    function render() {
        const host = q('[data-colors]'); host.replaceChildren();
        draft.forEach((c, i) => {
            const row = document.createElement('div'); row.className = 'swatch palette-library-swatch';
            const picker = document.createElement('input'); picker.type = 'color'; picker.value = c; picker.setAttribute('aria-label', `Cor ${i+1}`);
            const hex = document.createElement('input'); hex.type = 'text'; hex.value = c; hex.maxLength = 7; hex.setAttribute('aria-label', `HEX ${i+1}`);
            const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remover cor ${i+1}`);
            picker.oninput = () => { draft[i] = picker.value.toUpperCase(); hex.value = draft[i]; };
            hex.oninput = () => { if (validColor(hex.value)) { draft[i] = hex.value.toUpperCase(); picker.value = draft[i]; hex.removeAttribute('aria-invalid'); } else hex.setAttribute('aria-invalid','true'); };
            hex.onblur = () => { hex.value = draft[i]; hex.removeAttribute('aria-invalid'); };
            remove.onclick = () => { draft.splice(i,1); render(); };
            row.append(picker, hex, remove); host.append(row);
        });
        q('[data-add]').disabled = draft.length >= 24;
    }
    q('[data-new]').onclick = () => { loadedId = null; draft = []; q('[data-name]').value = ''; library(); render(); };
    q('[data-library]').onchange = guarded(() => { const p = readPalettes().find(p => p.id === q('[data-library]').value); if (!p) { loadedId=null; draft=[]; q('[data-name]').value=''; library(); render(); return; } loadedId = p.id; draft = [...p.colors]; q('[data-name]').value = p.name; library(); render(); });
    q('[data-delete]').onclick = guarded(() => { const id = q('[data-library]').value; if (!id || !confirm('Excluir esta paleta da biblioteca? As cópias nas ferramentas permanecem.')) return; writePalettes(readPalettes().filter(p=>p.id!==id)); if (id===loadedId) loadedId=null; draft=[]; q('[data-name]').value=''; library(); render(); status('Paleta excluída.'); onChange?.(); });
    q('[data-add]').onclick = () => { if (draft.length < 24) { draft.push('#B49AD8'); render(); } };
    function save(update) { const title = q('[data-name]').value.trim(); if (!title || !draft.length) throw Error('Informe um nome e pelo menos uma cor.'); const rows = readPalettes(); const id = update ? loadedId : crypto.randomUUID(); if (update && !rows.some(p=>p.id===id)) throw Error('Carregue novamente a paleta.'); writePalettes([...rows.filter(p=>p.id!==id), {id,name:title,colors:[...draft]}]); loadedId=id; library(); status('Paleta salva neste navegador.'); onChange?.(); }
    q('[data-save]').onclick = guarded(() => save(false)); q('[data-update]').onclick = guarded(() => save(true));
    q('[data-reference]').onchange = guarded(async () => { const file = q('[data-reference]').files[0]; if (!file) return; status('Extraindo cores…'); const asset = await optimize(file, 800); const extracted = await dominantColors({get: async () => asset}, asset.id); if (!extracted.length) throw Error('Não foram encontradas cores opacas.'); if (!dialog.isConnected) return; draft=extracted; render(); status('Cores extraídas. Ajuste antes de salvar ou aplicar.'); });
    q('[data-apply]').onclick = guarded(async () => { if (!draft.length) throw Error('Adicione pelo menos uma cor.'); await apply([...draft], q('[data-name]').value.trim()); dialog.close(); });
    q('[data-close]').onclick = () => dialog.close();
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    library(); render(); if(host) { dialog.classList.add('panel','palette-page-editor'); q('[data-apply]').hidden=true; q('[data-close]').hidden=true; host.append(dialog); } else { document.body.append(dialog); dialog.showModal(); }
    return dialog;
}

export function mountPalettePage(root) {
    root.innerHTML = heading('Criação','Minhas paletas','Crie e guarde suas cores oficiais, independentemente de fichas e moodboards.') + '<div data-palette-page></div>';
    const host=root.querySelector('[data-palette-page]');
    openPalettes({host});
}
