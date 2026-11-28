import { esc, download } from '../ui.js';
import { sync } from './runtime.js';
import { categories, keyOf } from './records.js';
import { resolveConflict, preserveCopy, deletedVersions, restoreDeleted } from './conflicts.js';
import { putLocal } from './storage.js';
const button = (action, label, disabled = false) => `<button type="button" class="btn" data-sync="${action}" ${disabled ? 'disabled' : ''}>${label}</button>`;
const labels = { sheet: 'Fichas', review: 'Avaliações', idea: 'Ideias próprias', reflection: 'Filtro criativo', favorite: 'Favoritos' };

export function mountSync(root) {
    const section = document.createElement('section');
    section.className = 'panel sync-panel'; root.append(section);
    let alive = true, drawing = 0, busy = false, notice = '', plan = null, backups = [], inspected = null;
    const draw = async () => {
        const version = ++drawing, snapshot = await sync.snapshot();
        if (!alive || version !== drawing) return;
        const { state, account, pending, conflicts, status, enabled } = snapshot;
        const entries = Object.values(state.entries);
        const conflictRows = entries.filter(e => e.conflict);
        const deleted = entries.filter(e => e.record.deleted && !e.conflict);
        section.innerHTML = `<h2>Sincronização do Ateliê</h2><p role="status">${esc(status)} · ${pending} pendente(s) · ${conflicts} conflito(s)</p>
        <p>${account ? 'Conta: ' + esc(account.label) : 'Google ' + (snapshot.connected ? 'aguardando identificação online' : 'desconectado')} · <a href="#/acervo">Gerenciar conexão no Meu Acervo</a></p>
        ${snapshot.connected && !account ? button('connection', 'Verificar conexão Google', busy) : ''}
        <p>Última sincronização: ${state.lastSync ? esc(new Date(state.lastSync).toLocaleString('pt-BR')) : 'ainda não realizada'}</p>
        <p>Seus registros são salvos primeiro neste dispositivo. Após confirmar, o Drive guarda as revisões privadas e permite reuni-las nos outros aparelhos. Ao desconectar ou expirar a sessão, os dados da conta ficam ocultos até nova identificação online; a área local independente continua disponível.</p>
        <ul>${Object.keys(categories).map(k => `<li>${labels[k]}: ${entries.filter(e => e.record.kind === k && !e.record.deleted).length} registro(s), ${entries.filter(e => e.record.kind === k && e.pending).length} pendente(s), ${entries.filter(e => e.record.kind === k && e.conflict).length} conflito(s)</li>`).join('')}</ul>
        <div class="actions">${enabled ? button('now', 'Sincronizar agora', busy || snapshot.working) : button('preview', 'Preparar prévia da migração', busy || !account)}</div>
        ${enabled ? `<label class="check"><input data-sync="auto" type="checkbox" ${state.auto ? 'checked' : ''}> Sincronizar automaticamente</label>` : ''}
        ${plan ? `<div class="sync-preview"><p>Prévia: ${plan.local} registro(s) local(is), ${plan.remote} remoto(s), ${plan.divergent} divergência(s).</p><p>Será preservado um backup local antes de associar os registros à conta ${esc(account?.label)}. Versões divergentes serão apresentadas para escolha. Os registros migrados sairão da área local independente.</p>${button('confirm', 'Confirmar migração para esta conta', busy)}</div>` : ''}
        <div class="actions">${button('local-backup', 'Baixar backup anterior à migração', !state.migrationBackup)}${enabled ? button('backup', 'Criar backup no Drive', busy) + button('backups', 'Consultar backups do Drive', busy) : ''}</div>
        <p>O backup JSON tradicional continua em Configurações. Recuperar um backup do Drive reúne os registros sem apagar os atuais; diferenças geram conflitos. Revisões excluídas continuam no Drive. Backups e fila não incluem imagens, tokens ou caches.</p>
        ${backups.length ? `<label>Backup para recuperação<select data-backup>${backups.map(b => `<option value="${esc(b.id)}">${esc(b.name)} · ${esc(b.createdTime)}</option>`).join('')}</select></label>${button('recover', 'Recuperar registros deste backup', busy)}` : ''}
        ${conflictRows.length ? '<h3>Versões para escolher</h3>' + conflictRows.map((e, i) => `<article class="sync-conflict"><h4>${labels[e.record.kind]} · ${esc(e.record.content?.title || e.record.id)}</h4><p>As versões serão preservadas no histórico de recuperação. Confira o conteúdo antes de escolher.</p>${[e.record, ...e.conflict].filter((r, n, a) => a.findIndex(x => x.revision === r.revision) === n).map(r => `<div class="sync-version"><p>${r === e.record ? 'Neste dispositivo' : 'Outra versão'} · ${r.deleted ? 'Exclusão' : esc(r.updatedAt)}</p><button class="btn" data-inspect="${i}" data-revision="${esc(r.revision)}">Ler versão</button> <button class="btn" data-choose="${i}" data-revision="${esc(r.revision)}">Manter esta versão</button> ${!r.deleted && ['sheet', 'idea', 'review'].includes(r.kind) ? `<button class="btn" data-copy="${i}" data-revision="${esc(r.revision)}">Preservar como cópia</button>` : ''}</div>`).join('')}${button('export-conflict-' + i, 'Baixar todas as versões')}</article>`).join('') : ''}
        ${enabled && deleted.length ? '<details><summary>Recuperar registros excluídos</summary>' + deleted.map((e, i) => {
            const versions = deletedVersions(state, keyOf(e.record));
            return `<article><h4>${labels[e.record.kind]} · ${esc(e.record.id)}</h4><label>Revisão preservada<select data-deleted="${i}">${versions.map(r => `<option value="${esc(r.revision)}">${esc(r.content.title || r.id)} · ${esc(r.updatedAt)}</option>`).join('')}</select></label><button class="btn" data-restore="${i}" ${versions.length ? '' : 'disabled'}>Recuperar esta revisão</button></article>`;
        }).join('') + '</details>' : ''}
        ${inspected ? `<pre class="sync-content" tabindex="0">${esc(inspected)}</pre>` : ''}<p role="status">${esc(notice)}</p>`;
        section.onchange = async e => {
            if (e.target.dataset.sync === 'auto') await perform(async () => {
                await sync.store.update(account.id, s => { s.auto = e.target.checked; }); sync.changed();
            });
        };
        section.onclick = async e => {
            const target = e.target.closest('button'); if (!target || busy) return;
            const action = target.dataset.sync;
            if (target.dataset.restore !== undefined) {
                const i = Number(target.dataset.restore), key = keyOf(deleted[i].record);
                const revision = section.querySelector(`[data-deleted="${i}"]`).value;
                if (confirm('Recuperar esta revisão como uma nova alteração sincronizada?')) {
                    await perform(() => sync.store.update(account.id, s => restoreDeleted(s, key, revision, sync.device)));
                    sync.changed();
                }
                return;
            }
            const i = target.dataset.choose ?? target.dataset.copy ?? target.dataset.inspect;
            if (i !== undefined) {
                const entry = conflictRows[Number(i)], key = keyOf(entry.record), revision = target.dataset.revision;
                if (target.dataset.inspect !== undefined) {
                    inspected = JSON.stringify([entry.record, ...entry.conflict].find(r => r.revision === revision), null, 2); await draw(); return;
                }
                if (!confirm(target.dataset.copy !== undefined ? 'Preservar esta versão como novo registro?' : 'Manter esta versão? As alternativas continuarão no histórico de recuperação.')) return;
                await perform(() => sync.store.update(account.id, s => target.dataset.copy !== undefined ? preserveCopy(s, key, revision, sync.device, putLocal) : resolveConflict(s, key, revision, sync.device)));
                sync.changed(); return;
            }
            if (action?.startsWith('export-conflict-')) {
                download('conflito-artheus.json', JSON.stringify(conflictRows[Number(action.slice(16))], null, 2), 'application/json'); return;
            }
            await perform(async () => {
                if (action === 'connection') await sync.connection();
                if (action === 'preview') plan = await sync.prepare();
                if (action === 'confirm') { await sync.confirmMigration(); plan = null; }
                if (action === 'now') await sync.sync();
                if (action === 'backup') { await sync.makeBackup(); notice = 'Backup privado confirmado no Drive.'; }
                if (action === 'backups') { backups = await sync.drive.backups(); if (!backups.length) notice = 'Nenhum backup disponível.'; }
                if (action === 'recover' && confirm('Reunir estes registros com os atuais? Diferenças serão preservadas como conflitos.')) {
                    await sync.recoverBackup(section.querySelector('[data-backup]').value); notice = 'Registros recuperados. Confira os conflitos.';
                }
                if (action === 'local-backup') download('atelie-antes-da-migracao.json', JSON.stringify(state.migrationBackup, null, 2), 'application/json');
            });
        };
    };
    async function perform(fn) {
        busy = true; notice = '';
        try { await fn(); } catch (error) { notice = error instanceof TypeError ? 'Não foi possível alcançar o Drive. Confira a conexão.' : error.message || 'Não foi possível concluir a operação.'; }
        finally { busy = false; if (alive) await draw(); }
    }
    const update = () => { draw().catch(() => { if (alive) section.textContent = 'Não foi possível ler o estado da sincronização.'; }); };
    sync.addEventListener('change', update); update();
    return () => { alive = false; sync.removeEventListener('change', update); section.replaceChildren(); };
}
export function mountIndicator(root) {
    const a = document.createElement('a'); a.href = '#/config'; a.className = 'sync-indicator'; a.textContent = 'Sincronização'; root.append(a);
    let alive = true;
    const update = async () => {
        const s = await sync.snapshot();
        if (alive) { a.textContent = s.status; a.title = 'Sincronização do Ateliê · ' + s.pending + ' pendente(s)'; }
    };
    const listener = () => { update().catch(() => {}); };
    sync.addEventListener('change', listener); listener();
    return () => { alive = false; sync.removeEventListener('change', listener); };
}
