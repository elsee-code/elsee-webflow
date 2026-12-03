// ============================================================================
// avantages.js — page /avantages (refonte du 2026-12-02)
// ============================================================================
// Bloc Embed « avantages » posé en bas des sections de la page (webflow/embeds/avantages.html),
// avec le CSS des animations. Trois comportements, tous sans effet si leur bloc est absent :
//   - onglets des catégories (.av-tab, [data-onglet]) : un panneau visible à la fois, les autres
//     `hidden` ; sans script, les huit panneaux restent tous visibles, l'un sous l'autre ;
//   - bandeau de logos (.av-defile-piste) : la liste est copiée une fois, masquée aux lecteurs
//     d'écran et hors tabulation, pour que l'animation boucle sans trou ;
//   - lien « Voir le détail des remboursements » (#avantages) : rien à faire, ancre native.
// Aucune donnée envoyée, aucun traceur.

(function () {
  if (window.__elseeAvantages) return;
  window.__elseeAvantages = true;

  function initOnglets() {
    var onglets = Array.prototype.slice.call(document.querySelectorAll('.av-tab[data-onglet]'));
    if (!onglets.length) return;

    function choisir(id, focus) {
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
      });
    }

    onglets.forEach(function (o, i) {
      o.addEventListener('click', function () {
        choisir(o.getAttribute('data-onglet'), false);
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
        choisir(cible.getAttribute('data-onglet'), true);
      });
    });

    var depart = onglets.filter(function (o) { return o.classList.contains('av-actif'); })[0] || onglets[0];
    choisir(depart.getAttribute('data-onglet'), false);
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
    initDefile();
  });
})();
