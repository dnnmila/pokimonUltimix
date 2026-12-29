// Reglas del tablero: por dónde se puede pasar y a dónde se llega. Las comparten el
// mapa de cada jugador (ModalInteractiveMap) y el de la partida (/map), para que los
// dos enseñen siempre lo mismo.

export const TOTAL_BADGES = 8;

// Umbral de una puerta. `requiredBadges` guarda las medallas marcadas en el
// editor, pero la regla es «esa medalla o cualquiera superior», así que manda
// la más alta: [3] abre con la 3, 4, 5… y [1..8] abre solo con la 8.
export const gateThreshold = (badges) =>
    (Array.isArray(badges) && badges.length) ? Math.max(...badges) : null;

// Motivo por el que `player` no puede pisar una casilla, o null si puede.
//
// La puerta abre con la medalla marcada **o cualquiera superior**: [3] la abren la 3,
// la 4… hasta la 8. No es un contador —tener tres medallas cualesquiera no basta—
// sino un umbral por número de medalla. Cuando hay varias marcadas manda la más
// alta: por eso la puerta de la Liga con [1..8] solo abre con la medalla 8.
//
// Las casillas `surf` van por la habilidad, no por medallas.
export const lockReason = (node, player, surf) => {
    if (!node) return null;
    if (node.type === 'surf' && !surf) return { kind: 'surf' };
    const threshold = gateThreshold(node.requiredBadges);
    if (!threshold) return null;
    for (let n = threshold; n <= TOTAL_BADGES; n++) if (player?.[`badge${n}`]) return null;
    return { kind: 'badge', need: node.requiredBadges, threshold };
};

// Habilidades de tablero: hace falta la medalla, o una superior, Y llevar en el
// equipo un Pokémon que la tenga. `pokemonList` es la Pokédex, de donde salen.
const ABILITY_BADGE = { Surf: 6, Fly: 3 };
export const hasAbility = (player, pokemonList, ability) => {
    let badge = false;
    for (let n = ABILITY_BADGE[ability]; n <= TOTAL_BADGES; n++) badge = badge || Boolean(player?.[`badge${n}`]);
    return badge && (player.pokemons || []).some(pkm =>
        pokemonList.find(p => p.pokedex === pkm.pokedex)?.abilities?.includes(ability));
};

export const buildAdjacency = (nodes, edges) => {
    const adj = Object.fromEntries(nodes.map(n => [n.id, []]));
    edges.forEach(e => {
        if (adj[e.from] && adj[e.to]) { adj[e.from].push(e.to); adj[e.to].push(e.from); }
    });
    return adj;
};

// Camino más corto entre dos nodos. BFS a secas: las aristas no tienen peso,
// así que el primero que llega es el mínimo. Devuelve la lista de nodos
// incluyendo origen y destino, o null si no hay ruta.
//
// `canEnter` deja fuera las casillas bloqueadas por medalla: la ruta las
// rodea en vez de atravesarlas. El origen se acepta siempre —si la ficha ya
// está ahí, da igual lo que pida la casilla— y el destino también, para poder
// enseñar la ruta hasta un gimnasio aunque su puerta esté cerrada.
export function shortestPath(fromId, toId, adjacency, canEnter = () => true, blockedEdges = null) {
    if (!fromId || !toId || !adjacency[fromId] || !adjacency[toId]) return null;
    if (fromId === toId) return [fromId];

    const prev = { [fromId]: null };
    let frontier = [fromId];

    while (frontier.length) {
        const next = [];
        for (const current of frontier) {
            for (const neighbour of adjacency[current]) {
                if (neighbour in prev) continue;
                if (neighbour !== toId && !canEnter(neighbour)) continue;
                if (blockedEdges?.has(`${current}|${neighbour}`)) continue;
                prev[neighbour] = current;
                if (neighbour === toId) {
                    const path = [];
                    let step = toId;
                    while (step !== null) { path.push(step); step = prev[step]; }
                    return path.reverse();
                }
                next.push(neighbour);
            }
        }
        frontier = next;
    }
    return null;
}

// Casillas en las que se puede cortar el avance aunque sobren pasos: las ciudades
// (con gimnasio o sin él) y la Liga.
const STOP_TYPES = new Set(['gym', 'city', 'league']);

// A dónde se puede llegar desde `startId` con `steps` pasos. Devuelve un Set de ids.
//
// Se puede salir en cualquier dirección, también hacia atrás, pero a mitad de la
// tirada no se da la vuelta: solo se rebota en un callejón sin salida, que puede
// ser el final del camino o una casilla cerrada (`canEnter`).
//
// La casilla de salida no se ofrece: avanzar es moverse.
export function findReachable(startId, steps, adjacency, nodeById, canEnter = () => true) {
    const reachable = new Set();
    if (!startId || !adjacency[startId]) return reachable;

    // Cada estado es [casilla, de dónde se viene]
    let frontier = [[startId, null]];
    for (let step = 1; step <= steps; step++) {
        const next = new Map();
        for (const [current, prev] of frontier) {
            const open    = adjacency[current].filter(canEnter);
            const forward = open.filter(id => id !== prev);
            for (const id of (forward.length ? forward : open)) {
                next.set(`${id}|${current}`, [id, current]);
                if (step === steps || STOP_TYPES.has(nodeById[id]?.type)) reachable.add(id);
            }
        }
        frontier = [...next.values()];
    }
    reachable.delete(startId);
    return reachable;
}
