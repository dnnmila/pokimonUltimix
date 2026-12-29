// Resumen de una partida guardada: lo que usan la lista de "Cargar partida" y la
// pantalla de estadísticas. Se calcula al pedirlo y no se guarda en ningún sitio.
//
// Los jugadores se cruzan por NOMBRE: el id (P1, P2…) es el puesto en esa partida
// y cambia de una a otra, mientras que el nombre sale siempre de TRAINERS.

const BADGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const mine = (history, name) => (history || []).filter(e => e.playerName === name);

export const summarizeGame = (game) => {
    const players = game.players || [];
    const winner = game.ended ? players.find(p => p.id === game.winner) : null;
    // Las partidas viejas no traen `createdAt`: vale lo primero que pasó en ellas
    const firstEvent = Math.min(...[game.catchHistory, game.levelHistory, game.badgeHistory, game.gymHistory]
        .flatMap(h => (h || []).map(e => e.timestamp).filter(Boolean)));

    return {
        id: game.id,
        generation: game.generation || 1,
        round: game.round || 0,
        startedAt: game.createdAt || (Number.isFinite(firstEvent) ? firstEvent : game.savedAt),
        savedAt: game.savedAt,
        // Solo se gana con la medalla 10 (ver badgeWon). Sin ella no hay ganador
        // ni perdedores, por mucho que se dejara de jugar.
        ended: Boolean(winner),
        endedAt: winner ? (game.endedAt || game.savedAt) : null,
        winner: winner?.name || null,
        // El tiempo de partida es la suma de lo que ha consumido cada turno
        timePlayed: players.reduce((sum, p) => sum + (p.timeSpent || 0), 0),
        players: players.map(p => ({
            id: p.id,
            name: p.name,
            turn: p.turn,
            badges: BADGES.filter(n => p[`badge${n}`]).length,
            totalPokemons: (p.pokemons || []).length,
            timeSpent: p.timeSpent || 0,
            levels: mine(game.levelHistory, p.name)
                .reduce((sum, e) => sum + Math.max(0, (e.newLevel || 0) - (e.previousLevel || 0)), 0),
            gymLosses: mine(game.gymHistory, p.name).length,
            catches: mine(game.catchHistory, p.name).map(e => ({ pokedex: e.pokedex, name: e.pokemonName })),
            diceRolls: p.diceRolls || null,
        })),
    };
};
