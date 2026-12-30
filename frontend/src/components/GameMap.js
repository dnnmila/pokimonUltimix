import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SERVER_IP from '../config';
import { getTrainerAvatar } from '../data/trainers';
import { getGeneration } from '../data/generations';
import { displayName } from '../moteName';
import { buildAdjacency, hasAbility, lockReason, shortestPath } from '../boardMoves';
import { MAPS, PLAYER_COLORS, ringOffset } from './modals/ModalInteractiveMap';
import WildToken from './WildToken';
import '../styles/_gameMap.scss';

// Mapa de la partida para una pantalla común (/map): dónde está cada quien, el
// camino más corto del que tiene el turno a su siguiente gimnasio y, cuando tira, lo
// que sacó y las casillas a las que puede ir. No lleva nada más: es solo el tablero.
//
// Desde aquí se corrige el sitio de cualquiera arrastrando su ficha. Es del que
// dirige, así que no mira medallas ni Surf, y mover una ficha a mano no cuenta como
// tirada ni gasta el avance del turno.

// Cuánto dura el anuncio de la tirada
const NOTICE_MS = 1000;

// Un toque con el pulso movido no es un arrastre
const DRAG_MIN_PX = 8;

// Radio de imantado a una casilla, en proporción al ancho del mapa
const SNAP = 0.045;

// Los colores de captura de /map-editor. El que ahí se llama morado está impreso en
// naranja en los cinco tableros, y aquí se nombra lo que se ve.
const CATCH_NAMES = {
    '#e91e63': 'rosa', '#27ae60': 'verde', '#f1c40f': 'amarilla',
    '#3498db': 'azul', '#e74c3c': 'roja', '#9b59b6': 'naranja',
};

// Para saber sobre qué casilla se va a soltar una ficha
const nodeName = (node) => {
    if (node.type === 'gym') return node.city;
    if (node.type === 'catch') return `Captura ${CATCH_NAMES[node.catchColor] || ''}`.trim();
    if (node.label?.trim()) return node.label.trim();
    return { start: 'Inicio', event: 'Carta de evento', surf: 'Surf', city: 'Ciudad',
        league: 'Liga Pokémon', medals: 'Entrega de medallas' }[node.type] || 'Casilla';
};

const GameMap = ({ game, onMovePlayer }) => {
    const navigate = useNavigate();
    const generation = game.generation || 1;
    const players = game.players;
    const current = players[game.currentTurn];

    const [board, setBoard] = useState({ nodes: [], edges: [] });
    const [pokemonList, setPokemonList] = useState([]);
    const [drag, setDrag] = useState(null);         // { id, pointerId, x0, y0, x, y, target, moved }
    const [dropped, setDropped] = useState({});     // casillas puestas aquí que el servidor aún no confirma
    const [failed, setFailed] = useState(false);
    const [notice, setNotice] = useState(null);
    const boardRef = useRef(null);
    const { nodes } = board;

    useEffect(() => {
        let alive = true;
        const get = (path) => fetch(`${SERVER_IP}/${path}/${generation}`).then(r => r.json());
        Promise.all([get('map-coords'), get('board-nodes')])
            .then(([gyms, { nodes, edges }]) => alive && setBoard({
                nodes: [...gyms.map(g => ({ ...g, id: `gym-${g.order}`, type: 'gym' })), ...nodes],
                edges,
            }))
            .catch(console.error);
        return () => { alive = false; };
    }, [generation]);

    // Solo para saber quién lleva un Pokémon con Surf
    useEffect(() => {
        fetch(`${SERVER_IP}/pokemon-list`)
            .then(r => r.json())
            .then(data => setPokemonList(Array.isArray(data) ? data : []))
            .catch(console.error);
    }, []);

    const nodeById = useMemo(() => Object.fromEntries(nodes.map(n => [n.id, n])), [nodes]);
    const adjacency = useMemo(() => buildAdjacency(board.nodes, board.edges), [board]);
    const start = nodes.find(n => n.type === 'start');

    // Quien no se ha colocado sale en la salida, atenuado, para poder arrastrarlo
    const placed = players.map((p, i) => {
        const nodeId = dropped[p.id] || p.mapNodeId;
        return {
            player: p,
            color: PLAYER_COLORS[i % PLAYER_COLORS.length],
            isTurn: p.id === current?.id,
            node: nodeById[nodeId] || start,
            unset: !nodeById[nodeId],
        };
    });

    // ── Camino al siguiente gimnasio, solo del que tiene el turno ───────────
    // Con las mismas puertas que el mapa de su pantalla: si no tiene por dónde
    // pasar todavía, no hay camino que enseñar.
    const turnNode = placed.find(t => t.isTurn)?.node;
    const nextGym = nodes.filter(n => n.type === 'gym' && !current?.[`badge${n.order}`])
        .sort((a, b) => a.order - b.order)[0];
    const route = useMemo(() => {
        if (!turnNode || !nextGym) return [];
        const surf = hasAbility(current, pokemonList, 'Surf');
        const path = shortestPath(turnNode.id, nextGym.id, adjacency, id => !lockReason(nodeById[id], current, surf));
        return (path || []).map(id => nodeById[id]);
    }, [turnNode, nextGym, adjacency, nodeById, current, pokemonList]);

    // ── Tirada ──────────────────────────────────────────────────────────────
    // Pelear o capturar gasta el avance aunque el dado ya estuviera puesto
    const preview = game.movePreview?.playerId === current?.id && !current?.hasMoved && !current?.foughtThisTurn
        ? game.movePreview : null;
    const options = (preview?.options || []).map(id => nodeById[id]).filter(Boolean);

    // Se anuncia una vez por tirada, no con cada aviso del servidor
    const rollKey = preview && `${preview.playerId}|${preview.flying ? 'fly' : preview.die}`;
    useEffect(() => {
        if (!rollKey) return;
        const [playerId, roll] = rollKey.split('|');
        setNotice({ playerId, die: roll === 'fly' ? null : roll });
    }, [rollKey]);
    // Aparte: quien elige casilla enseguida quita la tirada, pero no su anuncio
    useEffect(() => {
        if (!notice) return undefined;
        const timer = setTimeout(() => setNotice(null), NOTICE_MS);
        return () => clearTimeout(timer);
    }, [notice]);
    const roller = notice && players.find(p => p.id === notice.playerId);

    // ── Arrastre ────────────────────────────────────────────────────────────
    // Pointer events y no el drag-and-drop de HTML5, que no va en iPad
    const nearest = (clientX, clientY) => {
        const rect = boardRef.current.getBoundingClientRect();
        let best = null, bestDist = rect.width * SNAP;
        for (const n of nodes) {
            const dist = Math.hypot(rect.left + (n.x / 100) * rect.width - clientX,
                rect.top + (n.y / 100) * rect.height - clientY);
            if (dist < bestDist) { bestDist = dist; best = n; }
        }
        return best;
    };

    const handleDown = (e, id) => {
        if (drag) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        setFailed(false);
        setDrag({ id, pointerId: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false });
    };

    const handleMove = (e) => {
        if (drag?.pointerId !== e.pointerId) return;
        if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < DRAG_MIN_PX) return;
        const rect = boardRef.current.getBoundingClientRect();
        setDrag({
            ...drag, moved: true,
            x: ((e.clientX - rect.left) / rect.width) * 100,
            y: ((e.clientY - rect.top) / rect.height) * 100,
            target: nearest(e.clientX, e.clientY),
        });
    };

    const handleUp = async (e) => {
        if (drag?.pointerId !== e.pointerId) return;
        const { id, moved } = drag;
        const target = moved && e.type === 'pointerup' ? nearest(e.clientX, e.clientY) : null;
        setDrag(null);
        if (!target || target.id === players.find(p => p.id === id)?.mapNodeId) return;
        // Se queda donde se soltó mientras contesta el servidor
        setDropped(d => ({ ...d, [id]: target.id }));
        const ok = await onMovePlayer(id, target.id);
        setDropped(({ [id]: _, ...rest }) => rest);
        setFailed(!ok);
    };

    if (!players.length) {
        return (
            <div className="gmap gmap--empty">
                <p>No hay ninguna partida en curso.</p>
                <button onClick={() => navigate('/home')}>← Menú</button>
            </div>
        );
    }

    return (
        <div className="gmap">
            <div className="gmap-board" ref={boardRef}>
                <img src={MAPS[generation]} alt={`Mapa de ${getGeneration(generation).region}`} draggable={false} />

                {nodes.filter(n => n.type === 'catch').map(n => (
                    <WildToken key={n.id} node={n} pokedex={game.mapTokens?.[n.id]}
                               active={Boolean(game.mapTokens?.[n.id]) && n === turnNode} />
                ))}

                {/* Las casillas solo hacen falta para apuntar */}
                {drag?.moved && nodes.map(n => (
                    <div key={n.id} className={`gmap-node ${drag.target?.id === n.id ? 'is-target' : ''}`}
                         style={{ left: `${n.x}%`, top: `${n.y}%` }}>
                        {drag.target?.id === n.id && <span>{nodeName(n)}</span>}
                    </div>
                ))}

                {/* Camino y casillas posibles, con el aspecto del mapa del jugador */}
                {route.length > 1 && (
                    <>
                        <svg className="imap-route-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
                            {route.slice(1).map((n, i) => (
                                <line key={n.id} x1={route[i].x} y1={route[i].y} x2={n.x} y2={n.y}
                                      vectorEffect="non-scaling-stroke" />
                            ))}
                        </svg>
                        {route.slice(1, -1).map(n => (
                            <div key={n.id} className="imap-node in-route" style={{ left: `${n.x}%`, top: `${n.y}%` }} />
                        ))}
                        <div className="gmap-goal" style={{ left: `${nextGym.x}%`, top: `${nextGym.y}%` }} />
                    </>
                )}
                {options.map(n => (
                    <div key={n.id} className="imap-reach" style={{ left: `${n.x}%`, top: `${n.y}%` }} />
                ))}

                {placed.map(({ player, color, isTurn, node, unset }) => {
                    if (!node) return null;
                    const dragging = drag?.id === player.id && drag.moved;
                    const mates = placed.filter(t => t.node === node);
                    const { dx, dy } = ringOffset(mates.findIndex(t => t.player === player), mates.length);
                    const face = getTrainerAvatar(player.name);
                    return (
                        <div key={player.id}
                             className={['gmap-token', isTurn ? 'is-turn' : '', unset ? 'is-unset' : '', dragging ? 'is-dragging' : ''].join(' ')}
                             style={{
                                 left: `${dragging ? drag.x : node.x}%`, top: `${dragging ? drag.y : node.y}%`,
                                 '--pc': color, '--dx': dragging ? 0 : dx, '--dy': dragging ? 0 : dy,
                                 '--ring': mates.length > 2 ? 20 : 26,
                             }}
                             title={`${displayName(player)}: arrastra para cambiar de casilla`}
                             onPointerDown={e => handleDown(e, player.id)}
                             onPointerMove={handleMove}
                             onPointerUp={handleUp}
                             onPointerCancel={handleUp}>
                            {face ? <img src={face} alt="" draggable={false} /> : player.name[0]}
                            <span>{displayName(player)}</span>
                        </div>
                    );
                })}
            </div>

            {roller && (
                <div className="sale-notification" role="status">
                    {notice.die
                        ? <img className="gmap-notice-die" src={require(`../images/dices/dice${notice.die}.png`)} alt="" />
                        : <div className="gmap-notice-fly">🕊️</div>}
                    <div className="sale-notification-text">
                        {displayName(roller)} {notice.die
                            ? <>SACÓ <span className="sale-notification-item">{notice.die}</span></>
                            : 'VA A VOLAR'}
                    </div>
                </div>
            )}
            {failed && <div className="gmap-error" role="alert">No se pudo mover la ficha. Inténtalo otra vez.</div>}
        </div>
    );
};

export default GameMap;
