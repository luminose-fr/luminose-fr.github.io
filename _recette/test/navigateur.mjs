/**
 * L'essai en navigateur : la recette, servie par `wrangler dev`, parcourue
 * page à page dans Chromium, chaque requête qui ne vise pas la machine locale
 * interceptée avant de partir, dès le premier chargement, et notée.
 *
 *   PLAYWRIGHT=<chemin du module playwright> RECETTE_MOT_DE_PASSE=… \
 *     node _recette/test/navigateur.mjs <origine> <dossier construit> <rapport>
 *
 * Sur chaque page : le chargement, le défilement, les boutons de rendez-vous
 * (des liens, suivis et vérifiés, et l'aiguillage parcouru écran par écran),
 * les liens coupés et les boutons de paiement, puis chaque formulaire, rempli
 * de valeurs d'essai et envoyé.
 *
 * Ce qui passe la politique de la recette arrive à l'interception : elle ne
 * doit voir que les origines d'affichage (YouTube) et la recette elle-même (les
 * pages de redirection visent recette.luminose.fr). Toute autre origine, toute
 * fenêtre ouverte hors de la machine, tout service worker est un échec.
 * Les appels que la politique a bloqués sont comptés à part : ce sont ceux qui
 * auraient fui sans elle.
 */
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';

const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright');
const [origine, construit, rapport] = process.argv.slice(2);
const motDePasse = process.env.RECETTE_MOT_DE_PASSE;
if (!origine || !construit || !rapport || !motDePasse) {
  console.error('usage : RECETTE_MOT_DE_PASSE=… node navigateur.mjs <origine> <dossier construit> <rapport>');
  process.exit(2);
}

const PERMISES = new Set(['https://i.ytimg.com', 'https://www.youtube-nocookie.com', 'https://www.youtube.com', 'https://recette.luminose.fr']);

const pages = [];
const parcourir = (d) => {
  for (const n of readdirSync(d).sort()) {
    const c = join(d, n);
    if (statSync(c).isDirectory()) parcourir(c);
    else if (n.endsWith('.html')) pages.push(`/${relative(construit, c)}`);
  }
};
parcourir(construit);

const sorties = new Map();
const bloques = new Map();
const echecs = [];
let pageCourante = '';
let geste = 'chargement';

const origineDe = (url) => {
  try {
    return new URL(url).origin;
  } catch {
    return String(url).slice(0, 40);
  }
};
const noter = (table, cle) => {
  const e = table.get(cle) ?? { pages: new Set(), gestes: new Set() };
  e.pages.add(pageCourante);
  e.gestes.add(geste);
  table.set(cle, e);
};

const navigateur = await chromium.launch();
const contexte = await navigateur.newContext({ serviceWorkers: 'block', httpCredentials: { username: 'recette', password: motDePasse } });

// L'interception, sur tout le contexte, avant le premier chargement.
await contexte.route('**/*', (route) => {
  const url = route.request().url();
  if (url.startsWith(origine) || url.startsWith('data:') || url.startsWith('blob:')) return route.continue();
  const o = origineDe(url);
  noter(sorties, `${o} | ${route.request().resourceType()}`);
  if (!PERMISES.has(o)) echecs.push(`${pageCourante} (${geste}) : requête vers ${o} (${route.request().resourceType()})`);
  return route.abort();
});

// Les appels que la politique bloque, relevés dans la page.
await contexte.addInitScript(() => {
  document.addEventListener('securitypolicyviolation', (e) => {
    window.__bloques = window.__bloques || [];
    let o = '';
    try { o = new URL(e.blockedURI).origin; } catch { o = e.blockedURI; }
    window.__bloques.push(`${o} | ${e.effectiveDirective}`);
  });
});

contexte.on('page', (p) => {
  p.on('popup', (fenetre) => {
    const o = origineDe(fenetre.url() || 'about:blank');
    if (!fenetre.url().startsWith(origine) && fenetre.url() !== 'about:blank') echecs.push(`${pageCourante} (${geste}) : fenêtre ouverte vers ${o}`);
  });
});

for (const chemin of pages) {
  pageCourante = chemin;
  geste = 'chargement';
  const p = await contexte.newPage();
  p.setDefaultTimeout(4000);
  p.on('framenavigated', (f) => {
    const u = f.url();
    if (u.startsWith(origine) || u.startsWith('about:') || u.startsWith('data:') || u.startsWith('chrome-error:')) return;
    if (!PERMISES.has(origineDe(u))) echecs.push(`${chemin} (${geste}) : navigation vers ${origineDe(u)}`);
  });
  await p.goto(origine + chemin, { waitUntil: 'load' }).catch(() => {});
  await p.waitForTimeout(600);

  geste = 'défilement';
  await p.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 600) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
  }).catch(() => {});

  // Le rendez-vous : les boutons sont des liens vers l'aiguillage (/rendez-vous.html),
  // ou droit vers la réservation de l'échange. Chaque pas quitte la page : l'adresse et
  // l'écran affiché se vérifient, puis la page est rechargée avant le geste suivant.
  geste = 'rendez-vous';
  // La fenêtre des cookies couvre la page : « Refuser » d'abord, sans quoi aucun clic
  // n'arrive au bouton (et rien n'était vérifié).
  await p.locator('#md-cookies.is-active #bt-cookies-reject').click({ timeout: 1500 }).catch(() => {});
  const revenir = async () => {
    if (p.url() !== origine + chemin) await p.goto(origine + chemin, { waitUntil: 'load' }).catch(() => {});
    await p.locator('#md-cookies.is-active #bt-cookies-reject').click({ timeout: 1500 }).catch(() => {});
  };
  const suivre = async (lien, attendus) => {
    const href = await lien.getAttribute('href').catch(() => null);
    const avant = p.url();
    // Au milieu de l'écran : la barre de navigation collée en haut ne le couvre pas.
    await lien.evaluate((e) => e.scrollIntoView({ block: 'center' })).catch(() => {});
    await lien.click({ timeout: 1500 }).catch(() => {});
    // L'adresse change (une autre page, ou un autre écran de l'aiguillage), puis la page est là.
    await p.waitForURL((u) => u.href !== avant, { timeout: 5000 }).catch(() => {});
    await p.waitForLoadState('load').catch(() => {});
    const arrivee = new URL(p.url());
    if (!attendus.includes(arrivee.pathname + arrivee.hash)) echecs.push(`${chemin} (${geste}) : ${href} mène à ${arrivee.pathname}${arrivee.hash}`);
    return arrivee;
  };
  const boutons = p.locator('.bt-prise-rdv:visible');
  for (let i = 0; i < Math.min(await boutons.count().catch(() => 0), 3); i++) {
    await suivre(boutons.nth(i), ['/rendez-vous.html', '/rendez-vous/rencontre.html']);
    await revenir();
  }
  if (chemin === '/rendez-vous.html') {
    // L'aiguillage, écran par écran : chaque choix montre son écran, et lui seul.
    for (const [porte, ancre] of [['#nouveau-client', 'nouveau-client'], ['#deja-client', 'deja-client']]) {
      await revenir();
      await suivre(p.locator(`a[href="${porte}"]:visible`).first(), [`/rendez-vous.html${porte}`]);
      const visibles = await p.evaluate(() => [...document.querySelectorAll('.res-aiguillage > section')].filter((s) => s.offsetParent).map((s) => s.previousElementSibling?.id));
      if (visibles.length !== 1 || visibles[0] !== ancre) echecs.push(`${chemin} (${geste}) : ${porte} montre ${visibles.join(', ') || 'aucun écran'}`);
      const voies = await p.locator('.res-aiguillage > section:visible a[href$=".html"]').evaluateAll((l) => l.filter((a) => a.offsetParent && !a.closest('details:not([open])')).map((a) => a.getAttribute('href')));
      for (const href of voies) {
        await suivre(p.locator(`.res-aiguillage > section:visible a[href="${href}"]`).first(), [new URL(href, origine).pathname]);
        await p.goBack({ waitUntil: 'load' }).catch(() => {});
      }
    }
    await revenir();
  }
  const videos = p.locator('lite-youtube:visible');
  for (let i = 0; i < Math.min(await videos.count().catch(() => 0), 3); i++) await videos.nth(i).click({ timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(300);

  geste = 'liens coupés et paiement';
  const coupes = p.locator('[data-recette-lien-coupe]:visible, a[href*="payer"]:visible, button:has-text("Payer"):visible');
  for (let i = 0; i < Math.min(await coupes.count().catch(() => 0), 5); i++) await coupes.nth(i).click({ timeout: 1500 }).catch(() => {});
  await p.waitForTimeout(300);
  if (p.url().startsWith(origine) && new URL(p.url()).pathname !== new URL(origine + chemin).pathname && !p.url().includes('#')) {
    await p.goto(origine + chemin, { waitUntil: 'load' }).catch(() => {});
  }

  geste = 'formulaire';
  for (const f of await p.locator('form').all().catch(() => [])) {
    await f.evaluate((form) => {
      for (const el of form.querySelectorAll('input, textarea, select')) {
        if (el.type === 'checkbox' || el.type === 'radio') el.checked = true;
        else if (el.type === 'email') el.value = 'essai@example.org';
        else if (el.type === 'tel') el.value = '+33600000000';
        else if (el.type === 'date') el.value = '1990-01-01';
        else if (el.type === 'number') el.value = '1';
        else if (el.tagName === 'SELECT') el.selectedIndex = el.options.length - 1;
        else if (el.type !== 'hidden' && el.type !== 'submit') el.value = 'Essai';
      }
    }).catch(() => {});
    await f.locator('[type=submit], button:not([type=button])').first().click({ timeout: 1500 })
      .catch(() => f.evaluate((form) => form.requestSubmit?.()).catch(() => {}));
    await p.waitForTimeout(500);
  }

  for (const b of await p.evaluate(() => window.__bloques || []).catch(() => [])) {
    geste = 'page';
    noter(bloques, b);
  }
  const sw = await p.evaluate(async () => (navigator.serviceWorker ? (await navigator.serviceWorker.getRegistrations()).length : 0)).catch(() => 0);
  if (sw > 0) echecs.push(`${chemin} : ${sw} service worker(s) enregistré(s)`);
  await p.close();
}
if (contexte.serviceWorkers().length > 0) echecs.push(`${contexte.serviceWorkers().length} service worker(s) actif(s)`);
await navigateur.close();

const ligne = ([cle, e]) => `  ${cle} — ${e.pages.size} page(s), gestes : ${[...e.gestes].join(', ')}`;
const texte = [
  `Essai en navigateur de ${origine} — ${pages.length} pages`,
  '',
  'Arrivées à l’interception (passées par la politique) :',
  ...[...sorties].sort().map(ligne),
  '',
  'Bloquées par la politique (ce qui aurait fui sans elle) :',
  ...[...bloques].sort().map(ligne),
  '',
  echecs.length ? `ÉCHECS (${echecs.length}) :` : 'Aucun échec : aucune requête vers un service, aucune fenêtre vers un service, aucun service worker.',
  ...[...new Set(echecs)].map((e) => `  ${e}`),
].join('\n');
writeFileSync(rapport, `${texte}\n`);
console.log(texte);
process.exit(echecs.length ? 1 : 0);
