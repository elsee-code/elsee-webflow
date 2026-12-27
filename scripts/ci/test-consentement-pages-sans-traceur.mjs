// test-consentement-pages-sans-traceur — consentement.js ne charge aucun traceur sur les pages
// qu'il doit épargner, même avec toutes les finalités acceptées.
//
// D91 : aucun traceur sur /reset-password, ni sur une page ouverte depuis elle. D148 : même règle
// pour /supprimer-mon-compte (adresse du compte saisie, issue de la demande dans ?etat=…).
// Le choix reste annoncé partout (événement elsee:consentement). En mode app (D93), le script ne
// pilote aucun traceur, sur aucune page : cette règle n'y change rien.
//
// Le script tourne avec un cookie « tout accepté » ; l'interface n'est pas démarrée (document en
// cours de chargement). Usage : node scripts/ci/test-consentement-pages-sans-traceur.mjs.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../consentement.js', import.meta.url), 'utf8');
const SITE = 'https://www.elsee.care';
const TOUT_ACCEPTE =
  'elsee_consentement=' + encodeURIComponent('v=1&d=' + new Date().toISOString() + '&audience=1&personnalisation=1&publicite=1');

/** Charge le script sur une page ; rend les scripts ajoutés, les annonces et les appels PostHog. */
function charger({ hostname = 'www.elsee.care', pathname = '/', referrer = '', app = false }) {
  const scripts = [];
  const annonces = [];
  const posthog = [];
  const window = {
    posthog: {
      opt_in_capturing: () => posthog.push('opt_in'),
      opt_out_capturing: () => posthog.push('opt_out'),
      clear_opt_in_out_capturing: () => posthog.push('clear'),
    },
  };
  const document = {
    currentScript: { dataset: app ? { contexte: 'app' } : {} },
    cookie: TOUT_ACCEPTE,
    referrer,
    readyState: 'loading',
    addEventListener() {},
    dispatchEvent: (e) => annonces.push(e.detail),
    createElement: () => ({}),
    head: { appendChild: (s) => scripts.push(s.src) },
    querySelectorAll: () => [],
  };
  class CustomEvent {
    constructor(type, init) { this.type = type; this.detail = init.detail; }
  }
  vm.runInNewContext(source, { window, document, location: { hostname, pathname, protocol: 'https:', hash: '' }, CustomEvent });
  return { scripts, annonces, posthog, dataLayer: window.dataLayer };
}

const TOUT = { audience: true, personnalisation: true, publicite: true };
const aucunTraceur = (r, nom) => {
  assert.deepEqual(r.scripts, [], nom);
  assert.deepEqual(r.annonces.map((d) => ({ ...d })), [TOUT], nom); // le choix reste annoncé
};

const cas = [
  ['une page ordinaire, tout accepté : GTM et Claydar se chargent', () => {
    const r = charger({ pathname: '/' });
    assert.equal(r.scripts.length, 2);
    assert.match(r.scripts[0], /googletagmanager\.com\/gtm\.js/);
    assert.match(r.scripts[1], /claydar\.com/);
    assert.deepEqual(r.posthog, ['opt_in']);
  }],
  ['/reset-password et une page ouverte depuis elle : aucun traceur', () => {
    aucunTraceur(charger({ pathname: '/reset-password' }));
    aucunTraceur(charger({ pathname: '/', referrer: SITE + '/reset-password?oobCode=x' }));
  }],
  ['/supprimer-mon-compte : aucun traceur, avec ou sans barre finale', () => {
    aucunTraceur(charger({ pathname: '/supprimer-mon-compte' }));
    aucunTraceur(charger({ pathname: '/supprimer-mon-compte/' }));
  }],
  ['une page ouverte depuis /supprimer-mon-compte?etat=… : aucun traceur', () => {
    for (const etat of ['confirme', 'abonnement', 'deja', 'expire', 'erreur']) {
      aucunTraceur(charger({ pathname: '/', referrer: SITE + '/supprimer-mon-compte?etat=' + etat }), etat);
    }
  }],
  ['une page ouverte depuis /supprimer-mon-compte sans état, ou une page au nom voisin : traceurs chargés', () => {
    assert.equal(charger({ pathname: '/', referrer: SITE + '/supprimer-mon-compte' }).scripts.length, 2);
    assert.equal(charger({ pathname: '/le-mag/supprimer-mon-compte-en-3-etapes' }).scripts.length, 2);
  }],
  ['mode app : même annonce, aucun traceur, PostHog non piloté, sur toute page', () => {
    for (const pathname of ['/', '/supprimer-mon-compte', '/espace-client/profil']) {
      const r = charger({ hostname: 'app.elsee.care', pathname, app: true });
      aucunTraceur(r, pathname);
      assert.deepEqual(r.posthog, [], pathname);
    }
  }],
];

let echecs = 0;
for (const [nom, f] of cas) {
  try {
    f();
    console.log(`✅ ${nom}`);
  } catch (e) {
    echecs++;
    console.log(`❌ ${nom}\n   ${e.message}`);
  }
}
process.exit(echecs ? 1 : 0);
