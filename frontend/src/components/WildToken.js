import React, { useRef } from 'react';
import backPink from '../images/back tokens/pink.png';
import backGreen from '../images/back tokens/green.png';
import backYellow from '../images/back tokens/yellow.png';
import backBlue from '../images/back tokens/blue.png';
import backRed from '../images/back tokens/red.png';
import backPurple from '../images/back tokens/purple.png';
import '../styles/_wildToken.scss';

const BACK_TOKENS = {
    '#e91e63': backPink, '#27ae60': backGreen, '#f1c40f': backYellow,
    '#3498db': backBlue, '#e74c3c': backRed, '#9b59b6': backPurple,
};

// De la casilla a su círculo grande, en % del tablero. Solo para las que se crean o
// se cambian en /map-editor: las demás traen la posición medida (tokenX, tokenY).
const tokenSpot = ({ x, y, tokenX, tokenY, tokenDir = 'top' }) => {
    if (tokenX) return [tokenX, tokenY];
    const dx = tokenDir.includes('right') - tokenDir.includes('left');
    const dy = tokenDir.includes('bottom') - tokenDir.includes('top');
    const k = dx && dy ? Math.SQRT1_2 : 1;
    return [x + dx * k * 2.95, y + dy * k * 4.17];
};

// El recién retado sale más grande y a un lado de la ficha del turno, que si no lo
// taparía a medias. Sin salirse del tablero, que es un 7660 × 5417.
const RATIO = 5417 / 7660;
const besideSpot = (node) => {
    const [x, y] = tokenSpot(node);
    const dx = x - node.x, dy = (y - node.y) * RATIO;
    const k = 6.8 / Math.hypot(dx, dy);
    const clamp = (v, m) => Math.min(100 - m, Math.max(m, v));
    return [clamp(node.x + dx * k, 4.2), clamp(node.y + (dy * k) / RATIO, 4.2 / RATIO)];
};

const getFront = (pokedex) => {
    try { return require(`../images/tokens_ultimix/${pokedex}.png`); } catch { return null; }
};

// Token de una casilla de captura, en /map y en el mapa del jugador: boca abajo hasta
// que alguien reta al suyo. Se mide contra el ancho del tablero (--mw), que lo pone
// cada mapa.
const WildToken = ({ node, pokedex, active }) => {
    // Al taparse se sigue viendo el Pokémon hasta que acaba de girar
    const last = useRef(null);
    if (pokedex) last.current = pokedex;
    const front = last.current && getFront(last.current);
    const [x, y] = active ? besideSpot(node) : tokenSpot(node);
    return (
        <div className={`wild-token ${pokedex ? 'is-up' : ''} ${active ? 'is-active' : ''}`}
             style={{ left: `${x}%`, top: `${y}%` }}>
            <img src={BACK_TOKENS[node.catchColor]} alt="" draggable={false} />
            {/* Sin ilustración se enseña el número, que es lo que se escribió */}
            {front ? <img src={front} alt={last.current} draggable={false} /> : <span>{last.current}</span>}
        </div>
    );
};

export default WildToken;
