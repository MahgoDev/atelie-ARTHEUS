import { validateBoard } from './model.js';
export class History {
    constructor(board, limit = 60) { this.current = structuredClone(board); this.past = []; this.future = []; this.limit = limit; this.group = null; }
    commit(next, group = null) {
        validateBoard(next);
        if (JSON.stringify(next) === JSON.stringify(this.current)) return false;
        if (!group || this.group !== group || Date.now() - this.at > 700) {
            this.past.push(structuredClone(this.current));
            while (this.past.length > this.limit || this.past.length > 1 && JSON.stringify(this.past).length * 2 > 8 * 1024 ** 2) this.past.shift();
        }
        this.current = structuredClone(next); this.future = []; this.group = group; this.at = Date.now(); return true;
    }
    undo() { if (!this.past.length) return this.current; this.future.push(this.current); this.current = this.past.pop(); this.group = null; return structuredClone(this.current); }
    redo() { if (!this.future.length) return this.current; this.past.push(this.current); this.current = this.future.pop(); this.group = null; return structuredClone(this.current); }
}
