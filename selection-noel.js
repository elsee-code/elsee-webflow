// ============================================================================
// selection-noel.js — page « Sélection bien-être Noël » (/selection-bien-etre-noel-2026)
// ============================================================================
// Les produits viennent de la collection CMS « Sélection Noël 2026 » (liste de collection
// Webflow, une fiche [data-sn-fiche] par produit). Ce script ne fait que de l'affichage :
//   1. garde les produits de l'année de la page (attribut data-sn-annee de [data-sn-page]) :
//      le filtre de la liste Webflow ne s'écrit pas par l'API, l'année se règle donc sur la
//      page, sans toucher au script ;
//   2. complète chaque fiche : taux effectif (remboursé / prix public), accroche reprise de
//      « Pourquoi l'offrir » quand elle est vide, condition masquée quand elle est vide, liens
//      marchands en rel="sponsored noopener" et nouvel onglet ;
//   3. filtre par profil (tuiles « Pour qui est le cadeau ? » et puces) et par budget, trie,
//      affiche 12 fiches puis 12 de plus à chaque « Voir plus » ;
//   4. insère la carte cadeau Elsee (modèle [data-sn-carte-cadeau]) en 6e position puis toutes
//      les 10 fiches : un seul produit à variantes (gamme × montant), visible pour tous les
//      profils, dont le filtre de budget ne garde que les montants de la tranche.
// Les montants (prix public, remboursé, reste à payer) sont calculés dans le CMS : le script
// les lit pour trier et filtrer, il ne les recalcule pas.
//
// Balisage attendu (posé dans le Designer) : [data-sn-page data-sn-annee], [data-sn-grille]
// contenant la liste de collection, les fiches [data-sn-fiche data-sn-prix data-sn-remb
// data-sn-reste data-sn-ordre data-sn-annee data-sn-pourquoi] avec leurs marqueurs de profil
// [data-sn-p] (visibilité conditionnelle Webflow, classe w-condition-invisible quand la case
// est décochée), les puces [data-sn-filtre][data-sn-valeur], les tuiles [data-sn-profil] et
// [data-sn-budget], [data-sn-compte], [data-sn-compte-total], [data-sn-total], [data-sn-vide],
// [data-sn-plus] et le modèle [data-sn-carte-cadeau] dans un bloc masqué.

(function () {
  if (window.__elseeSelectionNoel) return;
  window.__elseeSelectionNoel = true;

  var PAR_PAGE = 12;
  var NBSP = " ";
  var BUDGETS = { b1: [0, 30], b2: [30, 60], b3: [60, 100], b4: [100, Infinity] };
  var PROFILS = {
    "nouvelles-mamans": "nouvelles mamans",
    "sportif-ves": "sportif.ves",
    "adeptes-de-la-serenite": "adeptes de la sérénité",
    "regles-plus-douces": "des règles plus douces",
    "menopause-sereine": "une ménopause sereine",
    "passionne-es-de-bien-etre": "passionné.es de bien-être"
  };
  // Carte cadeau Elsee : [montant offert, remboursements, mention] par gamme (page /carte-cadeau).
  var PLUS_OFFERTE = "La plus offerte";
  var CARTE = {
    essentiel: {
      nom: "Essentiel",
      texte: "100" + NBSP + "% réseau, chez les partenaires labellisés Elsee. Activable en ligne, valable 1" + NBSP + "an.",
      variantes: [[50, 75, ""], [100, 150, PLUS_OFFERTE], [200, 300, ""]]
    },
    liberte: {
      nom: "Liberté",
      texte: "Une partie des remboursements est utilisable hors réseau.",
      variantes: [[100, 130, "dont 40" + NBSP + "€ hors réseau"], [200, 260, "dont 80" + NBSP + "€ hors réseau"], [300, 390, "dont 120" + NBSP + "€ hors réseau"]]
    }
  };

  function chaque(racine, selecteur, fn) {
    Array.prototype.forEach.call(racine.querySelectorAll(selecteur), fn);
  }
  function euros(texte) {
    // « 1 234,56 € » → 1234.56 ; vide ou illisible → NaN
    var n = String(texte || "").replace(/[^\d,.-]/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".");
    return n ? parseFloat(n) : NaN;
  }
  function montant(n) {
    return n + NBSP + "€";
  }
  function idees(n) {
    return n + NBSP + (n > 1 ? "idées cadeaux" : "idée cadeau");
  }

  function completerFiche(fiche, prix, remb) {
    var taux = fiche.querySelector("[data-sn-taux]");
    if (taux) {
      if (prix > 0 && remb > 0) taux.textContent = Math.round((remb / prix) * 100) + NBSP + "% remboursés";
      else taux.style.display = "none";
    }
    var accroche = fiche.querySelector("[data-sn-accroche]");
    if (accroche && !accroche.textContent.trim()) {
      var pourquoi = fiche.getAttribute("data-sn-pourquoi") || "";
      if (pourquoi) accroche.textContent = pourquoi;
      else accroche.style.display = "none";
    }
    var condition = fiche.querySelector("[data-sn-condition]");
    if (condition && !condition.textContent.trim()) condition.style.display = "none";
    chaque(fiche, "a[href]", function (a) {
      if (/^https?:/i.test(a.getAttribute("href"))) {
        a.setAttribute("rel", "sponsored noopener");
        a.setAttribute("target", "_blank");
      }
    });
  }

  function demarrer() {
    var page = document.querySelector("[data-sn-page]");
    if (!page) return;
    var annee = page.getAttribute("data-sn-annee") || "";
    var grille = page.querySelector("[data-sn-grille]");
    if (!grille) return;
    var conteneur = grille.querySelector(".w-dyn-items") || grille;
    var modele = page.querySelector("[data-sn-carte-cadeau]");
    var plus = page.querySelector("[data-sn-plus]");
    var vide = page.querySelector("[data-sn-vide]");
    var compteTotal = page.querySelector("[data-sn-compte-total]");

    // 1. Produits ------------------------------------------------------------
    var produits = [];
    chaque(conteneur, "[data-sn-fiche]", function (fiche) {
      var item = fiche.closest(".w-dyn-item") || fiche;
      if (annee && fiche.getAttribute("data-sn-annee") !== annee) {
        item.parentNode.removeChild(item);
        return;
      }
      var prix = euros(fiche.getAttribute("data-sn-prix"));
      var remb = euros(fiche.getAttribute("data-sn-remb"));
      var profils = [];
      chaque(fiche, "[data-sn-p]", function (m) {
        if (!m.classList.contains("w-condition-invisible")) profils.push(m.getAttribute("data-sn-p"));
      });
      completerFiche(fiche, prix, remb);
      produits.push({
        item: item,
        prix: prix,
        remb: remb,
        reste: euros(fiche.getAttribute("data-sn-reste")),
        ordre: parseFloat(fiche.getAttribute("data-sn-ordre")) || 0,
        profils: profils
      });
    });

    // Nombres affichés : total et par profil.
    chaque(page, "[data-sn-total]", function (el) {
      el.textContent = String(produits.length);
    });
    chaque(page, "[data-sn-compte]", function (el) {
      var p = el.getAttribute("data-sn-compte");
      el.textContent = idees(produits.filter(function (x) { return x.profils.indexOf(p) >= 0; }).length);
    });

    // 2. État ------------------------------------------------------------------
    var etat = { profil: "tous", budget: "tous", tri: "selection", affiches: PAR_PAGE, gamme: "essentiel", offre: null };

    function dansBudget(x) {
      var b = BUDGETS[etat.budget];
      return !b || (x >= b[0] && x < b[1]);
    }

    function trier(a, b) {
      switch (etat.tri) {
        case "prix-asc": return a.prix - b.prix;
        case "prix-desc": return b.prix - a.prix;
        case "remb-desc": return b.remb - a.remb;
        case "reste-asc": return a.reste - b.reste;
        default: return a.ordre - b.ordre;
      }
    }

    // 3. Carte cadeau ------------------------------------------------------------
    function variantesDansBudget(gamme) {
      return CARTE[gamme].variantes.filter(function (v) { return dansBudget(v[0]); });
    }

    function carteCadeau() {
      if (!modele) return null;
      var gammes = Object.keys(CARTE).filter(function (g) { return variantesDansBudget(g).length > 0; });
      if (!gammes.length) return null;
      var gamme = gammes.indexOf(etat.gamme) >= 0 ? etat.gamme : gammes[0];
      var variantes = variantesDansBudget(gamme);
      var choisie = variantes.filter(function (v) { return v[0] === etat.offre; })[0] ||
        variantes.filter(function (v) { return v[2] === PLUS_OFFERTE; })[0] || variantes[0];

      var carte = modele.cloneNode(true);
      carte.setAttribute("data-sn-cc-clone", "");
      carte.removeAttribute("aria-hidden");
      remplir(carte, "[data-sn-cc-gamme]", CARTE[gamme].nom);
      remplir(carte, "[data-sn-cc-offre]", montant(choisie[0]));
      remplir(carte, "[data-sn-cc-valeur]", montant(choisie[1]));
      var mention = "";
      if (choisie[2] && choisie[2] !== PLUS_OFFERTE) mention = choisie[2].charAt(0).toUpperCase() + choisie[2].slice(1) + ". ";
      remplir(carte, "[data-sn-cc-detail]", mention + CARTE[gamme].texte);
      puces(carte.querySelector("[data-sn-cc-gammes]"), gammes.map(function (g) {
        return { texte: CARTE[g].nom, actif: g === gamme, choix: function () { etat.gamme = g; etat.offre = null; } };
      }));
      puces(carte.querySelector("[data-sn-cc-montants]"), variantes.map(function (v) {
        return { texte: montant(v[0]), actif: v === choisie, choix: function () { etat.gamme = gamme; etat.offre = v[0]; } };
      }));
      return carte;
    }

    function remplir(racine, selecteur, texte) {
      chaque(racine, selecteur, function (el) { el.textContent = texte; });
    }

    function puces(groupe, options) {
      if (!groupe) return;
      var exemple = groupe.querySelector(".sn-cc-puce");
      var classe = exemple ? exemple.className : "sn-cc-puce";
      while (groupe.firstChild) groupe.removeChild(groupe.firstChild);
      options.forEach(function (o) {
        var b = document.createElement("button");
        b.type = "button";
        b.className = classe;
        b.textContent = o.texte;
        b.setAttribute("aria-pressed", o.actif ? "true" : "false");
        if (o.actif) {
          b.style.backgroundColor = "#D5EBAD";
          b.style.borderColor = "#D5EBAD";
          b.style.color = "#29413D";
        }
        b.addEventListener("click", function () {
          o.choix();
          afficher(true);
        });
        groupe.appendChild(b);
      });
    }

    function insererCarteCadeau() {
      var carte = carteCadeau();
      if (carte) conteneur.appendChild(carte);
    }

    // 4. Affichage ---------------------------------------------------------------
    function afficher(garderFocusCarte) {
      var visibles = produits.filter(function (x) {
        return (etat.profil === "tous" || x.profils.indexOf(etat.profil) >= 0) && dansBudget(x.prix);
      }).sort(trier);

      chaque(conteneur, "[data-sn-cc-clone]", function (c) { c.parentNode.removeChild(c); });
      produits.forEach(function (x) { x.item.style.display = "none"; });

      // Carte cadeau avant la 6e fiche puis toutes les 10 ; en fin de liste s'il y en a 1 à 5.
      var montres = visibles.slice(0, etat.affiches);
      montres.forEach(function (x, i) {
        if (i % 10 === 5) insererCarteCadeau();
        x.item.style.display = "";
        conteneur.appendChild(x.item);
      });
      if (montres.length > 0 && montres.length <= 5) insererCarteCadeau();

      if (vide) vide.style.display = visibles.length ? "none" : "block";
      if (plus) plus.style.display = visibles.length > etat.affiches ? "" : "none";
      if (compteTotal) compteTotal.textContent = legende(visibles.length);
      marquerPuces();
      if (garderFocusCarte) {
        var actif = conteneur.querySelector("[data-sn-cc-clone] [aria-pressed='true']");
        if (actif) actif.focus({ preventScroll: true });
      }
    }

    function legende(n) {
      var t = idees(n);
      if (etat.profil !== "tous") t += " pour " + PROFILS[etat.profil];
      var b = BUDGETS[etat.budget];
      if (!b) return t;
      if (b[1] === Infinity) return t + ", à plus de " + montant(b[0]);
      if (b[0] === 0) return t + ", à moins de " + montant(b[1]);
      return t + ", de " + b[0] + " à " + montant(b[1]);
    }

    function marquerPuces() {
      chaque(page, "[data-sn-filtre]", function (el) {
        var actif = etat[el.getAttribute("data-sn-filtre")] === el.getAttribute("data-sn-valeur");
        el.setAttribute("aria-pressed", actif ? "true" : "false");
        el.style.backgroundColor = actif ? "#29413D" : "";
        el.style.borderColor = actif ? "#29413D" : "";
        el.style.color = actif ? "#F6FAEF" : "";
      });
    }

    // 5. Commandes ---------------------------------------------------------------
    function choisir(cle, valeur) {
      etat[cle] = valeur;
      etat.affiches = PAR_PAGE;
      afficher();
    }

    chaque(page, "[data-sn-filtre]", function (el) {
      el.setAttribute("role", "button");
      el.removeAttribute("type");
      el.addEventListener("click", function (e) {
        e.preventDefault();
        choisir(el.getAttribute("data-sn-filtre"), el.getAttribute("data-sn-valeur"));
      });
    });
    // Les tuiles gardent leur lien vers #catalogue : le navigateur défile, le script filtre.
    chaque(page, "[data-sn-profil]", function (el) {
      el.addEventListener("click", function () { choisir("profil", el.getAttribute("data-sn-profil")); });
    });
    chaque(page, "[data-sn-budget]", function (el) {
      el.addEventListener("click", function () { choisir("budget", el.getAttribute("data-sn-budget")); });
    });
    if (plus) {
      var bouton = plus.querySelector("a, button") || plus;
      bouton.setAttribute("role", "button");
      bouton.removeAttribute("type");
      bouton.addEventListener("click", function (e) {
        e.preventDefault();
        etat.affiches += PAR_PAGE;
        afficher();
      });
    }

    afficher();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
