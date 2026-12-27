// Tout changement de process se montre dans les flux (Florent, 27/12/2026) : le contrôle du site.
//
// Les diagrammes « si… alors » vivent dans Gestion (packages/pratique/src/parcours.ts) et
// s'écrivent à la main. Ce contrôle garde l'empreinte de ce qui décide d'un parcours ici — les
// scripts de réservation, et les conditions des pages — telle qu'au dernier diagramme relu.
// Elle change : la construction s'arrête (scripts/construire.sh) tant que ce n'est pas relu.
// Une phrase réécrite dans une page ne compte pas, ni un commentaire.
//
//   node scripts/flux/relire.mjs            dit ce qui a changé depuis la dernière relecture
//   node scripts/flux/relire.mjs --relu     le diagramme montre ces changements : on le note
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RACINE = fileURLToPath(new URL('../../', import.meta.url));
const RELECTURE = `${RACINE}scripts/flux/relecture.json`;

// Un script ajouté dans js/ se suit ici s'il décide d'une étape, d'une question ou d'un refus.
const SCRIPTS = ['blocage', 'creneau-libere', 'paiement', 'prix-oracle', 'reservation-rdv', 'reservation'].map((f) => `js/${f}.js`);
// Une page ajoutée dans ces dossiers est suivie d'office.
const DOSSIERS = ['_includes/reservation', 'rendez-vous', 'outils/oracle', 'stages'];
const PAGES = ['rendez-vous.html', 'payer-seance.html', 'respiration-holotropique/questionnaire-sante.html',
  ...['decouverte', 'decouverte-rendez-vous', 'decouverte-questionnaire', 'decouverte-confirmation', 'inscription-etape-1', 'inscription-etape-2', 'inscription-etape-3']
    .map((f) => `respiration-holotropique/${f}.html`)];

const suivis = () => [
  ...SCRIPTS, ...PAGES,
  ...DOSSIERS.flatMap((d) => (existsSync(`${RACINE}${d}`) ? readdirSync(`${RACINE}${d}`) : []).filter((f) => f.endsWith('.html')).map((f) => `${d}/${f}`)),
].filter((f) => existsSync(`${RACINE}${f}`)).sort();

/** Un script : sans ses lignes de commentaire. Une page : ses conditions, ses champs, ses liens et ses scripts, sans son texte. */
const regles = (fichier, source) => {
  const script = (t) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
  if (fichier.endsWith('.js')) return script(source);
  const s = source.replace(/\{%-?\s*comment\s*-?%\}[\s\S]*?\{%-?\s*endcomment\s*-?%\}/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  return [
    ...(s.match(/<script\b[\s\S]*?<\/script>/g) ?? []).map(script),
    ...(s.match(/\{%-?\s*(if|elsif|else|unless|case|when|for|assign|include)\b[\s\S]*?%\}/g) ?? []),
    // `data-track` nomme une mesure, pas une règle.
    ...(s.match(/\s(data-(?!track)[\w-]+|name|required|type|href|action)(="[^"]*")?(?=[\s>/])/g) ?? []),
  ].join('\n');
};
const empreintes = () => Object.fromEntries(suivis().map((f) => [f,
  createHash('sha256').update(regles(f, readFileSync(`${RACINE}${f}`, 'utf8')).replace(/\s+/g, ' ')).digest('hex').slice(0, 16)]));

const lues = existsSync(RELECTURE) ? JSON.parse(readFileSync(RELECTURE, 'utf8')) : {};
const actuelles = empreintes();
const changes = [...new Set([...Object.keys(lues), ...Object.keys(actuelles)])].filter((f) => lues[f] !== actuelles[f]).sort();

if (process.argv.includes('--relu')) {
  writeFileSync(RELECTURE, `${JSON.stringify(actuelles, null, 2)}\n`);
  console.log(changes.length ? `Relu :\n  ${changes.join('\n  ')}` : 'Rien de nouveau à relire.');
} else if (changes.length) {
  console.error(`Un parcours a pu changer :\n  ${changes.join('\n  ')}\n`
    + 'Les diagrammes de Gestion doivent le montrer : relire packages/pratique/src/parcours.ts (dépôt gestion),\n'
    + 'le corriger s\'il le faut, puis noter la relecture : node scripts/flux/relire.mjs --relu');
  process.exitCode = 1;
}
