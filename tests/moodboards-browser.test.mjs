import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, mkdtemp, rm, access } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const browser = process.env.CHROMIUM_PATH || '/usr/bin/chromium';
let available = true; try { await access(browser); } catch { available = false; }
test('Chrome: editor, imagens, IndexedDB, backups e exportações de moodboards', { skip: !available, timeout: 45000 }, async () => {
    const profile = await mkdtemp(path.join(tmpdir(), 'artheus-moodboards-browser-'));
    const server = createServer(async (req, res) => {
        try {
            const pathname = new URL(req.url, 'http://localhost').pathname;
            let file = pathname === '/' ? '/index.html' : pathname;
            if (file.includes('..')) throw Error();
            let content = await readFile(path.join(root, file));
            if (file === '/index.html') content = content.toString().replace('./src/app.js', './tests/moodboards-browser-fixture.js');
            res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : file.endsWith('.html') ? 'text/html' : 'application/octet-stream');
            res.end(content);
        } catch { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const url = 'http://127.0.0.1:' + server.address().port + '/';
    const child = spawn(browser, ['--headless', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--no-proxy-server', '--disable-background-networking', '--user-data-dir=' + profile, '--remote-debugging-port=0', 'about:blank']);
    let stderr = '', socket, nextId = 0;
    const pending = new Map();
    child.stderr.on('data', b => stderr += b);
    const pause = () => new Promise(r => setTimeout(r, 50));
    const until = async fn => {
        const end = Date.now() + 30000;
        while (Date.now() < end) { const value = await fn(); if (value) return value; await pause(); }
        throw Error('Chrome não concluiu o teste: ' + stderr.slice(-500));
    };
    const call = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++nextId; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
    });
    try {
        const endpoint = await until(() => /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderr)?.[1]);
        const origin = new URL(endpoint).origin.replace('ws:', 'http:');
        const pages = await (await fetch(origin + '/json/list')).json();
        socket = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
        await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
        socket.onmessage = e => { const message = JSON.parse(e.data), item = pending.get(message.id); if (item) { pending.delete(message.id); message.error ? item.reject(Error(message.error.message)) : item.resolve(message.result); } };
        await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await call('Page.navigate', { url });
        const result = await until(async () => {
            const value = (await call('Runtime.evaluate', { expression: 'document.querySelector("#browser-result")?.textContent', returnByValue: true })).result?.value;
            return value || null;
        });
        assert.match(result, /^PASS:/);
        if (process.env.MOODBOARDS_SCREENSHOT_DIR) {
            await mkdir(process.env.MOODBOARDS_SCREENSHOT_DIR, { recursive: true });
            await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
            await call('Runtime.evaluate', { expression: "import('/src/moodboards/storage.js').then(async ({store}) => { const board = (await store.list()).find(b => b.title === 'Minha atmosfera'); location.hash = '/moodboards/' + board.id; })", awaitPromise: true });
            await until(async () => (await call('Runtime.evaluate', { expression: "document.querySelector('h1')?.textContent === 'Minha atmosfera'", returnByValue: true })).result?.value);
            for (const [name, width, height] of [['desktop', 1440, 1000], ['mobile', 390, 844]]) {
                await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 600 });
                await call('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
                await new Promise(r => setTimeout(r, 100));
                await call('Runtime.evaluate', { expression: "document.querySelector('[data-mb=fit]').click(); document.querySelector('.mb-stage').scrollIntoView();" });
                await new Promise(r => setTimeout(r, 150));
                const shot = await call('Page.captureScreenshot', { format: 'png' });
                await writeFile(path.join(process.env.MOODBOARDS_SCREENSHOT_DIR, name + '.png'), Buffer.from(shot.data, 'base64'));
            }
        }
    } finally {
        socket?.close();
        const closed = new Promise(resolve => child.once('close', resolve)); child.kill('SIGTERM'); await closed;
        await new Promise(resolve => server.close(resolve));
        await rm(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
});
