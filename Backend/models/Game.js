import { playerPlaces, playerPoints } from '../points.js';

class Game {
    constructor(id) {
        this.id = id;
        this.round = 0;
        this.players = [];
        this.rivals = [];
        this.time = 0;
        this.currentTurn = 0;
        // Cambia cada vez que el turno se mueve, adelante o atrás. Las pantallas
        // lo devuelven al pedir un cambio de turno; ver isStaleTurn.
        this.turnId = 0;
        this.currentView = 0;
        // Lo que salió en el dado de avance mientras se elige casilla, para que
        // /map lo anuncie: { playerId, die, flying, options }.
        this.movePreview = null;
        // Tokens boca arriba en el tablero: { [casilla]: pokedex }. Los que no
        // están aquí siguen boca abajo. Ver revealMapToken.
        this.mapTokens = {};
        this.battleOn = false;
        this.CurrentRival ={};
        this.weather = 'Normal';
        this.weatherTurns = 0;
        // 2 espacios de carta de campo. Cada slot: { id, owner } | null
        // owner es 'player' o 'rival' en las cartas de equipo, null en las globales.
        this.fieldMoves = [null, null];
        //Battle
        this.myPlayerPkm= [];
        this.myPlayerPkmAtk= [];
        this.myRivalPkm= [];
        this.myRivalPkmAtk= [];
        this.myPlayerTotal=0;
        this.myRivalTotal=0;
        // El "Extra" del desglose: item + cartas de campo + Orbe Tera. Lo calcula
        // la tablet (necesita el estado del Pokémon, que solo vive ahí) y viaja
        // pegado al total para que el espejo enseñe la misma cuenta.
        this.myPlayerExtra=0;
        this.myRivalExtra=0;
        this.myPlayerDice = 0;
        this.myRivalDice = 0;
        this.myPlayerDiceRows = [];
        this.myRivalDiceRows = [];
        this.myBonusFinal = 0;
        this.rivalBonusFinal = 0;
        this.myBonusAtk1 = 0;
        this.myBonusAtk2 = 0;
        this.myBonusAtk3 = 0;
        this.rivalBonusAtk1 = 0;
        this.rivalBonusAtk2 = 0;
        this.rivalBonusAtk3 = 0;
        this.battlePhase = 'PokemonSelection';
        this.battlePublic = false;
        // Qué grupo del equipo está mirando el jugador en la selección: equipo
        // normal o megas / G-Max. Solo lo consume el espejo del marcador, para
        // enseñar lo mismo que la tablet.
        this.simFormsView = false;
        this.generation = 1;
        this.pendingPurchases = [];
        this.purchaseHistory = [];
        this.stateHistory = [];
        this.levelHistory = [];
        this.paused = false;
        this.pausedAt = null;
        this.ended = false;
        this.winner = null;
        // Fechas de la partida en milisegundos: cuándo empezó, cuándo la ganó
        // alguien y cuándo se guardó por última vez.
        this.createdAt = null;
        this.endedAt = null;
        this.savedAt = null;
        this.badgeHistory = [];
        // Derrotas contra líderes:
        //   { round, timestamp, playerId, playerName, badge, gymName,
        //     reason, coinsLost, coinsAfter }
        // No va en `badgeHistory` a propósito: el 'lost' de ahí es el máster
        // QUITANDO una medalla, no un combate perdido. Aquí se apunta todo reto
        // de medalla que no acabó en victoria, sea porque al jugador se le cayó
        // el último Pokémon (`reason: 'wiped'`), porque salió del combate
        // (`'quit'`) o porque el turno pasó con el reto abierto (`'turnEnded'`).
        // Ver recordGymDefeat, aquí abajo. Lo consume la línea de tiempo de
        // /progress.
        this.gymHistory = [];
        // Pokémon que entran en un equipo: { round, timestamp, playerId,
        // playerName, pokedex, pokemonName }. Guarda el pokedex y no solo el
        // nombre porque la línea de tiempo pinta su sprite. Ver recordCatch en
        // playerController.
        this.catchHistory = [];
        // Combates resueltos, uno por cada tirada de dados:
        //   { round, timestamp, playerName, rivalName, kind, won }
        // `kind` es 'player', 'leader', 'wild' o 'event'. Contra otro jugador hay
        // una sola entrada, la de quien tenía el turno. Ver recordBattle.
        this.battleHistory = [];
        // Incursión Max en curso, o null. La lleva un solo jugador (el host) y
        // guarda el marcador acumulado de los cuatro combates. Vive aquí y no en
        // el SimPlayer para que el espejo del marcador la vea y para que
        // sobreviva a un refresco de la tablet. Ver los raid* de gameController.
        this.raid = null;
        // Horda en curso, o null. Mismo trato que la incursión: la lleva un solo
        // jugador y guarda el orden de combate y las victorias. Ver los horde*
        // de gameController.
        this.horde = null;
        // Combate de entrenador (1 o 2 rivales seguidos), o null. Ver los
        // trainerBattle* de gameController.
        this.trainerBattle = null;
        // Battle Royal en curso, o null. Cada Pokémon vivo del jugador con
        // token verde, azul, amarillo o rojo pelea su propio combate contra un
        // salvaje sorteado DE SU MISMO COLOR. Ver los royale* de gameController.
        this.royale = null;
        // Reto de frontera en curso, o null. Un solo combate contra un salvaje
        // del color de la frontera; guarda qué frontera se retó para poder
        // enseñar su recompensa al cerrar. Ver los frontierBattle* de
        // gameController.
        this.frontierBattle = null;
        // Descuento de la tienda que activa el máster, o null:
        //   { percent, turnsLeft, startedRound }
        // Dura UNA RONDA contada desde que se activa, no hasta el final de la
        // ronda en curso: se le dan tantos turnos como jugadores hay, de forma
        // que todos pasen una vez por la tienda barata. `nextTurn` los descuenta
        // y al llegar a cero el descuento se apaga solo.
        this.storeDiscount = null;
        // Espejo de eventos: lo que la tablet está enseñando ahora mismo en el
        // modal de un evento, para repetirlo en la tabla de /players. Es una
        // FOTO de solo lectura —color elegido, tipo, quién salió, en qué paso
        // va—, no estado de juego: nada de aquí manda sobre la partida, y
        // borrarlo no deshace nada. La tablet la va publicando con
        // /event-mirror; ver setEventMirror en gameController.
        //
        //   { hostId, hostName, event, status, color, type, main, vs, list, score }
        //
        // Los eventos de «toma una carta» (MT, Cristal Z, Orbe Tera) NO pasan
        // por aquí a propósito: son la mano del jugador y se juegan en privado.
        this.eventMirror = null;



    }

    // percent: 25 | 50 para activarlo, 0 (o nada) para volver a precios normales
    setStoreDiscount(percent) {
        const pct = Number(percent) || 0;
        if (!pct) {
            this.storeDiscount = null;
            return;
        }
        this.storeDiscount = {
            percent: pct,
            turnsLeft: Math.max(1, this.players.length),
            startedRound: this.round,
        };
    }

    // Punto ÚNICO donde se cierra un reto de medalla en derrota: apunta el
    // intento fallido, cobra el castigo (un tercio del dinero) y borra el reto
    // del jugador. Todo junto a propósito —hay tres caminos que llegan aquí
    // (equipo barrido, salir del combate, pasar de turno) y los tres tienen que
    // dejar exactamente el mismo rastro.
    //
    // Se ignora el aviso repetido del mismo jugador contra el mismo gimnasio en
    // la misma ronda: si vuelve a entrar y a caer sigue siendo el mismo intento,
    // y sobre todo el castigo no se cobra dos veces.
    //
    // Devuelve { recorded, coinsLost, coinsAfter }.
    recordGymDefeat(player, badge, gymName, reason = 'quit') {
        if (!player) return { recorded: false, coinsLost: 0, coinsAfter: 0 };
        if (!this.gymHistory) this.gymHistory = [];

        const numBadge = Number(badge) || null;
        const already = this.gymHistory.some(e =>
            e.playerId === player.id && e.round === this.round && e.badge === numBadge);
        if (already) {
            player.clearGymChallenge();
            return { recorded: false, coinsLost: 0, coinsAfter: player.coins };
        }

        const coinsLost = player.loseThirdOfCoins();
        this.gymHistory.push({
            round: this.round,
            timestamp: Date.now(),
            playerId: player.id,
            playerName: player.name,
            badge: numBadge,
            gymName: gymName || null,
            reason,
            coinsLost,
            coinsAfter: player.coins,
        });
        player.clearGymChallenge();
        return { recorded: true, coinsLost, coinsAfter: player.coins };
    }

    changeWeather(weather) {
        this.weather = weather;
        this.weatherTurns = 0;
    }

    setFieldMove(slot, id, owner) {
        if (slot !== 0 && slot !== 1) return;
        if (!this.fieldMoves) this.fieldMoves = [null, null];
        this.fieldMoves[slot] = id ? { id, owner: owner || null } : null;
    }

    clearFieldMoves() {
        this.fieldMoves = [null, null];
    }

    addPlayer(player) {
        console.log('adding player2 ' );
        this.players.push(player);
        // Lógica adicional para agregar Pokémon
    }
    addRival(rival) {
        this.rivals.push(rival);
        // Lógica adicional para agregar Pokémon
    }

    //Battle new features
    addMyPlayerPkm(pokemon) {
        this.myPlayerPkm.push(pokemon);
    }
    addMyPlayerPkmAtk(attack) {
        this.myPlayerPkmAtk.push(attack);
    }
    addMyRivalPkm(pokemon) {
        this.myRivalPkm.push(pokemon);
    }
    addMyRivalPkmAtk(attack) {
        this.myRivalPkmAtk.push(attack);
    }
    addMyPlayerTotal(total) {
        this.myPlayerTotal = total;
    }
    addMyRivalTotal(total) {
        this.myRivalTotal = total;
    }

    // El Pokémon que sube teracristalizado o dinamaxizado NO es el que está en el
    // equipo: la tablet le cambia los tipos (orbe) o los tres ataques (Max) al
    // vuelo, y de eso aquí solo llega el id. `form` trae justo esa diferencia y
    // se pega encima de la ficha real —id y pokedex mandan los de la ficha, que
    // es lo que apunta al Pokémon de verdad—. Sin esto el espejo pintaba la
    // forma base: tipos viejos, ataques viejos y sin aura.
    applyBattleForm(pkm, form) {
        if (!pkm || !form) return pkm;
        return { ...pkm, ...form, id: pkm.id, pokedex: pkm.pokedex };
    }

    setBattlePokemon(player, pokemon, form) {
        console.log('setting battle pokemon for ' + player);
         console.log('setting battle PokemonId ' + pokemon);
        if (player === 'MyPlayer') {
            const currentPlayer = this.players[this.currentTurn];
            const found = currentPlayer.pokemons.find(p => p.id === pokemon)
                || currentPlayer.megas.find(p => p.id === pokemon)
                || (currentPlayer.gmaxes || []).find(p => p.id === pokemon)
                // En incursión el atacante puede ser de otro jugador o un
                // salvaje de relleno: no está en el equipo del host, pero sí en
                // el equipo de la incursión.
                || (this.raid?.team || []).map(s => s.pokemon).find(p => p?.id === pokemon);
            this.addMyPlayerPkm(this.applyBattleForm(found, form));
        } else if (player === 'Rival') {
            // Igual que el jugador: el rival también puede sacar mega o G-Max
            // (duelo contra otro entrenador). Buscando solo en `pokemons` se
            // metía `undefined` y el espejo se quedaba sin rival.
            const r = this.CurrentRival;
            const found = r?.pokemons?.find(p => p.id === pokemon)
                || r?.megas?.find(p => p.id === pokemon)
                || r?.gmaxes?.find(p => p.id === pokemon);
            this.addMyRivalPkm(this.applyBattleForm(found, form));
        }
    }

    setBattleAttack(player, attack) {
        console.log('setting battle attack for ' + player);
         console.log('setting battle AttackId ' + attack);
        if (player === 'MyPlayer') {
            const currentPkm = this.myPlayerPkm[this.myPlayerPkm.length - 1];
            const found = [currentPkm?.attack1, currentPkm?.attack2, currentPkm?.attack3].find(a => a && a.id === attack);
            this.addMyPlayerPkmAtk(found);
        } else if (player === 'Rival') {
            const currentPkm = this.myRivalPkm[this.myRivalPkm.length - 1];
            const found = [currentPkm?.attack1, currentPkm?.attack2, currentPkm?.attack3].find(a => a && a.id === attack);
            this.addMyRivalPkmAtk(found);
        }
    }
    // `extra` es opcional: la pantalla de batalla del máster no tiene cartas de
    // campo ni items, así que ahí el desglose no lleva esa columna y cuenta 0.
    setBattleTotal(player, total, extra) {
        console.log('setting battle total for ' + player);
         console.log('setting battle Total ' + total);
        if (player === 'MyPlayer') {
            this.addMyPlayerTotal(total);
            this.myPlayerExtra = extra || 0;
        } else if (player === 'Rival') {
            this.addMyRivalTotal(total);
            this.myRivalExtra = extra || 0;
        }
    }

    setBattleDice(player, dice, rows) {
        if (player === 'MyPlayer') {
            this.myPlayerDice = dice;
            if (rows !== undefined) this.myPlayerDiceRows = rows;
        } else if (player === 'Rival') {
            this.myRivalDice = dice;
            if (rows !== undefined) this.myRivalDiceRows = rows;
        }
    }

    // Pasa los dados de la ronda al conteo del jugador en turno. Se llama justo
    // antes de limpiarlos y no con cada toque: así corregir una cara con ↺ no
    // cuenta dos veces. Los del rival no se cuentan, los tire quien los tire.
    countBattleDice() {
        const player = this.players[this.currentTurn];
        this.recordBattle(player);
        for (const face of this.myPlayerDiceRows || []) {
            if (player && face >= 1 && face <= 6) player.countDie('battle', face);
        }
        this.myPlayerDiceRows = [];
    }

    // Retar a un salvaje da la vuelta al token de la casilla donde está el
    // jugador. Solo cuenta el que tiene el turno: fuera de él se pelea de
    // práctica. No se mira si la casilla es de captura: solo esas pintan token.
    revealMapToken(player, pokedex) {
        if (!pokedex || !player?.mapNodeId || this.players[this.currentTurn] !== player) return;
        this.mapTokens[player.mapNodeId] = pokedex;
    }

    // El salvaje dejó su casilla (lo atraparon o dio un nivel) y en su sitio va
    // otro token boca abajo. Sin `pokedex` coincidente no era el de la casilla.
    replaceMapToken(player, pokedex) {
        const nodeId = player?.mapNodeId;
        if (nodeId && this.mapTokens[nodeId] === pokedex) delete this.mapTokens[nodeId];
    }

    // Apunta quién ganó la ronda que se cierra. Va con el conteo de dados y no en
    // la tablet por lo mismo: corregir una cara no cuenta dos veces. Hacen falta
    // los dados de los dos lados; un empate no lo gana nadie y no se apunta.
    recordBattle(player) {
        if (!player || !this.myPlayerDiceRows?.length || !this.myRivalDiceRows?.length) return;
        if (this.myPlayerTotal === this.myRivalTotal) return;
        this.battleHistory.push({
            round: this.round,
            timestamp: Date.now(),
            playerName: player.name,
            rivalName: this.CurrentRival?.name || null,
            kind: this.rivalKind(),
            won: this.myPlayerTotal > this.myRivalTotal,
        });
    }

    // Contra quién es el combate. La tablet marca al rival con el prefijo del id;
    // el máster pone directamente al jugador, o al líder con su medalla.
    rivalKind() {
        const rival = this.CurrentRival;
        const id = String(rival?.id || '');
        if (id.startsWith('SimPlayer-') || this.players.some(p => p.id === id)) return 'player';
        if (id.startsWith('SimLeader-') || rival?.badgeNum) return 'leader';
        if (id === 'Rival' || id.startsWith('SimRival-')) return 'wild';
        return 'event';
    }

    setBattleBonusFinal(player, bonus) {
        if (player === 'MyPlayer') this.myBonusFinal = bonus;
        else if (player === 'Rival') this.rivalBonusFinal = bonus;
    }

    setBattleBonuses(player, b1, b2, b3) {
        if (player === 'MyPlayer') {
            this.myBonusAtk1 = b1;
            this.myBonusAtk2 = b2;
            this.myBonusAtk3 = b3;
        } else if (player === 'Rival') {
            this.rivalBonusAtk1 = b1;
            this.rivalBonusAtk2 = b2;
            this.rivalBonusAtk3 = b3;
        }
    }

    toggleBattlePublic() {
        this.battlePublic = !this.battlePublic;
    }

    setBattlePhase(phase) {
        console.log('setting battle phase ' + phase);
        this.battlePhase = phase;
        // Elegidos los Pokémon ya hay combate: quien pelea antes de tirar el
        // dado de avance se queda donde está. Volver atrás desde la pantalla de
        // selección no cuenta.
        if (this.battlePublic && phase !== 'PokemonSelection' && this.players[this.currentTurn]) {
            this.players[this.currentTurn].foughtThisTurn = true;
        }
        // Cualquier fase que no sea la de tirar empieza sin dados en la mesa
        if (phase !== 'RollDice') {
            this.countBattleDice();
            this.myPlayerDice = 0;
            this.myRivalDice = 0;
            this.myRivalDiceRows = [];
        }
        if (phase === 'AttackSelection') {
            this.myPlayerTotal = 0;
            this.myRivalTotal = 0;
            this.myPlayerExtra = 0;
            this.myRivalExtra = 0;
        }
    }

    startSimMirror(playerId) {
        const isCurrentTurn = this.players[this.currentTurn]?.id === playerId;
        if (!isCurrentTurn) return;
        const player = this.players.find(p => p.id === playerId);
        if (!player?.simRival) return;
        this.countBattleDice();
        this.CurrentRival = player.simRival;
        this.battlePublic = true;
        this.battlePhase = 'PokemonSelection';
        this.simFormsView = false;
        // Manda el espejo de la batalla: el del evento ya cumplió (el montaje
        // era justo lo que enseñaba) y dejarlo puesto solo taparía el combate.
        this.eventMirror = null;
        this.myPlayerPkm = [];
        this.myRivalPkm = [];
        this.myPlayerPkmAtk = [];
        this.myRivalPkmAtk = [];
        this.myPlayerTotal = 0;
        this.myRivalTotal = 0;
        this.myPlayerExtra = 0;
        this.myRivalExtra = 0;
        this.myPlayerDice = 0;
        this.myRivalDice = 0;
        this.myPlayerDiceRows = [];
        this.myRivalDiceRows = [];
        this.myBonusFinal = 0;
        this.rivalBonusFinal = 0;
        this.myBonusAtk1 = 0;
        this.myBonusAtk2 = 0;
        this.myBonusAtk3 = 0;
        this.rivalBonusAtk1 = 0;
        this.rivalBonusAtk2 = 0;
        this.rivalBonusAtk3 = 0;
    }

    // Re-Match: se repite el combate con los mismos dos Pokémon, así que —a
    // diferencia de startSimMirror— `myPlayerPkm` y `myRivalPkm` se quedan
    // como están y la fase va directa a la selección de ataque. Los bonus por
    // tipo tampoco se tocan: dependen del cruce de los dos Pokémon, que es el
    // mismo, y nadie los va a volver a calcular en esta ronda.
    simRematch(playerId) {
        const isCurrentTurn = this.players[this.currentTurn]?.id === playerId;
        if (!isCurrentTurn) return;
        const player = this.players.find(p => p.id === playerId);
        if (!player?.simRival) return;
        this.CurrentRival = player.simRival;
        this.battlePublic = true;
        this.simFormsView = false;
        this.eventMirror = null;
        this.myPlayerPkmAtk = [];
        this.myRivalPkmAtk = [];
        this.myBonusFinal = 0;
        this.rivalBonusFinal = 0;
        // Deja en cero dados, totales y extras de la ronda
        this.setBattlePhase('AttackSelection');
    }

    // Reloj de turnos: mientras el juego está pausado el tiempo queda congelado
    // en el instante de la pausa, así cambiar de jugador con el crono parado no
    // suma ni resta segundos a nadie.
    turnClock() {
        return (this.paused && this.pausedAt) ? this.pausedAt : Date.now();
    }

    // Si la petición salió de una pantalla que veía otro turno. Pasa sin
    // internet: los toques repetidos llegan todos juntos al volver la conexión, y
    // solo el primero es un cambio de turno de verdad.
    isStaleTurn(turnId) {
        return turnId !== undefined && turnId !== this.turnId;
    }

    nextTurn() {
        this.turnId += 1;
        this.movePreview = null;
        // Antes de cambiar de jugador: los dados son de quien sale
        this.countBattleDice();

        const now = this.turnClock();

        if (this.players[this.currentTurn]) {
            this.players[this.currentTurn].endTurn(now);
            this.players[this.currentTurn].isMyTurn = false;
            this.players[this.currentTurn].turnTime(this.players[this.currentTurn].timeSpent);
                }

        this.currentTurn = (this.currentTurn + 1) % this.players.length;
        this.currentView = this.currentTurn;
        this.players[this.currentTurn].coins +=1;


        if (this.players[this.currentTurn]) {
            this.players[this.currentTurn].startTurn(now);
            this.players[this.currentTurn].isMyTurn = true;
            // Los eventos son una vez por turno: al entrar el jugador vuelven
            // a estar todos disponibles.
            this.players[this.currentTurn].resetTurnEvents();
            // Solo aquí y no en previousTurn: volver atrás para corregir algo no
            // debe regalar otra tirada a quien ya avanzó.
            this.players[this.currentTurn].resetTurnMove();
        }

        if (this.currentTurn === 0) {
            // Todos los jugadores han completado su turno, se terminó la ronda
            this.round +=1;
            console.log('ronda: ' +this.round );
            if (this.weather != "Normal"){
                this.weatherTurns +=1;
            }
        }

        // El descuento de la tienda se gasta por turnos, no por ronda cerrada:
        // así dura una vuelta entera desde donde se activó.
        if (this.storeDiscount) {
            this.storeDiscount.turnsLeft -= 1;
            if (this.storeDiscount.turnsLeft <= 0) this.storeDiscount = null;
        }

        this.battlePublic = false;
        this.battlePhase = 'PokemonSelection';
        // El espejo del evento es de la jugada de quien acaba de salir
        this.eventMirror = null;
        // Las cartas de campo se descartan al terminar la batalla
        this.clearFieldMoves();
        this.myPlayerPkm = [];
        this.myRivalPkm = [];
        this.myPlayerPkmAtk = [];
        this.myRivalPkmAtk = [];
        this.myPlayerTotal = 0;
        this.myRivalTotal = 0;
        this.myPlayerExtra = 0;
        this.myRivalExtra = 0;
        this.myPlayerDice = 0;
        this.myRivalDice = 0;
        this.myPlayerDiceRows = [];
        this.myRivalDiceRows = [];
        this.myBonusFinal = 0;
        this.rivalBonusFinal = 0;
        this.myBonusAtk1 = 0;
        this.myBonusAtk2 = 0;
        this.myBonusAtk3 = 0;
        this.rivalBonusAtk1 = 0;
        this.rivalBonusAtk2 = 0;
        this.rivalBonusAtk3 = 0;

    }

    previousTurn() {
        this.turnId += 1;
        this.movePreview = null;
        this.countBattleDice();
        const now = this.turnClock();

        if (this.currentTurn === 0) {
            this.players[this.currentTurn].coins -=1;
            this.players[this.currentTurn].endTurn(now);
            this.players[this.currentTurn].isMyTurn = false;
            this.currentTurn = this.players.length - 1;

        } else {
            // De lo contrario, simplemente retrocede un turno
            this.players[this.currentTurn].coins -=1;
            this.players[this.currentTurn].endTurn(now);
            this.players[this.currentTurn].isMyTurn = false;
            this.currentTurn -= 1;
        }
        this.players[this.currentTurn].endTurn(now);
        if (this.players[this.currentTurn]) {
            this.players[this.currentTurn].startTurn(now);
            this.players[this.currentTurn].isMyTurn = true;
            this.players[this.currentTurn].resetTurnEvents();
        }

        this.battlePublic = false;
        this.battlePhase = 'PokemonSelection';
        // El espejo del evento es de la jugada de quien acaba de salir
        this.eventMirror = null;
        // Las cartas de campo se descartan al terminar la batalla
        this.clearFieldMoves();
        this.myPlayerPkm = [];
        this.myRivalPkm = [];
        this.myPlayerPkmAtk = [];
        this.myRivalPkmAtk = [];
        this.myPlayerTotal = 0;
        this.myRivalTotal = 0;
        this.myPlayerExtra = 0;
        this.myRivalExtra = 0;
        this.myPlayerDice = 0;
        this.myRivalDice = 0;
        this.myPlayerDiceRows = [];
        this.myRivalDiceRows = [];
        this.myBonusFinal = 0;
        this.rivalBonusFinal = 0;
        this.myBonusAtk1 = 0;
        this.myBonusAtk2 = 0;
        this.myBonusAtk3 = 0;
        this.rivalBonusAtk1 = 0;
        this.rivalBonusAtk2 = 0;
        this.rivalBonusAtk3 = 0;

        // Simétrico a nextTurn: si se retrocede, el descuento recupera el turno
        if (this.storeDiscount) {
            this.storeDiscount.turnsLeft = Math.min(
                Math.max(1, this.players.length),
                this.storeDiscount.turnsLeft + 1
            );
        }

        if (this.currentTurn + 1 === this.players.length) {
            // Todos los jugadores han completado su turno, se terminó la ronda
            this.round -=1;
            console.log('ronda: ' +this.round );
            if (this.weather != "Normal"){
                this.weatherTurns -=1;
            }
        }
    }

    nextPlayerView() {
        this.currentView = (this.currentView + 1) % this.players.length;
    }

    prevPlayerView() {
        if (this.currentView === 0) {
            this.currentView = this.players.length - 1;
        } else {
            // De lo contrario, simplemente retrocede un turno
            this.currentView -= 1;
        }
    }

   

    calculatePoints() {
        this.players.forEach(player => { player.points = playerPoints(player); });
    }

    updatePlayerPositions() {
        const places = playerPlaces(this.players, this.ended ? this.winner : null);
        this.players.forEach(player => { player.position = places.get(player.id); });
    }

    wildBattleOn(Rival) {
        console.log('wildBattleON');
        this.CurrentRival =Rival;
        console.log('Rival added');
    }
    endWildBattle(){
        this.WildPokemon={};
       this.WildBattle=false;
    }

    setRival(rival,team){
        this.rival=rival;
        this.rivalPokemons = team;
    }
}



export default Game;