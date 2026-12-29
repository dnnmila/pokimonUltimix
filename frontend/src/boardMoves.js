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
