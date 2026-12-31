import React, { useEffect, useMemo, useState } from 'react';
import { getTrainerImage } from '../data/trainers';
import { getLeaderPortrait, getLeaderCardImg } from '../data/leaders';
import { typeColor, typeLabel } from '../pokemonTypes';
import PokemonName from './PokemonName';
import MusicPlayer from './MusicPlayer';
import ModalBattleForm from './modals/ModalBattleForm';
import MaxMoveCards from './MaxMoveCards';
import { formsFor, togglesFor, baseOf } from '../data/battleForms';
import imgDynamax from '../images/dinamax.png';
import imgTeraOrb from '../images/store/chart/TeraOrb.png';
import { displayName, nameTitle } from '../moteName';
import pokeBall from '../images/Poke_Ball.png';

// Los require dinámicos lanzan cuando el archivo no está y esta pantalla se
// repinta con cada evento del socket, así que todos pasan por aquí.
const tryRequire = (fn) => { try { return fn(); } catch { return null; } };

const pokemonArt = (pokedex) => (pokedex ? tryRequire(() => require(`../images/POKEMON/${pokedex}.png`)) : null);
// La variante shiny (0442s) no tiene token propio: es el mismo que el normal
const tokenArt   = (pokedex) => (pokedex
    ? tryRequire(() => require(`../images/tokens_ultimix/${pokedex}.png`))
        || tryRequire(() => require(`../images/tokens_ultimix/${pokedex.replace(/s$/, '')}.png`))
    : null);
const leaderArt  = (pokedex, gen) => (pokedex ? tryRequire(() => require(`../images/Leaders${gen}/${pokedex}.png`)) : null);

// Las medallas 9 y 10 —Alto Mando y Campeón— son las mismas en toda generación
const badgeArt = (gen, num) =>
    (num === 9  ? tryRequire(() => require('../images/badges/elite.png'))   :
     num === 10 ? tryRequire(() => require('../images/badges/campion.png')) : null)
    || tryRequire(() => require(`../images/badges/badges${gen}/badge${num}.webp`))
    || tryRequire(() => require(`../images/badges/badge${num}.png`));

const getTypeIcon = (type) => tryRequire(() => require(`../images/Types/${type}.png`));

// Rejilla 2x2 de tipos del botón de la tabla, igual que en el setup
const TYPE_FAB = ['FIRE', 'WATER', 'GRASS', 'ELECTRIC'];

// Un POKEDEX así no es un Pokémon del catálogo, es la carta de un entrenador
const LEADER_PREFIXES = ['gym', 'Riv'];

// Especies de líder que no se pueden resolver por nombre contra el catálogo de
// `/pokemon-list`: o vienen mal escritas en `pokemonsLeaders` (Mr.Mine) o
// sencillamente no están en la tabla `pokemons` (no tienen carta propia en el
// juego). El sprite sí existe en images/POKEMON con su número nacional, así que
// basta con apuntarlo aquí. La clave va normalizada por `nameKey`.
const DEX_FIX = {
    mrmine:    '0122',  // "Mr.Mine" en la DB de líderes; el catálogo dice "Mr. Mime"
    // Gen 3
    torkoal:   '0324',
    spinda:    '0327',
    pelipper:  '0279',
    lunatone:  '0337',
    solrock:   '0338',
    whiscash:  '0340',
    claydol:   '0344',
    wailmer:   '0320',
    beautifly: '0267',
    skitty:    '0300',
    tropius:   '0357',
    // Gen 4
    cherubi:   '0420',
    quagsire:  '0195',
    drifblim:  '0426',
    // Gen 5
    patrat:    '0504',
    lillipup:  '0506',
    stoutland: '0508',
    simisage:  '0512',
    musharna:  '0518',
    swoobat:   '0528',
    leavanny:  '0542',
    dwebble:   '0557',
    sigilyph:  '0561',
    minccino:  '0572',
    swanna:    '0581',
    emolga:    '0587',
    jellicent: '0593',
    mienshao:  '0620',
};

/**
 * Selección de combatientes en una sola pantalla: arriba el rival y abajo tú,
 * y cada banda con la misma forma — el entrenador de cuerpo entero a la
 * izquierda y su equipo a la derecha. Antes eran dos pantallas encadenadas
 * (mi Pokémon → Pokémon del rival) y nada se veía junto, que es justo lo que
 * hace falta para decidir el emparejamiento.
 *
 * Con `readOnly` el mismo componente sirve de espejo en el marcador del máster:
 * no se toca nada, las elecciones llegan por props y se pintan marcadas. Se
 * reutiliza a propósito en vez de copiar el diseño, para que retocarlo aquí lo
 * arregle en los dos sitios.
 */
const SimBattleSelect = ({
    player,
    rival,
    generation = 1,
    pokemonList = [],
    badgeNum = null,
    isMyTurn = false,
    readOnly = false,
    selectedMine = null,
    selectedTheirs = null,
    // Rival impuesto: contra un líder no se elige a quién sacas enfrente, sale
    // el que le toque de su equipo (ver `leaderIdx` en SimPlayer). Con esto
    // puesto, tocar un Pokémon del rival solo enseña su carta.
    fixedTheirs = null,
    // Cuántos del equipo rival ya han caído, para tacharlos en la fila
    beaten = 0,
    onConfirm,
    onBack,
    onOpenTypeChart,
    onOpenRules,
    onNextTurn,
    onPreview,
}) => {
    const isWild   = rival.name === 'Wild Pokemon';
    const isPlayer = (rival.id || '').startsWith('SimPlayer-');
    const isLeader = (rival.id || '').startsWith('SimLeader-');

    // Solo el equipo: las megas y los G-Max se eligen al tocar a su Pokémon, y
    // Dynamax y Tera con los botones de abajo (ver data/battleForms)
    const rivalTeam = rival.pokemons || [];
    const myTeam    = player.pokemons || [];

    const [mineLocal, setMineLocal] = useState(null);
    // Contra un salvaje solo hay un rival posible: se da por elegido y la
    // pantalla se reduce a escoger con quién le respondes.
    const [theirsLocal, setTheirsLocal] = useState(isWild ? (rivalTeam[0] || null) : null);
    // Carta ampliada a pantalla completa, para leerle bien los ataques:
    // { src, round }. `round` es para el token, que es redondo y no una carta
    const [zoomCard, setZoomCard] = useState(null);

    // De qué lado está abierta la pregunta de la forma: 'mine', 'theirs' o null
    const [formPick, setFormPick] = useState(null);

    // Carta que se enseña del lado del rival. Por defecto la del que va a
    // pelear; con el rival impuesto, tocar cualquiera de los suyos cambia solo
    // esto —mirar su carta no cambia contra quién peleas—.
    const [rivalPeek, setRivalPeek] = useState(null);

    // En el espejo las elecciones no son del componente: vienen de la partida.
    // El salvaje es la excepción: no se elige, así que se da por puesto igual
    // que en la tablet en vez de quedarse en "todavía no ha elegido".
    const mine   = readOnly ? selectedMine : mineLocal;
    const theirs = readOnly
        ? (selectedTheirs || (isWild ? rivalTeam[0] : null) || null)
        : (fixedTheirs || theirsLocal);
    const peeked = (!readOnly && rivalPeek) || theirs;

    // De cada lado: el Pokémon del equipo, sus formas con token propio y los
    // interruptores del que pelea. El rival va sin Tera: el orbe es de su
    // Pokémon y lo declara en su tablet.
    const mineBase      = baseOf(player, mine);
    const theirsBase    = baseOf(rival, theirs);
    const mineForms     = formsFor(player, mineBase);
    const theirsForms   = isPlayer ? formsFor(rival, theirsBase) : [];
    const mineToggles   = togglesFor(player, mineBase, mine);
    const theirsToggles = isPlayer ? togglesFor(rival, theirsBase, theirs, { tera: false }) : [];

    // Lo que se guarda es el Pokémon tal y como sube, ya en su forma: a partir
    // de aquí la batalla no sabe si venía de una piedra, un orbe o una ficha.
    const setMine = (fighter) => {
        setMineLocal(fighter);
        if (onPreview) onPreview('MyPlayer', fighter);
    };

    // Tocar al que ya está elegido no le quita la forma: vuelve a preguntar
    const pickMine = (pkm) => {
        if (readOnly) return;
        if (mineBase?.id !== pkm.id) setMine(pkm);
        if (formsFor(player, pkm).length > 1) setFormPick('mine');
    };

    // El rival impuesto no se toca, así que nadie avisaba al espejo del máster
    // de quién sale: se publica en cuanto se sabe, sin esperar a un toque.
    useEffect(() => {
        if (readOnly || !fixedTheirs || !onPreview) return;
        onPreview('Rival', fixedTheirs);
    }, [fixedTheirs?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    const setTheirs = (fighter) => {
        setTheirsLocal(fighter);
        if (onPreview) onPreview('Rival', fighter);
    };

    const pickTheirs = (pkm) => {
        if (readOnly || isWild) return;
        // Con rival impuesto el toque es solo para mirar la carta
        if (fixedTheirs) return setRivalPeek(pkm);
        if (theirsBase?.id !== pkm.id) setTheirs(pkm);
        if (isPlayer && formsFor(rival, pkm).length > 1) setFormPick('theirs');
    };

    // Los Pokémon del líder llegan con POKEDEX de carta (gym1_1), no con el del
    // Pokémon, así que el sprite real se busca por nombre en el catálogo.
    // Se compara sin puntos ni espacios: "Mr. Mime" y "Mr.Mime" son el mismo.
    // Un nombre puede tener varios POKEDEX en el catálogo: hay especies con
    // variante sufijada que comparte nombre (Spiritomb sale como 0442 y 0442s,
    // reservado para el shiny). Se guardan todos y se pone delante el POKEDEX
    // sin sufijo, que es la forma que le toca a un Pokémon de líder: buscando
    // solo por nombre no hay manera de saber si el suyo era una variante.
    const nameKey = (s) => (s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const plainDex = (dex) => /^\d+$/.test(dex || '');

    const dexByName = useMemo(() => {
        const map = {};
        pokemonList.forEach(p => {
            const k = nameKey(p.name);
            (map[k] || (map[k] = [])).push(p.pokedex);
        });
        Object.values(map).forEach(list =>
            list.sort((a, b) => (plainDex(b) ? 1 : 0) - (plainDex(a) ? 1 : 0)));
        return map;
    }, [pokemonList]);

    const spriteByName = (name) => {
        for (const dex of dexByName[nameKey(name)] || []) {
            const img = pokemonArt(dex);
            if (img) return img;
        }
        return null;
    };

    // Devuelve además de dónde salió la imagen: unas pocas especies de líder no
    // están en el catálogo de Pokémon (no tienen carta propia en el juego) y ahí
    // se cae a la carta del líder, que se encuadra distinto por ser vertical.
    const artInfo = (pkm) => {
        const key = nameKey(pkm.name);
        const sprite = pokemonArt(pkm.pokedex)
            || spriteByName(pkm.name)
            || pokemonArt(DEX_FIX[key]);
        if (sprite) return { src: sprite, isCard: false };
        // `tokens_ultimix` no está separado por generación y guarda las cartas de
        // líder de Kanto con el mismo nombre (gym1_1 es Brock/Geodude). Para un
        // Pokémon de líder hay que ir a Leaders<gen>, o cualquier generación que
        // no sea la 1 acabaría enseñando a Brock.
        if (!LEADER_PREFIXES.some(p => (pkm.pokedex || '').startsWith(p))) {
            const token = tokenArt(pkm.pokedex);
            if (token) return { src: token, isCard: false };
        }
        return { src: leaderArt(pkm.pokedex, generation), isCard: true };
    };

    const artOf = (pkm) => artInfo(pkm).src;

    // La carta física, que es donde se leen los ataques: rectangular para los
    // Pokémon de líder, y el token redondo de siempre para el resto.
    const cardOf = (pkm) => (pkm ? leaderArt(pkm.pokedex, generation) || tokenArt(pkm.pokedex) : null);

    const isRoundCard = (pkm) => !leaderArt(pkm.pokedex, generation);

    // Figura grande del rival, estilo arcade: el líder de cuerpo entero. Contra un
    // salvaje no hay entrenador, así que la figura es el propio Pokémon.
    const firstRivalDex = rival.pokemons?.[0]?.pokedex;
    const rivalFigure = isWild
        ? (rivalTeam[0] ? artOf(rivalTeam[0]) : pokeBall)
        : isPlayer
            ? getTrainerImage(rival.name)
            : (getLeaderPortrait(firstRivalDex, rival.name, generation)
                || getLeaderCardImg(firstRivalDex, generation));

    // El número de medalla se queda puesto hasta volver al menú, así que solo
    // vale si el rival de ahora es de verdad un líder; si no, un salvaje escaneado
    // justo después de un gimnasio saldría anunciado como reto de gimnasio.
    const gymBadge = isLeader && badgeNum !== null ? badgeNum : null;

    // Las medallas 9 y 10 no salen de un gimnasio: llamarlas así confundiría
    const title = gymBadge === 10 ? 'Combate por el título'
        : gymBadge === 9 ? 'Reto del Alto Mando'
        : gymBadge !== null ? 'Reto de gimnasio'
        : isPlayer ? 'Duelo de entrenadores'
        : isWild   ? 'Encuentro salvaje'
        : 'Batalla';

    const rivalRole = gymBadge === 10 ? 'Campeón'
        : gymBadge === 9 ? 'Alto Mando'
        : gymBadge !== null ? `Líder · Gimnasio ${gymBadge}`
        : isPlayer ? 'Entrenador'
        : isWild   ? 'Pokémon salvaje'
        : 'Rival';

    const badgeImg = gymBadge !== null ? badgeArt(generation, gymBadge) : null;
    const ready = Boolean(mine && theirs);

    // ── Círculo del equipo rival ────────────────────────────────────────────
    const renderOrb = (pkm, i) => {
        const chosen = theirsBase?.id === pkm.id;
        // El elegido se pinta ya en la forma con la que sube
        const shown = chosen ? theirs : pkm;
        const art = artInfo(shown);
        // Ya derrotado: contra un líder se pelea en orden, así que los que
        // quedan detrás del que sale son los que ya han caído.
        const down   = pkm.state === 'Dead' || (Boolean(fixedTheirs) && i < beaten);
        const peeking = Boolean(fixedTheirs) && !chosen && peeked?.id === pkm.id;
        return (
            <div key={pkm.id || `${pkm.name}-${i}`}
                 className={`sbs-orb ${chosen ? 'sbs-orb--chosen' : ''} ${down ? 'sbs-orb--dead' : ''} ${peeking ? 'sbs-orb--peek' : ''}`}
                 style={{ '--pkm-type': typeColor(shown.type1) }}
                 title={readOnly ? nameTitle(pkm)
                     : fixedTheirs ? `Ver la carta de ${displayName(pkm)}`
                     : `Elegir a ${displayName(pkm)}`}
                 onClick={() => pickTheirs(pkm)}>
                <div className={`sbs-orb-disc ${art.isCard ? 'sbs-orb-disc--card' : ''}`}
                     style={art.src ? { backgroundImage: `url(${art.src})` } : {}}>
                    <span className="sbs-orb-lvl">{shown.totalLevel}</span>
                    {pkm.status !== 'Normal' && (
                        <span className={`status_pokemon sbs-orb-status ${pkm.status}`} />
                    )}
                    {chosen  && <span className="sbs-orb-tag">{fixedTheirs ? 'Sale' : 'Elegido'}</span>}
                    {!chosen && down && <span className="sbs-orb-tag sbs-orb-tag--down">Derrotado</span>}
                </div>
                <PokemonName pkm={shown} as="div" className="sbs-orb-name" />
                <div className="sbs-orb-types">
                    <span style={{ backgroundColor: typeColor(shown.type1) }}>{typeLabel(shown.type1)}</span>
                    {shown.type2 && shown.type2 !== 'NONE' && (
                        <span style={{ backgroundColor: typeColor(shown.type2) }}>{typeLabel(shown.type2)}</span>
                    )}
                </div>
            </div>
        );
    };

    // ── Tarjeta del equipo propio ───────────────────────────────────────────
    const renderCard = (pkm, i) => {
        const chosen = mineBase?.id === pkm.id;
        // El elegido se pinta ya en la forma con la que sube
        const shown = chosen ? mine : pkm;
        const art = artOf(shown);
        // Dynamax no se anuncia, lo tendrían todos: solo se marca si va activo
        const chips = [
            ...formsFor(player, pkm).slice(1),
            ...togglesFor(player, pkm, shown).filter(t => t.kind === 'tera' || t.on),
        ];
        const isDead = pkm.state === 'Dead';
        return (
            <div key={pkm.id || `${pkm.name}-${i}`}
                 className={`sbs-card ${chosen ? 'sbs-card--chosen' : ''} ${isDead ? 'sbs-card--dead' : ''}`}
                 style={{ '--pkm-type': typeColor(shown.type1) }}
                 title={isDead ? `${displayName(pkm)} está debilitado`
                              : readOnly ? nameTitle(pkm) : `Elegir a ${displayName(pkm)}`}
                 onClick={() => pickMine(pkm)}>
                <div className="sbs-card-top">
                    <span className="sbs-card-lvl">{shown.totalLevel}</span>
                    {pkm.status !== 'Normal' && (
                        <span className={`status_pokemon sbs-card-status ${pkm.status}`} />
                    )}
                </div>
                <div className="sbs-card-art" style={art ? { backgroundImage: `url(${art})` } : {}}>
                    {isDead && <span className="sbs-card-ko">KO</span>}
                </div>
                <PokemonName pkm={shown} as="div" className="sbs-card-name" />
                <div className="sbs-card-types">
                    <i style={{ backgroundColor: typeColor(shown.type1) }} />
                    {shown.type2 && shown.type2 !== 'NONE' && (
                        <i style={{ backgroundColor: typeColor(shown.type2) }} />
                    )}
                </div>
                {/* Con qué más puede subir: hay que verlo ANTES de elegir */}
                {chips.length > 0 && (
                    <div className="sbs-card-forms">
                        {chips.map(f => (
                            <span key={f.id || f.kind} className={`sbs-card-form sbs-card-form--${f.kind}`}
                                  style={f.kind === 'tera' ? { backgroundColor: typeColor(pkm.teraType) } : {}}>
                                {f.label}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        );
    };

    // ── Con qué forma sube, en la barra de abajo ────────────────────────────
    const renderFormBtns = (side) => {
        const [forms, toggles, fighter, set] = side === 'mine'
            ? [mineForms, mineToggles, mine, setMine]
            : [theirsForms, theirsToggles, theirs, setTheirs];
        if (forms.length < 2 && toggles.length === 0) return null;
        return (
            <div className="sbs-form-btns">
                {forms.length > 1 && (
                    <div className="sbs-form-btn" title="Cambiar la forma con la que sube"
                         onClick={() => setFormPick(side)}>
                        {(forms.find(f => f.id === fighter.id) || forms[0]).label} <u>Cambiar</u>
                    </div>
                )}
                {toggles.map(t => (
                    <div key={t.kind} className={`sbs-form-btn sbs-form-btn--toggle ${t.on ? 'is-on' : ''}`}
                         title={t.on ? `Quitar ${t.label}` : `Subir con ${t.label}`}
                         onClick={() => set(t.fighter)}>
                        <img src={t.kind === 'dynamax' ? imgDynamax : imgTeraOrb} alt="" /> {t.label}
                    </div>
                ))}
            </div>
        );
    };

    return (
        <div className={`sbs ${readOnly ? 'sbs--mirror' : ''}`}>
            {/* ── Barra superior: volver + título + herramientas ─────────────
                En el espejo no hay nada que pulsar, así que solo queda el rótulo */}
            <header className="sbs-topbar">
                {!readOnly && (
                    <div className="sbs-back" title="Volver al menú" onClick={onBack}>←</div>
                )}
                <div className="sbs-title">
                    <span className="sbs-title-main">{title}</span>
                    <span className="sbs-title-sub">
                        {readOnly ? 'Eligiendo combatientes'
                            : (isWild || fixedTheirs) ? 'Elige tu Pokémon'
                            : 'Elige de ambos lados'}
                    </span>
                </div>

                {!readOnly && (
                <div className="sbs-tools">
                    <div className="sbs-tool sbs-tool--types" title="Tabla de tipos" onClick={onOpenTypeChart}>
                        {/* Mismas clases que el botón flotante: la rejilla 2x2 ya está resuelta */}
                        <div className="type-chart-fab-grid">
                            {TYPE_FAB.map(t => {
                                const img = getTypeIcon(t);
                                return <div key={t} className="type-chart-fab-type"
                                            style={img ? { backgroundImage: `url(${img})` } : {}} />;
                            })}
                        </div>
                    </div>
                    <div className="sbs-tool sbs-tool--help" title="Guía de efectos" onClick={onOpenRules}>?</div>
                    {/* El mismo reproductor del home y de la batalla: el audio
                        es compartido, así que al entrar aquí desde Change
                        Pokemon o Re-Match la música sigue sonando */}
                    <MusicPlayer variant="square" />
                    {isMyTurn && (
                        <div className="sbs-tool sbs-tool--turn" title="Siguiente turno" onClick={onNextTurn}>→|</div>
                    )}
                </div>
                )}
            </header>

            {/* ── Lado del rival ────────────────────────────────────────────
                A la izquierda la carta del Pokémon elegido (ahí se leen sus
                ataques, que es lo que hay que mirar para planear); a la derecha
                el líder y, a su derecha, su equipo. */}
            <section className="sbs-side sbs-side--rival">
                <div className="sbs-cardview">
                    {peeked && cardOf(peeked) ? (
                        <img className={`sbs-cardview-img ${isRoundCard(peeked) ? 'sbs-cardview-img--round' : ''}`}
                             src={cardOf(peeked)}
                             alt={peeked.name}
                             title="Toca para ver la carta en grande"
                             onClick={() => setZoomCard({ src: cardOf(peeked), round: isRoundCard(peeked) })} />
                    ) : (
                        <div className="sbs-cardview-empty">
                            {readOnly
                                ? <>{displayName(rival)} todavía<br />no ha elegido</>
                                : <>Toca un Pokémon de {displayName(rival)}<br />para ver su carta</>}
                        </div>
                    )}
                    {!readOnly && theirs?.dynamaxActive && <MaxMoveCards pkm={theirsBase} />}
                </div>

                <div className="sbs-lineup">
                    <div className={`sbs-figure ${isWild ? 'sbs-figure--wild' : ''}`}>
                        <div className="sbs-figure-art"
                             style={rivalFigure ? { backgroundImage: `url(${rivalFigure})` } : {}} />
                        {badgeImg && (
                            <div className="sbs-badge" title={`Medalla ${gymBadge}`}
                                 style={{ backgroundImage: `url(${badgeImg})` }} />
                        )}
                        <div className="sbs-plate">
                            {/* En un salvaje "Wild Pokemon" no dice nada que no
                                diga ya el rótulo de abajo: mejor su nombre */}
                            <span className="sbs-plate-name">
                                {isWild ? (displayName(rivalTeam[0]) || rival.name) : displayName(rival)}
                            </span>
                            <span className="sbs-plate-role">{rivalRole}</span>
                        </div>
                    </div>

                    {/* Contra un salvaje el círculo sobra: es un solo Pokémon, ya
                        viene elegido, y entre la figura grande y su carta se ve
                        de sobra. Solo se pintan los círculos cuando hay que elegir. */}
                    {!isWild && (
                        <div className={`sbs-orbs ${rivalTeam.length > 4 ? 'sbs-orbs--dense' : ''}`}
                             style={{ '--orb-cols': Math.min(rivalTeam.length || 1, 4) }}>
                            {rivalTeam.length > 0
                                ? rivalTeam.map((pkm, i) => renderOrb(pkm, i))
                                : <div className="sbs-empty">Este rival no tiene Pokémon</div>}
                        </div>
                    )}
                </div>
            </section>

            {/* ── Lado del jugador ──────────────────────────────────────────
                Misma forma que la banda del rival, en espejo: tu entrenador de
                cuerpo entero a la izquierda y tu equipo a la derecha. Antes tu
                lado era un círculo pequeño en una cabecera y una fila de
                tarjetas debajo, lo que dejaba la pantalla descompensada — el
                rival tenía figura de arcade y tú un avatar de lista. */}
            <section className="sbs-side sbs-side--mine">
                {/* El token del que elegiste, justo debajo de la carta del rival
                    para comparar ataques: en la mesa los tokens se pierden. El
                    hueco está siempre, aunque no haya nadie elegido, para que
                    las tarjetas no se muevan bajo el dedo al tocar una.
                    En el espejo no va: allí las tarjetas necesitan el ancho. */}
                {!readOnly && (
                    <div className="sbs-token">
                        {mine && tokenArt(mine.pokedex) ? (
                            <img className={`sbs-token-img ${mine.dynamaxActive ? 'is-dyna' : ''}`}
                                 src={tokenArt(mine.pokedex)}
                                 alt={mine.name}
                                 title="Toca para ver el token en grande"
                                 onClick={() => setZoomCard({ src: tokenArt(mine.pokedex), round: true })} />
                        ) : (
                            <div className="sbs-cardview-empty">
                                {mine
                                    ? <>{displayName(mine)}<br />no tiene imagen de token</>
                                    : <>Toca un Pokémon<br />para ver su token</>}
                            </div>
                        )}
                    </div>
                )}

                {/* Dinamaxizado, lo que hay que leer son sus ataques nuevos: ocupan
                    el sitio de tu figura, pegados al token */}
                {!readOnly && mine?.dynamaxActive ? <MaxMoveCards pkm={mineBase} /> : (
                <div className="sbs-figure sbs-figure--me">
                    {/* La figura entera, no el recorte de avatar: aquí se pinta
                        con `contain` y hay sitio de sobra para la escena */}
                    <div className="sbs-figure-art"
                         style={{ backgroundImage: `url(${getTrainerImage(player.name)})` }} />
                    <div className="sbs-plate sbs-plate--me">
                        <span className="sbs-plate-name">{displayName(player)}</span>
                        <span className="sbs-plate-role">
                            Tu equipo
                        </span>
                    </div>
                </div>
                )}

                <div className="sbs-mine-team">
                    <div className="sbs-cards"
                         style={{ '--card-cols': Math.min(myTeam.length || 1, 6) }}>
                        {myTeam.map((pkm, i) => renderCard(pkm, i))}
                    </div>
                </div>
            </section>

            {/* ── Barra inferior: resumen + combatir ─────────────────────────
                Fuera en el espejo: ahí las marcas de las tarjetas ya lo cuentan */}
            {!readOnly && (
            <footer className="sbs-footer">
                <div className="sbs-pick">
                    <div className="sbs-pick-art"
                         style={mine && artOf(mine) ? { backgroundImage: `url(${artOf(mine)})` } : {}} />
                    <div className="sbs-pick-meta">
                        <span className="sbs-pick-label">Tu elección</span>
                        {mine
                            ? <PokemonName pkm={mine} className="sbs-pick-name" />
                            : <span className="sbs-pick-name">—</span>}

                        {renderFormBtns('mine')}
                    </div>
                </div>

                <div className="sbs-vs">VS</div>

                <div className="sbs-pick sbs-pick--rival">
                    <div className="sbs-pick-meta">
                        <span className="sbs-pick-label">
                            {isWild ? 'Salvaje'
                                : fixedTheirs ? `${displayName(rival)} envía`
                                : `${displayName(rival)} elige`}
                        </span>
                        {theirs
                            ? <PokemonName pkm={theirs} className="sbs-pick-name" />
                            : <span className="sbs-pick-name">—</span>}

                        {/* El rival también declara su forma aquí: en la mesa el
                            jugador del turno mueve los dos lados. */}
                        {renderFormBtns('theirs')}
                    </div>
                    <div className="sbs-pick-art"
                         style={theirs && artOf(theirs) ? { backgroundImage: `url(${artOf(theirs)})` } : {}} />
                </div>

                <div className={`sbs-fight ${ready ? '' : 'sbs-fight--off'}`}
                     onClick={() => ready && onConfirm(mine, theirs)}>
                    ¡Combatir! ▶
                </div>
            </footer>
            )}

            {formPick && (
                <ModalBattleForm
                    base={formPick === 'mine' ? mineBase : theirsBase}
                    forms={formPick === 'mine' ? mineForms : theirsForms}
                    current={(formPick === 'mine' ? mine : theirs)?.id}
                    tokenArt={tokenArt}
                    onPick={(fighter) => {
                        (formPick === 'mine' ? setMine : setTheirs)(fighter);
                        setFormPick(null);
                    }}
                    onClose={() => setFormPick(null)}
                />
            )}

            {/* Carta a pantalla completa: en la banda se lee, pero los efectos
                en letra chica piden zoom */}
            {zoomCard && (
                <div className="sbs-zoom" onClick={() => setZoomCard(null)}>
                    <img className={`sbs-zoom-img ${zoomCard.round ? 'sbs-zoom-img--round' : ''}`}
                         src={zoomCard.src} alt="" />
                    <div className="sbs-zoom-hint">Toca para cerrar</div>
                </div>
            )}
        </div>
    );
};

export default SimBattleSelect;
