// Une seule écriture d'une heure du jour (« 11 h 00 ») et d'une adresse (code postal et
// ville sur une ligne), sur tout le site (Florent, 19/12/2026 ; règle 6 de CLAUDE.md).
//
// Le test lit les SOURCES du site — pages, gabarits, articles, stages, scripts, greffons —
// et refuse toute autre façon. Une durée (« 1h30 », « 48h ») n'est pas une heure du jour :
// elle n'est pas visée ici.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const SITE = resolve(import.meta.dirname, '..', '..');
const ECARTES = new Set(['_site', 'node_modules', 'vendor', '.bundle', '.git', '_recette', 'maquettes', '_drafts', 'scripts', '.jekyll-cache', 'images', 'fonts', 'audio', 'documents']);
const SOURCE = /\.(html|md|js|rb|yml)$/;

const fichiers = (dossier) => readdirSync(dossier).flatMap((nom) => {
  if (ECARTES.has(nom)) return [];
  const chemin = join(dossier, nom);
  if (statSync(chemin).isDirectory()) return fichiers(chemin);
  return SOURCE.test(nom) && !/\.min\.js$/.test(nom) && nom !== 'CLAUDE.md' ? [chemin] : [];
});

const SOURCES = fichiers(SITE).map((f) => relative(SITE, f));
const lire = (f) => readFileSync(join(SITE, f), 'utf8');
const fautes = (motif, garder = () => true) => SOURCES.filter(garder).flatMap((f) =>
  lire(f).split('\n').flatMap((l, i) => (motif.test(l) ? [`${f}:${i + 1} : ${l.trim().slice(0, 140)}`] : [])));

/** Une heure du jour collée ou abrégée : « 9h30 », « 20h », « 18h30 » (de 5 h à 23 h : en deçà, une durée). */
const HEURE_COLLEE = /(^|[\s>(~«-])([5-9]|1\d|2[0-3])h(\d{2})?(?![\w-])/;
/** Une heure écrite avec deux-points dans un gabarit Ruby ou Liquid : « 09:30 ». */
const DEUX_POINTS = /strftime\(\s*["'][^"']*%-?[HI]:%M|\|\s*date:\s*["'][^"']*%-?[HI]:%M/;

/** Dans un script, la même heure collée, ou « 09:30 », écrite en dur dans une chaîne. */
const HEURE_EN_DUR = /['"`][^'"`]*?((?<![\w])([5-9]|1\d|2[0-3])h(\d{2})?(?![\w-])|(?<![\w:])\d{1,2}:[0-5]\d(?![\d:]))[^'"`]*['"`]/;

test('une heure du jour s’écrit « 11 h 00 », jamais « 11h » ni « 11h00 »', () => {
  assert.ok(SOURCES.length > 50, 'le test lit bien le site');
  assert.deepEqual(fautes(HEURE_COLLEE, (f) => !f.endsWith('.js') && !f.endsWith('.rb')), []);
});

test('les scripts n’écrivent pas une heure en dur (« 9h30 », « 09:30 »)', () => {
  assert.deepEqual(fautes(HEURE_EN_DUR, (f) => f.endsWith('.js') || f.endsWith('.rb')), []);
  // Le motif attrape bien ce qu'il doit attraper.
  for (const l of ["t = 'à 9h30'", 'x = "09:30"', "'de 20h à'"]) assert.ok(HEURE_EN_DUR.test(l), l);
  for (const l of ["'9 h 30'", "'1h30'", "'https://x.fr:443/'"]) assert.ok(!HEURE_EN_DUR.test(l), l);
});

test('les gabarits n’écrivent pas une heure « 09:30 »', () => {
  assert.deepEqual(fautes(DEUX_POINTS), []);
});

/**
 * Les scripts qui écrivent une heure, chacun en « H h MM » (Number(heure), « h », minutes) :
 * un script nouveau qui met une heure en forme s'ajoute ici, après vérification de son
 * écriture — sans quoi il est refusé.
 */
const ECRIVENT_UNE_HEURE = new Set([
  'js/blocage.js', 'js/creneau-libere.js', 'js/reservation.js', 'js/reservation-rdv.js',
  '_includes/reservation/fin.html', '_plugins/french_dates.rb',
]);

test('seuls les scripts connus mettent une heure en forme, et tous en « H h MM »', () => {
  const formateurs = SOURCES.filter((f) => /\bhour\s*:\s*['"](numeric|2-digit)['"]|toLocaleTimeString\(|strftime\([^)]*%-?H/.test(lire(f)));
  assert.deepEqual(formateurs.filter((f) => !ECRIVENT_UNE_HEURE.has(f)), []);
  const forme = /Number\([^)]*\)\s*\+\s*(['"])(\s|\\u00a0)h(\s|\\u00a0)\1|%-H(\s|\\u00a0| )h(\s|\\u00a0| )%M/;
  assert.deepEqual([...ECRIVENT_UNE_HEURE].filter((f) => !forme.test(lire(f))), []);
});

test('une adresse met le code postal et la ville sur une même ligne', () => {
  // Un code postal suivi d'un saut de ligne avant la ville, ou des deux assemblés en deux lignes.
  const coupe = /\b\d{5}\s*(<br\s*\/?>|\\n)\s*[A-ZÉ]|(code_?postal|codePostal)[^\n]{0,40}(<br|\\n)[^\n]{0,40}\bville\b/i;
  assert.deepEqual(fautes(coupe), []);
});
