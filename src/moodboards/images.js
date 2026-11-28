import { limits, color } from './model.js';
export async function hashBlob(blob) {
    const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    return 'sha256-' + [...new Uint8Array(hash)].map(n => n.toString(16).padStart(2, '0')).join('');
}
export function identify(bytes) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), ascii = (a, b) => String.fromCharCode(...bytes.slice(a, b));
    let mime, width, height;
    if (bytes.length >= 24 && bytes[0] === 137 && ascii(1, 4) === 'PNG' && ascii(12, 16) === 'IHDR') { mime = 'image/png'; width = v.getUint32(16); height = v.getUint32(20); }
    else if (bytes.length >= 30 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') {
        mime = 'image/webp'; const subtype = ascii(12, 16);
        if (subtype === 'VP8X') { width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16); height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16); }
        else if (subtype === 'VP8L' && bytes[20] === 47) { width = 1 + bytes[21] + ((bytes[22] & 63) << 8); height = 1 + (bytes[22] >> 6) + (bytes[23] << 2) + ((bytes[24] & 15) << 10); }
        else if (subtype === 'VP8 ' && bytes[23] === 157 && bytes[24] === 1 && bytes[25] === 42) { width = v.getUint16(26, true) & 16383; height = v.getUint16(28, true) & 16383; }
    } else if (bytes.length > 4 && bytes[0] === 255 && bytes[1] === 216) {
        mime = 'image/jpeg'; let offset = 2;
        while (offset + 4 < bytes.length) {
            if (bytes[offset] !== 255) break;
            const marker = bytes[offset + 1]; if (marker === 255) { offset++; continue; }
            if (marker === 217 || marker === 218) break;
            const size = v.getUint16(offset + 2); if (size < 2 || offset + 2 + size > bytes.length) break;
            if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker) && size >= 7) { height = v.getUint16(offset + 5); width = v.getUint16(offset + 7); break; }
            offset += 2 + size;
        }
    }
    if (!mime || !width || !height) throw Error('Imagem inválida. Use um arquivo PNG, JPEG ou WebP íntegro.');
    if (width * height > limits.sourcePixels || width > 32768 || height > 32768) throw Error('A imagem excede 40 milhões de pixels. Reduza a referência antes de importar.');
    return { mime, width, height };
}
export async function inspect(blob) {
    if (!(blob instanceof Blob) || !blob.size || blob.size > limits.sourceBytes) throw Error('Use imagens de até 32 MB.');
    const meta = identify(new Uint8Array(await blob.arrayBuffer()));
    if (blob.type && blob.type !== meta.mime && blob.type !== 'application/octet-stream') throw Error('O tipo declarado não corresponde ao conteúdo da imagem.');
    return meta;
}
export async function decode(blob) {
    if (typeof createImageBitmap === 'function') {
        try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* Safari fallback, still validates via native decoder. */ }
    }
    const url = URL.createObjectURL(blob), img = new Image();
    try { img.src = url; await img.decode(); return img; }
    catch { throw Error('Não foi possível decodificar a imagem. O arquivo pode estar danificado.'); }
    finally { URL.revokeObjectURL(url); }
}
export function canvasBlob(canvas, mime = 'image/png', quality = .92) {
    return new Promise((resolve, reject) => { try { canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('O navegador não conseguiu gerar a imagem. Tente uma resolução menor.')), mime, quality); } catch { reject(Error('Falha ao gerar imagem. Reduza a resolução e use referências locais.')); } });
}
export async function optimize(blob, maxSide = 1600) {
    if (!Number.isInteger(maxSide) || maxSide < 256 || maxSide > 4096) throw Error('Use resolução de referências entre 256 e 4096 pixels.');
    const info = await inspect(blob), bitmap = await decode(blob);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    try {
        const ctx = canvas.getContext('2d'); if (!ctx) throw Error('Memória insuficiente para processar a imagem.');
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const output = await canvasBlob(canvas, info.mime === 'image/jpeg' ? 'image/jpeg' : 'image/png', .88);
        if (output.size > limits.sourceBytes) throw Error('A referência otimizada excede 32 MB. Escolha uma resolução menor.');
        return { id: await hashBlob(output), blob: output, mime: output.type, width: canvas.width, height: canvas.height, bytes: output.size, createdAt: new Date().toISOString() };
    } finally { bitmap.close?.(); canvas.width = canvas.height = 1; }
}
/** Only reduced previews are cached, with a 32 MiB decoded-pixel budget. */
export class ImagePool {
    constructor(store, maxBytes = 32 * 1024 ** 2) { this.store = store; this.maxBytes = maxBytes; this.cache = new Map(); this.bytes = 0; this.closed = false; }
    async get(id) {
        if (this.closed) throw Error('Editor encerrado.');
        if (this.cache.has(id)) { const entry = this.cache.get(id); this.cache.delete(id); this.cache.set(id, entry); return entry.image; }
        const asset = await this.store.get('assets', id); if (!asset) throw Error('Referência de imagem não encontrada.');
        const original = await decode(asset.blob), scale = Math.min(1, 1024 / Math.max(original.width, original.height));
        const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(original.width * scale)); canvas.height = Math.max(1, Math.round(original.height * scale));
        canvas.getContext('2d').drawImage(original, 0, 0, canvas.width, canvas.height); original.close?.();
        if (this.closed) { canvas.width = canvas.height = 1; throw Error('Editor encerrado.'); }
        const bytes = canvas.width * canvas.height * 4;
        while (this.bytes + bytes > this.maxBytes && this.cache.size) {
            const [key, old] = this.cache.entries().next().value; old.image.width = old.image.height = 1; this.bytes -= old.bytes; this.cache.delete(key);
        }
        this.cache.set(id, { image: canvas, bytes }); this.bytes += bytes; return canvas;
    }
    close() { this.closed = true; for (const e of this.cache.values()) e.image.width = e.image.height = 1; this.cache.clear(); this.bytes = 0; }
}
export async function sample(store, assetId, u, v) {
    const asset = await store.get('assets', assetId); if (!asset) throw Error('Imagem não encontrada.');
    const img = await decode(asset.blob), canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, Math.min(img.width - 1, Math.max(0, Math.floor(u * img.width))), Math.min(img.height - 1, Math.max(0, Math.floor(v * img.height))), 1, 1, 0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        if (!a) throw Error('Este pixel é transparente. Escolha uma área visível.');
        return color('#' + [r, g, b].map(n => n.toString(16).padStart(2, '0')).join(''));
    } finally { img.close?.(); }
}
export async function dominantColors(store, assetId) {
    const asset = await store.get('assets', assetId), img = await decode(asset.blob), canvas = document.createElement('canvas'); canvas.width = canvas.height = 64;
    try {
        const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(img, 0, 0, 64, 64);
        const pixels = ctx.getImageData(0, 0, 64, 64).data, buckets = new Map();
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 128) continue;
            const rgb = [pixels[i], pixels[i + 1], pixels[i + 2]], key = rgb.map(n => n >> 5).join(':');
            const bucket = buckets.get(key) || { n: 0, sum: [0, 0, 0] }; bucket.n++; rgb.forEach((v, j) => bucket.sum[j] += v); buckets.set(key, bucket);
        }
        return [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, 6).map(b => color('#' + b.sum.map(n => Math.round(n / b.n).toString(16).padStart(2, '0')).join('')));
    } finally { img.close?.(); canvas.width = canvas.height = 1; }
}
