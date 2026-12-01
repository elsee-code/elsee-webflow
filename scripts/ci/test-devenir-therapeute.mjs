// test-devenir-therapeute — le panneau des métiers reste dans l'écran sur téléphone.
//
// Le cas qui a motivé ce test (2026-12-01) : sur téléphone, le panneau s'ouvrait sous le champ,
// la liste commençait sous le bas de l'écran et, clavier ouvert, le champ de recherche sortait
// aussi. PostHog, 30 jours : 78 visites sur téléphone ouvrent la liste, 42 choisissent un métier
// (ordinateur : 88 et 72). devenir-therapeute.js pose maintenant le panneau en haut de la zone
// visible sous 768 px et borne la hauteur de la liste.
//
// Le script tourne dans un faux DOM réduit aux éléments qu'il lit ; `fetch` renvoie une réponse
// vide (la liste Webflow reste). Sans dépendance : la CI n'installe rien.
//
// Usage : node scripts/ci/test-devenir-therapeute.mjs. Sortie 0 si tout passe, 1 sinon.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../devenir-therapeute.js', import.meta.url), 'utf8');
const METIERS = ['Naturopathe', 'Ostéopathe', 'Sophrologue'];
const HORS_LISTE = 84; // marges du panneau et champ de recherche, mesurés sur la page
const LISTE = 230; // hauteur de la liste dans le Designer

function style() {
  return {
    removeProperty(nom) {
      delete this[nom.replace(/-([a-z])/g, (_, lettre) => lettre.toUpperCase())];
    },
  };
}

function element(props = {}) {
  const ecouteurs = {};
  return {
    style: style(),
    dataset: {},
    value: '',
    textContent: '',
    enfants: [],
    addEventListener(type, f) { (ecouteurs[type] = ecouteurs[type] || []).push(f); },
    appendChild(enfant) { this.enfants.push(enfant); return enfant; },
    insertAdjacentElement() {},
    querySelector() { return null; },
    closest() { return null; },
    declencher(type, e = {}) { (ecouteurs[type] || []).forEach((f) => f.call(this, e)); },
    ...props,
  };
}

/** Monte la page pour un écran donné et rend ce que le test manipule. */
function monter({ telephone, hauteur = 664 }) {
  const libelle = element({ textContent: 'Sélectionner votre métier' });
  const toggle = element({ querySelector: () => libelle });
  const recherche = element({ focus(options) { this.dernierFocus = options; } });
  const liste = element({ offsetHeight: LISTE });
  Object.defineProperty(liste, 'innerHTML', { set() { liste.enfants = []; } });
  const panneau = element();
  Object.defineProperty(panneau, 'offsetHeight', { get: () => HORS_LISTE + LISTE });
  const cache = element();
  const parSelecteur = {
    '.cms-dropdown': element(),
    '.cms-dropdown__toggle': toggle,
    '.cms-dropdown__panel': panneau,
    '.cms-dropdown__search': recherche,
    '.cms-dropdown__options': liste,
    '#cmsSelectedName': cache,
  };
  const pret = [];
  const clicsDocument = [];
  const vue = element({ height: hauteur, offsetTop: 0 });
  const fenetre = element({
    matchMedia: () => ({ matches: telephone }),
    visualViewport: vue,
    innerHeight: hauteur,
    location: { hostname: 'www.elsee.care', hash: '', pathname: '/devenir-therapeute-elsee' },
  });
  const contexte = {
    window: fenetre,
    location: fenetre.location,
    document: {
      head: element(),
      addEventListener(type, f) {
        if (type === 'DOMContentLoaded') pret.push(f);
        if (type === 'click') clicsDocument.push(f);
      },
      querySelector: (selecteur) => parSelecteur[selecteur] || null,
      querySelectorAll: (selecteur) =>
        (selecteur === '.cms-option' ? METIERS.map((nom) => element({ textContent: nom })) : []),
      createElement: () => element(),
    },
    history: { replaceState() {} },
    console: { ...console, warn() {} },
    setTimeout,
    fetch: () => Promise.resolve({ ok: false }),
  };
  vm.runInNewContext(source, contexte);
  pret.forEach((f) => f());
  return {
    toggle, libelle, recherche, liste, panneau, cache, vue,
    cliquerAilleurs: () => clicsDocument.forEach((f) => f({ target: element() })),
  };
}

const tests = [];
const test = (nom, f) => tests.push([nom, f]);

test('téléphone : le panneau ouvert se pose en haut de la zone visible, six métiers au plus', () => {
  const p = monter({ telephone: true, hauteur: 664 });
  p.toggle.declencher('click');
  assert.equal(p.panneau.style.display, 'block');
  assert.equal(p.panneau.style.position, 'fixed');
  assert.equal(p.panneau.style.top, '12px');
  assert.equal(p.panneau.style.left, '12px');
  assert.equal(p.panneau.style.right, '12px');
  assert.equal(p.liste.style.maxHeight, '288px');
  assert.equal(p.recherche.dernierFocus.preventScroll, true);
});

test('téléphone : clavier ouvert, la liste tient dans la hauteur qui reste', () => {
  const p = monter({ telephone: true, hauteur: 664 });
  p.toggle.declencher('click');
  p.vue.height = 364;
  p.vue.declencher('resize');
  assert.equal(p.liste.style.maxHeight, `${364 - 24 - HORS_LISTE}px`);
  p.vue.height = 180; // très petit écran : deux métiers au moins restent visibles
  p.vue.declencher('resize');
  assert.equal(p.liste.style.maxHeight, '96px');
});

test('téléphone : le panneau suit la zone visible quand la page défile sous le clavier (iOS)', () => {
  const p = monter({ telephone: true });
  p.toggle.declencher('click');
  p.vue.offsetTop = 120;
  p.vue.declencher('scroll');
  assert.equal(p.panneau.style.top, '132px');
});

test('téléphone : choisir un métier remplit le champ, referme et rend le panneau à sa place', () => {
  const p = monter({ telephone: true });
  p.toggle.declencher('click');
  assert.equal(p.liste.enfants.length, METIERS.length);
  p.liste.enfants[2].declencher('click');
  assert.equal(p.libelle.textContent, 'Sophrologue');
  assert.equal(p.cache.value, 'Sophrologue');
  assert.equal(p.panneau.style.display, 'none');
  assert.equal(p.panneau.style.position, undefined);
  assert.equal(p.panneau.style.top, undefined);
  assert.equal(p.liste.style.maxHeight, undefined);
});

test('téléphone : toucher ailleurs referme et rend le panneau à sa place', () => {
  const p = monter({ telephone: true });
  p.toggle.declencher('click');
  p.cliquerAilleurs();
  assert.equal(p.panneau.style.display, 'none');
  assert.equal(p.panneau.style.position, undefined);
});

test('ordinateur : le panneau garde sa place sous le champ, rien ne change', () => {
  const p = monter({ telephone: false, hauteur: 900 });
  p.toggle.declencher('click');
  assert.equal(p.panneau.style.display, 'block');
  assert.equal(p.panneau.style.position, undefined);
  assert.equal(p.liste.style.maxHeight, undefined);
  assert.equal(p.recherche.dernierFocus.preventScroll, false);
  p.toggle.declencher('click');
  assert.equal(p.panneau.style.display, 'none');
});

let echecs = 0;
for (const [nom, f] of tests) {
  try {
    f();
    console.log(`✔ ${nom}`);
  } catch (e) {
    echecs += 1;
    console.error(`✖ ${nom}\n  ${e.message}`);
  }
}
console.log(echecs ? `✖ test-devenir-therapeute : ${echecs} échec(s)` : `✔ test-devenir-therapeute : ${tests.length} cas`);
process.exit(echecs ? 1 : 0);
