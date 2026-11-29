
import { fields } from './content.js';
import { esc } from './ui.js';
import { fonts, textLines } from './moodboards/render.js';
import { canvasBlob } from './moodboards/images.js';
import { downloadBlob } from './moodboards/export.js';


// ==========================================
// IDENTIDADE VISUAL
// ==========================================

const themes = {
    night: {
        bg: '#16131D',
        surface: '#201B28',
        text: '#F4EEE8',
        muted: '#B9AFBE',
        accent: '#D7B8E5',
        gold: '#D4B787',
        line: '#403644'
    },

    paper: {
        bg: '#F5EEE6',
        surface: '#FFF9F2',
        text: '#342239',
        muted: '#635866',
        accent: '#754477',
        gold: '#825D38',
        line: '#CBBDC6'
    }
};

function currentTheme() {
    return document.documentElement.dataset.theme === 'paper'
        ? 'paper'
        : 'night';
}

const validHex = value =>
    /^#[0-9A-F]{6}$/i.test(value);

function getPalette(row) {
    return (row.palette || []).filter(validHex);
}


// ==========================================
// ORGANIZAÇÃO DO CONTEÚDO
// ==========================================

function getSections(row) {

    const section = (title, list) => ({
        title,
        entries: list
            .map(([key, label]) => ({
                label,
                value: String(row[key] ?? '')
            }))
            .filter(entry => entry.value.trim())
    });

    return [
        section('Primeira faísca', [
            ['category', 'Categoria']
        ]),

        section(
            'Intenção e narrativa',
            fields.slice(0, 7)
        ),

        section(
            'Direção de arte',
            fields.slice(7, 10)
        ),

        {
            title: 'Paleta e acabamento',
            palette: getPalette(row),
            entries: row.finish
                ? [{
                    label: 'Nível de acabamento',
                    value: row.finish
                }]
                : []
        },

        section(
            'Caderno de notas',
            fields.slice(10)
        )

    ].filter(s =>
        s.entries.length || s.palette?.length
    );
}


// ==========================================
// IMPRESSÃO E PDF
// ==========================================

export function sheetArticle(row) {

    const article = document.createElement('article');

    article.className = 'print-sheet';
    article.dataset.exportTheme = currentTheme();

    const sections = getSections(row);

    article.innerHTML = `
        <header class="sheet-export-header">

            <div class="sheet-export-brand">
                ✧ ATELIÊ ARTHEUS ✧
            </div>

            <div class="sheet-export-kicker">
                Ficha de criação
            </div>

            <h1>${esc(row.title)}</h1>

        </header>

        ${sections.map(section => `
            <section class="sheet-export-panel">

                <h2>${esc(section.title)}</h2>

                ${section.entries.map(entry => `
                    <div class="sheet-export-field">

                        <h3>${esc(entry.label)}</h3>

                        <p>${esc(entry.value)}</p>

                    </div>
                `).join('')}

                ${section.palette?.length ? `
                    <div class="sheet-export-palette">

                        ${section.palette.map(color => `
                            <div class="sheet-export-color">

                                <span style="background:${color}">
                                </span>

                                <small>${esc(color)}</small>

                            </div>
                        `).join('')}

                    </div>
                ` : ''}

            </section>
        `).join('')}

        <footer class="sheet-export-footer">
            Universos extraordinários. Sentimentos reais.
        </footer>
    `;

    return article;
}

export function printSheet(row) {
    document.querySelector('body > .print-sheet')?.remove();
    const article = sheetArticle(row);
    document.body.append(article);

    window.addEventListener(
        'afterprint',
        () => article.remove(),
        { once: true }
    );

    window.print();
}


// ==========================================
// EXPORTAÇÃO PNG
// ==========================================

export async function exportSheetPNG(row) {

    await document.fonts?.ready;

    const theme = themes[currentTheme()];
    const sections = getSections(row);

    const width = 1200;
    const margin = 60;
    const contentWidth = width - margin * 2;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!ctx)
        throw Error('Canvas indisponível.');

    const commands = [];

    let y = margin;

    function rectangle(x, top, w, h, color) {
        commands.push(() => {
            ctx.fillStyle = color;
            ctx.fillRect(x, top, w, h);
        });
    }

    function text(
        value,
        x,
        top,
        size,
        color,
        family = fonts.body,
        bold = false
    ) {

        commands.push(() => {

            ctx.font =
                `${bold ? '600 ' : ''}${size}px ${family}`;

            ctx.fillStyle = color;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';

            ctx.fillText(String(value), x, top);
        });
    }

    function wrapped(
        value,
        x,
        maxWidth,
        size,
        color,
        family = fonts.body
    ) {

        ctx.font = `${size}px ${family}`;

        const lines = textLines(
            ctx,
            String(value),
            maxWidth
        );

        const lineHeight = size * 1.45;

        for (const line of lines) {

            text(line, x, y, size, color, family);

            y += lineHeight;
        }
    }

    // Cabeçalho

    wrapped(
        '✧ ATELIÊ ARTHEUS',
        margin,
        contentWidth,
        24,
        theme.gold,
        fonts.display
    );

    y += 25;

    wrapped(
        'FICHA DE CRIAÇÃO',
        margin,
        contentWidth,
        18,
        theme.muted
    );

    y += 12;

    wrapped(
        row.title,
        margin,
        contentWidth,
        54,
        theme.text,
        fonts.display
    );

    y += 24;

    rectangle(
        margin,
        y,
        contentWidth,
        2,
        theme.gold
    );

    y += 32;


    // Seções da ficha

    for (const section of sections) {

        const top = y;
        const panelX = margin;
        const padding = 30;
        const innerX = panelX + padding;
        const innerWidth = contentWidth - padding * 2;

        const backgroundIndex = commands.length;

        y += padding;

        wrapped(
            section.title,
            innerX,
            innerWidth,
            36,
            theme.text,
            fonts.display
        );

        y += 20;

        for (const entry of section.entries) {

            wrapped(
                entry.label,
                innerX,
                innerWidth,
                22,
                theme.accent
            );

            y += 8;

            wrapped(
                entry.value,
                innerX,
                innerWidth,
                25,
                theme.text
            );

            y += 24;
        }


        // Paleta visual

        if (section.palette?.length) {

            const columns = 6;
            const gap = 14;

            const swatchWidth =
                (innerWidth - gap * (columns - 1))
                / columns;

            section.palette.forEach((color, index) => {

                const column = index % columns;

                const line = Math.floor(
                    index / columns
                );

                const x =
                    innerX + column * (swatchWidth + gap);

                const topColor = y + line * 120;

                rectangle(
                    x,
                    topColor,
                    swatchWidth,
                    75,
                    color
                );

                text(
                    color.toUpperCase(),
                    x,
                    topColor + 84,
                    20,
                    theme.text
                );
            });

            y += Math.ceil(
                section.palette.length / columns
            ) * 120;
        }

        y += padding;

        const panelHeight = y - top;

        commands.splice(backgroundIndex, 0, () => {

            ctx.fillStyle = theme.surface;

            ctx.fillRect(
                panelX,
                top,
                contentWidth,
                panelHeight
            );

            ctx.strokeStyle = theme.line;
            ctx.lineWidth = 2;

            ctx.strokeRect(
                panelX,
                top,
                contentWidth,
                panelHeight
            );
        });

        y += 24;
    }


    // Rodapé

    y += 12;

    rectangle(
        margin,
        y,
        contentWidth,
        1,
        theme.line
    );

    y += 22;

    wrapped(
        'Universos extraordinários. Sentimentos reais.',
        margin,
        contentWidth,
        22,
        theme.gold,
        fonts.display
    );

    y += margin;

    const height = Math.ceil(y);

    // Limites conservadores para reduzir falhas
    // de memória, especialmente em dispositivos móveis.

    const scale = Math.min(
        2,
        4096 / width,
        4096 / height,
        Math.sqrt(16000000 / (width * height))
    );

    if (scale < 1) {
        throw Error(
            'A ficha é muito extensa para uma única imagem. ' +
            'Utilize a opção de impressão ou PDF.'
        );
    }

    canvas.width = Math.ceil(width * scale);
    canvas.height = Math.ceil(height * scale);

    try {

        ctx.scale(scale, scale);

        ctx.fillStyle = theme.bg;

        ctx.fillRect(0, 0, width, height);

        commands.forEach(draw => draw());

        const blob = await canvasBlob(
            canvas,
            'image/png'
        );

        if (blob.type !== 'image/png')
            throw Error('Não foi possível gerar o PNG.');

        const filename = row.title
            .trim()
            .replace(/[\\/:*?"<>|]/g, '-');

        downloadBlob(
            blob,
            (filename || 'Ficha') + '.png'
        );

    } finally {

        canvas.width = 1;
        canvas.height = 1;
    }
}
