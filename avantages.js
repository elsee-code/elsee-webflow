// ============================================================================
// avantages.js — page /avantages (refonte du 2026-12-02)
// ============================================================================
// Bloc Embed « avantages » posé en bas des sections de la page (webflow/embeds/avantages.html),
// avec le CSS des animations et de la barre collante. Comportements, tous sans effet si leur bloc
// est absent :
//   - onglets des catégories (.av-tab, [data-onglet]) : un panneau visible à la fois, les autres
//     `hidden` ; sans script, les huit panneaux restent tous visibles, l'un sous l'autre ;
//   - barre collante : la rangée d'onglets reste sous l'en-tête du site tant qu'on lit la section
//     « Le détail » ; sur mobile (≤ 767 px), elle devient un bouton « Catégorie » qui ouvre une
//     liste déroulante ancrée juste sous lui (fenêtre modale) ;
//   - comptes de l'annuaire ([data-av-compte="<type>"]) : le nombre de partenaires de chaque
//     catégorie est lu en direct dans l'index de l'annuaire ; le chiffre écrit dans Webflow reste
//     si la requête échoue ;
//   - bandeau de logos (.av-defile-piste) : la liste est copiée une fois, masquée aux lecteurs
//     d'écran et hors tabulation, pour que l'animation boucle sans trou.
// Aucune donnée personnelle envoyée, aucun traceur.

(function () {
  if (window.__elseeAvantages) return;
  window.__elseeAvantages = true;

  var MOBILE = '(max-width: 767px)';
  var ECART_MOBILE = 12; // px entre l'en-tête et le bouton « Catégorie » collé (même valeur dans l'Embed)

  // --- En-tête du site : où s'arrête-t-il à l'écran ? --------------------------------------
  function basEntete() {
    var burger = document.querySelector('[data-mm-burger]');
    var entete = (burger && burger.closest('header')) || document.querySelector('.navbarcontainer');
    if (!entete) return 0;
    return Math.max(0, Math.round(entete.getBoundingClientRect().bottom));
  }

  function initOnglets() {
    var onglets = Array.prototype.slice.call(document.querySelectorAll('.av-tab[data-onglet]'));
    if (!onglets.length) return;
    var barre = onglets[0].closest('.av-onglets');
    var panneaux = document.querySelector('.av-panneaux');
    var section = barre && barre.closest('section');
    var bouton = null;
    var feuille = null;

    function libelle(o) {
      return (o.textContent || '').trim();
    }

    // Quand la barre est collée et qu'on change de catégorie, on revient en haut du panneau.
    function revenirAuPanneau() {
      if (!panneaux || !barre) return;
      var colle = section && section.getBoundingClientRect().top < basEntete();
      if (!colle) return;
      var mobile = window.matchMedia(MOBILE).matches && bouton;
      var repere = (mobile ? bouton : barre).getBoundingClientRect();
      var ecart = mobile ? ECART_MOBILE : 0;
      var cible = window.scrollY + panneaux.getBoundingClientRect().top - (basEntete() + ecart + repere.height + 16);
      window.scrollTo({ top: Math.max(0, cible) });
    }

    function choisir(id, focus, defiler) {
      onglets.forEach(function (o) {
        var actif = o.getAttribute('data-onglet') === id;
        o.classList.toggle('av-actif', actif);
        o.setAttribute('aria-selected', actif ? 'true' : 'false');
        o.setAttribute('tabindex', actif ? '0' : '-1');
        var ic = o.querySelector('.av-tab-ic');
        if (ic) ic.classList.toggle('av-inverse', actif);
        var panneau = document.getElementById('panneau-' + o.getAttribute('data-onglet'));
        if (panneau) panneau.hidden = !actif;
        if (actif && focus) o.focus();
        if (actif && bouton) bouton.querySelector('.av-filtre-valeur').textContent = libelle(o);
      });
      if (feuille) {
        Array.prototype.forEach.call(feuille.querySelectorAll('[data-choix]'), function (c) {
          c.setAttribute('aria-current', c.getAttribute('data-choix') === id ? 'true' : 'false');
        });
      }
      if (defiler) revenirAuPanneau();
    }

    onglets.forEach(function (o, i) {
      o.addEventListener('click', function () {
        choisir(o.getAttribute('data-onglet'), false, true);
      });
      // Flèches gauche et droite, Début et Fin : le motif ARIA des onglets.
      o.addEventListener('keydown', function (e) {
        var cible = null;
        if (e.key === 'ArrowRight') cible = onglets[(i + 1) % onglets.length];
        else if (e.key === 'ArrowLeft') cible = onglets[(i - 1 + onglets.length) % onglets.length];
        else if (e.key === 'Home') cible = onglets[0];
        else if (e.key === 'End') cible = onglets[onglets.length - 1];
        if (!cible) return;
        e.preventDefault();
        choisir(cible.getAttribute('data-onglet'), true, false);
      });
    });

    if (barre) {
      // --- Mobile : bouton collant et feuille de choix --------------------------------------
      bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'av-filtre-bouton';
      bouton.setAttribute('aria-haspopup', 'dialog');
      bouton.setAttribute('aria-expanded', 'false');
      bouton.innerHTML = '<span class="av-filtre-titre">Catégorie</span><span class="av-filtre-valeur"></span><span class="av-filtre-fleche" aria-hidden="true">▾</span>';
      barre.parentNode.insertBefore(bouton, barre);

      feuille = document.createElement('div');
      feuille.className = 'av-feuille';
      feuille.hidden = true;
      // Liste déroulante ancrée sous le bouton : elle s'ouvre là où on a touché.
      feuille.innerHTML = '<div class="av-feuille-fond" data-fermer></div>' +
        '<div class="av-feuille-panneau" role="dialog" aria-modal="true" aria-label="Choisir une catégorie" tabindex="-1">' +
        '<ul class="av-feuille-liste"></ul></div>';
      var liste = feuille.querySelector('.av-feuille-liste');
      onglets.forEach(function (o) {
        var li = document.createElement('li');
        var choix = document.createElement('button');
        choix.type = 'button';
        choix.className = 'av-feuille-choix';
        choix.setAttribute('data-choix', o.getAttribute('data-onglet'));
        var ic = o.querySelector('.av-tab-ic');
        if (ic) {
          var copie = ic.cloneNode(true);
          copie.classList.remove('av-inverse');
          copie.setAttribute('alt', '');
          choix.appendChild(copie);
        }
        choix.appendChild(document.createTextNode(libelle(o)));
        li.appendChild(choix);
        liste.appendChild(li);
      });
      document.body.appendChild(feuille);

      // Au doigt ou à la souris, le focus va sur la liste elle-même, sans anneau ; au clavier
      // (clic synthétique, event.detail === 0), il va sur la catégorie courante, anneau visible.
      var ouvrir = function (clavier) {
        feuille.style.setProperty('--av-liste-haut', Math.round(bouton.getBoundingClientRect().bottom + 8) + 'px');
        feuille.hidden = false;
        bouton.setAttribute('aria-expanded', 'true');
        document.documentElement.classList.add('av-feuille-ouverte');
        var courant = feuille.querySelector('[aria-current="true"]') || feuille.querySelector('[data-choix]');
        var cible = clavier && courant ? courant : feuille.querySelector('.av-feuille-panneau');
        cible.focus({ preventScroll: true });
      };
      var fermer = function (rendreFocus) {
        if (feuille.hidden) return;
        feuille.hidden = true;
        bouton.setAttribute('aria-expanded', 'false');
        document.documentElement.classList.remove('av-feuille-ouverte');
        if (rendreFocus) bouton.focus({ preventScroll: true });
      };
      bouton.addEventListener('click', function (e) {
        var clavier = e.detail === 0;
        if (feuille.hidden) ouvrir(clavier);
        else fermer(clavier);
      });
      feuille.addEventListener('click', function (e) {
        var clavier = e.detail === 0;
        var choix = e.target.closest('[data-choix]');
        if (choix) {
          fermer(clavier);
          choisir(choix.getAttribute('data-choix'), false, true);
        } else if (e.target.closest('[data-fermer]')) {
          fermer(false);
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') fermer(true);
      });
      window.matchMedia(MOBILE).addEventListener('change', function (m) {
        if (!m.matches) fermer(false);
      });

      // --- Barre collante : suit le bas de l'en-tête, qui change de hauteur au défilement ----
      var attente = false;
      var suivre = function () {
        attente = false;
        var haut = basEntete();
        document.documentElement.style.setProperty('--av-haut-entete', haut + 'px');
        var colle = barre.getBoundingClientRect().top <= haut + 1 || bouton.getBoundingClientRect().top <= haut + ECART_MOBILE + 1;
        barre.classList.toggle('av-colle', colle && !!section && section.getBoundingClientRect().top < haut);
        bouton.classList.toggle('av-colle', colle && !!section && section.getBoundingClientRect().top < haut);
      };
      var demander = function () {
        if (attente) return;
        attente = true;
        window.requestAnimationFrame(suivre);
      };
      window.addEventListener('scroll', demander, { passive: true });
      window.addEventListener('resize', demander);
      suivre();
    }

    var depart = onglets.filter(function (o) { return o.classList.contains('av-actif'); })[0] || onglets[0];
    choisir(depart.getAttribute('data-onglet'), false, false);
  }

  // --- Comptes de l'annuaire, en direct -----------------------------------------------------
  // Qui est visible se décide côté backend (dev_ops D17 : « Une seule condition d'éligibilité par
  // entité, lue par les deux maillons. »). Ce script n'ajoute aucune règle : il reprend les deux
  // filtres de visibilité de l'annuaire (algolia-search.js, getVisibilityFilter), sans lieu
  // « NOT show_search:true » et avec un lieu « NOT show_home:true », et compte toute fiche visible
  // dans l'un ou l'autre : les salles de sport, masquées sans lieu, apparaissent dès qu'on en donne
  // un. Relevé du 2026-12-03 : 3 163 fiches, dont 1 196 en sport, autant que l'index entier.
  // Valeurs publiques par construction (CLAUDE.md, invariant 1) : identifiant d'application et clé
  // de recherche en lecture seule, les mêmes qu'algolia-search.js.
  var ALGOLIA_APP_ID = "DRTSPIHOUM";
  var ALGOLIA_SEARCH_KEY = "137b70e88a3288926c97a689cdcf4048";
  var ALGOLIA_INDEX_NAME = "elsee_index";
  var FILTRE_VISIBILITE = 'NOT show_search:true OR NOT show_home:true';

  function initComptes() {
    var cibles = document.querySelectorAll('[data-av-compte]');
    if (!cibles.length || typeof fetch !== 'function') return;
    var params = 'hitsPerPage=0&maxValuesPerFacet=50&facets=type&filters=' + encodeURIComponent(FILTRE_VISIBILITE);
    fetch('https://' + ALGOLIA_APP_ID + '-dsn.algolia.net/1/indexes/' + ALGOLIA_INDEX_NAME + '/query', {
      method: 'POST',
      headers: {
        'X-Algolia-Application-Id': ALGOLIA_APP_ID,
        'X-Algolia-API-Key': ALGOLIA_SEARCH_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ params: params })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (data) {
        var parType = data && data.facets && data.facets.type;
        if (!parType) return;
        Array.prototype.forEach.call(cibles, function (el) {
          var n = parType[el.getAttribute('data-av-compte')];
          if (typeof n === 'number' && n > 0) el.textContent = n.toLocaleString('fr-FR');
        });
      })
      .catch(function () { /* le chiffre écrit dans Webflow reste */ });
  }

  function initDefile() {
    var piste = document.querySelector('.av-defile-piste');
    if (!piste || piste.querySelector('[data-av-copie]')) return;
    var liste = piste.querySelector('.av-defile-liste');
    if (!liste) return;
    var copie = liste.cloneNode(true);
    copie.setAttribute('aria-hidden', 'true');
    copie.setAttribute('data-av-copie', '');
    Array.prototype.forEach.call(copie.querySelectorAll('a'), function (a) {
      a.setAttribute('tabindex', '-1');
    });
    Array.prototype.forEach.call(copie.querySelectorAll('img'), function (img) {
      img.setAttribute('alt', '');
    });
    piste.appendChild(copie);
    piste.classList.add('av-defile-anime');
  }

  document.addEventListener('DOMContentLoaded', function () {
    initOnglets();
    initComptes();
    initDefile();
  });
})();
