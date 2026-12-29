// Cuentas de la pantalla de estadísticas, a partir de los resúmenes que devuelve
// /saved-games (ver Backend/gameSummary.js). Sin React: solo números.

const FACES = [1, 2, 3, 4, 5, 6];
const DICE = ['move', 'battle', 'capture'];
const RIVALS = ['player', 'leader', 'wild', 'event'];

// Con menos tiradas la media es casualidad y no suerte
const MIN_ROLLS = 30;

// Una partida cuenta en el mes en que se ganó o, si quedó a medias, en el que se
// jugó por última vez. En hora local, que es la de la mesa.
export const gameDate = (game) => new Date(game.endedAt || game.savedAt);

export const inPeriod = (game, mode, anchor) => {
    if (mode === 'all') return true;
    const d = gameDate(game);
    return d.getFullYear() === anchor.getFullYear()
        && (mode === 'year' || d.getMonth() === anchor.getMonth());
};

const emptyBattles = () => Object.fromEntries(RIVALS.map(k => [k, { won: 0, lost: 0 }]));

const emptyRolls = () => Object.fromEntries(DICE.map(k => [k, Object.fromEntries(FACES.map(f => [f, 0]))]));

export const faceTotal = (player, face) => DICE.reduce((sum, k) => sum + (player.diceRolls[k][face] || 0), 0);
const rollsOf = (player) => FACES.reduce((sum, f) => sum + faceTotal(player, f), 0);

// Una fila por jugador. Ganar, perder, los lugares y los puntos salen solo de
// partidas terminadas, que son las que tienen resultado; las medallas, batallas,
// capturas, niveles y dados suman también los de las que no se acabaron.
export const playerStats = (games) => {
    const byName = new Map();
    for (const game of games) {
        for (const p of game.players) {
            if (!byName.has(p.name)) byName.set(p.name, {
                id: p.name, name: p.name, games: 0, finished: 0, wins: 0, losses: 0,
                seconds: 0, thirds: 0, points: 0, battles: emptyBattles(),
                badges: 0, catches: 0, levels: 0, gymLosses: 0, timeSpent: 0, diceRolls: emptyRolls(),
            });
            const s = byName.get(p.name);
            s.games += 1;
            if (game.ended) {
                s.finished += 1;
                s[game.winner === p.name ? 'wins' : 'losses'] += 1;
                if (p.place === 2) s.seconds += 1;
                if (p.place === 3) s.thirds += 1;
                s.points += p.points;
            }
            s.badges += p.badges;
            s.catches += p.catches.length;
            s.levels += p.levels;
            s.gymLosses += p.gymLosses;
            s.timeSpent += p.timeSpent;
            for (const k of RIVALS) for (const r of ['won', 'lost']) s.battles[k][r] += p.battles?.[k]?.[r] || 0;
            for (const k of DICE) for (const f of FACES) s.diceRolls[k][f] += p.diceRolls?.[k]?.[f] || 0;
        }
    }
    return [...byName.values()]
        .map(s => {
            const rolls = rollsOf(s);
            return {
                ...s,
                rolls,
                allBattles: RIVALS.reduce((sum, k) => ({
                    won: sum.won + s.battles[k].won, lost: sum.lost + s.battles[k].lost,
                }), { won: 0, lost: 0 }),
                winRate: s.finished ? s.wins / s.finished : null,
                average: rolls ? FACES.reduce((sum, f) => sum + f * faceTotal(s, f), 0) / rolls : null,
            };
        })
        .sort((a, b) => b.wins - a.wins || (b.winRate || 0) - (a.winRate || 0) || b.badges - a.badges
            || a.name.localeCompare(b.name));
};

// Quién se lleva cada premio. Los empates salen todos; si nadie suma nada, el
// premio no se enseña.
export const awards = (stats, games) => {
    const best = (title, list, value, text, sign = 1) => {
        if (!list.length) return null;
        const top = Math.max(...list.map(p => sign * value(p)));
        if (sign > 0 && top <= 0) return null;
        const names = list.filter(p => sign * value(p) === top).map(p => p.name);
        return { title, names, text: text(sign * top) };
    };
    const count = (one, many) => (n) => `${n} ${n === 1 ? one : many}`;
    const rolled = stats.filter(p => p.rolls >= MIN_ROLLS);
    const average = (n) => `${n.toFixed(2)} de promedio`;

    const caught = new Map();
    for (const g of games) for (const p of g.players) for (const c of p.catches) {
        const entry = caught.get(c.pokedex) || { ...c, n: 0 };
        entry.n += 1;
        caught.set(c.pokedex, entry);
    }
    const favourite = [...caught.values()].sort((a, b) => b.n - a.n)[0];

    return [
        best('Más victorias', stats, p => p.wins, count('partida ganada', 'partidas ganadas')),
        best('Más derrotas', stats, p => p.losses, count('partida perdida', 'partidas perdidas')),
        best('Más puntos', stats, p => p.points, count('punto', 'puntos')),
        best('Más medallas', stats, p => p.badges, count('medalla', 'medallas')),
        best('Rey de los duelos', stats, p => p.battles.player.won, count('batalla ganada a otro jugador', 'batallas ganadas a otros jugadores')),
        best('El cazador', stats, p => p.catches, count('Pokémon', 'Pokémon')),
        best('El entrenador', stats, p => p.levels, count('nivel subido', 'niveles subidos')),
        best('Cliente del gimnasio', stats, p => p.gymLosses, count('derrota contra líderes', 'derrotas contra líderes')),
        best('El más suertudo', rolled, p => p.average, average),
        // Con uno solo sería a la vez el más suertudo y el más salado
        rolled.length > 1 ? best('El más salado', rolled, p => p.average, average, -1) : null,
        best('Más seises', stats, p => faceTotal(p, 6), count('seis', 'seises')),
        best('Más unos', stats, p => faceTotal(p, 1), count('uno', 'unos')),
        best('Más unos en batalla', stats, p => p.diceRolls.battle[1], count('uno', 'unos')),
        best('El más lento', stats, p => Math.round(p.timeSpent / p.games / 60), n => `${n} min por partida`),
        favourite && favourite.n > 1
            ? { title: 'Pokémon favorito', names: [favourite.name], text: `capturado ${favourite.n} veces` }
            : null,
    ].filter(Boolean);
};
