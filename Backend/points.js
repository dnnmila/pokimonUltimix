// Puntos y lugares. Los usan la partida en curso (Game) y el resumen de las
// guardadas (gameSummary), así que valen tanto para objetos Player como para los
// datos sueltos de un archivo.

// La medalla 10 no suma: acaba el juego, y quien la gana ya queda primero por eso
// (ver playerPlaces). Con puntos propios aplastaría a todos los demás.
const BADGE_POINTS = { 1: 10, 2: 20, 3: 30, 4: 40, 5: 50, 6: 60, 7: 70, 8: 80, 9: 100 };

export const playerPoints = (player) =>
    (player.coins || 0)
    + Object.entries(BADGE_POINTS).reduce((sum, [n, points]) => sum + (player[`badge${n}`] === true ? points : 0), 0)
    + (player.pokemons || []).reduce((sum, p) => sum + (p.totalLevel || 0) * 2, 0);

// Lugar de cada jugador, por id. El ganador siempre es primero y el resto va por
// puntos. Los empatados comparten lugar y el siguiente se salta: 1, 2, 2, 4.
export const playerPlaces = (players, winnerId = null) => {
    const score = (p) => (p.id === winnerId ? Infinity : playerPoints(p));
    return new Map(players.map(p => [p.id, 1 + players.filter(o => score(o) > score(p)).length]));
};
