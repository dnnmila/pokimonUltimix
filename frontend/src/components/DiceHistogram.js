import '../styles/_diceHistogram.scss';

// Conteo de dados de un jugador (`player.diceRolls`, ver Backend/models/Player.js).
// Lo usan /progress, con todos los jugadores, y la pantalla de cada uno.
export const DICE_KINDS = [
    { id: 'move',    label: 'Movimiento' },
    { id: 'battle',  label: 'Batalla' },
    { id: 'capture', label: 'Captura' },
];

// Los tres tipos juntos: todos los 1, todos los 2… Va aparte de DICE_KINDS porque
// se pinta con su propia escala; con la de los demás los dejaría aplastados.
export const TOTAL_KIND = { id: 'total', label: 'Total' };

const FACES = [1, 2, 3, 4, 5, 6];

const countOf = (player, kind, face) => (kind === TOTAL_KIND.id
    ? DICE_KINDS.reduce((sum, k) => sum + countOf(player, k.id, face), 0)
    : player?.diceRolls?.[kind]?.[face] || 0);

// Suma de varios jugadores, con la misma forma que uno solo.
export const sumPlayers = (players) => ({
    diceRolls: Object.fromEntries(DICE_KINDS.map(k => [k.id, Object.fromEntries(
        FACES.map(face => [face, players.reduce((sum, p) => sum + countOf(p, k.id, face), 0)]))])),
});

export const totalRolls = (player, kind) =>
    FACES.reduce((sum, face) => sum + countOf(player, kind, face), 0);

// La cara que más ha salido entre todos los jugadores y dados que se enseñan
// juntos. Compartirla es lo que hace comparables las barras de dos histogramas.
export const maxFaceCount = (players, kinds = DICE_KINDS) => Math.max(1, ...players.flatMap(p =>
    kinds.flatMap(k => FACES.map(face => countOf(p, k.id, face)))));

const DiceHistogram = ({ player, kind, max }) => (
    <div className="dice-hist">
        {FACES.map(face => {
            const n = countOf(player, kind, face);
            return (
                <div key={face} className="dice-hist-col" role="img"
                     aria-label={`Cara ${face}: ${n}`} title={`Cara ${face}: ${n}`}>
                    <span className={`dice-hist-n ${n ? '' : 'is-zero'}`}>{n}</span>
                    <span className="dice-hist-track">
                        <span className="dice-hist-bar" style={{ height: `${(n / max) * 100}%` }} />
                    </span>
                    <img src={require(`../images/dices/dice${face}.png`)} alt="" className="dice-hist-face" />
                </div>
            );
        })}
    </div>
);

export default DiceHistogram;
