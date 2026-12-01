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
  const el = {
    style: style(),
    dataset: {},
    value: '',
    textContent: '',
    className: '',
    attributs: {},
    enfants: [],
    // Dans classList.add, `this` est classList : on passe par `el` pour atteindre className.
    classList: {
      add(nom) {
        const classes = (el.className || '').split(' ').filter(Boolean);
        if (!classes.includes(nom)) el.className = [...classes, nom].join(' ');
      },
    },
    setAttribute(nom, valeur) { this.attributs[nom] = valeur; },
    addEventListener(type, f) { (ecouteurs[type] = ecouteurs[type] || []).push(f); },
    appendChild(enfant) {
      if (enfant.parent) enfant.remove();
      enfant.parent = this;
      this.enfants.push(enfant);
      return enfant;
    },
    insertBefore(enfant) { return this.appendChild(enfant); },
    remove() { if (this.parent) this.parent.enfants = this.parent.enfants.filter((e) => e !== this); this.parent = null; },
    insertAdjacentElement() {},
    // Cherche un descendant par sa classe : assez pour retrouver ce que le script vient de poser.
    querySelector(selecteur) {
      const classe = selecteur.replace('.', '');
      for (const enfant of this.enfants) {
        if ((enfant.className || '').split(' ').includes(classe)) return enfant;
        const trouve = enfant.querySelector ? enfant.querySelector(selecteur) : null;
        if (trouve) return trouve;
      }
      return null;
    },
    closest() { return null; },
    focus() { this.aLeFocus = true; },
    declencher(type, e = {}) { (ecouteurs[type] || []).forEach((f) => f.call(this, e)); },
    dispatchEvent(e) { this.declencher(e.type, e); },
    ...props,
  };
  return el;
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
  // Le formulaire : la case « je n'ai pas trouvé ma spécialité », le bloc du métier et celui de
  // la précision, où le script pose ses messages.
  const caseAbsente = element({ checked: false });
  const blocMetier = element();
  const precision = element();
  const blocPrecision = element({ querySelector(s) { return s === 'input' ? precision : element().querySelector.call(this, s); } });
  const dansFormulaire = {
    '#checkbox': caseAbsente,
    '.inputblock.noref': blocPrecision,
    '.speciality': blocMetier,
    '#cmsSelectedName': cache,
    '.cms-dropdown__search': recherche,
  };
  const formulaire = element({ querySelector: (s) => dansFormulaire[s] || null });
  const parSelecteur = {
    '.cms-dropdown': element(),
    '.cms-dropdown__toggle': toggle,
    '.cms-dropdown__panel': panneau,
    '.cms-dropdown__search': recherche,
    '.cms-dropdown__options': liste,
    '#cmsSelectedName': cache,
    '#checkbox': caseAbsente,
    '#custom-speciality': precision,
    '#email-form form': formulaire,
  };
  const pret = [];
  const clicsDocument = [];
  const envois = [];
  const alertes = [];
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
        if (type === 'submit') envois.push(f);
      },
      querySelector: (selecteur) => parSelecteur[selecteur] || null,
      querySelectorAll: (selecteur) =>
        (selecteur === '.cms-option' ? METIERS.map((nom) => element({ textContent: nom })) : []),
      createElement: () => element(),
      createElementNS: () => element(),
    },
    history: { replaceState() {} },
    console: { ...console, warn() {} },
    setTimeout,
    Event: class { constructor(type) { this.type = type; } },
    FormData: class { entries() { return []; } },
    alert: (message) => alertes.push(message),
    fetch: () => Promise.resolve({ ok: false }),
  };
  vm.runInNewContext(source, contexte);
  pret.forEach((f) => f());
  return {
    toggle, libelle, recherche, liste, panneau, cache, vue, caseAbsente, blocMetier, blocPrecision, precision, alertes,
    cliquerAilleurs: () => clicsDocument.forEach((f) => f({ target: element() })),
    envoyer: () => envois.forEach((f) => f({ target: formulaire, preventDefault() {}, stopImmediatePropagation() {} })),
  };
}

const tests = [];
const test = (nom, f) => tests.push([nom, f]);

test('téléphone : le panneau ouvert se pose en haut de la zone visible et prend le cadre', () => {
  const p = monter({ telephone: true, hauteur: 664 });
  p.toggle.declencher('click');
  assert.equal(p.panneau.style.display, 'block');
  assert.equal(p.panneau.style.position, 'fixed');
  assert.equal(p.panneau.style.top, '12px');
  assert.equal(p.panneau.style.left, '12px');
  assert.equal(p.panneau.style.right, '12px');
  assert.equal(p.liste.style.maxHeight, `${664 - 36 - HORS_LISTE}px`);
  assert.equal(p.recherche.dernierFocus.preventScroll, true);
});

test('téléphone : clavier ouvert, la liste tient dans la hauteur qui reste', () => {
  const p = monter({ telephone: true, hauteur: 664 });
  p.toggle.declencher('click');
  p.vue.height = 364;
  p.vue.declencher('resize');
  assert.equal(p.liste.style.maxHeight, `${364 - 36 - HORS_LISTE}px`);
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

// --- Habillage du panneau et messages du formulaire (maquette du 2026-12-01) ---

test('panneau : en-tête avec le bouton Fermer, recherche dans le bandeau, lien de pied', () => {
  const p = monter({ telephone: true });
  const bandeau = p.panneau.querySelector('.cms-dropdown__bandeau');
  assert.ok(bandeau, 'le bandeau est posé dans le panneau');
  assert.ok(bandeau.enfants.includes(p.recherche), 'la recherche est dans le bandeau');
  const fermer = p.panneau.querySelector('.cms-dropdown__fermer');
  assert.equal(fermer.attributs['aria-label'], 'Fermer la liste');
  p.toggle.declencher('click');
  fermer.declencher('click');
  assert.equal(p.panneau.style.display, 'none');
  assert.equal(p.panneau.querySelector('.cms-dropdown__absent').textContent, 'Je ne trouve pas ma spécialité');
});

test('« Je ne trouve pas ma spécialité » coche la case, referme et donne la main au champ', () => {
  const p = monter({ telephone: true });
  let changements = 0;
  p.caseAbsente.addEventListener('change', () => { changements += 1; });
  p.toggle.declencher('click');
  p.panneau.querySelector('.cms-dropdown__absent').declencher('click');
  assert.equal(p.caseAbsente.checked, true);
  assert.equal(changements, 1);
  assert.equal(p.panneau.style.display, 'none');
  assert.equal(p.precision.aLeFocus, true);
});

test('recherche sans résultat : le mot cherché est repris, la sortie « pas dans la liste » est offerte', () => {
  const p = monter({ telephone: false });
  p.toggle.declencher('click');
  p.recherche.declencher('input', { target: { value: ' ergothérapeute ' } });
  const vide = p.liste.querySelector('.cms-dropdown__vide');
  assert.ok(vide, 'le bloc « aucun résultat » est affiché');
  assert.equal(vide.querySelector('.cms-dropdown__vide-titre').textContent, 'Aucun résultat pour « ergothérapeute »');
  assert.equal(p.panneau.querySelector('.cms-dropdown__absent').style.display, 'none');
  vide.querySelector('.cms-dropdown__vide-bouton').declencher('click');
  assert.equal(p.caseAbsente.checked, true);
});

test('recherche sans accent : « osteo » trouve « Ostéopathe »', () => {
  const p = monter({ telephone: false });
  p.recherche.declencher('input', { target: { value: 'osteo' } });
  assert.equal(p.liste.enfants.length, 1);
  assert.equal(p.liste.enfants[0].textContent, 'Ostéopathe');
});

test('envoi sans métier : message sous le champ, pas de fenêtre alert, effacé au choix', () => {
  const p = monter({ telephone: true });
  p.envoyer();
  assert.deepEqual([...p.alertes], []);
  const erreur = p.blocMetier.querySelector('.thp-erreur');
  assert.equal(erreur.textContent, 'Veuillez sélectionner votre métier.');
  assert.equal(erreur.attributs.role, 'alert');
  p.toggle.declencher('click');
  p.liste.enfants[0].declencher('click');
  assert.equal(p.blocMetier.querySelector('.thp-erreur'), null);
  assert.ok(p.toggle.className.includes('cms-dropdown__toggle--choisi'));
});

test('case cochée sans précision : message sous le champ « Précisez votre spécialité »', () => {
  const p = monter({ telephone: false });
  p.caseAbsente.checked = true;
  p.caseAbsente.declencher('change');
  p.envoyer();
  assert.deepEqual([...p.alertes], []);
  assert.equal(p.blocPrecision.querySelector('.thp-erreur').textContent, 'Veuillez préciser votre spécialité.');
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
