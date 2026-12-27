// ============================================================================
// suppression-compte.js — page /supprimer-mon-compte (dev_ops D148)
// ============================================================================
// La page est construite dans Webflow en éléments natifs ; ce script ne construit rien, il pilote :
//   .suppr-form-bloc                                   bloc de formulaire Webflow
//   form[data-suppression-compte="formulaire"]         le formulaire (.suppr-form)
//   input[name="email"] (.suppr-champ), .suppr-bouton  champ e-mail et bouton d'envoi
//   .suppr-succes, .suppr-erreur                       messages natifs de succès et d'erreur
//   .suppr-titre, .suppr-texte                         titre H1 et texte d'introduction
// Sans le formulaire, il ne fait rien.
//
// Deux temps, selon le contrat de la fonction `suppressionCompteSite` (dépôt webapp) :
//   1. La demande : l'adresse saisie est postée à la fonction, seule ({"email":"…"}), sans cookie.
//      La réponse est la même qu'un compte existe ou non (202), et le texte affiché aussi : rien
//      ici ne doit laisser deviner si une adresse a un compte.
//   2. La confirmation : le lien de l'e-mail ouvre une page servie par la fonction, qui renvoie ici
//      avec ?etat=<valeur>. Le script n'appelle rien : il compare `etat` à une liste fermée et
//      affiche le message correspondant. Rien de l'URL n'est écrit dans la page.
//
// L'envoi natif du formulaire est intercepté : l'adresse ne part jamais vers les formulaires
// Webflow. Aucune mesure d'audience, aucune adresse dans un événement, l'URL ou la console.
//
// Réglages de la page, Custom code, avant </body>, collé en ligne par le kit de collage
// ({{inline:…}} : la suppression de compte ne dépend pas de jsDelivr ;
// webflow/pages/supprimer-mon-compte/footer.html). Données personnelles : toute modification est
// structurelle (dev_ops:standards/securite.md § 5) et passe par une revue de sécurité.

(function () {
  'use strict';
  if (window.__elseeSuppressionCompte) return;
  window.__elseeSuppressionCompte = true;

  // Tous les textes affichés par le script. Un `titre` remplace le H1 de la page (.suppr-titre).
  const TEXTES = {
    envoiEnCours: 'Un instant...',
    envoye:
      'Si un compte existe avec cette adresse, un e-mail vient de partir. Cliquez sur le lien ' +
      'qu’il contient pour confirmer votre demande. Il est valable 24 heures.',
    adresseInvalide: 'Cette adresse e-mail ne semble pas valide. Vérifiez-la, puis réessayez.',
    reessayerPlusTard: 'Le service est très sollicité. Réessayez dans quelques minutes.',
    erreurGenerique:
      'Votre demande n’a pas pu être envoyée. Réessayez dans un instant ou écrivez-nous à ' +
      'hello@elsee.care.',
    etats: {
      confirme: {
        titre: 'Votre demande est enregistrée',
        message:
          'Un e-mail de confirmation vient de vous être envoyé. Votre compte et vos données ' +
          'seront effacés sous 30 jours. Pour annuler, répondez à cet e-mail dans les 30 jours.',
      },
      abonnement: {
        titre: 'Un abonnement est en cours',
        message:
          'Votre compte ne peut pas être supprimé tant qu’un abonnement est en cours. ' +
          'Résiliez-le d’abord depuis votre espace (Mon profil, Mon abonnement), puis refaites ' +
          'votre demande sur cette page.',
        lien: 'Gérer mon abonnement',
      },
      deja: {
        titre: 'Votre demande est déjà enregistrée',
        message:
          'Une demande de suppression est déjà enregistrée pour ce compte. Vous n’avez rien ' +
          'd’autre à faire.',
      },
      expire: {
        message:
          'Ce lien a expiré ou a déjà servi. Saisissez votre adresse e-mail pour en recevoir ' +
          'un nouveau.',
      },
      erreur: {
        message:
          'Un souci technique nous empêche de confirmer votre demande pour le moment. Votre ' +
          'lien reste valable : réessayez dans un instant ou écrivez-nous à hello@elsee.care.',
      },
    },
  };

  const URL_ABONNEMENT = 'https://app.elsee.care/espace-client/profil/abonnement';
  const PROD = 'https://us-central1-appelsee-2k24.cloudfunctions.net/suppressionCompteSite';
  const STAGING = 'https://us-central1-appelsee-staging.cloudfunctions.net/suppressionCompteSite';
  // Le service se choisit par l'hôte, sur une liste fermée. Tout autre hôte : rien n'est envoyé.
  const SERVICES = new Map([
    ['elsee-v-0.webflow.io', STAGING],
    ['www.elsee.care', PROD],
    ['elsee.care', PROD],
  ]);
  const URL_SERVICE = SERVICES.get(window.location.hostname) || null;

  const SELECTEUR = '[data-suppression-compte="formulaire"]';
  const ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const LONGUEUR_MAX = 254; // limite du service
  const DELAI_MAX = 20000; // le service répond en 2 s environ ; au-delà de 20 s, on abandonne

  // Posée par init() ; l'écouteur ci-dessous est en place avant, pour qu'aucun envoi n'échappe.
  let envoyer = null;

  // Phase de capture, sur le document : webflow.js écoute `submit` sur le document en phase de
  // remontée, il ne voit donc jamais cet envoi et ne poste rien aux formulaires Webflow.
  document.addEventListener(
    'submit',
    function (e) {
      const cible = e.target;
      if (!cible || !cible.matches || !cible.matches(SELECTEUR)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (envoyer) envoyer();
    },
    true
  );

  function init() {
    const form = document.querySelector(SELECTEUR);
    if (!form) return;
    const champ = form.querySelector('input[name="email"]');
    if (!champ) return;
    // posthog-site.js enregistre les saisies dans ses replays (maskAllInputs: false) et ne démarre
    // pas sur cette page. Deuxième filet, si cette exclusion sautait : `ph-no-capture` sort ce
    // champ des replays et de l'autocapture.
    champ.classList.add('ph-no-capture');
    const bloc = form.closest('.suppr-form-bloc') || form.parentNode;
    const bouton = form.querySelector('.suppr-bouton, [type="submit"]');
    const titre = document.querySelector('.suppr-titre');
    const texte = document.querySelector('.suppr-texte');
    const succes = blocMessage('.suppr-succes');
    const erreur = blocMessage('.suppr-erreur');

    // Le message natif de Webflow, ou à défaut un bloc posé après le formulaire.
    function blocMessage(selecteur) {
      let el = bloc.querySelector(selecteur);
      if (!el) {
        el = document.createElement('div');
        el.className = selecteur.slice(1);
        el.style.display = 'none';
        bloc.appendChild(el);
      }
      // Focus posé par le script, jamais au clavier : pas de contour autour du message.
      el.setAttribute('tabindex', '-1');
      el.style.outline = 'none';
      return el;
    }

    // Message sous le champ (adresse à vérifier), relié au champ pour les lecteurs d'écran.
    const messageChamp = document.createElement('div');
    messageChamp.id = 'suppr-champ-message';
    messageChamp.className = 'suppr-champ-message';
    messageChamp.setAttribute('role', 'alert');
    messageChamp.style.cssText = 'display:none;margin-top:6px;font-size:14px;line-height:1.4;color:#B3261E;text-align:left;';
    champ.insertAdjacentElement('afterend', messageChamp);

    function libelle(el, valeur) {
      if (!el) return '';
      const cle = el.tagName === 'INPUT' ? 'value' : 'textContent';
      if (valeur !== undefined) el[cle] = valeur;
      return el[cle];
    }
    const libelleBouton = libelle(bouton);

    function masquer(el) {
      el.style.display = 'none';
    }

    // Écrit un message dans un bloc natif, l'annonce et y porte le focus. Tout passe par
    // textContent : aucun HTML n'est interprété.
    function afficher(el, role, message, lien) {
      masquer(el === succes ? erreur : succes);
      el.setAttribute('role', role);
      el.setAttribute('aria-live', role === 'alert' ? 'assertive' : 'polite');
      el.textContent = '';
      const paragraphe = document.createElement('div');
      paragraphe.textContent = message;
      el.appendChild(paragraphe);
      if (lien) {
        const a = document.createElement('a');
        a.href = lien.url;
        a.className = 'suppr-lien';
        a.textContent = lien.texte;
        a.style.cssText = 'display:inline-block;margin-top:12px;';
        el.appendChild(a);
      }
      el.style.display = 'block';
      el.focus();
    }

    function effacerMessages() {
      masquer(succes);
      masquer(erreur);
      masquer(messageChamp);
      messageChamp.textContent = '';
      champ.removeAttribute('aria-invalid');
      champ.removeAttribute('aria-describedby');
    }

    function erreurChamp() {
      messageChamp.textContent = TEXTES.adresseInvalide;
      messageChamp.style.display = 'block';
      champ.setAttribute('aria-invalid', 'true');
      champ.setAttribute('aria-describedby', messageChamp.id);
      champ.focus();
    }

    // Le message prend la place du formulaire et du texte d'introduction.
    function remplacerFormulaire() {
      masquer(form);
      if (texte) masquer(texte);
    }

    function occuper(oui) {
      occupe = oui;
      form.setAttribute('aria-busy', oui ? 'true' : 'false');
      if (!bouton) return;
      bouton.disabled = oui;
      libelle(bouton, oui ? TEXTES.envoiEnCours : libelleBouton);
    }

    let occupe = false;
    envoyer = function () {
      if (occupe) return;
      effacerMessages();
      const email = champ.value.trim();
      if (!email || email.length > LONGUEUR_MAX || !ADRESSE.test(email)) {
        erreurChamp();
        return;
      }
      if (!URL_SERVICE) {
        afficher(erreur, 'alert', TEXTES.erreurGenerique);
        return;
      }

      occuper(true);
      const controle = typeof AbortController === 'function' ? new AbortController() : null;
      const minuteur = setTimeout(function () {
        if (controle) controle.abort();
      }, DELAI_MAX);

      fetch(URL_SERVICE, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email }),
        credentials: 'omit',
        signal: controle ? controle.signal : undefined,
      })
        .then(
          function (reponse) {
            return reponse.status;
          },
          function () {
            return 0; // réseau coupé, délai dépassé, réponse refusée par le navigateur
          }
        )
        .then(function (statut) {
          clearTimeout(minuteur);
          occuper(false);
          if (statut === 202) {
            // Même texte qu'un compte existe ou non.
            champ.value = '';
            remplacerFormulaire();
            afficher(succes, 'status', TEXTES.envoye);
          } else if (statut === 400) {
            erreurChamp();
          } else if (statut === 429 || statut === 503) {
            // Trop de demandes, ou service indisponible : même texte. L'en-tête Retry-After
            // que le 429 peut porter n'est pas lu.
            afficher(erreur, 'alert', TEXTES.reessayerPlusTard);
          } else {
            afficher(erreur, 'alert', TEXTES.erreurGenerique);
          }
        });
    };

    champ.addEventListener('input', function () {
      if (messageChamp.textContent) effacerMessages();
    });

    // Retour du lien de confirmation. `etat` ne sert que de clé dans une liste fermée.
    const etat = new URLSearchParams(window.location.search).get('etat');
    const etats = TEXTES.etats;
    if (etat === 'confirme' || etat === 'deja') {
      if (titre) titre.textContent = etats[etat].titre;
      remplacerFormulaire();
      afficher(succes, 'status', etats[etat].message);
    } else if (etat === 'abonnement') {
      if (titre) titre.textContent = etats.abonnement.titre;
      remplacerFormulaire();
      afficher(erreur, 'status', etats.abonnement.message, {
        texte: etats.abonnement.lien,
        url: URL_ABONNEMENT,
      });
    } else if (etat === 'erreur') {
      remplacerFormulaire();
      afficher(erreur, 'alert', etats.erreur.message);
    } else if (etat === 'expire') {
      // Le formulaire reste affiché pour ressaisir l'adresse.
      afficher(erreur, 'status', etats.expire.message);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
