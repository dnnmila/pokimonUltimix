import React from 'react';
import { typeColor } from '../pokemonTypes';
import { previewMaxMoves, maxEffectText } from '../data/maxMoves';

const typeIcon = (type) => { try { return require(`../images/Types/${type}.png`); } catch { return null; } };

// En qué se convierten los ataques de un Pokémon al dinamaxizarse, en cuadritos
// con el icono del tipo, como en la guía de efectos. El nombre chico es el
// ataque del token: sin él no se sabe por qué Stun Spore acaba en Max Guard.
const MaxMoveCards = ({ pkm }) => (
    <div className="maxcards">
        {previewMaxMoves(pkm).map((atk, i) => (
            <div key={atk.id || i} className="maxcard" style={{ '--max-type': typeColor(atk.type) }}>
                <div className="maxcard-head">
                    <span className="maxcard-icon"
                          style={typeIcon(atk.type) ? { backgroundImage: `url(${typeIcon(atk.type)})` } : {}} />
                    <span className="maxcard-names">
                        <b>{atk.name}</b>
                        <small>{atk.baseName}</small>
                    </span>
                    <span className="maxcard-str">{atk.strength}</span>
                </div>
                <div className="maxcard-eff">{maxEffectText(atk.maxMove, 'es')}</div>
            </div>
        ))}
    </div>
);

export default MaxMoveCards;
