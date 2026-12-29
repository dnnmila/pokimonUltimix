import { useState } from 'react';
import '../../styles/_modalCaptureRoll.scss';

// ─── Tirada de captura ──────────────────────────────────────────────────────
//
// Se elige la Poké Ball (si se usa una) y se toca lo que salió en el dado físico,
// o se tira el digital. Con eso ya se sabe si se atrapó, así que no se pregunta
// nada más: se enseña el resultado un momento y se cierra solo.
//
// `discounts` son las rebajas de esta tirada ([{ label, amount }]): derrotarlo,
// el bono de un evento… No se guardan en ningún sitio, así que al siguiente
// intento el valor vuelve a ser el suyo.
//
// Sin `catchValue` (el Excel no lo trae, o no se captura con dado) sí hay que
// preguntarle al jugador si lo atrapó.
//
// Hay un tiro por Pokémon y turno (`used` = ya se gastó). Mientras no se tire,
// se sale tocando fuera.
const FACES = [1, 2, 3, 4, 5, 6];

// Lo que suma cada una según su carta de la tienda
const BALLS = [
    { bonus: 1, name: 'Poké Ball',  img: require('../../images/store/pokeball.png') },
    { bonus: 2, name: 'Great Ball', img: require('../../images/store/greatBall.png') },
    { bonus: 3, name: 'Ultra Ball', img: require('../../images/store/UltraBall.png') },
];

const RESULT_MS = 1300;   // lo que se ve el resultado antes de cerrarse

const ModalCaptureRoll = ({ name, img, catchValue, discounts = [], used = false, onRoll, onResult, onClose }) => {
    const [die, setDie]         = useState(null);
    const [ball, setBall]       = useState(null);
    const [rolling, setRolling] = useState(false);
    const [saving, setSaving]   = useState(false);   // registrando o enseñando el resultado
    const [error, setError]     = useState(false);
    // Solo cuenta al abrir: `used` pasa a true en cuanto se registra este tiro
    const [spent]               = useState(used);

    const known  = Number.isInteger(catchValue);
    const need   = known ? Math.max(1, catchValue - (ball?.bonus || 0) - discounts.reduce((n, d) => n + d.amount, 0)) : null;
    const caught = known && die !== null && die >= need;
    const locked = rolling || saving;

    const register = async (face, result, wait) => {
        setSaving(true);
        setError(false);
        if (await onRoll(face)) {
            setTimeout(() => onResult(result), wait);
            return;
        }
        // Se conserva la cara para reintentar: volver a tirar sería otro tiro
        setSaving(false);
        setError(true);
    };

    const choose = (face) => {
        setDie(face);
        if (known) register(face, face >= need, RESULT_MS);
    };

    const rollDigital = () => {
        setRolling(true);
        setTimeout(() => {
            setRolling(false);
            choose(1 + Math.floor(Math.random() * 6));
        }, 600);
    };

    if (spent) return (
        <div className="modal-backdrop capture-roll-backdrop" onClick={onClose}>
            <div className="levelup-prompt capture-roll" onClick={e => e.stopPropagation()}>
                <div className="levelup-prompt-title">Capturar a {name}</div>
                <div className="levelup-prompt-msg">Ya intentaste capturarlo en este turno.</div>
                <div className="levelup-prompt-buttons">
                    <button className="levelup-btn-no" onClick={onClose}>Cerrar</button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="modal-backdrop capture-roll-backdrop" onClick={() => { if (!locked && die === null) onClose(); }}>
            <div className="levelup-prompt capture-roll" onClick={e => e.stopPropagation()}>
                <div className="levelup-prompt-title">Capturar a {name}</div>
                {img && <img src={img} alt="" className="capture-roll-img" />}

                {known ? (
                    <div className="capture-roll-need">
                        Necesitas <b>{need}</b>{need < 6 ? ' o más' : ''}
                        <span>
                            Valor {catchValue}
                            {discounts.filter(d => d.amount > 0).map(d => ` · −${d.amount} ${d.label}`)}
                            {ball && ` · −${ball.bonus} por ${ball.name}`}
                        </span>
                        {need > 6 && <em>Con un solo dado no alcanza.</em>}
                    </div>
                ) : (
                    <div className="capture-roll-need"><span>Sin valor de captura registrado: míralo en su ficha.</span></div>
                )}

                {known && (
                    <div className="capture-roll-balls">
                        {BALLS.map(b => (
                            <button
                                key={b.bonus}
                                className={ball === b ? 'on' : ''}
                                aria-pressed={ball === b}
                                disabled={locked || die !== null}
                                onClick={() => setBall(ball === b ? null : b)}
                            >
                                <img src={b.img} alt={b.name} />
                                +{b.bonus}
                            </button>
                        ))}
                    </div>
                )}

                <div className="capture-roll-faces">
                    {FACES.map(n => (
                        <button
                            key={n}
                            className={die === n ? 'on' : ''}
                            disabled={locked || (error && die !== n)}
                            onClick={() => choose(n)}
                        >
                            <img src={require(`../../images/dices/dice${n}.png`)} alt={String(n)} />
                        </button>
                    ))}
                </div>

                <div className={`capture-roll-msg${known && die !== null && !error ? (caught ? ' yes' : ' no') : ''}`}>
                    {error ? `No se pudo registrar. ${known ? 'Toca el dado otra vez.' : 'Inténtalo otra vez.'}`
                        : rolling ? 'Tirando…'
                        : die === null ? '¿Cuánto sacaste?'
                        : !known ? `Sacaste ${die}. ¿Lo atrapaste?`
                        : caught ? `Sacaste ${die}: ¡atrapado!`
                        : `Sacaste ${die}: se escapó`}
                </div>

                {die === null && (
                    <div className="levelup-prompt-buttons">
                        <button className="levelup-btn-yes" disabled={rolling} onClick={rollDigital}>🎲 Dado digital</button>
                    </div>
                )}
                {die !== null && !known && (
                    <div className="levelup-prompt-buttons">
                        <button className="levelup-btn-yes" disabled={saving} onClick={() => register(die, true, 0)}>Sí</button>
                        <button className="levelup-btn-no" disabled={saving} onClick={() => register(die, false, 0)}>Se escapó</button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ModalCaptureRoll;
