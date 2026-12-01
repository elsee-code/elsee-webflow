// ============================================================================
// menu-therapeute.js — menu de /devenir-therapeute-elsee, aligné sur le nouvel en-tête
// ============================================================================
// Réglages de la page, Custom code, en-tête (balise jsDelivr, defer). Cette page garde son propre
// menu (.navbar_op.thp, menu Webflow natif) : le nouvel en-tête du site n'y est pas posé, et ce
// script ne pose pas [data-mm-burger], donc menu-principal.js et bandeau-freemium.js n'y font
// rien. Il reprend seulement le comportement du nouvel en-tête (demande du 2026-12-01) :
//
// 1. Défilement. Dès qu'on quitte le haut de la page, la barre prend is-scrolled : fond vert
//    foncé, logo et liens clairs (styles dans webflow/pages/devenir-therapeute-elsee/head.html).
//    En haut de page elle reste transparente. Même seuil que menu-principal.js.
// 2. Tiroir (≤ 991 px). Le burger à trois barres (classes mm_burger et mm_burger_barre du nouvel
//    en-tête, posées dans le bouton du menu Webflow) devient une croix : le script recopie l'état
//    du menu Webflow (classe w--open sur le bouton) en is-open sur la barre et sur les trois
//    barres. La page derrière ne défile plus, le chat Brevo est masqué (elsee-menu-ouvert sur
//    <html>), et l'étiquette du bouton dit « Ouvrir » ou « Fermer le menu ».
//
// Échap et le clic sur un lien ferment déjà le menu : c'est le menu Webflow qui le fait.
// Sans .navbar_op.thp sur la page, le script ne fait rien.

(function () {
  if (window.__elseeMenuTherapeute) return;
  window.__elseeMenuTherapeute = true;

  const HAUT_DE_PAGE = 8; // px : en dessous, la barre reste transparente (comme menu-principal.js)

  document.addEventListener("DOMContentLoaded", function () {
    const barre = document.querySelector(".navbar_op.thp");
    if (!barre) return;

    function suivreDefilement() {
      barre.classList.toggle("is-scrolled", window.scrollY > HAUT_DE_PAGE);
    }
    window.addEventListener("scroll", suivreDefilement, { passive: true });
    suivreDefilement();

    const bouton = barre.querySelector(".w-nav-button");
    if (!bouton) return;
    const barres = barre.querySelectorAll(".mm_burger_barre");

    function suivreOuverture() {
      const ouvert = bouton.classList.contains("w--open");
      barre.classList.toggle("is-open", ouvert);
      barres.forEach(function (b) { b.classList.toggle("is-open", ouvert); });
      document.documentElement.classList.toggle("elsee-menu-ouvert", ouvert);
      document.documentElement.style.overflow = ouvert ? "hidden" : "";
      bouton.setAttribute("aria-label", ouvert ? "Fermer le menu" : "Ouvrir le menu");
    }
    // Le menu Webflow ouvre et ferme en posant w--open sur son bouton : on suit cette classe
    // plutôt que les clics, pour rester juste quand il se ferme seul (Échap, lien, redimensionnement).
    new MutationObserver(suivreOuverture).observe(bouton, { attributes: true, attributeFilter: ["class"] });
    suivreOuverture();
  });
})();
