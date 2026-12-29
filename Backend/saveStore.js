import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// ─── Partidas guardadas ─────────────────────────────────────────────────────
//
// Una partida, un fichero: `<datos>/games/<id>.json`, con el `game` entero. Sirve
// para las dos cosas, continuarla y sacar estadísticas. No hay un resumen aparte
// a propósito: al guardarlo todo, una estadística nueva también sale para las
// partidas viejas.
//
// En Railway el disco se borra en cada despliegue, salvo que el servicio tenga un
// volumen; al montarlo, Railway define RAILWAY_VOLUME_MOUNT_PATH él solo. El
// volumen va en una carpeta suya (/data) y NO encima de Backend/saves, que
// taparía los tableros, que sí viajan en el repositorio.
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SAVES_DIR = path.join(__dirname, 'saves');
const VOLUME = process.env.RAILWAY_VOLUME_MOUNT_PATH;
const GAMES_DIR = path.join(VOLUME || SAVES_DIR, 'games');
const DELETED_DIR = path.join(GAMES_DIR, 'deleted');
const LEGACY_SAVE = path.join(SAVES_DIR, 'autosave.json');

// Falso solo en Railway sin volumen: lo guardado durará hasta el próximo despliegue
export const isPersistent = () => Boolean(VOLUME) || !process.env.RAILWAY_ENVIRONMENT_NAME;

export const newGameId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

// El id llega del navegador y acaba en una ruta: nada que no sea letra, número o guion
const fileOf = (id) => {
    if (!/^[\w-]+$/.test(String(id))) throw new Error('Id de partida no válido');
    return path.join(GAMES_DIR, `${id}.json`);
};

// Se escribe aparte y se renombra: si el servidor se cae a medias, queda entera
// la versión anterior en vez de un fichero cortado.
const writeWhole = (file, game) => {
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(game), 'utf8');
    fs.renameSync(`${file}.tmp`, file);
};

// El auto-guardado único de antes entra en la lista como una partida más. Solo la
// primera vez, cuando aún no existe la carpeta; el fichero original no se toca.
const ensureDir = () => {
    if (fs.existsSync(GAMES_DIR)) return;
    fs.mkdirSync(GAMES_DIR, { recursive: true });
    if (!fs.existsSync(LEGACY_SAVE)) return;
    try {
        const saved = JSON.parse(fs.readFileSync(LEGACY_SAVE, 'utf8'));
        saved.id = newGameId();
        saved.savedAt = fs.statSync(LEGACY_SAVE).mtimeMs;
        writeWhole(fileOf(saved.id), saved);
    } catch (error) {
        console.error('No se pudo recuperar el auto-guardado anterior:', error);
    }
};

export const hasSave = (id) => fs.existsSync(fileOf(id));

export const writeSave = (game) => {
    ensureDir();
    writeWhole(fileOf(game.id), game);
};

export const readSave = (id) => {
    ensureDir();
    return JSON.parse(fs.readFileSync(fileOf(id), 'utf8'));
};

// De la guardada más recientemente a la más antigua. Un fichero estropeado se
// salta: no puede dejar sin lista a los demás.
export const readAllSaves = () => {
    ensureDir();
    return fs.readdirSync(GAMES_DIR)
        .filter(f => f.endsWith('.json'))
        .flatMap(f => {
            try {
                return [JSON.parse(fs.readFileSync(path.join(GAMES_DIR, f), 'utf8'))];
            } catch (error) {
                console.error(`Partida ilegible: ${f}`, error.message);
                return [];
            }
        })
        .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
};

// Borrar es apartarla: sale de la lista y de las estadísticas, pero se puede
// recuperar a mano moviéndola de vuelta.
export const removeSave = (id) => {
    const file = fileOf(id);
    if (!fs.existsSync(file)) return false;
    fs.mkdirSync(DELETED_DIR, { recursive: true });
    fs.renameSync(file, path.join(DELETED_DIR, `${id}.json`));
    return true;
};
