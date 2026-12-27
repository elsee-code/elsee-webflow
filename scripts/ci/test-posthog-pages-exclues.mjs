// test-posthog-pages-exclues — posthog-site.js ne démarre pas sur les pages qu'il doit ignorer.
//
// D91 : « Jamais sur /reset-password », ni sur une page ouverte depuis elle. D148 : même règle
// pour /supprimer-mon-compte, où la visiteuse saisit l'adresse de son compte et où l'URL porte
// l'issue de sa demande (?etat=…). « Démarrer » = créer window.posthog et charger array.js.
//
// Usage : node scripts/ci/test-posthog-pages-exclues.mjs. Sortie 0 si tout passe, 1 sinon.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../posthog-site.js', import.meta.url), 'utf8');

/** Charge le script sur une page ; rend true si PostHog a démarré. */
function demarre({ hostname = 'www.elsee.care', pathname = '/', referrer = '' }) {
  const balises = [];
  const window = {};
  const contexte = {
    window,
    location: { hostname, pathname },
    document: { referrer, createElement: () => ({}), head: { appendChild: (s) => balises.push(s) } },
  };
  vm.runInNewContext(source, contexte);
  assert.equal(Boolean(window.posthog), balises.length === 1);
  return balises.length === 1;
}

const SITE = 'https://www.elsee.care';
const cas = [
  ['une page ordinaire du site démarre PostHog', () => {
    assert.equal(demarre({ pathname: '/' }), true);
    assert.equal(demarre({ pathname: '/avantages', referrer: SITE + '/' }), true);
    assert.equal(demarre({ hostname: 'elsee.care', pathname: '/le-mag/supprimer-mon-compte-en-3-etapes' }), true);
  }],
  ['hors production, rien', () => {
    assert.equal(demarre({ hostname: 'elsee-v-0.webflow.io' }), false);
  }],
  ['/reset-password et une page ouverte depuis elle : rien', () => {
    assert.equal(demarre({ pathname: '/reset-password' }), false);
    assert.equal(demarre({ pathname: '/', referrer: SITE + '/reset-password?mode=resetPassword&oobCode=x' }), false);
  }],
  ['/supprimer-mon-compte : rien, avec ou sans barre finale', () => {
    assert.equal(demarre({ pathname: '/supprimer-mon-compte' }), false);
    assert.equal(demarre({ pathname: '/supprimer-mon-compte/' }), false);
  }],
  ['une page ouverte depuis /supprimer-mon-compte?etat=… : rien', () => {
    for (const etat of ['confirme', 'abonnement', 'deja', 'expire', 'erreur']) {
      assert.equal(demarre({ pathname: '/', referrer: SITE + '/supprimer-mon-compte?etat=' + etat }), false, etat);
    }
    assert.equal(demarre({ pathname: '/', referrer: SITE + '/supprimer-mon-compte/?x=1&etat=deja' }), false);
  }],
  ['une page ouverte depuis /supprimer-mon-compte sans état démarre PostHog', () => {
    assert.equal(demarre({ pathname: '/', referrer: SITE + '/supprimer-mon-compte' }), true);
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
