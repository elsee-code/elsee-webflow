// test-menu-therapeute — le menu de /devenir-therapeute-elsee suit le nouvel en-tête.
//
// menu-therapeute.js pose is-scrolled sur la barre dès qu'on quitte le haut de la page, et recopie
// l'état du menu Webflow (w--open sur le bouton) en is-open sur la barre et sur les trois barres
// du burger, en bloquant la page derrière. Le script tourne dans un faux DOM réduit à ce qu'il
// lit. Sans dépendance : la CI n'installe rien.
//
// Usage : node scripts/ci/test-menu-therapeute.mjs. Sortie 0 si tout passe, 1 sinon.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../menu-therapeute.js', import.meta.url), 'utf8');

function element() {
  const classes = new Set();
  return {
    attributs: {},
    style: {},
    classList: {
      add: (nom) => classes.add(nom),
      remove: (nom) => classes.delete(nom),
      contains: (nom) => classes.has(nom),
      toggle(nom, actif) { if (actif) classes.add(nom); else classes.delete(nom); },
    },
    setAttribute(nom, valeur) { this.attributs[nom] = valeur; },
  };
}

/** Monte la page et rend ce que le test manipule. `avecMenu: false` : page sans .navbar_op.thp. */
function monter({ avecMenu = true } = {}) {
  const barre = element();
  const bouton = element();
  const barres = [element(), element(), element()];
  barre.querySelector = (s) => (s === '.w-nav-button' ? bouton : null);
  barre.querySelectorAll = (s) => (s === '.mm_burger_barre' ? barres : []);
  const html = element();
  const pret = [];
  const defilements = [];
  const observateurs = [];
  const fenetre = {
    scrollY: 0,
    addEventListener(type, f) { if (type === 'scroll') defilements.push(f); },
  };
  const contexte = {
    window: fenetre,
    document: {
      documentElement: html,
      addEventListener(type, f) { if (type === 'DOMContentLoaded') pret.push(f); },
      querySelector: (s) => (avecMenu && s === '.navbar_op.thp' ? barre : null),
    },
    MutationObserver: class {
      constructor(f) { this.f = f; }
      observe() { observateurs.push(this.f); }
    },
  };
  vm.runInNewContext(source, contexte);
  pret.forEach((f) => f());
  return {
    barre, bouton, barres, html, defilements, observateurs,
    defiler(y) { fenetre.scrollY = y; defilements.forEach((f) => f()); },
    basculerMenu(ouvert) { bouton.classList.toggle('w--open', ouvert); observateurs.forEach((f) => f()); },
  };
}

const tests = [];
const test = (nom, f) => tests.push([nom, f]);

test('haut de page : la barre reste transparente', () => {
  const p = monter();
  assert.equal(p.barre.classList.contains('is-scrolled'), false);
  p.defiler(8);
  assert.equal(p.barre.classList.contains('is-scrolled'), false);
});

test('défilement : is-scrolled dès qu’on quitte le haut, retiré au retour en haut', () => {
  const p = monter();
  p.defiler(9);
  assert.equal(p.barre.classList.contains('is-scrolled'), true);
  p.defiler(1200);
  assert.equal(p.barre.classList.contains('is-scrolled'), true);
  p.defiler(0);
  assert.equal(p.barre.classList.contains('is-scrolled'), false);
});

test('menu ouvert : barre verte, croix, page bloquée, étiquette « Fermer le menu »', () => {
  const p = monter();
  assert.equal(p.bouton.attributs['aria-label'], 'Ouvrir le menu');
  p.basculerMenu(true);
  assert.equal(p.barre.classList.contains('is-open'), true);
  assert.deepEqual(p.barres.map((b) => b.classList.contains('is-open')), [true, true, true]);
  assert.equal(p.html.classList.contains('elsee-menu-ouvert'), true);
  assert.equal(p.html.style.overflow, 'hidden');
  assert.equal(p.bouton.attributs['aria-label'], 'Fermer le menu');
});

test('menu refermé (bouton, Échap ou lien) : tout revient, la page défile de nouveau', () => {
  const p = monter();
  p.basculerMenu(true);
  p.basculerMenu(false);
  assert.equal(p.barre.classList.contains('is-open'), false);
  assert.deepEqual(p.barres.map((b) => b.classList.contains('is-open')), [false, false, false]);
  assert.equal(p.html.classList.contains('elsee-menu-ouvert'), false);
  assert.equal(p.html.style.overflow, '');
  assert.equal(p.bouton.attributs['aria-label'], 'Ouvrir le menu');
});

test('menu ouvert après défilement : is-scrolled et is-open se cumulent sans se gêner', () => {
  const p = monter();
  p.defiler(600);
  p.basculerMenu(true);
  assert.equal(p.barre.classList.contains('is-scrolled'), true);
  assert.equal(p.barre.classList.contains('is-open'), true);
  p.basculerMenu(false);
  assert.equal(p.barre.classList.contains('is-scrolled'), true);
});

test('page sans ce menu : le script ne fait rien et ne lève pas', () => {
  const p = monter({ avecMenu: false });
  assert.equal(p.defilements.length, 0);
  assert.equal(p.observateurs.length, 0);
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
console.log(echecs ? `✖ test-menu-therapeute : ${echecs} échec(s)` : `✔ test-menu-therapeute : ${tests.length} cas`);
process.exit(echecs ? 1 : 0);
