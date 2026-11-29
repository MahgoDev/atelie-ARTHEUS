import { kinds, keyOf, heads, sameContent, canonical, validateRecord } from './records.js';
import { dumpState, putLocal } from './storage.js';

export function preview(local, remote) {
    const result = { local: 0, remote: 0, divergent: 0, categories: {} };
    for (const kind of kinds) result.categories[kind] = { local: 0, remote: 0 };
    const groups = new Map();
    for (const r of remote) { validateRecord(r); const key = keyOf(r); groups.set(key, [...(groups.get(key) || []), r]); }
    for (const e of Object.values(local.entries)) if (!e.record.deleted) { result.local++; result.categories[e.record.kind].local++; }
    for (const [key, rows] of groups) {
        const versions = heads(rows);
        result.remote++; result.categories[versions[0].kind].remote++;
        const entry = local.entries[key];
        if (versions.length > 1 || entry && !sameContent(entry.record, versions[0])) result.divergent++;
    }
    return result;
}
export async function migrate(store, account, expectedLocal, preferences, device) {
    if (!account || account === 'local') throw Error('Confirme a conta Google.');
    return store.transaction(['local', account], states => {
        const local = states.local, target = states[account];
        if (target.enabled) return;
        if (canonical(local.entries) !== expectedLocal) throw Error('Os registros locais mudaram. Gere outra prévia.');
        target.migrationBackup = { application: 'Ateliê ARTHEUS', schemaVersion: 1, exportedAt: new Date().toISOString(), records: dumpState(local), preferences };
        for (const kind of kinds) for (const row of target.migrationBackup.records[kind]) putLocal(target, kind, row, device, { exact: true });
        target.enabled = true;
        // Originals stay in the migration backup, not in another account's workspace.
        local.entries = {};
        local.migrationBackup = null;
    });
}
export function mergeRecovery(state, records, device) {
    for (const kind of kinds) for (const row of records[kind]) {
        const key = kind + ':' + row.id, old = state.entries[key];
        if (!old) putLocal(state, kind, row, device, { exact: true });
        else if (canonical(old.record.content) !== canonical(row)) {
            const scratch = { entries: {} };
            putLocal(scratch, kind, row, device, { exact: true });
            old.conflict = [...(old.conflict || []), scratch.entries[key].record];
        }
    }
}
