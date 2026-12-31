import { useState, useEffect, useRef, useMemo } from 'react';
import SERVER_IP from '../../config';
import { getLeaderArt } from '../../data/leaders';
import { getTrainerAvatar } from '../../data/trainers';
import { TOTAL_BADGES, buildAdjacency, findReachable, gateThreshold, lockReason as nodeLock, shortestPath } from '../../boardMoves';
import WildToken from '../WildToken';
import '../../styles/_modalInteractiveMap.scss';

import mapGen1 from '../../images/maps/gen1.jpg';
import mapGen2 from '../../images/maps/gen2.png';
import mapGen3 from '../../images/maps/gen3.png';
import mapGen4 from '../../images/maps/gen4.png';
import mapGen5 from '../../images/maps/gen5.jpg';
import { displayName } from '../../moteName';

export const MAPS = { 1: mapGen1, 2: mapGen2, 3: mapGen3, 4: mapGen4, 5: mapGen5 };

// Cuántas casillas de más puede tener la ruta alternativa para que valga la
// pena enseñarla. Por encima deja de ser una opción y solo estorba el mapa.
const ALT_MAX_EXTRA = 10;

const DICE_FACES = [1, 2, 3, 4, 5, 6];
const NO_NODES = new Set();

// A dónde se vuela: ciudades con gimnasio o sin él. La Liga no es una ciudad.
const CITY_TYPES = new Set(['gym', 'city']);

// Texto de una puerta: "la medalla 3 o superior", "la medalla 8".
const describeGate = (badges) => {
    const t = gateThreshold(badges);
    if (!t) return '';
    return t >= TOTAL_BADGES ? `la medalla ${TOTAL_BADGES}` : `la medalla ${t} o superior`;
};

// Marca corta para el punto del mapa: el umbral.
const gateMark = (badges) => gateThreshold(badges) ?? '';

// ─── Mapa de referencia ─────────────────────────────────────────────────────
//
// Muestra dónde está cada líder, en qué orden se le gana la medalla y —donde
// hay tablero dibujado— cuántas casillas faltan hasta el siguiente gimnasio.
// El mapa ocupa toda la pantalla y la ficha del líder se abre encima.
//
// Hoy solo Kanto tiene tablero (`Backend/saves/boardNodes/gen1.json`). En las
// demás generaciones el modal se queda en el mapa y los líderes, sin ficha ni
// ruta: no es un fallo, es que sus nodos aún no están colocados en /map-editor.
//
// Con `canRoll` (es tu turno y aún no has avanzado) sale además la barra del dado:
// se marca lo que salió en el dado físico, o se tira el digital, y se toca una de
// las casillas iluminadas. Eso cuenta la tirada y mueve la ficha (onRollMove).
// Arrastrar la ficha sigue siendo solo corregir su sitio: no cuenta nada.
//
// Con `fly` se puede volar en vez de tirar: se iluminan todas las ciudades, esté
// abierto o no el camino, y tocar una gasta el avance del turno sin contar dado.
//
// Al avanzar el mapa sigue abierto: lo que toca en la casilla se hace desde `footer`,
// los botones que pone PlayerMap. `onHere` le avisa en qué casilla está la ficha:
// { id, type, order }. `hidden` = hay una batalla encima.

// Los dos Pokémon de la carta física del líder (gym3_1, gym3_2).
const getLeaderPokemon = (gen, order) => {
    const imgs = [];
    try { imgs.push(require(`../../images/Leaders${gen}/gym${order}_1.png`)); } catch {}
    try { imgs.push(require(`../../images/Leaders${gen}/gym${order}_2.png`)); } catch {}
    return imgs;
};

const getBadgeImg = (gen, order) => {
    try { return require(`../../images/badges/badges${gen}/badge${order}.webp`); } catch {
        try { return require(`../../images/badges/badge${order}.png`); } catch { return null; }
    }
};

// Color de cada jugador, por su posición en la partida. Es la misma paleta y el
// mismo criterio que MapPlayer (el tablero del máster), para que la ficha de
// alguien sea del mismo color se mire donde se mire.
export const PLAYER_COLORS = ['#e74c3c','#3498db','#27ae60','#f39c12','#9b59b6','#1abc9c','#e67e22','#e91e63'];

// Reparto de las fichas que coinciden en una casilla. Una sola va justo encima
// del punto; a partir de dos se abren en corro para que se vean todas. En
// píxeles y no en %: los % de x e y van contra dimensiones distintas y un corro
// en porcentaje saldría aplastado.
const RING_RADIUS = 24;
export const ringOffset = (i, n) => {
    if (n <= 1) return { dx: 0, dy: 0 };
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { dx: Math.cos(angle) * RING_RADIUS, dy: Math.sin(angle) * RING_RADIUS };
};

const ModalInteractiveMap = ({ show, onClose, generation = 1, player, players = [], onMovePlayer, surf = false, fly = false, canRoll = false, onRollMove, onFly, preview = null, onPreview, tokens = {}, myTurn = false, hidden = false, footer = null, leaderActions, onHere }) => {
    const [gyms, setGyms]           = useState([]);
    const [board, setBoard]         = useState({ nodes: [], edges: [] });
    const [active, setActive]       = useState(null);   // líder abierto en el popup
    const [destId, setDestId]       = useState(null);   // destino elegido a mano
    const [dragging, setDragging]   = useState(false);
    const [dropTarget, setDropTarget] = useState(null); // nodo bajo el dedo
    // Fichas de los demás. Se pueden apagar: son informativas y en una casilla
    // muy visitada tapan el tablero que hay debajo.
    const [showOthers, setShowOthers] = useState(true);
    const wrapperRef = useRef(null);
    const tokenRef   = useRef(null);

    // Dado de avance. Sobrevive a cerrar el mapa: si no, bastaría con salir y
    // volver a entrar para repetir una tirada digital que no gustó.
    const [die, setDie]           = useState(null);
    const [digital, setDigital]   = useState(false);   // salió del dado digital: no se cambia
    const [rolling, setRolling]   = useState(false);
    const [flying, setFlying]     = useState(false);   // eligiendo ciudad para volar
    const [saving, setSaving]     = useState(false);
    const [rollError, setRollError] = useState(false);

    useEffect(() => {
        if (canRoll) return;
        setDie(null);
        setDigital(false);
        setFlying(false);
        setRollError(false);
    }, [canRoll]);

    useEffect(() => {
        if (!show) return;
        setActive(null);
        setDestId(null);
        fetch(`${SERVER_IP}/map-coords/${generation}`)
            .then(r => r.json())
            .then(d => setGyms(Array.isArray(d) ? d : []))
            .catch(() => setGyms([]));
        fetch(`${SERVER_IP}/board-nodes/${generation}`)
            .then(r => r.json())
            .then(d => setBoard({ nodes: d.nodes || [], edges: d.edges || [] }))
            .catch(() => setBoard({ nodes: [], edges: [] }));
    }, [show, generation]);

    // Al volver de una pelea el mapa sale limpio, sin la ficha del líder encima
    useEffect(() => { if (hidden) setActive(null); }, [hidden]);

    // Esc cierra primero la ficha del líder y solo después el mapa.
    useEffect(() => {
        if (!show || hidden) return;
        const onKey = (e) => {
            if (e.key !== 'Escape') return;
            if (active) { e.stopPropagation(); setActive(null); }
            else onClose?.();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [show, hidden, active, onClose]);

    const ordered  = useMemo(() => gyms.slice().sort((a, b) => a.order - b.order), [gyms]);
    const hasBadge = (order) => !!player?.[`badge${order}`];

    // Los gimnasios son nodos del grafo como cualquier otro: las aristas del
    // tablero apuntan a `gym-1`…`gym-8`, así que se mezclan con los del tablero.
    const allNodes = useMemo(() => ([
        ...ordered.map(g => ({ id: `gym-${g.order}`, type: 'gym', x: g.x, y: g.y, label: g.leader })),
        ...board.nodes,
    ]), [ordered, board.nodes]);

    const nodeById = useMemo(() => {
        const map = {};
        allNodes.forEach(n => { map[n.id] = n; });
        return map;
    }, [allNodes]);

    const adjacency = useMemo(() => buildAdjacency(allNodes, board.edges), [allNodes, board.edges]);

    const hasBoard = board.nodes.length > 0;
    const startNode = board.nodes.find(n => n.type === 'start');

    // Sin posición guardada se parte de la casilla de salida: siempre hay algo
    // que arrastrar, y la salida es donde de verdad empieza todo el mundo.
    const posId = player?.mapNodeId && nodeById[player.mapNodeId]
        ? player.mapNodeId
        : startNode?.id || null;

    // ── Los demás jugadores ─────────────────────────────────────────────────
    // Se ven, pero no se tocan: cada uno mueve su ficha desde su propia tablet.
    // Solo salen los que ya están colocados; a quien no ha puesto ficha no se le
    // inventa una en la salida, que es lo que sí hace la propia (ver posId).
    //
    // Se agrupan por casilla porque coincidir es lo normal —la salida, un
    // gimnasio— y sin repartirlas las de arriba taparían a las de abajo.
    const othersByNode = useMemo(() => {
        const map = {};
        (players || []).forEach((p, idx) => {
            if (p.id === player?.id) return;
            if (!p.mapNodeId || !nodeById[p.mapNodeId]) return;
            const entry = { ...p, color: PLAYER_COLORS[idx % PLAYER_COLORS.length] };
            (map[p.mapNodeId] = map[p.mapNodeId] || []).push(entry);
        });
        return map;
    }, [players, player?.id, nodeById]);

    const othersCount = useMemo(
        () => Object.values(othersByNode).reduce((n, list) => n + list.length, 0),
        [othersByNode]);

    const total   = ordered.length;
    const nextGym = ordered.find(m => !hasBadge(m.order));

    // Destino de la ruta: por defecto el siguiente gimnasio pendiente, pero al
    // abrir la ficha de otra ciudad pasa a ser esa. No siempre se va al
    // siguiente, así que el automático es solo el punto de partida.
    // Destino: por defecto el siguiente gimnasio pendiente, pero se puede
    // elegir cualquier gimnasio, ciudad o la Liga tocándolo en el mapa.
    const defaultDestId = nextGym ? `gym-${nextGym.order}` : null;
    const destNodeId = (destId && nodeById[destId]) ? destId : defaultDestId;
    const isCustomDest = !!destNodeId && destNodeId !== defaultDestId;

    // Nombre legible del destino para la cabecera.
    const destLabel = (() => {
        if (!destNodeId) return '';
        const gym = ordered.find(g => `gym-${g.order}` === destNodeId);
        if (gym) return gym.city;
        const node = nodeById[destNodeId];
        if (!node) return '';
        if (node.label?.trim()) return node.label.trim();
        return node.type === 'league' ? 'Liga Pokémon' : 'Ciudad';
    })();

    // Motivo por el que una casilla está cerrada, o null si se puede pisar
    const lockReason = useMemo(() => (id) => nodeLock(nodeById[id], player, surf), [nodeById, player, surf]);

    const canEnter = useMemo(() => (id) => !lockReason(id), [lockReason]);

    // Ruta mínima respetando las puertas.
    const route = useMemo(() => {
        if (!hasBoard || !posId || !destNodeId) return null;
        return shortestPath(posId, destNodeId, adjacency, canEnter);
    }, [hasBoard, posId, destNodeId, adjacency, canEnter]);

    // Si no hay ruta, ¿es por una puerta o es que el tablero está partido? Se
    // recalcula ignorando los bloqueos para poder decir qué falta exactamente.
    const blockReason = useMemo(() => {
        if (route || !hasBoard || !posId || !destNodeId) return null;
        const open = shortestPath(posId, destNodeId, adjacency);
        if (!open) return null;
        const gate = open.find(id => lockReason(id));
        return gate ? lockReason(gate) : null;
    }, [route, hasBoard, posId, destNodeId, adjacency, lockReason]);

    // Segunda ruta: la mejor alternativa que no repita el camino principal. Se
    // busca cortando de una en una las aristas de la ruta buena y quedándose
    // con el mejor resultado (segundo camino más corto, a lo bruto pero exacto
    // con 115 nodos). Solo se enseña si no es mucho más larga: un rodeo de 30
    // casillas no es una opción, es ruido.
    const altRoute = useMemo(() => {
        if (!route || route.length < 2 || !destNodeId) return null;
        let best = null;
        for (let i = 0; i < route.length - 1; i++) {
            const blocked = new Set([`${route[i]}|${route[i + 1]}`, `${route[i + 1]}|${route[i]}`]);
            const cand = shortestPath(posId, destNodeId, adjacency, canEnter, blocked);
            if (!cand) continue;
            if (cand.length === route.length && cand.every((id, j) => id === route[j])) continue;
            if (!best || cand.length < best.length) best = cand;
        }
        if (!best) return null;
        const extra = best.length - route.length;
        return extra >= 0 && extra <= ALT_MAX_EXTRA ? best : null;
    }, [route, posId, destNodeId, adjacency, canEnter]);

    const reachable = useMemo(() => {
        if (!canRoll) return NO_NODES;
        if (flying) return new Set(allNodes.filter(n => CITY_TYPES.has(n.type) && n.id !== posId).map(n => n.id));
        return die ? findReachable(posId, die, adjacency, nodeById, canEnter) : NO_NODES;
    }, [canRoll, flying, die, posId, allNodes, adjacency, nodeById, canEnter]);

    // Lo que salió se anuncia en /map mientras se elige casilla. Se compara como
    // texto: `reachable` es un Set nuevo con cada aviso del servidor, y mandarlo
    // provoca otro aviso.
    const announced = JSON.stringify({ die, flying, options: [...reachable].sort() });
    useEffect(() => {
        // Sin nada elegido solo se avisa si quedó un anuncio anterior por quitar
        if (canRoll && (die || flying || preview)) onPreview?.(JSON.parse(announced));
    }, [canRoll, announced]); // eslint-disable-line react-hooks/exhaustive-deps

    // El mapa es más grande que la pantalla: para tirar hay que verse la ficha.
    const centerToken = () => {
        tokenRef.current?.scrollIntoView({ block: 'center', inline: 'center' });
    };
    useEffect(() => {
        if (show && !hidden && hasBoard) centerToken();
    }, [show, hidden, hasBoard, posId]); // eslint-disable-line react-hooks/exhaustive-deps

    // Va como texto para avisar solo cuando la casilla cambia de verdad
    const hereNode = posId ? nodeById[posId] : null;
    const hereGym  = hereNode?.type === 'gym' ? ordered.find(g => `gym-${g.order}` === posId) : null;
    const hereText = JSON.stringify(hereNode ? { id: posId, type: hereNode.type, order: hereGym?.order || null } : null);
    useEffect(() => { onHere?.(JSON.parse(hereText)); }, [hereText]); // eslint-disable-line react-hooks/exhaustive-deps

    const handleDigitalRoll = () => {
        setRolling(true);
        setFlying(false);
        setDie(null);
        setTimeout(() => {
            setDie(1 + Math.floor(Math.random() * 6));
            setDigital(true);
            setRolling(false);
        }, 600);
    };

    // Volando o con el dado, según lo que se haya elegido
    const handleMove = async (nodeId) => {
        if (saving) return;
        setSaving(true);
        setRollError(false);
        const ok = await (flying ? onFly(nodeId) : onRollMove(die, nodeId));
        setSaving(false);
        if (!ok) setRollError(true);
    };

    const routeIds  = useMemo(() => new Set(route || []), [route]);
    const altIds    = useMemo(() => new Set(altRoute || []), [altRoute]);
    const stepsLeft = route ? route.length - 1 : null;
    const altSteps  = altRoute ? altRoute.length - 1 : null;

    // ── Arrastre de la ficha ────────────────────────────────────────────────
    // Pointer events, no drag-and-drop de HTML5: el nativo no dispara en
    // iPad. Se busca el nodo más cercano al dedo en píxeles reales, porque los
    // % de x e y van contra dimensiones distintas y comparar en % deforma.
    const nearestNode = (clientX, clientY) => {
        const rect = wrapperRef.current?.getBoundingClientRect();
        if (!rect) return null;
        let best = null, bestDist = Infinity;
        for (const n of allNodes) {
            const dx = rect.left + (n.x / 100) * rect.width  - clientX;
            const dy = rect.top  + (n.y / 100) * rect.height - clientY;
            const dist = Math.hypot(dx, dy);
            if (dist < bestDist) { bestDist = dist; best = n; }
        }
        return bestDist <= 60 ? best : null;   // 60px: radio de imantado
    };

    const handleTokenDown = (e) => {
        // Volando o con el dado ya puesto se avanza tocando una casilla, no arrastrando
        if (!hasBoard || (canRoll && (die || rolling || flying))) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setDragging(true);
        setActive(null);
    };

    const handleTokenMove = (e) => {
        if (!dragging) return;
        e.stopPropagation();
        setDropTarget(nearestNode(e.clientX, e.clientY));
    };

    const handleTokenUp = (e) => {
        if (!dragging) return;
        e.stopPropagation();
        const target = nearestNode(e.clientX, e.clientY);
        setDragging(false);
        setDropTarget(null);
        // Una casilla cerrada por medalla no acepta la ficha: es justo lo que
        // significa que no esté disponible todavía.
        if (target && canEnter(target.id) && target.id !== player?.mapNodeId) {
            onMovePlayer?.(target.id);
        }
    };

    if (!show) return null;

    const activeArt   = active ? getLeaderArt(`gym${active.order}_1`, active.leader, generation) : null;
    const activeBadge = active ? getBadgeImg(generation, active.order) : null;
    const activeCards = active ? getLeaderPokemon(generation, active.order) : [];
    const tokenNode   = posId ? nodeById[posId] : null;
    // El avatar se resuelve por nombre, igual que en el HUD de SimPlayer.
    const avatarUrl   = player?.name ? getTrainerAvatar(player.name) : null;

    return (
        <div className="imap-overlay" onClick={onClose}>
            <div className="imap-modal" onClick={e => e.stopPropagation()}>

                {/* El contador de medallas no va aquí: ya se ve en el HUD de
                    SimPlayer, en el home y en los iconos de los entrenadores. */}
                <div className="imap-header">
                    {/* Destino de la ruta y cuántas casillas faltan */}
                    {destNodeId && (
                        <div className={`imap-next ${isCustomDest ? 'custom' : ''}`}>
                            <span className="imap-next-label">{isCustomDest ? 'Destino' : 'Siguiente'}</span>
                            <span className="imap-next-leader">{destLabel}</span>
                            {hasBoard && (
                                <span className="imap-next-steps">
                                    {stepsLeft === 0 ? '¡ya estás aquí!'
                                        : stepsLeft !== null ? `faltan ${stepsLeft} ${stepsLeft === 1 ? 'casilla' : 'casillas'}`
                                        : blockReason?.kind === 'surf' ? 'bloqueado: necesitas Surf'
                                        : blockReason?.kind === 'badge' ? `bloqueado: necesitas ${describeGate(blockReason.need)}`
                                        : 'sin ruta'}
                                </span>
                            )}
                            {altSteps !== null && (
                                <span className="imap-next-alt" title="Segunda ruta">
                                    o {altSteps}
                                </span>
                            )}
                            {isCustomDest && (
                                <span className="imap-next-reset"
                                      onClick={() => setDestId(null)}
                                      title="Volver al siguiente gimnasio">✕</span>
                            )}
                        </div>
                    )}
                    {!destNodeId && total > 0 && (
                        <div className="imap-next"><span className="imap-next-leader">¡Todas las medallas!</span></div>
                    )}

                    {/* Empuja Surf y la ✕ a la derecha ahora que la barra de
                        progreso, que era quien ocupaba el hueco, ya no está */}
                    <div className="imap-header-spacer" />

                    {/* Las fichas de los demás se pueden apagar: en una casilla
                        concurrida tapan el tablero, y a veces solo quieres ver
                        tu ruta. */}
                    {hasBoard && othersCount > 0 && (
                        <div className={`imap-others-toggle ${showOthers ? 'on' : ''}`}
                             onClick={() => setShowOthers(v => !v)}
                             title={showOthers
                                ? 'Ocultar a los demás jugadores'
                                : 'Ver dónde están los demás jugadores'}>
                            <span className="imap-others-icon">◍</span>
                            <span>Jugadores</span>
                            <b>{othersCount}</b>
                        </div>
                    )}

                    {/* Surf abre las casillas de agua. Es solo un indicador:
                        se activa solo con la medalla y el Pokémon (ver SimPlayer). */}
                    {hasBoard && (
                        <div className={`imap-surf ${surf ? 'on' : ''}`}
                             title={surf ? 'Surf activo' : 'Necesitas la medalla 6 o superior y un Pokémon con Surf'}>
                            <span className="imap-surf-icon">≈</span>
                            <span>Surf</span>
                        </div>
                    )}

                    {hasBoard && (
                        <div className={`imap-surf ${fly ? 'on' : ''}`}
                             title={fly ? 'Puedes volar a una ciudad en vez de tirar el dado' : 'Necesitas la medalla 3 o superior y un Pokémon con Fly'}>
                            <span className="imap-surf-icon">🕊️</span>
                            <span>Fly</span>
                        </div>
                    )}

                    <div className="imap-close" onClick={onClose}>✕</div>
                </div>

                <div className="imap-body">
                    <div className={`imap-map-container ${canRoll ? 'with-dice' : ''}`} onClick={() => setActive(null)}>
                        <div className="imap-img-wrapper" ref={wrapperRef}>
                            <img src={MAPS[generation]} alt={`Mapa Gen ${generation}`} className="imap-img" draggable={false} onLoad={centerToken} />

                            {/* El de la casilla propia sale en grande una vez gastado
                                el avance: antes taparía a dónde se puede ir */}
                            {board.nodes.filter(n => n.type === 'catch').map(n => (
                                <WildToken key={n.id} node={n} pokedex={tokens[n.id]}
                                           active={Boolean(tokens[n.id]) && myTurn && !canRoll && n.id === posId} />
                            ))}

                            {/* Trazo de la ruta mínima. viewBox 0-100 + preserveAspectRatio
                                none hace que los % de los nodos sean las coordenadas. */}
                            {route && route.length > 1 && (
                                <svg className="imap-route-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                                    {/* La alternativa va debajo para que la principal mande */}
                                    {altRoute && altRoute.slice(0, -1).map((id, i) => {
                                        const a = nodeById[id], b = nodeById[altRoute[i + 1]];
                                        if (!a || !b) return null;
                                        return (
                                            <line key={`alt-${id}`} className="alt"
                                                  x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                                                  vectorEffect="non-scaling-stroke" />
                                        );
                                    })}
                                    {route.slice(0, -1).map((id, i) => {
                                        const a = nodeById[id], b = nodeById[route[i + 1]];
                                        if (!a || !b) return null;
                                        return (
                                            <line key={id} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                                                  vectorEffect="non-scaling-stroke" />
                                        );
                                    })}
                                </svg>
                            )}

                            {/* Casillas del tablero: discretas de fondo, todas visibles
                                mientras se arrastra para poder apuntar. */}
                            {hasBoard && board.nodes.map(n => {
                                const inRoute = routeIds.has(n.id);
                                const inAlt   = altIds.has(n.id);
                                const lock    = lockReason(n.id);
                                // Ciudades y Liga se ven siempre: son los sitios a
                                // los que uno quiere ir, así que hacen de destino.
                                const landmark = n.type === 'city' || n.type === 'league';
                                // Las cerradas también: saber dónde está el muro
                                // importa más que tener el mapa limpio.
                                //
                                // Y las que pisa alguien: si no, su ficha
                                // quedaría flotando sobre un punto invisible.
                                const busy = showOthers && othersByNode[n.id]?.length > 0;
                                if (!inRoute && !inAlt && !lock && !landmark && !dragging && !busy) return null;
                                const name = n.label?.trim() || (n.type === 'league' ? 'Liga Pokémon' : 'Ciudad');
                                return (
                                    <div key={n.id}
                                        className={[
                                            'imap-node',
                                            landmark ? 'landmark' : '',
                                            `imap-node--${n.type}`,
                                            inRoute ? 'in-route' : (inAlt ? 'in-alt' : ''),
                                            lock ? 'locked' : '',
                                            !lock && dropTarget?.id === n.id ? 'drop' : '',
                                            n.id === posId ? 'is-pos' : '',
                                            destNodeId === n.id ? 'is-dest' : '',
                                        ].join(' ')}
                                        style={{ left: `${n.x}%`, top: `${n.y}%` }}
                                        onClick={landmark ? (e) => {
                                            e.stopPropagation();
                                            setActive(null);
                                            setDestId(prev => prev === n.id ? null : n.id);
                                        } : undefined}
                                        title={!lock
                                            ? (landmark ? `${name} — tocar para ir aquí` : (n.label || n.type))
                                            : lock.kind === 'surf'
                                                ? 'Bloqueado — necesitas Surf'
                                                : `Bloqueado — necesitas ${describeGate(lock.need)}`}
                                    >
                                        {lock && (
                                            <span className="imap-node-lock">
                                                {lock.kind === 'surf' ? '≈' : gateMark(lock.need)}
                                            </span>
                                        )}
                                        {landmark && !lock && (
                                            <span className="imap-node-icon">{n.type === 'league' ? '★' : 'C'}</span>
                                        )}
                                    </div>
                                );
                            })}

                            {ordered.map(m => {
                                const won   = hasBadge(m.order);
                                const art   = getLeaderArt(`gym${m.order}_1`, m.leader, generation);
                                const badge = getBadgeImg(generation, m.order);
                                return (
                                    <div
                                        key={m.order}
                                        className={[
                                            'imap-marker',
                                            won ? 'earned' : 'missing',
                                            active?.order === m.order ? 'active' : '',
                                            nextGym?.order === m.order ? 'next' : '',
                                            destNodeId === `gym-${m.order}` ? 'is-dest' : '',
                                            dropTarget?.id === `gym-${m.order}` ? 'drop' : '',
                                        ].join(' ')}
                                        style={{ left: `${m.x}%`, top: `${m.y}%` }}
                                        onClick={e => {
                                            e.stopPropagation();
                                            // Abrir una ciudad la fija como destino de la ruta
                                            const closing = active?.order === m.order;
                                            setActive(closing ? null : m);
                                            if (!closing) setDestId(`gym-${m.order}`);
                                        }}
                                        title={`#${m.order} · ${m.leader} — ${m.city}`}
                                    >
                                        {art.src
                                            ? <img src={art.src} alt={m.leader} className="imap-marker-face" />
                                            : <span className="imap-marker-initial">{m.leader?.[0]}</span>}

                                        <span className="imap-marker-order">{m.order}</span>

                                        {won && badge && <img src={badge} alt="" className="imap-marker-badge" />}

                                        <span className="imap-marker-name">{m.leader}</span>
                                    </div>
                                );
                            })}

                            {/* Fichas de los demás. Van debajo de la propia y no
                                responden al puntero: aquí solo se mira. El
                                nombre va escrito porque el avatar solo no
                                siempre basta para saber quién es quién. */}
                            {hasBoard && showOthers && Object.entries(othersByNode).flatMap(([nodeId, list]) => {
                                const node = nodeById[nodeId];
                                if (!node) return [];
                                return list.map((p, i) => {
                                    const { dx, dy } = ringOffset(i, list.length);
                                    const face = getTrainerAvatar(p.name);
                                    return (
                                        <div key={p.id}
                                             className="imap-other-token"
                                             style={{
                                                 left: `${node.x}%`,
                                                 top: `${node.y}%`,
                                                 '--pc': p.color,
                                                 '--dx': `${dx}px`,
                                                 '--dy': `${dy}px`,
                                             }}
                                             title={`${displayName(p)} — está aquí`}>
                                            {face
                                                ? <img src={face} alt="" className="imap-other-token-face" />
                                                : <span className="imap-other-token-initial">
                                                      {p.name?.[0]?.toUpperCase() || '?'}
                                                  </span>}
                                            <span className="imap-other-token-name">{displayName(p)}</span>
                                        </div>
                                    );
                                });
                            })}

                            {/* A dónde se puede llegar con lo que salió */}
                            {[...reachable].map(id => (
                                <div key={`reach-${id}`}
                                     className="imap-reach"
                                     style={{ left: `${nodeById[id].x}%`, top: `${nodeById[id].y}%` }}
                                     onClick={e => { e.stopPropagation(); handleMove(id); }}
                                     title={flying ? 'Volar a esta ciudad' : 'Avanzar a esta casilla'} />
                            ))}

                            {/* Ficha del jugador: se arrastra a cualquier casilla */}
                            {hasBoard && tokenNode && (
                                <div
                                    ref={tokenRef}
                                    className={`imap-player-token ${dragging ? 'dragging' : ''} ${player?.mapNodeId ? '' : 'unset'}`}
                                    style={{ left: `${tokenNode.x}%`, top: `${tokenNode.y}%` }}
                                    onPointerDown={handleTokenDown}
                                    onPointerMove={handleTokenMove}
                                    onPointerUp={handleTokenUp}
                                    onPointerCancel={handleTokenUp}
                                    onClick={e => e.stopPropagation()}
                                    title={`${displayName(player) || 'Tu ficha'} — arrástrala a otra casilla`}
                                >
                                    {/* Tarjeta con pico, no círculo: los redondos con
                                        foto ya son los líderes de gimnasio, y las
                                        casillas del tablero repiten los mismos
                                        colores. La forma distingue mejor que el tono. */}
                                    {avatarUrl
                                        ? <img src={avatarUrl} alt={player?.name || ''} className="imap-player-token-face" />
                                        : <span className="imap-player-token-initial">{player?.name?.[0]?.toUpperCase() || '?'}</span>}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Aviso cuando la región aún no tiene tablero dibujado */}
                    {!hasBoard && (
                        <div className="imap-noboard">Esta región aún no tiene tablero: solo mapa y líderes</div>
                    )}

                    {/* Lo que flota abajo: el dado y, debajo, los botones */}
                    <div className="imap-float">
                        {/* ── Dado de avance ── */}
                        {canRoll && hasBoard && (
                            <div className="imap-dice">
                                <span className="imap-dice-msg">
                                    {rollError ? 'No se pudo registrar el avance. Inténtalo otra vez.'
                                        : flying ? 'Toca la ciudad a la que quieres volar'
                                        : rolling ? 'Tirando…'
                                        : !die ? '¿Cuánto sacaste?'
                                        : reachable.size ? `Sacaste ${die}: toca una casilla iluminada`
                                        : `Sacaste ${die}, pero no hay a dónde avanzar`}
                                </span>
                                <div className="imap-dice-faces">
                                    {DICE_FACES.map(n => (
                                        <button key={n}
                                                className={`imap-dice-face ${die === n ? 'on' : ''}`}
                                                disabled={rolling || digital || saving}
                                                onClick={() => { setFlying(false); setDie(n); }}>
                                            <img src={require(`../../images/dices/dice${n}.png`)} alt={String(n)} />
                                        </button>
                                    ))}
                                </div>
                                {!digital && (
                                    <button className="imap-dice-btn" disabled={rolling || saving} onClick={handleDigitalRoll}>
                                        🎲 Dado digital
                                    </button>
                                )}
                                {/* Con el digital ya tirado no: sería tirar y, si no gusta, volar */}
                                {fly && !digital && (
                                    <button className={`imap-dice-btn imap-fly-btn ${flying ? 'on' : ''}`}
                                            aria-pressed={flying}
                                            disabled={rolling || saving}
                                            onClick={() => { setDie(null); setFlying(f => !f); }}>
                                        🕊️ {flying ? 'Mejor tirar el dado' : 'Volar'}
                                    </button>
                                )}
                                {die && reachable.size === 0 && (
                                    <button className="imap-dice-btn" disabled={saving} onClick={() => handleMove(null)}>
                                        Quedarme aquí
                                    </button>
                                )}
                            </div>
                        )}
                        {footer}
                    </div>

                    {/* ── Ficha del líder: modal dentro del modal ── */}
                    {active && (
                        <div className="imap-leader-backdrop" onClick={() => setActive(null)}>
                            <div className="imap-leader-card" onClick={e => e.stopPropagation()}>

                                <div className="imap-leader-head">
                                    {activeArt?.src && (
                                        <img src={activeArt.src} alt={active.leader} className="imap-leader-face" />
                                    )}
                                    <div className="imap-leader-id">
                                        <span className="imap-leader-name">{active.leader}</span>
                                        <span className="imap-leader-city">{active.city}</span>
                                    </div>
                                    <div className="imap-leader-close" onClick={() => setActive(null)}>✕</div>
                                </div>

                                <div className="imap-leader-meta">
                                    {activeBadge && <img src={activeBadge} alt="" className="imap-leader-badge" />}
                                    <span className="imap-leader-order">Medalla #{active.order}</span>
                                    <span className={`imap-leader-status ${hasBadge(active.order) ? 'earned' : 'missing'}`}>
                                        {hasBadge(active.order) ? '✓ Obtenida' : '✗ Pendiente'}
                                    </span>
                                </div>

                                <div className="imap-leader-cards">
                                    {activeCards.length > 0
                                        ? activeCards.map(src => (
                                            <img key={src} src={src} alt={active.leader} className="imap-leader-card-img" />
                                        ))
                                        : <span className="imap-leader-nocards">Sin cartas para este líder</span>}
                                </div>

                                {leaderActions?.(active.order)}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default ModalInteractiveMap;
