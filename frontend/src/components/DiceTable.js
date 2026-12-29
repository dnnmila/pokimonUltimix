import { getTrainerAvatar } from '../data/trainers';
import DiceHistogram, { DICE_KINDS, TOTAL_KIND, maxFaceCount, sumPlayers, totalRolls } from './DiceHistogram';
import '../styles/_progressChart.scss';
import { displayName } from '../moteName';

export const PLAYER_COLORS = ['#60a5fa', '#4ade80', '#f472b6', '#facc15', '#f87171', '#c084fc', '#fb923c', '#34d399'];

// Celdas de dados de una fila: los tres tipos y el total. `group` son las filas
// con las que se compara, que son las que fijan la escala de las barras.
const DiceCells = ({ player, group }) => [...DICE_KINDS, TOTAL_KIND].map(k => (
    <td key={k.id} className={k === TOTAL_KIND ? 'pt-dice-sum' : ''}>
        <DiceHistogram player={player} kind={k.id}
                       max={maxFaceCount(group, k === TOTAL_KIND ? [TOTAL_KIND] : DICE_KINDS)} />
        <div className="pt-dice-total">Total: {totalRolls(player, k.id)}</div>
    </td>
));

// Dados de varios jugadores, cara a cara, con la suma de todos al pie. La usan
// /progress (la partida en curso) y /stats (varias partidas juntas).
const DiceTable = ({ players }) => {
    const everyone = sumPlayers(players);
    return (
        <>
            <div className="pt-dice-title">Dados de cada jugador</div>
            <div className="pt-dice">
                <table>
                    <thead>
                        <tr>
                            <th scope="col">Jugador</th>
                            {[...DICE_KINDS, TOTAL_KIND].map(k => <th key={k.id} scope="col">{k.label}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {players.map((player, idx) => (
                            <tr key={player.id} style={{ '--pt-color': PLAYER_COLORS[idx % PLAYER_COLORS.length] }}>
                                <th scope="row">
                                    <div className="pt-dice-player">
                                        <div className="pt-name-avatar"
                                             style={{ backgroundImage: `url(${getTrainerAvatar(player.name)})` }} />
                                        <div className="pt-name-label">{displayName(player)}</div>
                                    </div>
                                </th>
                                <DiceCells player={player} group={players} />
                            </tr>
                        ))}
                    </tbody>
                    <tfoot>
                        <tr>
                            <th scope="row">Todos los jugadores</th>
                            <DiceCells player={everyone} group={[everyone]} />
                        </tr>
                    </tfoot>
                </table>
            </div>
        </>
    );
};

export default DiceTable;
