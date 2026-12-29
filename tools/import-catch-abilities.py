#!/usr/bin/env python3
"""Copia el Catch Value y las habilidades del Excel de Pokémon a la tabla `pokemons`.

    python3 tools/import-catch-abilities.py ~/Downloads/pokemon_combinado.xlsx [--write] [--db RUTA]

Sin --write solo enseña qué haría. Se puede repetir: vuelve a escribir los mismos valores.

  CATCH_VALUE  número a sacar (o más) para capturarlo. NULL = el Excel no lo trae
               o no se captura con dado ({-}).
  ABILITIES    'Fly', 'Surf,Dig'… separadas por coma; '' = ninguna. NULL = no está en el Excel.
"""
import argparse, collections, os, re, sqlite3, unicodedata
import openpyxl

# POKEDEX de la base -> columna «Pokémon Image» del Excel, para los que no casan
# por número y nombre (erratas de uno u otro lado y formas con el mismo nombre).
ALIASES = {
    '0029': 'Nidoran-Female', '0032': 'Nidoran-Male', 'A0076': 'Golem-Alola',
    'M0115': 'Kangaskhan-Mega', '0358': 'Chimecho', '0440': 'Happiny',
    '0453': 'Croagunk', '0492e': 'Shaymin-Sky', '0678i': 'Meowstic-Male',
    '0678': 'Meowstic-Female', 'U0720': 'Hoopa-Unbound', '0720': 'Hoopa',
    'C0889': 'Zamazenta-Crowned',
}

def norm(name):
    s = re.sub(r'<[^>]+>', '', str(name)).lower().replace('g-max', 'gmax')
    s = ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))
    return ' '.join(sorted(re.sub(r'[^a-z0-9]+', ' ', s).split()))

def number(s):
    m = re.search(r'\d+', str(s or ''))
    return int(m.group()) if m else None

def values(row):
    catch = str(row['Catch Value']).strip()
    abilities = [str(row[c]).strip() for c in row if c and re.fullmatch(r'Ability \d+', c)]
    return (int(catch) if catch.isdigit() else None,
            ','.join(a for a in abilities if a not in ('-', 'None', '')))

ap = argparse.ArgumentParser()
ap.add_argument('xlsx')
ap.add_argument('--db', default=os.path.join(os.path.dirname(__file__), '../Backend/db/pokimonULTIMIX.sqlite'))
ap.add_argument('--write', action='store_true')
args = ap.parse_args()

rows = list(openpyxl.load_workbook(args.xlsx, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True))
sheet = [dict(zip(rows[0], r)) for r in rows[1:] if r[4]]
by_number, by_image = collections.defaultdict(list), {}
for r in sheet:
    by_number[number(r['Number'])].append(r)
    by_image[str(r['Pokémon Image']).split('/')[-1]] = r

db = sqlite3.connect(args.db)
updates, missing = {}, []
for dex, name, atk1, atk2 in db.execute(
        "SELECT POKEDEX, NAME, ATK1, ATK2 FROM pokemons WHERE POKEDEX <> '' GROUP BY POKEDEX"):
    if dex in ALIASES:
        found = [by_image[ALIASES[dex]]]
    else:
        found = [r for r in by_number[number(dex)] if norm(r['Name']) == norm(name)]
        if len({values(r) for r in found}) > 1:   # misma especie, otra forma: deciden los ataques
            found = [r for r in found if {r['Move Top'], r['Move Bottom']} == {atk1, atk2}]
    if len({values(r) for r in found}) == 1:
        updates[dex] = values(found[0])
    else:
        missing.append(f'{dex} {name}')

print(f'{len(updates)} con datos, {len(missing)} sin datos en el Excel:')
print('  ' + ', '.join(missing))

if args.write:
    columns = {c[1] for c in db.execute('PRAGMA table_info(pokemons)')}
    with db:
        for col, kind in (('CATCH_VALUE', 'INTEGER'), ('ABILITIES', 'TEXT')):
            if col not in columns:
                db.execute(f'ALTER TABLE pokemons ADD COLUMN {col} {kind}')
        db.executemany('UPDATE pokemons SET CATCH_VALUE = ?, ABILITIES = ? WHERE POKEDEX = ?',
                       [(c, a, dex) for dex, (c, a) in updates.items()])
    print('Base actualizada.')
