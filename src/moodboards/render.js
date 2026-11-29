import { ordered } from './model.js';
import { containImage } from './geometry.js';
export const fonts = { body: "'Segoe UI', system-ui, sans-serif", display: "Georgia, 'Times New Roman', serif" };
export function textLines(ctx, text, width) {
    const lines = [];
    for (const paragraph of text.split('\n')) {
        let line = '';
        for (const char of paragraph) {
            if (line && ctx.measureText(line + char).width > width) { lines.push(line.trimEnd()); line = ''; }
            line += char;
        }
        lines.push(line);
    }
    return lines;
}
export function paintElement(ctx, e, image) {
    if (!e.visible) return;
    ctx.save(); ctx.globalAlpha *= e.opacity;
    ctx.translate(e.x + e.width / 2, e.y + e.height / 2); ctx.rotate(e.rotation * Math.PI / 180); ctx.translate(-e.width / 2, -e.height / 2);
    ctx.beginPath(); ctx.rect(0, 0, e.width, e.height); ctx.clip();
    if (e.background && e.background !== 'transparent') { ctx.fillStyle = e.background; ctx.fillRect(0, 0, e.width, e.height); }
    if (e.type === 'image' && image) { const box = containImage(image.width, image.height, e); ctx.drawImage(image, box.x, box.y, box.width, box.height); }
    if (['text', 'title', 'note'].includes(e.type)) {
        const pad = Math.min(24, e.width / 10), height = e.fontSize * 1.25;
        ctx.font = `${e.style === 'normal' ? '' : e.style + ' '}${e.fontSize}px ${fonts[e.font]}`; ctx.fillStyle = e.color; ctx.textBaseline = 'top'; ctx.textAlign = e.align;
        const x = e.align === 'center' ? e.width / 2 : e.align === 'right' ? e.width - pad : pad;
        textLines(ctx, e.text, e.width - 2 * pad).forEach((line, i) => { if (pad + i * height < e.height) ctx.fillText(line, x, pad + i * height); });
    }
    if (e.type === 'shape') {
        ctx.fillStyle = e.color; ctx.strokeStyle = e.color;
        if (e.shape === 'ellipse') { ctx.beginPath(); ctx.ellipse(e.width / 2, e.height / 2, e.width / 2, e.height / 2, 0, 0, Math.PI * 2); ctx.fill(); }
        else if (e.shape === 'line') { ctx.lineWidth = Math.min(16, e.height); ctx.beginPath(); ctx.moveTo(0, e.height / 2); ctx.lineTo(e.width, e.height / 2); ctx.stroke(); }
        else ctx.fillRect(0, 0, e.width, e.height);
    }
    if (e.type === 'color') {
        ctx.fillStyle = e.color; ctx.fillRect(0, 0, e.width, e.height);
        const rgb = e.color.slice(1).match(/../g).map(v => parseInt(v, 16)); ctx.fillStyle = rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 > 150 ? '#201B28' : '#FFFFFF';
        ctx.font = `${Math.min(48, e.height / 5, e.width / 8)}px ${fonts.body}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(e.color.toUpperCase(), e.width / 2, e.height / 2);
    }
    if (e.type === 'palette') {
        const size = Math.min(48, e.height / 5), top = e.name ? size * 1.5 : 0, width = e.width / e.colors.length;
        ctx.fillStyle = e.color; ctx.font = `${size}px ${fonts.display}`; ctx.textBaseline = 'top'; ctx.fillText(e.name, 8, 2);
        e.colors.forEach((c, i) => {
            ctx.fillStyle = c; ctx.fillRect(i * width, top, width, e.height - top - size);
            ctx.fillStyle = e.color; ctx.font = `${Math.min(size * .65, width / 7)}px ${fonts.body}`; ctx.textAlign = 'center'; ctx.fillText(c.toUpperCase(), i * width + width / 2, e.height - size + 5);
        });
    }
    ctx.restore();
}
/** Shared by previews and exports; coordinates always belong to the document. */
export async function renderBoard(ctx, board, { getImage, release = () => {}, background = board.background, clip = true } = {}) {
    ctx.save();
    try {
        if (clip) { ctx.beginPath(); ctx.rect(0, 0, board.width, board.height); ctx.clip(); }
        if (background !== 'transparent') { ctx.fillStyle = background; ctx.fillRect(0, 0, board.width, board.height); }
        for (const e of ordered(board)) {
            if (!e.visible) continue;
            const image = e.type === 'image' ? await getImage(e.assetId) : null;
            try { paintElement(ctx, e, image); } finally { if (image) release(image); }
        }
    } finally { ctx.restore(); }
}
