import { contains, localPoint, worldPoint, toDocument, toScreen, zoomAt, clamp } from './geometry.js';
import { ordered } from './model.js';
export function interactions(canvas, editor, signal) {
    const pointers = new Map(); let gesture = null, lastTap = null;
    const point = e => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const pair = () => [...pointers.values()].slice(0, 2);
    const center = ([a, b]) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    const distance = ([a, b]) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    canvas.addEventListener('pointerdown', e => {
        if (e.button > 1 || editor.busy) return;
        canvas.focus({ preventScroll: true }); e.preventDefault(); canvas.setPointerCapture(e.pointerId);
        const p = point(e); pointers.set(e.pointerId, p);
        if (pointers.size === 2) {
            editor.preview = null;
            gesture = { type: 'pinch', view: { ...editor.view }, anchor: toDocument(center(pair()), editor.view), distance: distance(pair()) }; editor.draw(); return;
        }
        if (pointers.size > 2) return;
        const doc = toDocument(p, editor.view);
        if (editor.eyedropper) { editor.pick(doc); gesture = null; return; }
        if (editor.pan || e.button === 1) { gesture = { type: 'pan', p, view: { ...editor.view } }; return; }
        const selected = editor.board.elements.filter(x => editor.selected.has(x.id));
        if (selected.length === 1 && !selected[0].locked) {
            const item = selected[0];
            for (const [type, handle] of [['resize', { x: item.width, y: item.height }], ['rotate', { x: item.width / 2, y: -38 / editor.view.zoom }]]) {
                const h = toScreen(worldPoint(handle, item), editor.view);
                if (Math.hypot(h.x - p.x, h.y - p.y) <= 23) { gesture = { type, p: doc, item: structuredClone(item), board: structuredClone(editor.board) }; return; }
            }
        }
        const item = ordered(editor.board).reverse().find(x => x.visible && contains(doc, x));
        if (!item) { editor.select([]); gesture = { type: 'pan', p, view: { ...editor.view } }; return; }
        if (e.shiftKey || editor.multi) { const ids = new Set(editor.selected); ids.has(item.id) ? ids.delete(item.id) : ids.add(item.id); editor.select([...ids]); }
        else if (!editor.selected.has(item.id)) editor.select([item.id]);
        gesture = { type: 'move', p: doc, board: structuredClone(editor.board), ids: [...editor.selected] };
    }, { signal });
    canvas.addEventListener('pointermove', e => {
        if (!pointers.has(e.pointerId) || !gesture) return;
        const p = point(e); pointers.set(e.pointerId, p); e.preventDefault();
        if (gesture.type === 'pinch' && pointers.size >= 2) {
            const zoom = clamp(gesture.view.zoom * distance(pair()) / gesture.distance, .025, 8), c = center(pair());
            editor.view = { zoom, x: c.x - gesture.anchor.x * zoom, y: c.y - gesture.anchor.y * zoom }; editor.draw(); return;
        }
        if (gesture.type === 'pan') { editor.view = { ...gesture.view, x: gesture.view.x + p.x - gesture.p.x, y: gesture.view.y + p.y - gesture.p.y }; editor.draw(); return; }
        const doc = toDocument(p, editor.view), next = structuredClone(gesture.board);
        if (gesture.type === 'move') for (const item of next.elements) {
            if (!gesture.ids.includes(item.id) || item.locked) continue;
            item.x = clamp(item.x + doc.x - gesture.p.x, -32768, 32768); item.y = clamp(item.y + doc.y - gesture.p.y, -32768, 32768);
        }
        else {
            const old = gesture.item, item = next.elements.find(x => x.id === old.id);
            if (gesture.type === 'resize') {
                const start = localPoint(gesture.p, old), end = localPoint(doc, old);
                let width = clamp(old.width + end.x - start.x, 8, 16384), height = clamp(old.height + end.y - start.y, 8, 16384);
                if (old.type === 'image' && !e.altKey) { const scale = Math.max(width / old.width, height / old.height); width = clamp(old.width * scale, 8, 16384); height = clamp(old.height * scale, 8, 16384); }
                const anchor = worldPoint({ x: 0, y: 0 }, old), angle = old.rotation * Math.PI / 180;
                Object.assign(item, { width, height, x: anchor.x + width / 2 * Math.cos(angle) - height / 2 * Math.sin(angle) - width / 2, y: anchor.y + width / 2 * Math.sin(angle) + height / 2 * Math.cos(angle) - height / 2 });
            } else {
                const c = { x: old.x + old.width / 2, y: old.y + old.height / 2 };
                item.rotation = old.rotation + (Math.atan2(doc.y - c.y, doc.x - c.x) - Math.atan2(gesture.p.y - c.y, gesture.p.x - c.x)) * 180 / Math.PI;
            }
        }
        editor.preview = next; editor.draw();
    }, { signal });
    const end = e => {
        const p=point(e), tap=e.pointerType==='touch' && e.type==='pointerup' && gesture?.type==='move' && !editor.preview && pointers.size===1;
        if(tap){const now=performance.now();if(lastTap && now-lastTap.time<350 && Math.hypot(p.x-lastTap.x,p.y-lastTap.y)<24){lastTap=null;editor.editTextAt(p);}else lastTap={...p,time:now};}else lastTap=null;
        pointers.delete(e.pointerId);
        if (e.type !== 'pointercancel' && editor.preview) editor.commit(editor.preview);
        editor.preview = null; gesture = null; editor.draw();
        if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
    };
    canvas.addEventListener('pointerup', end, { signal }); canvas.addEventListener('pointercancel', end, { signal });
    canvas.addEventListener('wheel', e => {
        e.preventDefault(); const p = point(e);
        if (e.ctrlKey || e.metaKey) editor.view = zoomAt(editor.view, p, editor.view.zoom * Math.exp(-e.deltaY * .005));
        else { editor.view.x -= e.deltaX; editor.view.y -= e.deltaY; }
        editor.draw();
    }, { signal, passive: false });
}
