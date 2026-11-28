/** Journal immediately; consolidate the board after a short quiet interval. */
export class Autosave {
    constructor(store, board, status = () => {}, saved = () => {}) {
        this.store = store; this.revision = board.revision; this.id = board.id + '_' + crypto.randomUUID(); this.status = status; this.saved = saved; this.serial = Promise.resolve(); this.latest = null; this.sequence = 0; this.closed = false;
    }
    change(board) {
        this.latest = structuredClone(board); const snapshot = this.latest, sequence = ++this.sequence;
        this.status('Salvando…');
        this.serial = this.serial.catch(() => {}).then(() => this.store.draft(this.id, snapshot, this.revision)).catch(error => { this.status(error.message, true); throw error; });
        this.serial.catch(() => {}); clearTimeout(this.timer);
        this.timer = setTimeout(() => this.flush().catch(() => {}), 500);
        return sequence;
    }
    flush() {
        clearTimeout(this.timer);
        if (!this.latest) return this.serial;
        const snapshot = this.latest, sequence = this.sequence;
        this.serial = this.serial.catch(() => {}).then(async () => {
            const saved = await this.store.save(snapshot, this.revision, sequence === this.sequence ? this.id : undefined);
            this.revision = saved.revision;
            if (sequence === this.sequence) this.latest = null;
            this.status(this.latest ? 'Salvando…' : 'Salvo neste dispositivo'); this.saved(saved);
            return saved;
        }).catch(error => { this.status(error.message, true); throw error; });
        return this.serial;
    }
    close() { this.closed = true; return this.flush(); }
}
