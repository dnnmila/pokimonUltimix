import Game from "./models/Game.js";
import Player from "./models/Player.js";
import Rival from "./models/Rival.js";
import Pokemons from "./models/Pokemons.js";
import Attacks from "./models/Attacks.js";

import { getIo } from "./socketIo.js"
import { hasSave, newGameId, readAllSaves, readSave, writeSave } from './saveStore.js';
import { summarizeGame } from './gameSummary.js';



let game = new Game(newGameId());

// Al cambiar de partida, la que se deja se guarda con lo último que pasó. Solo si
// ya tenía fichero: una que nadie llegó a jugar no merece salir en la lista.
const saveOutgoing = () => { if (hasSave(game.id)) saveGame(); };

export const initializeGame = () =>{
    saveOutgoing();
    game = new Game(newGameId());
    game.createdAt = Date.now();
    game.rivals = [new Rival("Rival", "Wild Pokemon")];
    return game;
};

export const setGameRivals = (rivalsFromDb) => {
    // Conserva el rival salvaje permanente y reemplaza el resto
    const wildRival = game.rivals.find(r => r.id === 'Rival') || new Rival("Rival", "Wild Pokemon");
    game.rivals = [wildRival, ...rivalsFromDb.map(r => new Rival(r.id, r.name))];
};



export const getGame = () => game;

export const getPlayerById = (playerId) => {
    return game.players.find(player => player.id === playerId);
};

export const getPokemonById = (playerId, pokemonId) => {
    // Primero encontramos el jugador por su ID
    const player = game.players.find(player => player.id === playerId);
    if (!player) {
        return null;  // Regresamos null si no encontramos al jugador
    }
    // Luego buscamos el pokemon por el identificador pokedex dentro del arreglo de pokemons del jugador
    return player.pokemons.find(pokemon => pokemon.pokedex === pokemonId);
};

export const getRivalrById = (rivalId) => {
    return game.rivals.find(rival => rival.id === rivalId);
};
/*export const updateGameAndNotify = (newState) => {
    // Actualiza solo las propiedades del juego
    for (const key in newState) {
        if (newState.hasOwnProperty(key)) {
            game[key] = newState[key];
        }
    }

    const io = getIo();
    io.emit('gameUpdated', game); // Notifica a los clientes
};*/

export const updateGameAndNotify = () => {
    const io = getIo();
    io.emit('gameUpdated', game); // Notifica a los clientes con el estado actualizado
};

function reconstructAttack(a) {
    if (!a) return a;
    return Object.assign(new Attacks(a.id, a.name, a.type, a.strength, a.effect, a.dice), a);
}

function reconstructPokemon(pkm) {
    if (!pkm) return pkm;
    const p = new Pokemons(
        pkm.id, pkm.pokedex, pkm.name, pkm.type1, pkm.type2, pkm.level,
        reconstructAttack(pkm.attack1), reconstructAttack(pkm.attack2), reconstructAttack(pkm.attack3),
        pkm.nextLevel, pkm.evolution, pkm.mega
    );
    Object.assign(p, pkm);
    return p;
}

// Devuelve si se pudo: el botón de guardar tiene que saberlo.
export const saveGame = () => {
    if (!game.players.length) return false;
    try {
        game.savedAt = Date.now();
        writeSave(game);
        console.log('Partida guardada en ronda ' + game.round);
        return true;
    } catch (error) {
        console.error('Error al guardar la partida:', error);
        return false;
    }
};

export const getSavedGames = (legendary) => readAllSaves().map(g => summarizeGame(g, legendary));

// La que se abre si no se dice cuál: la última que se quedó a medias
const latestSave = () => {
    const saves = readAllSaves();
    return saves.find(g => !g.ended) || saves[0] || null;
};

// Lee la última partida sin cargarla en memoria. La portada usa ya la lista
// entera (/saved-games); esto se queda para quien siga pidiendo /save-info.
export const getSaveInfo = () => {
    const saved = latestSave();
    return saved ? { exists: true, paused: !!saved.paused, ...summarizeGame(saved) } : { exists: false };
};

export const loadGame = (id) => {
    const saved = id ? readSave(id) : latestSave();
    if (!saved) throw new Error('No hay partidas guardadas');
    // Volver a abrir la misma es deshacer hasta lo último guardado: ahí no se
    // puede guardar antes, o no habría a dónde volver.
    if (saved.id !== game.id) saveOutgoing();

    const newGame = new Game(saved.id);
    Object.assign(newGame, saved);

    // El rato que la partida estuvo cerrada no es tiempo de turno de nadie: los
    // relojes se adelantan justo eso.
    const away = saved.savedAt ? Math.max(0, Date.now() - saved.savedAt) : 0;
    if (newGame.pausedAt) newGame.pausedAt += away;

    newGame.players = saved.players.map(p => {
        const player = new Player(p.id, p.name, p.turn);
        Object.assign(player, p);
        if (player.turnStartTime) player.turnStartTime += away;
        player.pokemons = (p.pokemons || []).map(reconstructPokemon);
        player.megas = (p.megas || []).map(reconstructPokemon);
        player.gmaxes = (p.gmaxes || []).map(reconstructPokemon);
        return player;
    });

    // Los rivales se restauran vacíos — loadGameController los recarga desde DB
    newGame.rivals = [new Rival("Rival", "Wild Pokemon")];

    if (saved.CurrentRival && saved.CurrentRival.id) {
        const restoredRival = newGame.rivals.find(r => r.id === saved.CurrentRival.id);
        if (restoredRival) {
            restoredRival.pokemons = (saved.CurrentRival.pokemons || []).map(reconstructPokemon);
            newGame.CurrentRival = restoredRival;
        }
    }

    newGame.myPlayerPkm = (saved.myPlayerPkm || []).map(reconstructPokemon);
    newGame.myRivalPkm = (saved.myRivalPkm || []).map(reconstructPokemon);
    newGame.myPlayerPkmAtk = (saved.myPlayerPkmAtk || []).map(reconstructAttack);
    newGame.myRivalPkmAtk = (saved.myRivalPkmAtk || []).map(reconstructAttack);

    game = newGame;
    return game;
};