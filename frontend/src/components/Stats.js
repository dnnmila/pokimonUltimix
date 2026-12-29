import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import SERVER_IP from '../config';
import { getTrainerAvatar } from '../data/trainers';
import { GENERATIONS, getGeneration } from '../data/generations';
import { formatDate, formatTime } from '../formatGame';
import { awards, gameDate, inPeriod, playerStats } from '../gameStats';
import DiceTable from './DiceTable';
import '../styles/_stats.scss';

// Estadísticas de todas las partidas guardadas, por mes, por año o de siempre.
// El servidor manda el resumen de cada partida y aquí se filtra y se suma.
const MODES = [
    { id: 'month', label: 'Mes' },
    { id: 'year',  label: 'Año' },
    { id: 'all',   label: 'Siempre' },
];

const COLUMNS = [
    { label: 'Jugó',       value: p => p.finished },
    { label: 'Ganó',       value: p => p.wins },
    { label: '2.º',        value: p => p.seconds },
    { label: '3.º',        value: p => p.thirds },
    { label: 'Perdió',     value: p => p.losses },
    { label: '% ganadas',  value: p => (p.winRate === null ? '—' : `${Math.round(p.winRate * 100)}%`) },
    { label: 'Puntos',     value: p => p.points },
    { label: 'Medallas',   value: p => p.badges },
    { label: 'Capturas',   value: p => p.catches },
    { label: 'Niveles',    value: p => p.levels },
    { label: 'Derrotas vs. líderes', value: p => p.gymLosses },
    { label: 'Dados',      value: p => p.rolls },
    { label: 'Promedio del dado', value: p => (p.average === null ? '—' : p.average.toFixed(2)) },
];

const score = ({ won, lost }) => (won + lost ? `${won} – ${lost}` : '—');

const BATTLE_COLUMNS = [
    { label: 'Contra jugadores', value: p => score(p.battles.player) },
    { label: 'Contra líderes',   value: p => score(p.battles.leader) },
    { label: 'Contra salvajes',  value: p => score(p.battles.wild) },
    { label: 'En eventos',       value: p => score(p.battles.event) },
    { label: 'Todas',            value: p => score(p.allBattles) },
];

const PlayersTable = ({ players, columns }) => (
    <div className="stats-table">
        <table>
            <thead>
                <tr>
                    <th scope="col">Jugador</th>
                    {columns.map(c => <th key={c.label} scope="col">{c.label}</th>)}
                </tr>
            </thead>
            <tbody>
                {players.map(p => (
                    <tr key={p.name}>
                        <th scope="row">
                            <span className="stats-avatar"
                                  style={{ backgroundImage: `url(${getTrainerAvatar(p.name)})` }} />
                            {p.name}
                        </th>
                        {columns.map(c => <td key={c.label}>{c.value(p)}</td>)}
                    </tr>
                ))}
            </tbody>
        </table>
    </div>
);

// Con resultado, en orden de llegada; a medias, solo quiénes jugaban
const lineUp = (game) => (game.ended
    ? [...game.players].sort((a, b) => a.place - b.place)
        .map(p => `${p.place}.º ${p.name} (${p.points})`).join(' · ')
    : game.players.map(p => p.name).join(', '));

const Stats = () => {
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [error, setError] = useState(null);
    const [mode, setMode] = useState('month');
    const [anchor, setAnchor] = useState(() => new Date());
    const [asking, setAsking] = useState(null);   // id de la partida que se va a borrar

    const load = useCallback(async () => {
        try {
            const res = await fetch(`${SERVER_IP}/saved-games`);
            if (!res.ok) throw new Error(res.status);
            setData(await res.json());
        } catch (e) {
            setError('No se pudieron leer las partidas guardadas.');
        }
    }, []);
    useEffect(() => { load(); }, [load]);

    const games = useMemo(() => (data?.games || []).filter(g => inPeriod(g, mode, anchor)), [data, mode, anchor]);
    const stats = useMemo(() => playerStats(games), [games]);
    const prizes = useMemo(() => awards(stats, games), [stats, games]);
    const finished = games.filter(g => g.ended).length;
    const fighters = stats.filter(p => p.allBattles.won + p.allBattles.lost > 0);
    const maps = GENERATIONS
        .map(g => ({ ...g, played: games.filter(x => getGeneration(x.generation).gen === g.gen).length }))
        .filter(g => g.map || g.played);

    // Al día 1: restar un mes al 31 de marzo daría otra vez marzo
    const step = (n) => setAnchor(a => (mode === 'year'
        ? new Date(a.getFullYear() + n, 0, 1)
        : new Date(a.getFullYear(), a.getMonth() + n, 1)));

    const remove = async (id) => {
        setAsking(null);
        setError(null);
        try {
            const res = await fetch(`${SERVER_IP}/delete-game`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            });
            if (!res.ok) setError((await res.json()).message);
            await load();
        } catch (e) {
            setError('No se pudo borrar la partida.');
        }
    };

    return (
        <div className="progress-chart-page stats-page">
            <button className="stats-back" onClick={() => navigate('/home')}>← Menú</button>
            <div className="progress-chart-title">Estadísticas</div>

            {data && !data.persistent && (
                <div className="stats-warning">
                    <b>Estas partidas se borrarán con la próxima actualización.</b> Falta agregarle un
                    volumen al servicio en Railway.
                </div>
            )}

            <div className="pt-filters">
                {MODES.map(m => (
                    <button key={m.id} className={`pt-filter ${mode === m.id ? 'is-on' : ''}`}
                            aria-pressed={mode === m.id} onClick={() => setMode(m.id)}>
                        {m.label}
                    </button>
                ))}
            </div>

            {mode !== 'all' && (
                <div className="stats-period">
                    <button aria-label="Anterior" onClick={() => step(-1)}>‹</button>
                    <span>
                        {mode === 'year' ? anchor.getFullYear()
                            : anchor.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}
                    </span>
                    <button aria-label="Siguiente" onClick={() => step(1)}>›</button>
                </div>
            )}

            {error && <div className="stats-warning">{error}</div>}
            {!data && !error && <div className="progress-chart-empty">Buscando partidas…</div>}
            {data && games.length === 0 && (
                <div className="progress-chart-empty">No hay partidas guardadas en este periodo.</div>
            )}

            {games.length > 0 && (
                <>
                    <div className="stats-tiles">
                        <div><b>{finished}</b>{finished === 1 ? 'terminada' : 'terminadas'}</div>
                        <div><b>{games.length - finished}</b>sin terminar</div>
                        <div><b>{formatTime(games.reduce((sum, g) => sum + g.timePlayed, 0))}</b>jugados</div>
                        <div><b>{stats.reduce((sum, p) => sum + p.rolls, 0)}</b>dados tirados</div>
                    </div>

                    <div className="pt-dice-title">Jugadores</div>
                    <PlayersTable players={stats} columns={COLUMNS} />
                    <div className="stats-note">
                        Jugó, ganó, los lugares, perdió y los puntos cuentan solo las partidas terminadas. Lo demás
                        suma también las que quedaron a medias.
                    </div>

                    {fighters.length > 0 && (
                        <>
                            <div className="pt-dice-title">Batallas</div>
                            <PlayersTable players={fighters} columns={BATTLE_COLUMNS} />
                            <div className="stats-note">
                                Ganadas – perdidas. Cada combate entre dos Pokémon cuenta por separado.
                            </div>
                        </>
                    )}

                    <div className="pt-dice-title">Mapas</div>
                    <div className="stats-tiles">
                        {maps.map(m => <div key={m.gen}><b>{m.played}</b>{m.region}</div>)}
                    </div>

                    {prizes.length > 0 && (
                        <>
                            <div className="pt-dice-title">Premios</div>
                            <div className="stats-awards">
                                {prizes.map(a => (
                                    <div key={a.title}>
                                        <span>{a.title}</span>
                                        <b>{a.names.join(', ')}</b>
                                        <span>{a.text}</span>
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    <DiceTable players={stats} />

                    <div className="pt-dice-title">Partidas</div>
                    <div className="stats-games">
                        {games.map(g => (
                            <div key={g.id} className="stats-game">
                                <div className="stats-game-info">
                                    <b>{g.ended ? `Ganó ${g.winner}` : 'Sin terminar'}</b>
                                    <span>
                                        {formatDate(gameDate(g))} · {getGeneration(g.generation).region} · Ronda {g.round} · {formatTime(g.timePlayed)}
                                    </span>
                                    <span>{lineUp(g)}</span>
                                </div>
                                {asking === g.id ? (
                                    <div className="stats-game-ask">
                                        ¿Borrarla? También sale de las estadísticas.
                                        <button className="is-danger" onClick={() => remove(g.id)}>Borrar</button>
                                        <button onClick={() => setAsking(null)}>Cancelar</button>
                                    </div>
                                ) : (
                                    <button onClick={() => setAsking(g.id)}>Borrar</button>
                                )}
                            </div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

export default Stats;
