import { dimensions, validateBoard, validColor } from './model.js';
import { renderBoard } from './render.js';
import { decode, canvasBlob } from './images.js';
export async function exportImage(board, store, { width = board.width, height = board.height, format = 'png', background = board.background, progress = () => {} } = {}) {
    validateBoard(board); dimensions(width, height);
    if (!['png', 'jpeg'].includes(format) || !validColor(background) && background !== 'transparent') throw Error('Configuração de exportação inválida.');
    await document.fonts?.ready;
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'); if (!ctx) throw Error('Memória insuficiente para exportar. Escolha uma resolução menor.');
    const fill = background === 'transparent' && format === 'jpeg' ? '#F4EEE8' : background;
    try {
        if (fill !== 'transparent') { ctx.fillStyle = fill; ctx.fillRect(0, 0, width, height); }
        const scale = Math.min(width / board.width, height / board.height);
        ctx.translate((width - board.width * scale) / 2, (height - board.height * scale) / 2); ctx.scale(scale, scale);
        let loaded = 0;
        await renderBoard(ctx, board, { background: fill, getImage: async id => {
            const asset = await store.get('assets', id); if (!asset) throw Error('Uma referência não está disponível. Recupere o backup antes de exportar.');
            progress(++loaded); return decode(asset.blob);
        }, release: image => image.close?.() });
        const blob = await canvasBlob(canvas, 'image/' + format, .94);
        if (blob.type !== 'image/' + format) throw Error('Este navegador não suporta o formato escolhido. Tente PNG.');
        return blob;
    } finally { canvas.width = canvas.height = 1; }
}
export function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export async function shareBlob(blob, name) {
    const file = new File([blob], name, { type: blob.type });
    if (!navigator.canShare?.({ files: [file] })) throw Error('Compartilhamento de arquivo indisponível. Use Baixar imagem.');
    await navigator.share({ files: [file], title: 'Moodboard · Ateliê ARTHEUS' });
}
