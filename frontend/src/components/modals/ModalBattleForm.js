import React from 'react';
import { displayName } from '../../moteName';

const plainName = (name) => (name || '').replace(/<\/?i>/g, '');

// «¿Con qué forma sube?». Sale al elegir un Pokémon con Mega o G-Max: antes
// estaban en otra pestaña del equipo y nadie las encontraba. Dynamax y Tera no
// pasan por aquí: son el mismo token, y se encienden con un botón.
//
// Se enseña el token de cada forma, que es donde se leen sus ataques. Tocar uno
// lo elige; cerrar deja la que ya tenía.
const ModalBattleForm = ({ base, forms, current, tokenArt, onPick, onClose }) => {
    if (!base || !forms?.length) return null;

    return (
        <div className="bform-backdrop" onClick={onClose}>
            <div className="bform" onClick={e => e.stopPropagation()}>
                <div className="bform-title">¿Con qué forma sube {displayName(base)}?</div>
                <div className="bform-options">
                    {forms.map(({ id, kind, label, fighter }) => {
                        const art = tokenArt(fighter.pokedex);
                        return (
                            <div key={id}
                                 className={`bform-card bform-card--${kind} ${current === id ? 'is-on' : ''}`}
                                 onClick={() => onPick(fighter)}>
                                <span className="bform-label">{label}</span>
                                {art
                                    ? <img className="bform-token" src={art} alt={plainName(fighter.name)} />
                                    : <div className="bform-token bform-token--none">Sin token</div>}
                                <div className="bform-name">{plainName(fighter.name)}</div>
                                <div className="bform-lvl">Nivel {fighter.totalLevel}</div>
                            </div>
                        );
                    })}
                </div>
                <button className="bform-close" onClick={onClose}>Cerrar</button>
            </div>
        </div>
    );
};

export default ModalBattleForm;
