import { applyDynamax, canDynamax } from './maxMoves';
import { applyTera, hasTeraOrb } from './teraTypes';
import { typeLabel } from '../pokemonTypes';

// ─────────────────────────────────────────────────────────────────────────────
//  Con qué formas puede subir un Pokémon a la batalla.
//
//  Hay dos clases, y se eligen distinto a propósito:
//    - Mega y G-Max tienen TOKEN PROPIO: son fichas aparte que ya existen en el
//      jugador (`megas` / `gmaxes`). Se preguntan al tocar al Pokémon.
//    - Dynamax y Tera son el MISMO token con otros ataques o tipo: una copia
//      transformada. Son interruptores, y nadie los ve hasta que los busca —la
//      mayoría de las batallas no los usan—.
// ─────────────────────────────────────────────────────────────────────────────

// Las megas viejas no guardaban de quién salieron: se reconocen por el POKEDEX,
// que es el de la base con letras delante (igual que Player.removeMegasOf).
const isMegaOf = (mega, pkm) => (mega.basePokemonId
    ? mega.basePokemonId === pkm.id
    : mega.pokedex === pkm.evolution
        || String(mega.pokedex || '').replace(/^[A-Za-z]+/, '') === pkm.pokedex);

/** Las formas con token propio, la normal siempre primero. `owner`: jugador o rival. */
export const formsFor = (owner, pkm) => {
    if (!pkm) return [];
    const out = [{ id: pkm.id, kind: 'normal', label: 'Normal', fighter: pkm }];

    (owner?.megas || []).filter(m => isMegaOf(m, pkm)).forEach(m =>
        out.push({ id: m.id, kind: 'mega', label: 'Mega', fighter: m }));

    // La ficha Dynamax es del jugador y se gasta a mano: sin ella no hay G-Max
    const gmax = owner?.dynamax && (owner.gmaxes || []).find(g => g.pokedex === pkm.gmaxPokedex);
    if (gmax) out.push({ id: gmax.id, kind: 'gmax', label: 'G-Max', fighter: gmax });
    return out;
};

/**
 * Los interruptores del que pelea. `fighter` es lo que pasa a subir al tocarlo:
 * transformado si estaba apagado, el normal si estaba encendido. Encender uno
 * apaga el otro, porque los dos parten del normal. Una mega o un G-Max no llevan.
 */
export const togglesFor = (owner, base, fighter, { tera = true } = {}) => {
    if (!base || !fighter || fighter.id !== base.id) return [];
    const out = [];
    if (owner?.dynamax && canDynamax(base)) {
        const on = Boolean(fighter.dynamaxActive);
        out.push({ kind: 'dynamax', label: 'Dynamax', on, fighter: on ? base : applyDynamax(base) });
    }
    if (tera && hasTeraOrb(base)) {
        const on = Boolean(fighter.teraActive);
        out.push({ kind: 'tera', label: `Tera ${typeLabel(base.teraType)}`, on, fighter: on ? base : applyTera(base) });
    }
    return out;
};

/** El Pokémon del equipo al que pertenece el que pelea, venga en la forma que venga. */
export const baseOf = (owner, fighter) => {
    if (!fighter) return null;
    const team = owner?.pokemons || [];
    return team.find(p => p.id === fighter.id)
        || team.find(p => p.gmaxPokedex && p.gmaxPokedex === fighter.pokedex)
        || team.find(p => isMegaOf(fighter, p))
        || fighter;
};
