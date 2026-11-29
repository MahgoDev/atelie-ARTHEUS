export const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
export const toDocument = (p, view) => ({ x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom });
export const toScreen = (p, view) => ({ x: p.x * view.zoom + view.x, y: p.y * view.zoom + view.y });
export function zoomAt(view, point, zoom) {
    const before = toDocument(point, view), scale = clamp(zoom, .025, 8);
    return { x: point.x - before.x * scale, y: point.y - before.y * scale, zoom: scale };
}
export function fit(board, width, height, padding = 30) {
    const zoom = clamp(Math.min((width - padding * 2) / board.width, (height - padding * 2) / board.height), .025, 8);
    return { zoom, x: (width - board.width * zoom) / 2, y: (height - board.height * zoom) / 2 };
}
export function localPoint(point, e) {
    const angle = -e.rotation * Math.PI / 180, dx = point.x - e.x - e.width / 2, dy = point.y - e.y - e.height / 2;
    return { x: dx * Math.cos(angle) - dy * Math.sin(angle) + e.width / 2, y: dx * Math.sin(angle) + dy * Math.cos(angle) + e.height / 2 };
}
export function worldPoint(point, e) {
    const angle = e.rotation * Math.PI / 180, dx = point.x - e.width / 2, dy = point.y - e.height / 2;
    return { x: e.x + e.width / 2 + dx * Math.cos(angle) - dy * Math.sin(angle), y: e.y + e.height / 2 + dx * Math.sin(angle) + dy * Math.cos(angle) };
}
export const contains = (point, e) => { const p = localPoint(point, e); return p.x >= 0 && p.y >= 0 && p.x <= e.width && p.y <= e.height; };
export function bounds(e) {
    const points = [[0, 0], [e.width, 0], [0, e.height], [e.width, e.height]].map(([x, y]) => worldPoint({ x, y }, e));
    const left = Math.min(...points.map(p => p.x)), top = Math.min(...points.map(p => p.y));
    return { left, top, right: Math.max(...points.map(p => p.x)), bottom: Math.max(...points.map(p => p.y)) };
}
export function align(elements, mode, board) {
    const items = elements.filter(e => !e.locked); if (!items.length) return;
    const boxes = items.map(bounds);
    const area = items.length === 1 ? { left: 0, top: 0, right: board.width, bottom: board.height } : { left: Math.min(...boxes.map(b => b.left)), right: Math.max(...boxes.map(b => b.right)), top: Math.min(...boxes.map(b => b.top)), bottom: Math.max(...boxes.map(b => b.bottom)) };
    items.forEach((e, i) => {
        const b = boxes[i];
        if (mode === 'left') e.x += area.left - b.left;
        if (mode === 'right') e.x += area.right - b.right;
        if (mode === 'top') e.y += area.top - b.top;
        if (mode === 'bottom') e.y += area.bottom - b.bottom;
        if (mode === 'center') e.x += (area.left + area.right - b.left - b.right) / 2;
        if (mode === 'middle') e.y += (area.top + area.bottom - b.top - b.bottom) / 2;
    });
}
export function containImage(width, height, box) {
    const scale = Math.min(box.width / width, box.height / height);
    return { width: width * scale, height: height * scale, x: (box.width - width * scale) / 2, y: (box.height - height * scale) / 2 };
}

// A mesa pode mostrar elementos fora do quadro de exportação.
export function compositionBounds(board) {
    const boxes = board.elements.filter(e=>e.visible).map(bounds);
    const left = Math.min(0,...boxes.map(b=>b.left)), top = Math.min(0,...boxes.map(b=>b.top));
    const right = Math.max(board.width,...boxes.map(b=>b.right)), bottom = Math.max(board.height,...boxes.map(b=>b.bottom));
    return {left,top,width:right-left,height:bottom-top};
}
export function fitComposition(board,width,height) {
    const b=compositionBounds(board), view=fit(b,width,height);
    return {...view,x:view.x-b.left*view.zoom,y:view.y-b.top*view.zoom};
}
