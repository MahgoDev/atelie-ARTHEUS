import { openPalettes } from '../palettes.js';
import { esc, copy } from '../ui.js';
import { element, validateBoard, assetIds, ordered, dimensions, color, presets, categories, limits, duplicateBoard, reorder } from './model.js';
import { History } from './history.js';
import { Autosave } from './autosave.js';
import { zoomAt, worldPoint, localPoint, contains, containImage, align, fitComposition, toDocument } from './geometry.js';
import { ImagePool, optimize, sample, dominantColors } from './images.js';
import { renderBoard, fonts } from './render.js';
import { exportImage, downloadBlob } from './export.js';
import { createBackup } from './backup.js';
import { acervoSource } from './integration.js';
import { interactions } from './interactions.js';
const button = (action, label, title = '') => `<button type="button" class="btn" data-mb="${action}" ${title ? `title="${esc(title)}"` : ''}>${label}</button>`;
const option = (v, selected, label = v) => `<option value="${esc(v)}" ${v === selected ? 'selected' : ''}>${esc(label)}</option>`;
const numeric = (key, label, value, min, max, step = 1) => `<label>${label}<input name="${key}" type="number" value="${Math.round(value * 100) / 100}" min="${min}" max="${max}" step="${step}"></label>`;
export class Editor {
    constructor(root, board, store) {
        Object.assign(this, { root, board, store, selected: new Set(), view: { x: 0, y: 0, zoom: 1 }, alive: true, busy: false });
        this.history = new History(board); this.pool = new ImagePool(store); this.abort = new AbortController();
        this.autosave = new Autosave(store, board, (message, error) => this.status(message, error), saved => {
            this.revision = saved.revision; this.board.revision = saved.revision; this.history.current.revision = saved.revision; clearTimeout(this.thumbTimer);
            this.thumbTimer = setTimeout(() => this.thumbnail(saved).catch(() => {}), 1100);
        });
        this.revision = board.revision;
    }
    status(message, error = false) { if (!this.alive) return; const el = this.root.querySelector('[data-save]'); if (el) { el.textContent = message; el.classList.toggle('error', error); } }
    async safe(action) { try { return await action(); } catch (e) { this.status(e.message || 'Não foi possível concluir a operação.', true); } }
    mount() {
        this.root.classList.add('mb-editor');
        this.root.innerHTML = `<header class="mb-heading"><a class="textlink" href="#/moodboards">← Biblioteca de moodboards</a><h1>${esc(this.board.title)}</h1><p data-save role="status">Salvo neste dispositivo</p></header>
        <div class="mb-toolbar" role="toolbar" aria-label="Ferramentas do moodboard">
        <label class="btn file-input">Adicionar imagens<input data-images type="file" accept="image/png,image/jpeg,image/webp" multiple></label>
        ${button('title', 'Título')}${button('text', 'Texto')}${button('note', 'Nota')}${button('color', 'Cor')}${button('palette', 'Paleta')}${button('library-palette', 'Minhas paletas')}${button('paste-image', 'Colar imagem')}${button('shape', 'Forma')}
        ${button('undo', 'Desfazer')}${button('redo', 'Refazer')}${button('fit', 'Ajustar à tela')}${button('minus', '−', 'Diminuir zoom')}${button('plus', '+', 'Ampliar zoom')}<output data-zoom></output>
        <label class="mb-toggle"><input data-pan type="checkbox">Mover mesa</label><label class="mb-toggle"><input data-multi type="checkbox">Seleção múltipla</label>
        ${acervoSource() ? button('acervo', 'Importar do acervo') : ''}${button('export', 'Exportar imagem')}${button('backup', 'Backup editável')}${button('save', 'Salvar agora')}
        </div>
        <div class="mb-workspace"><div class="mb-stage"><canvas tabindex="0" aria-label="Mesa do moodboard. Selecione elementos por toque ou pela lista de camadas; use os ajustes para definir posição e tamanho."></canvas><div class="mb-direct-toolbar" data-direct hidden></div></div>
        <aside class="mb-inspector"><details data-selection><summary>Propriedades avançadas</summary><div data-inspector></div></details><details><summary>Composição e referências</summary><form data-board></form></details><details open><summary>Camadas</summary><div data-layers></div></details></aside></div>
        <p class="hint">Arraste para mover. As alças do elemento selecionado ajustam tamanho e rotação. Dois dedos ampliam e deslocam a mesa; no trackpad, use Ctrl + rolagem para ampliar. Fora da mesa, a página rola normalmente.</p>
        <dialog class="mb-export" aria-label="Exportar moodboard"></dialog>`;
        this.canvas = this.root.querySelector('canvas'); this.back = document.createElement('canvas'); this.stage = this.root.querySelector('.mb-stage');
        const signal = this.abort.signal;
        this.root.addEventListener('click', e => { const b = e.target.closest('[data-mb]'); if (b) this.safe(() => this.action(b.dataset.mb)); }, { signal });
        this.canvas.addEventListener('dblclick', e => { if(this.pan || this.eyedropper || this.busy) return; const r=this.canvas.getBoundingClientRect(); this.editTextAt({x:e.clientX-r.left,y:e.clientY-r.top}); }, {signal});
        this.root.querySelector('[data-images]').onchange = e => { const files = [...e.target.files]; e.target.value = ''; this.safe(() => this.importImages(files)); };
        this.root.querySelector('[data-pan]').onchange = e => this.pan = e.target.checked;
        this.root.querySelector('[data-multi]').onchange = e => this.multi = e.target.checked;
        this.stage.addEventListener('dragover', e => { e.preventDefault(); }, { signal });
        this.stage.addEventListener('drop', e => { e.preventDefault(); this.safe(() => this.importImages([...e.dataTransfer.files])); }, { signal });
        document.addEventListener('paste', e => {
            if (!this.alive || e.target.closest('input,textarea,select,[contenteditable],dialog')) return;
            const files = [...(e.clipboardData?.items || [])].filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
            if (files.length) { e.preventDefault(); this.safe(() => this.importImages(files)); }
        }, { signal });
        this.root.addEventListener('keydown', e => {
            if (e.target.closest('input,textarea,select,[contenteditable]')) return;
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); this.action(e.shiftKey ? 'redo' : 'undo'); }
            if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.action('delete'); }
            if (e.key.startsWith('Arrow')) { e.preventDefault(); const d = e.shiftKey ? 10 : 1; this.editSelected(item => { if (item.locked) return; if (e.key === 'ArrowLeft') item.x -= d; if (e.key === 'ArrowRight') item.x += d; if (e.key === 'ArrowUp') item.y -= d; if (e.key === 'ArrowDown') item.y += d; }, 'keyboard'); }
        }, { signal });
        window.addEventListener('beforeunload', e => { if (this.autosave.latest || this.busy) { e.preventDefault(); e.returnValue = ''; } }, { signal });
        document.addEventListener('visibilitychange', () => { if (document.hidden) this.autosave.flush().catch(() => {}); }, { signal });
        this.resize = new ResizeObserver(() => this.draw()); this.resize.observe(this.stage);
        interactions(this.canvas, this, signal); this.view = fitComposition(this.board, this.stage.clientWidth, this.stage.clientHeight);
        this.inspector(); this.boardForm(); this.layers(); this.draw();
        return () => this.dispose();
    }
    commit(next, group = null, refresh = true) {
        try {
            next.updatedAt = new Date().toISOString(); validateBoard(next);
            if (!this.history.commit(next, group)) return;
            this.board = structuredClone(next); this.autosave.change(this.board);
            this.selected = new Set([...this.selected].filter(id => this.board.elements.some(e => e.id === id)));
            this.root.querySelector('h1').textContent = this.board.title;
            if (refresh) { this.inspector(); this.layers(); }
            this.draw();
        } catch (e) { this.status(e.message, true); }
    }
    select(ids) { this.selected = new Set(ids); this.inspector(); this.layers(); this.draw(); }
    editSelected(fn, group = null, refresh = true) { const next = structuredClone(this.board); next.elements.filter(e => this.selected.has(e.id)).forEach(fn); this.commit(next, group, refresh); }
    draw() {
        if (!this.alive) return; this.dirty = true;
        if (this.drawing) return;
        this.drawing = true;
        requestAnimationFrame(async () => {
            try {
                while (this.dirty && this.alive) {
                    this.dirty = false;
                    const width = this.stage.clientWidth, height = this.stage.clientHeight, ratio = Math.min(devicePixelRatio || 1, 2), view = { ...this.view }, board = structuredClone(this.preview || this.board);
                    if (!width || !height) break;
                    this.back.width = Math.round(width * ratio); this.back.height = Math.round(height * ratio);
                    const ctx = this.back.getContext('2d'); ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.translate(view.x, view.y); ctx.scale(view.zoom, view.zoom);
                    await renderBoard(ctx, board, { getImage: id => this.pool.get(id), clip: false });
                    ctx.strokeStyle = '#796184'; ctx.lineWidth = 1 / view.zoom; ctx.strokeRect(0, 0, board.width, board.height);
                    for (const e of board.elements.filter(e => this.selected.has(e.id))) this.outline(ctx, e, view.zoom);
                    if (!this.alive || this.dirty) continue;
                    this.canvas.width = this.back.width; this.canvas.height = this.back.height; this.canvas.getContext('2d').drawImage(this.back, 0, 0);
                    this.root.querySelector('[data-zoom]').textContent = Math.round(view.zoom * 100) + '%';
                }
            } catch (e) { if (this.alive) this.status(e.message, true); }
            finally { this.drawing = false; }
        });
    }
    outline(ctx, e, zoom) {
        ctx.save(); ctx.translate(e.x + e.width / 2, e.y + e.height / 2); ctx.rotate(e.rotation * Math.PI / 180); ctx.translate(-e.width / 2, -e.height / 2);
        ctx.strokeStyle = e.locked ? '#D4B787' : '#D7B8E5'; ctx.lineWidth = 2 / zoom; ctx.strokeRect(0, 0, e.width, e.height);
        if (!e.locked && this.selected.size === 1) {
            ctx.beginPath(); ctx.moveTo(e.width / 2, 0); ctx.lineTo(e.width / 2, -38 / zoom); ctx.stroke();
            for (const p of [{ x: e.width, y: e.height }, { x: e.width / 2, y: -38 / zoom }]) {
                ctx.beginPath(); ctx.fillStyle = '#D7B8E5'; ctx.arc(p.x, p.y, 9 / zoom, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#201B28'; ctx.stroke();
            }
        }
        ctx.restore();
    }
    editTextAt(point) {
        const doc=toDocument(point,this.view), item=ordered(this.board).reverse().find(e=>e.visible && contains(doc,e));
        if(item && ['text','title','note'].includes(item.type) && !item.locked) { this.select([item.id]); this.editText(item); }
    }
    editText(item = this.board.elements.find(e=>this.selected.has(e.id))) {
        if(!item || item.locked || !['text','title','note'].includes(item.type) || this.busy || !this.alive) return;
        this.textEditor?.blur();
        const input=document.createElement('textarea'), zoom=this.view.zoom;
        input.className='mb-inline-text'; input.value=item.text; input.maxLength=12000; input.setAttribute('aria-label','Editar texto no moodboard');
        const center={x:this.view.x+(item.x+item.width/2)*zoom,y:this.view.y+(item.y+item.height/2)*zoom};
        const w=Math.max(100,item.width*zoom), h=Math.max(64,item.height*zoom);
        Object.assign(input.style,{left:`${center.x}px`,top:`${center.y}px`,width:`${w}px`,height:`${h}px`,transform:`translate(-50%,-50%) rotate(${item.rotation}deg)`,fontFamily:fonts[item.font],fontSize:`${Math.max(14,item.fontSize*zoom)}px`,fontWeight:item.style==='bold'?'bold':'normal',fontStyle:item.style==='italic'?'italic':'normal',textAlign:item.align,color:item.color,background:item.background==='transparent'?'#201b28':item.background});
        let cancelled=false, finished=false;
        const finish=()=>{ if(finished)return; finished=true; const value=input.value; input.remove(); if(this.textEditor===input)this.textEditor=null; if(!cancelled && this.alive && value!==item.text){const next=structuredClone(this.board), current=next.elements.find(e=>e.id===item.id); if(current && !current.locked){current.text=value; this.commit(next,null,false); this.layers();}} };
        input.addEventListener('blur',finish,{once:true});
        input.addEventListener('keydown',e=>{if(e.key==='Escape'){cancelled=true; e.preventDefault(); input.blur();} else if(e.key==='Enter' && (e.ctrlKey||e.metaKey)){e.preventDefault();input.blur();}});
        this.stage.append(input); this.textEditor=input; input.focus(); input.select();
    }
    directTools(items) {
        const host=this.root.querySelector('[data-direct]'); host.hidden=!items.length;
        if(!items.length){host.replaceChildren();return;}
        const item=items.length===1?items[0]:null, isText=item&&['text','title','note'].includes(item.type);
        host.innerHTML = `${button('properties','Propriedades')} ${button('duplicate','Duplicar')} ${button('delete','Excluir')} ${button('front','À frente')} ${button('back','Ao fundo')}` + (item?`<label>Opacidade<input data-direct-field="opacity" type="range" min="0" max="1" step="0.05" value="${item.opacity}"></label>${item.type!=='image'?`<label>Cor<input data-direct-field="color" type="color" value="${esc(item.color)}"></label>`:''}${item.type==='shape'?`<label>Forma<select data-direct-field="shape">${['rect','ellipse','line'].map((v,i)=>option(v,item.shape,['Retângulo','Elipse','Linha'][i])).join('')}</select></label>`:''}${isText?`${button('edit-text','Editar texto')}<label>Tamanho<input data-direct-field="fontSize" type="number" min="8" max="512" value="${Math.round(item.fontSize)}"></label><label>Fonte<select data-direct-field="font">${option('body',item.font,'Texto')}${option('display',item.font,'Grimório')}</select></label><label>Estilo<select data-direct-field="style">${option('normal',item.style,'Normal')}${option('bold',item.style,'Negrito')}${option('italic',item.style,'Itálico')}</select></label><label>Alinhamento<select data-direct-field="align">${option('left',item.align,'Esquerda')}${option('center',item.align,'Centro')}${option('right',item.align,'Direita')}</select></label>`:''}${item.type==='palette'?`<div class="mb-direct-colors">${item.colors.map((c,i)=>`<input type="color" data-direct-swatch="${i}" aria-label="Cor ${i+1} da paleta" value="${esc(c)}">`).join('')}</div>`:''}`:'');
        if(item?.locked) for(const field of host.querySelectorAll('input,select,[data-mb="edit-text"]'))field.disabled=true;
        host.onchange=e=>{ const t=e.target;if(!item || item.locked || !t.checkValidity())return; const k=t.dataset.directField; if(k){const value=['opacity','fontSize'].includes(k)?Number(t.value):t.value;this.editSelected(row=>{if(!row.locked && row.id===item.id)row[k]=value;});} else if(t.hasAttribute('data-direct-swatch'))this.editSelected(row=>{if(!row.locked && row.id===item.id)row.colors[Number(t.dataset.directSwatch)]=t.value.toUpperCase();}); };
    }
    inspector() {
        const container = this.root.querySelector('[data-inspector]'), items = this.board.elements.filter(e => this.selected.has(e.id));
        this.root.querySelector('[data-selection]').hidden = !items.length;
        if(!items.length)this.root.querySelector('[data-selection]').open=false;
        this.directTools(items);
        container.innerHTML = `<p>${items.length ? items.length + ' elemento(s) selecionado(s)' : 'Toque em uma referência ou escolha uma camada.'}</p>`;
        if (!items.length) return;
        container.innerHTML += `<div class="actions">${button('duplicate', 'Duplicar')}${button('delete', 'Excluir')}${button('lock', items.every(e => e.locked) ? 'Desbloquear' : 'Bloquear')}${button('visibility', 'Mostrar/ocultar')}${button('front', 'Trazer à frente')}${button('back', 'Enviar ao fundo')}${button('up', 'Subir camada')}${button('down', 'Descer camada')}</div><label>Alinhar<select data-align><option value="">Escolher…</option>${[['left', 'Esquerda'], ['center', 'Centro horizontal'], ['right', 'Direita'], ['top', 'Topo'], ['middle', 'Centro vertical'], ['bottom', 'Base']].map(([v, label]) => option(v, '', label)).join('')}</select></label>`;
        container.querySelector('[data-align]').onchange = e => { const next = structuredClone(this.board); align(next.elements.filter(x => this.selected.has(x.id)), e.target.value, next); this.commit(next); };
        if (items.length !== 1) return;
        const item = items[0];
        container.innerHTML += `<form data-element><fieldset ${item.locked ? 'disabled' : ''}><legend>Posição e tamanho</legend><div class="mb-fields">${numeric('x', 'X', item.x, -32768, 32768)}${numeric('y', 'Y', item.y, -32768, 32768)}${numeric('width', 'Largura', item.width, 8, 16384)}${numeric('height', 'Altura', item.height, 8, 16384)}${numeric('rotation', 'Rotação °', item.rotation, -36000, 36000)}</div></fieldset>${numeric('opacity', 'Opacidade (0–1)', item.opacity, 0, 1, .05)}
        ${['text', 'title', 'note'].includes(item.type) ? `<label>Conteúdo<textarea name="text" rows="5" maxlength="12000">${esc(item.text)}</textarea></label>${numeric('fontSize', 'Tamanho do texto', item.fontSize, 8, 512)}<label>Fonte<select name="font">${option('body', item.font, 'Texto do Ateliê')}${option('display', item.font, 'Títulos do grimório')}</select></label><label>Estilo<select name="style">${option('normal', item.style, 'Normal')}${option('bold', item.style, 'Negrito')}${option('italic', item.style, 'Itálico')}</select></label><label>Alinhamento<select name="align">${option('left', item.align, 'Esquerda')}${option('center', item.align, 'Centro')}${option('right', item.align, 'Direita')}</select></label>` : ''}
        ${item.type !== 'image' ? `<label>Cor HEX<input name="color" value="${esc(item.color)}" pattern="#[0-9a-fA-F]{6}"></label><label>Fundo HEX ou transparent<input name="background" value="${esc(item.background)}" pattern="(#[0-9a-fA-F]{6}|transparent)"></label>` : ''}
        ${item.type === 'shape' ? `<label>Forma<select name="shape">${['rect', 'ellipse', 'line'].map((v, i) => option(v, item.shape, ['Retângulo', 'Elipse', 'Linha'][i])).join('')}</select></label>` : ''}
        ${item.type === 'palette' ? `<label>Nome da paleta<input name="name" maxlength="180" value="${esc(item.name)}"></label>` : ''}</form>
        ${item.type === 'image' ? `<div class="actions">${button('eyedropper', this.eyedropper ? 'Cancelar conta-gotas' : 'Conta-gotas na imagem')}${button('extract', 'Extrair paleta')}</div>` : ''}
        ${item.type === 'color' ? button('copy-color', 'Copiar HEX') : ''}
        ${item.type === 'palette' ? `<div data-palette>${item.colors.map((c, i) => `<div class="mb-swatch"><input type="color" aria-label="Cor ${i + 1}" value="${esc(c)}" data-color="${i}"><input aria-label="HEX ${i + 1}" value="${esc(c)}" data-hex="${i}" pattern="#[0-9a-fA-F]{6}"><button type="button" data-swatch="copy" data-index="${i}" aria-label="Copiar cor ${i + 1}">HEX</button><button type="button" data-swatch="up" data-index="${i}" aria-label="Mover cor ${i + 1} para a esquerda">←</button><button type="button" data-swatch="down" data-index="${i}" aria-label="Mover cor ${i + 1} para a direita">→</button><button type="button" data-swatch="delete" data-index="${i}" aria-label="Excluir cor ${i + 1}">×</button></div>`).join('')}${button('add-color', 'Adicionar cor à paleta')}${button('library-palette', 'Salvar / carregar paleta')}</div>` : ''}`;
        // innerHTML above replaced the alignment select, so attach its listener after all markup.
        container.querySelector('[data-align]').onchange = e => { const next = structuredClone(this.board); align(next.elements.filter(x => this.selected.has(x.id)), e.target.value, next); this.commit(next); };
        const form = container.querySelector('form'); form.onsubmit = e => e.preventDefault();
        const change = e => {
            const field = e.target; if (!field.name || !field.checkValidity()) return;
            const value = field.type === 'number' ? Number(field.value) : field.value;
            this.editSelected(row => { row[field.name] = value; }, 'field-' + field.name, false);
        };
        form.oninput = e => { if (e.target.name === 'text' || e.target.name === 'name') change(e); };
        form.onchange = change;
        container.querySelector('[data-palette]')?.addEventListener('change', e => this.safe(() => {
            const index = Number(e.target.dataset.color ?? e.target.dataset.hex), value = color(e.target.value);
            this.editSelected(row => row.colors[index] = value);
        }));
        container.querySelector('[data-palette]')?.addEventListener('click', e => this.safe(async () => {
            const target = e.target.closest('[data-swatch]'); if (!target) return; const index = Number(target.dataset.index), action = target.dataset.swatch;
            if (action === 'copy') return copy(item.colors[index]);
            this.editSelected(row => {
                if (action === 'delete' && row.colors.length > 1) row.colors.splice(index, 1);
                const next = index + (action === 'up' ? -1 : 1);
                if (action !== 'delete' && next >= 0 && next < row.colors.length) [row.colors[index], row.colors[next]] = [row.colors[next], row.colors[index]];
            });
        }));
    }
    boardForm() {
        const form = this.root.querySelector('[data-board]'), b = this.board;
        form.innerHTML = `<label>Título<input name="title" required maxlength="180" value="${esc(b.title)}"></label><label>Descrição<textarea name="description" maxlength="6000">${esc(b.description)}</textarea></label><label>Categoria<input name="category" list="mb-categories" maxlength="100" value="${esc(b.category)}"></label><datalist id="mb-categories">${categories.map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist><div class="mb-fields">${numeric('width', 'Largura da composição', b.width, 64, 8192)}${numeric('height', 'Altura da composição', b.height, 64, 8192)}</div><label>Fundo<select data-background>${option('#201B28', b.background, 'Escuro')}${option('#F4EEE8', b.background, 'Claro')}${option('transparent', b.background, 'Transparente')}${option('custom', !['#201B28', '#F4EEE8', 'transparent'].includes(b.background) ? 'custom' : '', 'Cor personalizada')}</select></label><label>Cor personalizada<input type="color" data-bg-color value="${b.background === 'transparent' ? '#201b28' : esc(b.background)}"></label><button class="btn" type="submit">Aplicar composição</button><hr><label>Resolução máxima das novas referências<select data-resolution>${[800, 1200, 1600, 2048, 4096].map(n => option(String(n), '1600', n + ' px')).join('')}</select></label><label>Limite local das imagens<select data-storage>${[64, 128, 256, 512].map(n => option(String(n), '256', n + ' MB')).join('')}</select></label><p class="hint">As imagens originais não são modificadas. Referências otimizadas permanecem neste navegador.</p>`;
        this.store.setting('maxSide', 1600).then(n => { if (this.alive) form.querySelector('[data-resolution]').value = n; });
        this.store.setting('storageMB', 256).then(n => { if (this.alive) form.querySelector('[data-storage]').value = n; });
        form.querySelector('[data-resolution]').onchange = e => this.safe(() => this.store.setSetting('maxSide', Number(e.target.value)));
        form.querySelector('[data-storage]').onchange = e => this.safe(() => this.store.setSetting('storageMB', Number(e.target.value)));
        form.onsubmit = e => {
            e.preventDefault(); this.safe(() => {
                const next = structuredClone(this.board), values = Object.fromEntries(new FormData(form));
                Object.assign(next, values, dimensions(Number(values.width), Number(values.height)));
                const bg = form.querySelector('[data-background]').value; next.background = bg === 'custom' ? form.querySelector('[data-bg-color]').value : bg;
                this.commit(next); this.draw();
            });
        };
    }
    layers() {
        const root = this.root.querySelector('[data-layers]');
        root.innerHTML = ordered(this.board).reverse().map(e => `<label class="mb-layer"><input type="checkbox" data-layer="${e.id}" ${this.selected.has(e.id) ? 'checked' : ''}><span>${esc(e.text?.slice(0, 42) || e.name || ({ image: 'Imagem', color: 'Amostra de cor', shape: 'Forma' })[e.type] || e.type)}${e.locked ? ' · bloqueado' : ''}${e.visible ? '' : ' · oculto'}</span></label>`).join('') || '<p>Nenhuma referência ainda.</p>';
        root.onchange = e => { const ids = new Set(this.selected), id = e.target.dataset.layer; if (!id) return; e.target.checked ? ids.add(id) : ids.delete(id); this.select([...ids]); };
    }
    async action(action) {
        if (this.busy && !['fit', 'minus', 'plus'].includes(action)) return;
        if(action==='properties'){ const details=this.root.querySelector('[data-selection]'); details.open=!details.open; if(details.open)details.scrollIntoView({block:'nearest'}); return; }
        if(action==='edit-text'){this.editText();return;}
        if (action === 'library-palette') {
            const selected = this.board.elements.find(e => this.selected.has(e.id) && e.type === 'palette');
            const dialog = openPalettes({ colors: selected?.colors || [], name: selected?.name || '', apply: (colors, name) => {
                if (!this.alive) throw Error('O editor foi fechado.');
                const next = structuredClone(this.board), item = selected && next.elements.find(e=>e.id===selected.id);
                if (item) { item.colors = colors; item.name = name || item.name; }
                else { const center = toDocument({x:this.stage.clientWidth/2,y:this.stage.clientHeight/2},this.view); const palette = element('palette',{colors,name:name||'Minha paleta',x:center.x-360,y:center.y-160,z:Math.max(-1,...next.elements.map(e=>e.z))+1}); next.elements.push(palette); this.selected=new Set([palette.id]); }
                validateBoard(next); this.commit(next);
            }}); this.paletteDialog = dialog; return;
        }
        if (action === 'paste-image') {
            if (!navigator.clipboard?.read) throw Error('Use Ctrl+V ou importe o arquivo de imagem.');
            const files = []; for (const item of await navigator.clipboard.read()) for (const mime of item.types.filter(t=>['image/png','image/jpeg','image/webp'].includes(t))) { const blob=await item.getType(mime); files.push(new File([blob],'Referência colada.'+mime.split('/')[1],{type:mime})); break; }
            if (!files.length) throw Error('Copie uma imagem, não apenas seu endereço.'); await this.importImages(files); return;
        }
        if (['text', 'title', 'note', 'color', 'palette', 'shape'].includes(action)) {
            const next = structuredClone(this.board), item = element(action, { z: next.elements.length ? Math.max(...next.elements.map(e => e.z)) + 1 : 0, x: toDocument({x:this.stage.clientWidth/2,y:this.stage.clientHeight/2},this.view).x-360, y: toDocument({x:this.stage.clientWidth/2,y:this.stage.clientHeight/2},this.view).y-160 });
            next.elements.push(item); this.selected = new Set([item.id]); this.commit(next); if(['text','title','note'].includes(action))this.editText(item); return;
        }
        if (action === 'fit') this.view = fitComposition(this.board, this.stage.clientWidth, this.stage.clientHeight);
        if (['plus', 'minus'].includes(action)) this.view = zoomAt(this.view, { x: this.stage.clientWidth / 2, y: this.stage.clientHeight / 2 }, this.view.zoom * (action === 'plus' ? 1.25 : .8));
        if (['undo', 'redo'].includes(action)) {
            const next = this.history[action](); this.board = structuredClone(next); this.autosave.change(this.board); this.inspector(); this.layers(); this.boardForm(); this.root.querySelector('h1').textContent = this.board.title;
        }
        if (action === 'save') await this.autosave.flush();
        if (action === 'delete') { const next = structuredClone(this.board); next.elements = next.elements.filter(e => !this.selected.has(e.id) || e.locked); this.commit(next); }
        if (action === 'duplicate') {
            const next = structuredClone(this.board), copies = next.elements.filter(e => this.selected.has(e.id)).map((e, i) => ({ ...structuredClone(e), id: crypto.randomUUID(), x: e.x + 40, y: e.y + 40, locked: false, z: Math.max(-1, ...next.elements.map(e => e.z)) + i + 1 }));
            next.elements.push(...copies); this.selected = new Set(copies.map(e => e.id)); this.commit(next);
        }
        if (action === 'lock') { const locked = !this.board.elements.filter(e => this.selected.has(e.id)).every(e => e.locked); this.editSelected(e => e.locked = locked); }
        if (action === 'visibility') this.editSelected(e => e.visible = !e.visible);
        if (['front', 'back', 'up', 'down'].includes(action)) { const next = structuredClone(this.board); reorder(next, [...this.selected], action); this.commit(next); }
        if (action === 'copy-color') await copy(this.board.elements.find(e => this.selected.has(e.id)).color);
        if (action === 'add-color') this.editSelected(e => { if (e.colors.length < 24) e.colors.push('#D7B8E5'); });
        if (action === 'eyedropper') { this.eyedropper = !this.eyedropper; this.status(this.eyedropper ? 'Toque em um pixel da imagem selecionada. A cor será inserida como amostra.' : 'Conta-gotas desativado.'); this.inspector(); }
        if (action === 'extract') {
            const item = this.board.elements.find(e => this.selected.has(e.id)), colors = await dominantColors(this.store, item.assetId);
            if (!colors.length) throw Error('A imagem não contém pixels opacos suficientes.');
            const next = structuredClone(this.board), palette = element('palette', { colors, name: 'Cores da referência', x: item.x + item.width + 30, y: item.y, z: Math.max(-1, ...next.elements.map(e => e.z)) + 1 }); next.elements.push(palette); this.selected = new Set([palette.id]); this.commit(next);
        }
        if (action === 'backup') { this.busy = true; try { this.status('Preparando backup editável…'); await this.autosave.flush(); downloadBlob(await createBackup(this.board, this.store), this.fileName('artheus-board')); this.status('Backup editável preparado. Guarde o arquivo em local privado.'); } finally { this.busy = false; } }
        if (action === 'export') this.exportDialog();
        if (action === 'acervo') { const references = await acervoSource().select(); await this.importImages(references.map(r => r.blob)); }
        this.draw();
    }
    async importImages(files) {
        if (this.busy || !files.length) return; if (this.board.elements.length + files.length > limits.elements) throw Error('A composição aceita até 250 elementos.');
        this.busy = true; const failures = [];
        try {
            const maxSide = await this.store.setting('maxSide', 1600), maxBytes = (await this.store.setting('storageMB', 256)) * 1024 ** 2;
            for (let i = 0; i < files.length; i++) {
                if (!this.alive) break;
                this.status(`Processando referência ${i + 1} de ${files.length}…`);
                try {
                    const asset = await optimize(files[i], maxSide); if (!this.alive) break;
                    await this.store.addAssets([asset], maxBytes);
                    const next = structuredClone(this.board), scale = Math.min(1, Math.min(900, next.width * .35) / asset.width, next.height * .45 / asset.height), width = Math.max(8, asset.width * scale), height = Math.max(8, asset.height * scale);
                    const item = element('image', { assetId: asset.id, width, height, x: toDocument({x:this.stage.clientWidth/2,y:this.stage.clientHeight/2},this.view).x-width/2+i%6*60, y: toDocument({x:this.stage.clientWidth/2,y:this.stage.clientHeight/2},this.view).y-height/2+i%6*60, z: Math.max(-1, ...next.elements.map(e => e.z)) + 1 });
                    next.elements.push(item); this.selected = new Set([item.id]); this.commit(next);
                } catch (e) { failures.push(`${files[i].name || 'Imagem ' + (i + 1)}: ${e.message}`); }
            }
            await this.autosave.flush(); this.status(failures.length ? failures.join(' · ') : 'Referências importadas e salvas.', !!failures.length);
        } finally { this.busy = false; }
    }
    async pick(point) {
        await this.safe(async () => {
            const image = this.board.elements.find(e => this.selected.has(e.id) && e.type === 'image');
            if (!image || !contains(point, image)) throw Error('Toque dentro da imagem selecionada.');
            const asset = await this.store.get('assets', image.assetId), box = containImage(asset.width, asset.height, image), p = localPoint(point, image);
            if (p.x < box.x || p.y < box.y || p.x > box.x + box.width || p.y > box.y + box.height) throw Error('Toque na imagem, fora das margens vazias.');
            const value = await sample(this.store, image.assetId, (p.x - box.x) / box.width, (p.y - box.y) / box.height), next = structuredClone(this.board);
            const swatch = element('color', { color: value, width: 300, height: 220, x: image.x + image.width + 30, y: image.y, z: Math.max(-1, ...next.elements.map(e => e.z)) + 1 });
            next.elements.push(swatch); this.eyedropper = false; this.selected = new Set([swatch.id]); this.commit(next); this.status('Cor extraída: ' + value);
        });
    }
    fileName(extension) { return (this.board.title.replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 80) || 'moodboard') + '.' + extension; }
    exportDialog() {
        const dialog = this.root.querySelector('dialog'); let exporting = false;
        dialog.innerHTML = `<h2>Levar ao Procreate</h2><p>Escolha exportar o quadro original ou incluir todos os elementos visíveis, mesmo fora dele. Proporções diferentes acrescentam margens. O zoom da mesa não interfere.</p><form><label>Área de exportação<select name="area"><option value="document">Quadro original</option><option value="all">Todos os elementos visíveis</option></select></label><label>Resolução<select data-preset><option value="document">Dimensões do quadro original</option>${Object.keys(presets).map(k => option(k, '', k + ' · ' + presets[k].join(' × '))).join('')}<option value="custom">Personalizada</option></select></label><div class="mb-fields">${numeric('width', 'Largura em pixels', this.board.width, 64, 8192)}${numeric('height', 'Altura em pixels', this.board.height, 64, 8192)}</div><label>Formato<select name="format"><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label><label>Fundo<select name="background"><option value="document">Da composição</option><option value="#201B28">Escuro</option><option value="#F4EEE8">Claro</option><option value="transparent">Transparente (PNG)</option><option value="custom">Cor personalizada</option></select></label><label>Cor personalizada<input type="color" name="customColor" value="#201b28"></label><p>JPEG usa fundo claro se transparência for escolhida. A3 pode exigir mais memória; se falhar, reduza a resolução.</p><div class="actions"><button class="btn primary" type="submit" data-download>Baixar imagem</button><button class="btn" type="button" data-close>Fechar</button></div><p data-result role="status"></p></form>`;
        const form = dialog.querySelector('form'), status = dialog.querySelector('[data-result]');
        dialog.querySelector('[data-close]').onclick = () => dialog.close();
        for(const name of ['width','height']) form.elements[name].oninput=()=>form.querySelector('[data-preset]').value='custom';
        form.querySelector('[data-preset]').onchange = e => { const dims = presets[e.target.value] || (e.target.value === 'document' ? [this.board.width, this.board.height] : null); if (dims) { form.elements.width.value = dims[0]; form.elements.height.value = dims[1]; } };
        form.onsubmit = async e => {
            e.preventDefault(); if (exporting) return; exporting = true;
            const submit = form.querySelector('[type=submit]'); submit.disabled = true; status.textContent = 'Renderizando imagem…';
            try {
                const data = Object.fromEntries(new FormData(form)), bg = data.background === 'document' ? this.board.background : data.background === 'custom' ? data.customColor : data.background;
                const blob = await exportImage(structuredClone(this.board), this.store, { width: Number(data.width), height: Number(data.height), format: data.format, background: bg, area: data.area, progress: n => status.textContent = `Renderizando referência ${n}…` });
                if(!this.alive || !dialog.open)return;
                downloadBlob(blob,this.fileName(data.format === 'jpeg' ? 'jpg' : 'png'));
                status.textContent = `Download solicitado: ${data.width} × ${data.height} pixels.`;
            } catch (error) { status.textContent = error.message; }
            finally { submit.disabled = false; exporting = false; }
        };
        dialog.onclose = null;
        dialog.showModal();
    }
    async thumbnail(board) {
        const blob = await exportImage(board, this.store, { width: 384, height: 288, area: 'all' }); await this.store.thumbnail(board.id, board.revision, blob);
    }
    dispose() {
        this.textEditor?.blur();
        this.alive = false; this.abort.abort(); this.resize.disconnect(); clearTimeout(this.thumbTimer);
        this.autosave.close().catch(() => {}); this.pool.close(); this.preview = null;
        this.root.querySelector('dialog')?.close(); this.paletteDialog?.close();
    }
}
