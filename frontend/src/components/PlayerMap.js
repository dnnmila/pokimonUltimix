import { useState } from 'react';
import ModalInteractiveMap from './modals/ModalInteractiveMap';
import { displayName } from '../moteName';
import iconBall from '../images/Poke_Ball.png';
import iconCrown from '../images/corona.png';
import iconMart from '../images/mart.png';
import iconPotion from '../images/potion.webp';

// ─── Mapa del jugador ───────────────────────────────────────────────────────
//
// El mapa de siempre con los botones de la casilla abajo: revivir, tienda, retar y
// capturar. Para un turno rápido no hace falta volver al home.
//
// No tiene reglas propias: SimPlayer le pasa las mismas acciones que usa su home, y
// las batallas y la tienda se abren encima. Lo único suyo es el DÓNDE: cada botón
// sale solo en la casilla donde sirve. En el turno propio a un líder solo se le reta
// de verdad, en su ciudad y una vez; simular queda para el turno de los demás.

// Ciudad = con gimnasio o sin él, igual que para volar
const isCity = (here) => here?.type === 'gym' || here?.type === 'city';

const PANEL_TITLES = { team: 'Mi equipo', wild: 'Pokémon salvaje', revive: 'Revivir' };

// Solo el icono, para dejar ver el mapa. `main` = lo que toca hacer en esta casilla.
// Sin `img` son las espadas de retar.
const ActionIcon = ({ label, img, mark, main, onClick }) => (
    <button className={`pmap-icon ${main ? 'pmap-icon--main' : ''}`} title={label} aria-label={label} onClick={onClick}>
        {img ? <img src={img} alt="" /> : '⚔️'}
        {mark && <em>{mark}</em>}
    </button>
);

const PlayerMap = ({
    show, onClose, hidden, isMyTurn, here, map,
    team, teamCards, getImg, canEvolve, wildSearch, wild, wildDone, onOpenWild,
    leaders, leaderStatus, onChallenge, onLeague, onStore, storePending, onRevive,
    panel, onPanel, onNextTurn,
}) => {
    const canChallenge = (order) => isMyTurn && here?.type === 'gym' && here.order === order && leaderStatus(order) === 'pending';
    const hereLeader = here?.type === 'gym' && canChallenge(here.order) ? leaders[here.order - 1] : null;
    const dead = team.filter(pkm => pkm?.state === 'Dead');

    // Botones de la ficha de un líder al tocarlo en el mapa
    const leaderActions = (order) => {
        const leader = leaders[order - 1];
        if (!leader) return null;
        if (canChallenge(order)) return (
            <div className="pmap-leader-actions">
                <button className="pmap-btn pmap-btn--fight" onClick={() => onChallenge(leader, order)}>⚔️ Retar</button>
            </div>
        );
        if (!isMyTurn) return (
            <div className="pmap-leader-actions">
                <button className="pmap-btn" onClick={() => onChallenge(leader, order)}>Simular pelea</button>
                <span>Es solo práctica: para que cuente, rétalo en tu turno.</span>
            </div>
        );
        if (leaderStatus(order) === 'won') return null;
        return (
            <div className="pmap-leader-actions">
                <span>{leaderStatus(order) === 'lost' ? 'Ya lo retaste en este turno.' : 'Para retarlo tienes que estar en su ciudad.'}</span>
            </div>
        );
    };

    // Revivir y debilitar son la misma acción en el servidor: un doble toque lo volvería
    // a debilitar
    const [reviving, setReviving] = useState(false);
    const revive = async (pkm) => {
        setReviving(true);
        await onRevive(pkm);
        setReviving(false);
        if (dead.length === 1) onPanel(null);
    };

    const footer = (
        <div className="pmap-foot">
            <button className="pmap-team" onClick={() => onPanel('team')} aria-label="Ver mi equipo">
                {team.map((pkm, i) => (pkm ? (
                    <span key={pkm.id} className={`pmap-pkm ${pkm.state === 'Dead' ? 'is-dead' : ''}`} title={displayName(pkm)}>
                        {getImg(pkm) && <img src={getImg(pkm)} alt={displayName(pkm)} />}
                        <em>{pkm.totalLevel}</em>
                        {canEvolve(pkm) && <i title="Puede evolucionar">↑</i>}
                    </span>
                ) : <span key={`empty-${i}`} className="pmap-pkm is-empty" />))}
            </button>

            <div className="pmap-actions">
                {dead.length > 0 && (
                    <ActionIcon label="Revivir" img={iconPotion} mark={dead.length} onClick={() => onPanel('revive')} />
                )}
                {isCity(here) && (
                    <ActionIcon label={storePending ? 'Compra pendiente' : 'Tienda'} img={iconMart} mark={storePending ? '…' : null} onClick={onStore} />
                )}
                {hereLeader && (
                    <ActionIcon main label={`Retar a ${hereLeader.name}`} onClick={() => onChallenge(hereLeader, here.order)} />
                )}
                {here?.type === 'league' && isMyTurn && (
                    <ActionIcon main label="Elite 4 y Campeón" img={iconCrown} onClick={onLeague} />
                )}
                {here?.type === 'catch' && isMyTurn && wild && (
                    <>
                        <button className="pmap-icon" title="Buscar otro Pokémon" aria-label="Buscar otro Pokémon"
                                onClick={() => onPanel('wild')}>🔍</button>
                        <ActionIcon main label={`Capturar a ${wild.name}`} img={wild.img || iconBall} onClick={onOpenWild} />
                    </>
                )}
                {here?.type === 'catch' && isMyTurn && !wild && !wildDone && (
                    <ActionIcon main label="Capturar" img={iconBall} onClick={() => onPanel('wild')} />
                )}
                {isMyTurn && (
                    <button className="pmap-btn pmap-btn--next" onClick={onNextTurn}>Next Turn →</button>
                )}
            </div>
        </div>
    );

    return (
        <div className={`pmap ${!show || hidden ? 'is-hidden' : ''}`}>
            <ModalInteractiveMap
                {...map}
                show={show}
                onClose={() => (panel ? onPanel(null) : onClose())}
                hidden={hidden}
                myTurn={isMyTurn}
                leaderActions={leaderActions}
                footer={footer}
            />

            {/* Quedan debajo de los modales que abren (adjuntar, apodo, evolución,
                ficha del salvaje) */}
            {panel && (
                <div className="pmap-panel-backdrop" onClick={() => onPanel(null)}>
                    <div className={`pmap-panel pmap-panel--${panel}`} onClick={e => e.stopPropagation()}>
                        <div className="pmap-panel-head">
                            <span>{PANEL_TITLES[panel]}</span>
                            <button onClick={() => onPanel(null)} aria-label="Cerrar">✕</button>
                        </div>
                        {panel === 'team' && (
                            <>
                                <div className="sim-hud-team-row">{teamCards}</div>
                                <p>Toca el nombre para cambiarlo, el dibujo para debilitarlo o revivirlo, y «+ Attach» para ponerle algo.</p>
                            </>
                        )}
                        {panel === 'wild' && wildSearch}
                        {panel === 'revive' && dead.map(pkm => (
                            <button key={pkm.id} className="pmap-btn pmap-revive" disabled={reviving} onClick={() => revive(pkm)}>
                                {getImg(pkm) && <img src={getImg(pkm)} alt="" />} {displayName(pkm)} <span>Revivir</span>
                            </button>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
};

export default PlayerMap;
