// Resumen de una partida guardada: lo que usan la lista de "Cargar partida" y la
// pantalla de estadísticas. Se calcula al pedirlo y no se guarda en ningún sitio.
//
// Los jugadores se cruzan por NOMBRE: el id (P1, P2…) es el puesto en esa partida
// y cambia de una a otra, mientras que el nombre sale siempre de TRAINERS.

import { playerPlaces, playerPoints } from './points.js';

const BADGES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

const mine = (history, name) => (history || []).filter(e => e.playerName === name);

// Combates ganados y perdidos según el rival. Un duelo entre jugadores se apunta una
// vez y cuenta para los dos: al rival le toca el resultado contrario.
const battlesOf = (history, name) => {
    const battles = {};
    const add = (kind, won) => {
        battles[kind] = battles[kind] || { won: 0, lost: 0 };
        battles[kind][won ? 'won' : 'lost'] += 1;
    };
    for (const e of history || []) {
        if (e.playerName === name) add(e.kind, e.won);
        else if (e.kind === 'player' && e.rivalName === name) add(e.kind, !e.won);
    }
    return battles;
};

// Los combates del jugador, en orden: true si lo ganó. Mismo criterio que battlesOf.
const resultsOf = (history, name) => (history || []).flatMap(e => {
    if (e.playerName === name) return [e.won];
    return e.kind === 'player' && e.rivalName === name ? [!e.won] : [];
});

const bestStreak = (results) => {
    let best = 0;
    let run = 0;
    for (const won of results) {
        run = won ? run + 1 : 0;
        best = Math.max(best, run);
    }
    return best;
};

const sum = (list, value) => list.reduce((total, e) => total + (value(e) || 0), 0);

const levelsUp = (e) => Math.max(0, (e.newLevel || 0) - (e.previousLevel || 0));

// Suma por nombre de Pokémon: [{ name, n }]
const byPokemon = (list, value) => {
    const totals = new Map();
    for (const e of list) totals.set(e.pokemonName, (totals.get(e.pokemonName) || 0) + value(e));
    return [...totals].map(([name, n]) => ({ name, n }));
};

// Debilitar y revivir son el mismo interruptor. El que apunta el cambio de turno
// (combate oficial dejado a medias) no trae `newState`, pero siempre es debilitar.
const isFaint = (e) => (e.newState || 'Dead') === 'Dead';

// Turnos completos de un jugador con su tiempo tomado, para sacar el promedio. No se
// guardan: salen de la ronda y de a quién le toca. Se descuentan el que está a medias
// y el primero de la partida, que empieza sin cronómetro (ver Game.nextTurn).
const timedTurns = (game, index) => {
    const current = game.currentTurn || 0;
    const started = (game.round || 0) + (index <= current ? 1 : 0);
    const ongoing = !game.ended && index === current ? 1 : 0;
    return Math.max(0, started - ongoing - (index === 0 ? 1 : 0));
};

// Lo que solo usan los premios
const prizeData = (game, player) => {
    const shop = mine(game.purchaseHistory, player.name);
    // Las compras viejas y las del máster no traen `kind`
    const bought = shop.filter(e => e.kind !== 'sell');
    const priciest = bought.reduce((top, e) => (!top || e.price > top.price ? e : top), null);
    const badge = mine(game.badgeHistory, player.name).find(e => e.action === 'won');
    return {
        coins: player.coins || 0,
        spent: sum(bought, e => e.price),
        sold: sum(shop.filter(e => e.kind === 'sell'), e => e.price),
        priciest: priciest ? { item: priciest.item, price: priciest.price } : null,
        coinsLost: sum(mine(game.gymHistory, player.name), e => e.coinsLost),
        lostTo: mine(game.gymHistory, player.name).map(e => e.gymName).filter(Boolean),
        faints: byPokemon(mine(game.stateHistory, player.name).filter(isFaint), () => 1),
        raised: byPokemon(mine(game.levelHistory, player.name), levelsUp),
        team: (player.pokemons || []).map(p => ({ name: p.name, level: p.totalLevel || 0 })),
        streak: bestStreak(resultsOf(game.battleHistory, player.name)),
        firstBadgeAt: badge?.timestamp || null,
    };
};

// `legendary` son los POKEDEX de token morado; el archivo no guarda el color de
// las capturas y hay que mirarlo en la DB (ver savedGames).
export const summarizeGame = (game, legendary = new Set()) => {
    const players = game.players || [];
    const winner = game.ended ? players.find(p => p.id === game.winner) : null;
    const places = winner ? playerPlaces(players, winner.id) : null;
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
        timePlayed: sum(players, p => p.timeSpent),
        players: players.map((p, index) => ({
            id: p.id,
            name: p.name,
            turn: p.turn,
            badges: BADGES.filter(n => p[`badge${n}`]).length,
            totalPokemons: (p.pokemons || []).length,
            timeSpent: p.timeSpent || 0,
            turns: timedTurns(game, index),
            // Se calculan aquí y no se leen del archivo: las partidas viejas
            // guardaron los puntos del último cambio de turno
            points: playerPoints(p),
            // Sin ganador no hay lugares
            place: places ? places.get(p.id) : null,
            battles: battlesOf(game.battleHistory, p.name),
            levels: sum(mine(game.levelHistory, p.name), levelsUp),
            gymLosses: mine(game.gymHistory, p.name).length,
            catches: mine(game.catchHistory, p.name).map(e => ({
                pokedex: e.pokedex, name: e.pokemonName, legendary: legendary.has(e.pokedex),
            })),
            diceRolls: p.diceRolls || null,
            ...prizeData(game, p),
        })),
    };
};
