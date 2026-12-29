import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SERVER_IP from '../config';
import { getGeneration } from '../data/generations';
import { formatDate, formatTime } from '../formatGame';
import pokeball from '../images/Poke_Ball.png';

// Arte de fondo de la portada. Cambiar solo esta línea cuando esté lista la
// ilustración definitiva.
import startArt from '../images/newSeasonBG.jpg';

// Una partida a medias, para continuarla
const SavedGame = ({ save, busy, onOpen }) => {
    const region = getGeneration(save.generation);
    const savedAt = formatDate(save.savedAt);
    return (
        <div
            className='start-save'
            style={{ '--save-color': region.color, '--save-tint': region.tint }}
            onClick={onOpen}
        >
            <div
                className='start-save__map'
                style={region.map ? { backgroundImage: `url(${region.map})` } : {}}
            />
            <div className='start-save__info'>
                <div className='start-save__title'>{savedAt}</div>
                <div className='start-save__meta'>
                    <span>{region.region}</span>
                    <span>{save.players.length} jugadores</span>
                    <span>Ronda {save.round}</span>
                    <span>{formatTime(save.timePlayed)}</span>
                </div>
                <div className='start-save__players'>
                    {save.players.map(p => (
                        <span key={p.id} className='start-save__player'>
                            {p.name}
                            <b>{p.badges}</b>
                        </span>
                    ))}
                </div>
            </div>
            <button className='start-save__open' disabled={busy}>Abrir</button>
        </div>
    );
};

const Game = ({ onStartGame, onLoadGame }) => {
    const navigate = useNavigate();
    // Solo las que se quedaron a medias; las terminadas están en Estadísticas
    const [saves, setSaves] = useState([]);
    const [loadingSave, setLoadingSave] = useState(true);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        fetch(`${SERVER_IP}/saved-games`)
            .then(res => res.json())
            .then(data => { if (!cancelled) setSaves(data.games.filter(g => !g.ended)); })
            .catch(() => {})   // sin lista se puede empezar una nueva igual
            .finally(() => { if (!cancelled) setLoadingSave(false); });
        return () => { cancelled = true; };
    }, []);

    const handleStartGame = async () => {
        if (busy) return;
        setBusy(true);
        await onStartGame();
        navigate('/selectGeneration');
    };

    const handleLoadGame = async (id) => {
        if (busy) return;
        setBusy(true);
        if (await onLoadGame(id)) navigate('/game');
        else setBusy(false);
    };

    return (
        <div className='start-screen' style={{ backgroundImage: `url(${startArt})` }}>
            <div className='start-screen__veil' />

            <div className='start-screen__content'>
                <div className='start-title'>
                    <h1 className='start-title__main'>Pokimon Master Trainer</h1>
                    <span className='start-title__sub'>V2.0</span>
                </div>

                <div className='start-panel'>
                    <button className='start-new' onClick={handleStartGame} disabled={busy}>
                        <img className='start-new__ball' src={pokeball} alt='' />
                        <span>Nueva partida</span>
                    </button>

                    {(loadingSave || saves.length > 0) && (
                        <div className='start-panel__divider'><span>o continúa</span></div>
                    )}

                    {loadingSave && (
                        <div className='start-save start-save--empty'>Buscando partidas guardadas…</div>
                    )}

                    {saves.length > 0 && (
                        <div className='start-saves'>
                            {saves.map(save => (
                                <SavedGame key={save.id} save={save} busy={busy} onOpen={() => handleLoadGame(save.id)} />
                            ))}
                        </div>
                    )}

                    <button className='start-stats' onClick={() => navigate('/stats')}>Estadísticas</button>
                </div>
            </div>
        </div>
    );
};

export default Game;
