import { useState } from 'react';
import '../../styles/_modalCaptureRoll.scss';

// ─── Tirada de captura ──────────────────────────────────────────────────────
//
// Se marca lo que salió en el dado físico, o se tira el digital, y se captura
// sacando el Catch Value o más. `discounts` son las rebajas de esta tirada
// ([{ label, amount }]): derrotarlo, el bono de un evento… No se guardan en
// ningún sitio, así que al siguiente intento el valor vuelve a ser el suyo.
//
// Sin `catchValue` (el Excel no lo trae, o no se captura con dado) la tirada se
// registra igual y es el jugador quien dice si lo atrapó.
//
// Hay un tiro por Pokémon y turno (`used` = ya se gastó). La carta de repetir da
// otro: se usa al fallar o al volver a abrir la ventana.
const FACES = [1, 2, 3, 4, 5, 6];

const ModalCaptureRoll = ({ name, img, catchValue, discounts = [], used = false, onRoll, onResult, onClose }) => {
    const [die, setDie]         = useState(null);
    const [digital, setDigital] = useState(false);   // salió del dado digital: ya no se cambia
    const [rolling, setRolling] = useState(false);
    const [bonus, setBonus]     = useState(0);       // carta u objeto de la mesa
    const [saving, setSaving]   = useState(false);
    const [error, setError]     = useState(false);
    const [spent, setSpent]     = useState(used);    // sin tiro disponible
    const [retry, setRetry]     = useState(false);   // el tiro es de la carta de repetir

    const known  = Number.isInteger(catchValue);
    const need   = known ? Math.max(1, catchValue - bonus - discounts.reduce((n, d) => n + d.amount, 0)) : null;
    const caught = known && die !== null && die >= need;
    const locked = digital || rolling || saving;

    const rollDigital = () => {
        setRolling(true);
        setDie(null);
        setTimeout(() => {
            setDie(1 + Math.floor(Math.random() * 6));
            setDigital(true);
            setRolling(false);
        }, 600);
    };

    // La cara se cuenta al confirmar y no al tocarla: así se puede corregir.
    const confirm = async (result) => {
        if (saving) return;
        setSaving(true);
        setError(false);
        if (await onRoll(die, retry)) return onResult(result);
        setSaving(false);
        setError(true);
    };

    // El tiro fallado también cuenta: se registra y se vuelve a empezar.
    const repeat = async () => {
        if (saving) return;
        setSaving(true);
        setError(false);
        const ok = await onRoll(die, retry);
        setSaving(false);
        if (!ok) return setError(true);
        setRetry(true);
        setDie(null);
        setDigital(false);
    };

    if (spent) return (
        <div className="modal-backdrop capture-roll-backdrop">
            <div className="levelup-prompt capture-roll">
                <div className="levelup-prompt-title">Capturar a {name}</div>
                <div className="levelup-prompt-msg">Ya intentaste capturarlo en este turno.</div>
                <div className="levelup-prompt-buttons">
                    <button className="levelup-btn-yes" onClick={() => { setSpent(false); setRetry(true); }}>Usar carta para repetir</button>
                    <button className="levelup-btn-no" onClick={onClose}>Cerrar</button>
                </div>
            </div>
        </div>
    );

    return (
        <div className="modal-backdrop capture-roll-backdrop">
            <div className="levelup-prompt capture-roll">
                <div className="levelup-prompt-title">Capturar a {name}</div>
                {img && <img src={img} alt="" className="capture-roll-img" />}

                {known ? (
                    <div className="capture-roll-need">
                        Necesitas <b>{need}</b>{need < 6 ? ' o más' : ''}
                        <span>
                            Valor {catchValue}
                            {discounts.filter(d => d.amount > 0).map(d => ` · −${d.amount} ${d.label}`)}
                            {bonus > 0 && ` · −${bonus} por carta`}
                        </span>
                        {need > 6 && <em>Con un solo dado no alcanza.</em>}
                    </div>
                ) : (
                    <div className="capture-roll-need"><span>Sin valor de captura registrado: míralo en su ficha.</span></div>
                )}

                {known && (
                    <div className="capture-roll-bonus">
                        Bono de carta
                        <button disabled={locked || bonus === 0} onClick={() => setBonus(b => b - 1)}>−</button>
                        <b>{bonus}</b>
                        <button disabled={locked || need === 1} onClick={() => setBonus(b => b + 1)}>+</button>
                    </div>
                )}

                <div className="capture-roll-faces">
                    {FACES.map(n => (
                        <button key={n} className={die === n ? 'on' : ''} disabled={locked} onClick={() => setDie(n)}>
                            <img src={require(`../../images/dices/dice${n}.png`)} alt={String(n)} />
                        </button>
                    ))}
                </div>

                <div className="capture-roll-msg">
                    {error ? 'No se pudo registrar la tirada. Inténtalo otra vez.'
                        : rolling ? 'Tirando…'
                        : die === null ? '¿Cuánto sacaste?'
                        : !known ? `Sacaste ${die}. ¿Lo atrapaste?`
                        : caught ? `Sacaste ${die}: ¡atrapado!`
                        : `Sacaste ${die}: se escapó`}
                </div>

                <div className="levelup-prompt-buttons">
                    {die === null && (
                        <button className="levelup-btn-yes" disabled={rolling} onClick={rollDigital}>🎲 Dado digital</button>
                    )}
                    {die !== null && known && (
                        <button className="levelup-btn-yes" disabled={saving} onClick={() => confirm(caught)}>
                            {caught ? 'Atrapar' : 'Continuar'}
                        </button>
                    )}
                    {die !== null && !known && (
                        <>
                            <button className="levelup-btn-yes" disabled={saving} onClick={() => confirm(true)}>Sí</button>
                            <button className="levelup-btn-no" disabled={saving} onClick={() => confirm(false)}>Se escapó</button>
                        </>
                    )}
                    {die !== null && !caught && (
                        <button className="levelup-btn-yes" disabled={saving} onClick={repeat}>Usar carta para repetir</button>
                    )}
                    {/* Con el digital ya tirado no hay marcha atrás */}
                    {!locked && <button className="levelup-btn-no" onClick={onClose}>No tirar</button>}
                </div>
            </div>
        </div>
    );
};

export default ModalCaptureRoll;
