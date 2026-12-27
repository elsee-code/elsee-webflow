// test-suppression-compte — ce que suppression-compte.js envoie, à qui, et ce qu'il affiche.
//
// Le script tourne dans un faux DOM réduit aux éléments qu'il pilote ; `fetch` est intercepté.
// Sans dépendance : la CI n'installe rien. Ce que le test tient (dev_ops D148) :
//   - le corps posté est {"email":"…"} et rien d'autre, sans cookie, à la fonction de l'hôte ;
//   - sur un hôte hors liste, rien ne part ;
//   - l'envoi natif vers Webflow est arrêté ;
//   - chaque réponse donne son message, et jamais l'adresse saisie ;
//   - `etat` se compare à une liste fermée : une valeur inconnue laisse le formulaire.
//
// Usage : node scripts/ci/test-suppression-compte.mjs. Sortie 0 si tout passe, 1 sinon.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = readFileSync(new URL('../../suppression-compte.js', import.meta.url), 'utf8');
const ADRESSE = 'visiteuse.test@example.org'; // fictive
const PROD = 'https://us-central1-appelsee-2k24.cloudfunctions.net/suppressionCompteSite';
const STAGING = 'https://us-central1-appelsee-staging.cloudfunctions.net/suppressionCompteSite';

function element(tagName, props = {}) {
  const ecouteurs = {};
  const el = {
    tagName,
    style: {},
    attributs: {},
    enfants: [],
    texte: '',
    value: '',
    disabled: false,
    classes: [],
    classList: { add(c) { el.classes.push(c); } },
    focus() { el.document.focus = el; },
    get textContent() { return el.texte + el.enfants.map((e) => e.textContent).join(' '); },
    set textContent(v) { el.texte = v; el.enfants = []; },
    appendChild(e) { el.enfants.push(e); return e; },
    insertAdjacentElement(_, e) { el.suivant = e; return e; },
    setAttribute(nom, valeur) { el.attributs[nom] = valeur; },
    removeAttribute(nom) { delete el.attributs[nom]; },
    addEventListener(type, f) { ecouteurs[type] = f; },
    matches: () => false,
    closest: () => null,
    querySelector: () => null,
    ...props,
  };
  return el;
}

/** Monte la page sur un hôte et une URL, charge le script. `reponse` : statut, ou 'reseau'. */
function monter({ hote = 'www.elsee.care', search = '', reponse = 202 } = {}) {
  const document = { readyState: 'complete', focus: null, ecouteurs: {} };
  const creer = (tag, props) => Object.assign(element(tag, props), { document });
  const champ = creer('INPUT');
  const bouton = creer('INPUT', { value: 'Recevoir le lien de confirmation' });
  const succes = creer('DIV', { style: { display: 'none' } });
  const erreur = creer('DIV', { style: { display: 'none' } });
  const titre = creer('H1', { texte: 'Supprimer mon compte' });
  const texte = creer('P');
  const bloc = creer('DIV', { querySelector: (s) => ({ '.suppr-succes': succes, '.suppr-erreur': erreur })[s] || null });
  const form = creer('FORM', {
    matches: (s) => s === '[data-suppression-compte="formulaire"]',
    closest: () => bloc,
    querySelector: (s) => (s === 'input[name="email"]' ? champ : bouton),
  });
  Object.assign(document, {
    addEventListener: (type, f, capture) => { document.ecouteurs[type] = { f, capture }; },
    querySelector: (s) => ({ '[data-suppression-compte="formulaire"]': form, '.suppr-titre': titre, '.suppr-texte': texte })[s] || null,
    createElement: (tag) => creer(tag.toUpperCase()),
  });
  const appels = [];
  const contexte = {
    window: { location: { hostname: hote, search } },
    document,
    URLSearchParams,
    AbortController,
    setTimeout,
    clearTimeout,
    Map,
    console: { log: interdit, warn: interdit, error: interdit, info: interdit },
    fetch: (url, options) => {
      appels.push({ url, options });
      return reponse === 'reseau' ? Promise.reject(new Error('réseau')) : Promise.resolve({ status: reponse });
    },
  };
  vm.runInNewContext(source, contexte);
  const page = { document, champ, bouton, succes, erreur, titre, texte, form, appels };
  /** Saisit une adresse et envoie ; rend ce que l'événement a subi. */
  page.envoyer = async (email = ADRESSE) => {
    champ.value = email;
    const e = { target: form, empeche: false, arrete: false, preventDefault() { e.empeche = true; }, stopImmediatePropagation() { e.arrete = true; } };
    document.ecouteurs.submit.f(e);
    page.pendantEnvoi = { desactive: bouton.disabled, libelle: bouton.value };
    await new Promise((r) => setTimeout(r, 0));
    return e;
  };
  page.visible = (el) => el.style.display === 'block';
  return page;
}

function interdit() {
  throw new Error('le script ne doit rien écrire dans la console');
}

const cas = [
  ['sans formulaire, le script ne fait rien', () => {
    const document = { readyState: 'complete', addEventListener() {}, querySelector: () => null };
    vm.runInNewContext(source, { window: { location: { hostname: 'www.elsee.care', search: '' } }, document, Map, URLSearchParams });
  }],
  ['prod : le corps est {"email"} seul, sans cookie, et l’envoi natif est arrêté', async () => {
    const p = monter();
    const e = await p.envoyer('  ' + ADRESSE + ' ');
    assert.equal(p.document.ecouteurs.submit.capture, true);
    assert.ok(e.empeche && e.arrete);
    assert.equal(p.appels.length, 1);
    const { url, options } = p.appels[0];
    assert.equal(url, PROD);
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'omit');
    assert.deepEqual({ ...options.headers }, { 'Content-Type': 'application/json' });
    assert.equal(options.body, JSON.stringify({ email: ADRESSE }));
  }],
  ['le champ e-mail est sorti des replays et de l’autocapture PostHog', () => {
    assert.deepEqual(monter().champ.classes, ['ph-no-capture']);
  }],
  ['elsee.care envoie à la prod, elsee-v-0.webflow.io à staging', async () => {
    const nu = monter({ hote: 'elsee.care' });
    await nu.envoyer();
    assert.equal(nu.appels[0].url, PROD);
    const brouillon = monter({ hote: 'elsee-v-0.webflow.io' });
    await brouillon.envoyer();
    assert.equal(brouillon.appels[0].url, STAGING);
  }],
  ['tout autre hôte : rien ne part, message générique', async () => {
    for (const hote of ['localhost', 'autre.webflow.io', 'www.elsee.care.exemple.org', 'toString']) {
      const p = monter({ hote });
      const e = await p.envoyer();
      assert.ok(e.empeche && e.arrete, hote);
      assert.equal(p.appels.length, 0, hote);
      assert.match(p.erreur.textContent, /hello@elsee\.care/);
    }
  }],
  ['pendant l’envoi, le bouton est désactivé et dit « Un instant... »', async () => {
    const p = monter();
    await p.envoyer();
    assert.deepEqual(p.pendantEnvoi, { desactive: true, libelle: 'Un instant...' });
    assert.equal(p.bouton.disabled, false);
    assert.equal(p.bouton.value, 'Recevoir le lien de confirmation');
  }],
  ['202 : le message remplace le formulaire, annoncé, focus dessus, sans l’adresse', async () => {
    const p = monter();
    await p.envoyer();
    assert.ok(p.visible(p.succes));
    assert.match(p.succes.textContent, /^Si un compte existe avec cette adresse/);
    assert.ok(!p.succes.textContent.includes(ADRESSE));
    assert.equal(p.succes.attributs.role, 'status');
    assert.equal(p.document.focus, p.succes);
    assert.equal(p.form.style.display, 'none');
    assert.equal(p.champ.value, '');
  }],
  ['400 : message sous le champ, formulaire et bouton disponibles', async () => {
    const p = monter({ reponse: 400 });
    await p.envoyer();
    assert.match(p.champ.suivant.textContent, /Vérifiez-la/);
    assert.equal(p.champ.attributs['aria-invalid'], 'true');
    assert.equal(p.document.focus, p.champ);
    assert.equal(p.bouton.disabled, false);
    assert.notEqual(p.form.style.display, 'none');
  }],
  ['une adresse vide, mal formée ou trop longue ne part pas', async () => {
    for (const email of ['', 'pas-une-adresse', 'a@' + 'b'.repeat(250) + '.fr']) {
      const p = monter();
      await p.envoyer(email);
      assert.equal(p.appels.length, 0);
      assert.match(p.champ.suivant.textContent, /Vérifiez-la/);
    }
  }],
  ['429 et 503 : même texte « réessayez dans quelques minutes », bouton réactivé', async () => {
    for (const reponse of [429, 503]) {
      const p = monter({ reponse });
      await p.envoyer();
      assert.equal(p.erreur.textContent, 'Le service est très sollicité. Réessayez dans quelques minutes.', String(reponse));
      assert.equal(p.erreur.attributs.role, 'alert');
      assert.equal(p.document.focus, p.erreur);
      assert.equal(p.bouton.disabled, false);
      assert.notEqual(p.form.style.display, 'none');
    }
  }],
  ['403, 405, 413, 415, 500, 200 et une erreur réseau : même message générique', async () => {
    for (const reponse of [403, 405, 413, 415, 500, 200, 'reseau']) {
      const p = monter({ reponse });
      await p.envoyer();
      assert.match(p.erreur.textContent, /^Votre demande n’a pas pu être envoyée.*hello@elsee\.care/, String(reponse));
      assert.ok(!p.visible(p.succes), String(reponse));
      assert.equal(p.bouton.disabled, false, String(reponse));
    }
  }],
  ['etat=confirme, deja, abonnement, erreur : le message remplace le formulaire', () => {
    const attendus = { confirme: ['succes', /sous 30 jours/], deja: ['succes', /déjà enregistrée/], abonnement: ['erreur', /abonnement est en cours/], erreur: ['erreur', /lien reste valable/] };
    for (const [etat, [ou, motif]] of Object.entries(attendus)) {
      const p = monter({ search: '?etat=' + etat });
      assert.ok(p.visible(p[ou]), etat);
      assert.match(p[ou].textContent, motif, etat);
      assert.equal(p.form.style.display, 'none', etat);
      assert.equal(p.document.focus, p[ou], etat);
      assert.equal(p.appels.length, 0, etat);
    }
  }],
  ['etat=abonnement : lien vers l’abonnement de l’espace client', () => {
    const p = monter({ search: '?etat=abonnement' });
    const lien = p.erreur.enfants.find((e) => e.tagName === 'A');
    assert.equal(lien.href, 'https://app.elsee.care/espace-client/profil/abonnement');
  }],
  ['etat=expire : le message, et le formulaire reste', () => {
    const p = monter({ search: '?etat=expire' });
    assert.match(p.erreur.textContent, /a expiré ou a déjà servi/);
    assert.notEqual(p.form.style.display, 'none');
  }],
  ['etat absent ou inconnu : le formulaire, et rien de l’URL dans la page', () => {
    for (const search of ['', '?etat=', '?etat=constructor', '?etat=__proto__', '?etat=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E', '?etat=CONFIRME']) {
      const p = monter({ search });
      assert.ok(!p.visible(p.succes) && !p.visible(p.erreur), search);
      assert.notEqual(p.form.style.display, 'none', search);
      assert.equal(p.titre.textContent, 'Supprimer mon compte', search);
    }
  }],
];

let echecs = 0;
for (const [nom, f] of cas) {
  try {
    await f();
    console.log(`✅ ${nom}`);
  } catch (e) {
    echecs++;
    console.log(`❌ ${nom}\n   ${e.message}`);
  }
}
process.exit(echecs ? 1 : 0);
