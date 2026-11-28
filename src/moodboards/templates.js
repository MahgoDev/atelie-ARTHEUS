import { element, newBoard } from './model.js';
export const templates = {
    'Moodboard livre': [],
    'Design de personagem': ['Silhueta e anatomia', 'Rosto e cabelo', 'Figurino', 'Acessórios', 'Expressões', 'Paleta de cores'],
    'Direção artística': ['Composição', 'Iluminação', 'Atmosfera', 'Texturas', 'Paleta', 'Anotações'],
    MusicArt: ['Música', 'Sensações', 'Referências visuais', 'Personagem', 'Figurino', 'Ambiente', 'Paleta']
};
export function fromTemplate(name, input = {}) {
    const board = newBoard({ category: name === 'MusicArt' ? 'Moodboard livre' : name, ...input });
    (templates[name] || []).forEach((label, i) => {
        const x = 100 + i % 3 * 1020, y = 120 + Math.floor(i / 3) * 750;
        board.elements.push(element('shape', { x, y, width: 960, height: 670, color: '#292230', z: board.elements.length }));
        board.elements.push(element('title', { x: x + 25, y: y + 25, width: 910, height: 140, fontSize: 62, text: label, color: '#D7B8E5', z: board.elements.length }));
        if (label.startsWith('Paleta')) board.elements.push(element('palette', { x: x + 60, y: y + 200, width: 820, height: 280, z: board.elements.length }));
    });
    return board;
}
