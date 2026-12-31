// Cuentas de la pantalla de estadísticas, a partir de los resúmenes que devuelve
// /saved-games (ver Backend/gameSummary.js). Sin React: solo números.

const FACES = [1, 2, 3, 4, 5, 6];
const DICE = ['move', 'battle', 'capture'];
const RIVALS = ['player', 'leader', 'wild', 'event'];

// Con menos tiradas la media es casualidad y no suerte. Lo mismo con el porcentaje
// de batallas ganadas.
const MIN_ROLLS = 30;
const MIN_BATTLE_ROLLS = 15;
const MIN_CAPTURE_ROLLS = 5;
const MIN_BATTLES = 10;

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
const kindRolls = (player, kind) => FACES.reduce((sum, f) => sum + player.diceRolls[kind][f], 0);
// La suma de las caras: en el dado de avance, las casillas que dio para caminar
const kindSum = (player, kind) => FACES.reduce((sum, f) => sum + f * player.diceRolls[kind][f], 0);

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
                badges: 0, catches: 0, levels: 0, gymLosses: 0, timeSpent: 0, turns: 0, diceRolls: emptyRolls(),
                spent: 0, sold: 0, coinsLost: 0, faints: 0, legendaries: 0, place: null,
            });
            const s = byName.get(p.name);
            s.games += 1;
            if (game.ended) {
                s.finished += 1;
                // El podio no pierde: la derrota es del cuarto lugar para abajo
                if (p.place === 1) s.wins += 1;
                else if (p.place === 2) s.seconds += 1;
                else if (p.place === 3) s.thirds += 1;
                else s.losses += 1;
                s.points += p.points;
            }
            s.badges += p.badges;
            s.catches += p.catches.length;
            s.levels += p.levels;
            s.gymLosses += p.gymLosses;
            s.timeSpent += p.timeSpent;
            s.turns += p.turns;
            s.spent += p.spent;
            s.sold += p.sold;
            s.coinsLost += p.coinsLost;
            s.faints += p.faints.reduce((sum, f) => sum + f.n, 0);
            s.legendaries += p.catches.filter(c => c.legendary).length;
            // Solo dice algo cuando se mira una partida suelta
            s.place = p.place;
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
                turnTime: s.turns ? s.timeSpent / s.turns : null,
                winRate: s.finished ? s.wins / s.finished : null,
                average: rolls ? FACES.reduce((sum, f) => sum + f * faceTotal(s, f), 0) / rolls : null,
            };
        })
        .sort((a, b) => b.wins - a.wins || (b.winRate || 0) - (a.winRate || 0) || b.badges - a.badges
            || a.name.localeCompare(b.name));
};

const plural = (one, many) => (n) => `${n} ${n === 1 ? one : many}`;

const unique = (list) => [...new Set(list)];

// Los que más se repiten de una lista: { names, n }
const mostRepeated = (list) => {
    const times = new Map();
    list.forEach(x => times.set(x, (times.get(x) || 0) + 1));
    const n = Math.max(0, ...times.values());
    return { names: [...times.keys()].filter(x => times.get(x) === n), n };
};

// Partidas terminadas que ganó cada quien sin perder ninguna de las que jugó en medio
const winStreaks = (games) => {
    const run = new Map();
    const best = new Map();
    const inOrder = games.filter(g => g.ended).sort((a, b) => gameDate(a) - gameDate(b));
    for (const g of inOrder) for (const { name } of g.players) {
        run.set(name, g.winner === name ? (run.get(name) || 0) + 1 : 0);
        best.set(name, Math.max(best.get(name) || 0, run.get(name)));
    }
    return best;
};

// Quién se lleva cada premio, en grupos: [{ title, prizes: [{ title, names, text, players }] }].
// `players` es falso en los que gana un Pokémon o un líder. Los empates salen todos,
// salvo que empate la mesa entera: ahí no hay premio. Tampoco si nadie suma nada.
//
// `single` = una partida suelta. Quita los que solo tienen sentido con varias.
export const awards = (stats, games, single = false) => {
    const make = (title, winners, text) => {
        const names = unique(winners);
        if (!names.length || (stats.length > 1 && names.length === stats.length)) return null;
        return { title, names, text, players: true };
    };

    // El jugador que más (o menos, con sign = -1) suma en el periodo
    const best = (title, list, value, text, sign = 1) => {
        // Sin nadie con quien comparar, el mínimo no dice nada
        if (!list.length || (sign < 0 && list.length < 2)) return null;
        const top = Math.max(...list.map(p => sign * value(p)));
        if (sign > 0 && top <= 0) return null;
        return make(title, list.filter(p => sign * value(p) === top).map(p => p.name), text(sign * top));
    };

    // La mejor marca de una sola partida o de un solo Pokémon. Cada entrada trae
    // `player`, `n` y, si hace falta, `detail`: con qué lo logró.
    const record = (title, entries, text, { min = 1, sign = 1 } = {}) => {
        const valid = entries.filter(e => e.n >= min);
        if (!valid.length) return null;
        const top = Math.max(...valid.map(e => sign * e.n));
        const winners = valid.filter(e => sign * e.n === top);
        const details = unique(winners.map(e => e.detail).filter(Boolean));
        const shown = details.slice(0, 3).join(', ') + (details.length > 3 ? ` y ${details.length - 3} más` : '');
        return make(title, winners.map(e => e.player), (shown ? `${shown}: ` : '') + text(sign * top));
    };

    // Una entrada por jugador y partida, o varias si `pick` devuelve una lista
    const entries = (list, pick) => list.flatMap(g => g.players.flatMap(p =>
        [].concat(pick(p, g) ?? []).map(e => (typeof e === 'number' ? { n: e } : e))
            .map(e => ({ player: p.name, ...e }))));

    // Lo que ganan Pokémon o líderes. Con una sola vez no hay nada que celebrar.
    const repeated = (title, list, text, min = 2) => {
        const { names, n } = mostRepeated(list);
        if (n < min || names.length > 3) return null;
        return { title, names, text: text(n), players: false };
    };

    const ended = games.filter(g => g.ended);
    const rolled = stats.filter(p => p.rolls >= MIN_ROLLS);
    const fought = stats.filter(p => p.allBattles.won + p.allBattles.lost >= MIN_BATTLES);
    const battleRolled = stats.filter(p => kindRolls(p, 'battle') >= MIN_BATTLE_ROLLS);
    const captureRolled = stats.filter(p => kindRolls(p, 'capture') >= MIN_CAPTURE_ROLLS);
    const timed = stats.filter(p => p.timeSpent > 0);

    const average = (n) => `${n.toFixed(2)} de promedio`;
    const kindAverage = (kind) => (p) => kindSum(p, kind) / kindRolls(p, kind);
    const minutes = (p) => Math.round(p.timeSpent / p.games / 60);
    const minutesText = (n) => (single ? `${n} min en sus turnos` : `${n} min por partida`);
    const coins = plural('moneda', 'monedas');

    const streaks = winStreaks(games);
    const firsts = games.flatMap(g => {
        const early = g.players.filter(p => p.firstBadgeAt).sort((a, b) => a.firstBadgeAt - b.firstBadgeAt)[0];
        return early ? [early.name] : [];
    });
    const several = (make) => (single ? null : make());

    return [
        { title: 'La partida', prizes: [
            several(() => best('Más victorias', stats, p => p.wins, plural('partida ganada', 'partidas ganadas'))),
            several(() => best('Más derrotas', stats, p => p.losses, plural('partida perdida', 'partidas perdidas'))),
            several(() => record('Racha de campeón', stats.map(p => ({ player: p.name, n: streaks.get(p.name) || 0 })),
                n => `${n} partidas ganadas seguidas`, { min: 2 })),
            several(() => best('Siempre cerca', stats, p => p.seconds, plural('segundo lugar', 'segundos lugares'))),
            best('Más puntos', stats, p => p.points, plural('punto', 'puntos')),
            several(() => record('Mejor partida', entries(ended, p => p.points), n => `${n} puntos en una sola`)),
            best('Más medallas', stats, p => p.badges, plural('medalla', 'medallas')),
            best('El madrugador', stats, p => firsts.filter(n => n === p.name).length,
                n => (single ? 'ganó la primera medalla' : `${n} ${n === 1 ? 'vez' : 'veces'} con la primera medalla`)),
            several(() => record('Victoria más rápida', entries(ended, (p, g) => (g.winner === p.name ? g.round : null)),
                n => `en ${n} ${n === 1 ? 'ronda' : 'rondas'}`, { sign: -1 })),
            best('El más lento', timed, minutes, minutesText),
            best('El más rápido', timed, minutes, minutesText, -1),
        ] },
        { title: 'Batallas', prizes: [
            best('El peleador', stats, p => p.allBattles.won + p.allBattles.lost, plural('batalla', 'batallas')),
            best('El ganador', stats, p => p.allBattles.won, plural('batalla ganada', 'batallas ganadas')),
            best('Saco de boxeo', stats, p => p.allBattles.lost, plural('batalla perdida', 'batallas perdidas')),
            best('El más efectivo', fought, p => Math.round(100 * p.allBattles.won / (p.allBattles.won + p.allBattles.lost)),
                n => `ganó el ${n}% de sus batallas`),
            record('El imparable', entries(games, p => p.streak), n => `${n} batallas ganadas seguidas`, { min: 2 }),
            best('Rey de los duelos', stats, p => p.battles.player.won, plural('batalla ganada a otro jugador', 'batallas ganadas a otros jugadores')),
            best('Azote de los líderes', stats, p => p.battles.leader.won, plural('batalla ganada a líderes', 'batallas ganadas a líderes')),
            best('Terror de los salvajes', stats, p => p.battles.wild.won, plural('batalla ganada a salvajes', 'batallas ganadas a salvajes')),
            best('Cliente del gimnasio', stats, p => p.gymLosses, plural('derrota contra líderes', 'derrotas contra líderes')),
            best('Enfermería llena', stats, p => p.faints, plural('Pokémon debilitado', 'Pokémon debilitados')),
            repeated('El líder más temido', games.flatMap(g => g.players.flatMap(p => p.lostTo)),
                plural('reto ganado', 'retos ganados')),
        ] },
        { title: 'Pokémon', prizes: [
            best('El cazador', stats, p => p.catches, plural('Pokémon', 'Pokémon')),
            best('Cazador de legendarios', stats, p => p.legendaries, plural('legendario', 'legendarios')),
            best('El entrenador', stats, p => p.levels, plural('nivel subido', 'niveles subidos')),
            record('El consentido', entries(games, p => p.raised.map(r => ({ n: r.n, detail: r.name }))),
                n => `${n} niveles subidos`, { min: 2 }),
            record('El Pokémon más fuerte', entries(games, p => p.team.map(t => ({ n: t.level, detail: t.name }))),
                n => `nivel ${n}`),
            record('El equipo más fuerte', entries(games, p => p.team.reduce((sum, t) => sum + t.level, 0)),
                plural('nivel entre todos', 'niveles entre todos')),
            record('El más golpeado', entries(games, p => p.faints.map(f => ({ n: f.n, detail: f.name }))),
                n => `debilitado ${n} veces`, { min: 2 }),
            repeated('Pokémon favorito', games.flatMap(g => g.players.flatMap(p => p.catches.map(c => c.name))),
                n => `capturado ${n} veces`),
        ] },
        { title: 'Dinero', prizes: [
            best('El comprador', stats, p => p.spent, n => `gastó ${coins(n)}`),
            best('El vendedor', stats, p => p.sold, n => `ganó ${coins(n)} vendiendo`),
            record('El capricho', entries(games, p => (p.priciest ? { n: p.priciest.price, detail: p.priciest.item } : null)), coins),
            // A medias todavía se pueden gastar
            record('El ahorrador', entries(ended, p => p.coins), n => `terminó con ${coins(n)}`),
            best('Patrocinador de líderes', stats, p => p.coinsLost, n => `perdió ${coins(n)} en gimnasios`),
        ] },
        { title: 'Dados', prizes: [
            best('El más suertudo', rolled, p => p.average, average),
            best('El más salado', rolled, p => p.average, average, -1),
            best('Más seises', stats, p => faceTotal(p, 6), plural('seis', 'seises')),
            best('Más unos', stats, p => faceTotal(p, 1), plural('uno', 'unos')),
            best('Más unos en batalla', stats, p => p.diceRolls.battle[1], plural('uno', 'unos')),
            best('Suerte en batalla', battleRolled, kindAverage('battle'), average),
            best('Mano de atrapador', captureRolled, kindAverage('capture'), n => `${average(n)} al capturar`),
            best('Correcaminos', stats, p => kindSum(p, 'move'), n => `${n} casillas con el dado`),
            best('El que más tira', stats, p => p.rolls, plural('dado', 'dados')),
        ] },
    ]
        .map(group => ({ ...group, prizes: group.prizes.filter(Boolean) }))
        .filter(group => group.prizes.length);
};
