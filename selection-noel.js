// ============================================================================
// selection-noel.js — page « Sélection bien-être Noël » (/selection-bien-etre-noel-2026)
// ============================================================================
// La page reprend la maquette Claude Design « Version Noël » (plans Noel et NoelMobile) en éléments
// Webflow natifs (classes noel-*), modifiables dans le Designer. Chaque section existe en version
// bureau et en version mobile, montrées selon la largeur (767 px). Ce script ne construit aucun
// HTML : il fait vivre ce qui est déjà dans la page.
//   - Données : la liste de collection « Sélection Noël 2026 » masquée ([data-sn-source], une fiche
//     [data-sn-fiche] par produit, montants, taux, profils). Seuls les produits de l'année de la
//     page restent (data-sn-annee sur [data-sn-page]). Les montants sont calculés dans le CMS :
//     ce script les lit, il ne les recalcule pas.
//   - Catalogue ([data-noel-catalogue="bureau|mobile"]) : une liste de collection visible, une
//     carte [data-noel-carte][data-sn-slug] par produit. Le script filtre (envie, budget), trie,
//     montre 12 cartes puis « Voir plus », place la carte cadeau ([data-noel-modele-cadeau],
//     clonée) en 6e position puis toutes les 10 cartes, et remplit l'aperçu ([data-noel-apercu]).
//   - Aperçu en popin : au démarrage, chaque aperçu quitte son catalogue pour un voile
//     ([data-noel-popin]) posé en fin de <body>, seul élément que ce script crée avec la carte
//     cadeau clonée. Un clic sur un produit ouvre le voile du catalogue cliqué ; la croix, le fond,
//     Échap et le geste retour le ferment. Dans le Designer, l'aperçu reste à sa place, masqué.
//     Le style de la popin est dans le bloc Embed de styles (selection-noel-styles.html).
//   - Sections fixes : les tuiles du guide ([data-sn-clic="needPick.stress"], « budgetPick.b1 »)
//     filtrent le catalogue ; leur nombre d'idées est recompté ; le bandeau de logos
//     ([data-noel-defile]) est doublé pour boucler.
// Il n'écrit que du texte, des attributs et des classes : pas d'innerHTML.

(function () {
  if (window.__elseeSelectionNoel) return;
  window.__elseeSelectionNoel = true;

  var NEEDS = [["fertilite", "Nouvelles mamans"], ["energie", "Sportif.ves"], ["stress", "Sérénité & sommeil"], ["cycle", "Règles plus douces"], ["menopause", "Ménopause"], ["peau", "Passionné.es de bien-être"]];
  var BUDGETS = [["b1", 0, 30], ["b2", 30, 60], ["b3", 60, 100], ["b4", 100, Infinity]];
  // Profil de la case CMS → identifiant d'envie de la maquette.
  var PROFILS = {
    "nouvelles-mamans": "fertilite",
    "sportif-ves": "energie",
    "adeptes-de-la-serenite": "stress",
    "regles-plus-douces": "cycle",
    "menopause-sereine": "menopause",
    "passionne-es-de-bien-etre": "peau"
  };
  // Carte cadeau Elsee : une gamme × un montant [offert, valeur, mention].
  var PLUS_OFFERTE = "La plus offerte";
  var GIFT = {
    essentiel: { label: "Essentiel", desc: "100 % réseau, chez les partenaires labellisés Elsee. Activable en ligne, valable 1 an.",
      v: [[50, 75, ""], [100, 150, PLUS_OFFERTE], [200, 300, ""]] },
    liberte: { label: "Liberté", desc: "Le reste chez les partenaires labellisés Elsee.",
      v: [[100, 130, "dont 40 € hors réseau"], [200, 260, "dont 80 € hors réseau"], [300, 390, "dont 120 € hors réseau"]] }
  };
  var PAR_PAGE = 12;
  var ETAT_INITIAL = { need: "all", budget: "all", sort: "pertinence", shown: PAR_PAGE, sel: null, gcRange: "essentiel", gcAmount: null };

  var eur = function (n) { return n.toFixed(2).replace(".", ",") + " €"; };
  var eur0 = function (n) { return n + " €"; };
  var montantCourt = function (n) { return n % 1 === 0 ? String(n) : n.toFixed(2).replace(".", ","); };
  var tous = function (racine, sel) { return Array.prototype.slice.call(racine.querySelectorAll(sel)); };
  // Un élément masqué par sa classe Webflow (display: none) porte data-noel-affichage, l'affichage à lui rendre.
  var montrer = function (el, oui) { if (el) el.style.display = oui ? (el.getAttribute("data-noel-affichage") || "") : "none"; };
  var ecrire = function (racine, sel, txt) { tous(racine, sel).forEach(function (el) { el.textContent = txt; }); };
  var idees = function (n) { return n > 1 ? "idées cadeaux" : "idée cadeau"; };

  function nombre(texteBrut) {
    var n = String(texteBrut || "").replace(/[^\d,.-]/g, "").replace(",", ".");
    return n ? parseFloat(n) : NaN;
  }

  function ligneTaux(fixe, taux, plafond) {
    if (fixe) return fixe + " € remboursés (montant fixe)";
    if (!taux) return "";
    return taux + " % du prix" + (plafond ? ", plafond " + plafond + " € par remboursement" : "");
  }

  // --- Produits : la liste de collection masquée ----------------------------------------
  function lireProduits(page) {
    var annee = page.getAttribute("data-sn-annee") || "";
    var produits = [];
    tous(page, "[data-sn-source] [data-sn-fiche]").forEach(function (f) {
      if (annee && f.getAttribute("data-sn-annee") !== annee) return;
      var attr = function (nom) { return f.getAttribute("data-sn-" + nom) || ""; };
      var visible = function (el) { return !!el && !el.classList.contains("w-condition-invisible"); };
      var texteDe = function (sel) {
        var el = f.querySelector(sel);
        return el && !el.classList.contains("w-dyn-bind-empty") ? el.textContent.trim() : "";
      };
      var fixe = nombre(attr("fixe"));
      var taux = nombre(attr("taux")) || nombre(attr("taux-marque")) || null;
      var plafond = nombre(attr("plafond")) || nombre(attr("plafond-marque")) || null;
      var needs = [];
      tous(f, "[data-sn-p]").forEach(function (m) {
        var id = PROFILS[m.getAttribute("data-sn-p")];
        if (id && visible(m)) needs.push(id);
      });
      var img = f.querySelector("img");
      var lien = f.querySelector("[data-sn-cta]") || f.querySelector("a[href]");
      var pourquoi = attr("pourquoi");
      var marque = attr("marque-slug");
      produits.push({
        slug: attr("slug"),
        ordre: nombre(attr("ordre")) || 0,
        brand: texteDe(".sn-card-marque"),
        name: texteDe("h3"),
        price: nombre(attr("prix")),
        remb: nombre(attr("remb")),
        rate: fixe ? null : taux,
        rateLine: ligneTaux(fixe, taux, plafond),
        note: texteDe("[data-sn-condition]") || null,
        img: img ? (img.currentSrc || img.src) : "",
        lien: lien ? lien.href : "",
        hook: texteDe("[data-sn-accroche]") || pourquoi,
        why: pourquoi,
        theme: attr("theme"),
        page: marque ? "https://www.elsee.care/marques/" + marque : null,
        needs: needs
      });
    });
    produits.sort(function (a, b) { return a.ordre - b.ordre; });
    return produits;
  }

  // --- Ce qu'un état donne à voir (logique de la maquette) --------------------------------
  function calculer(s, produits) {
    var budget = BUDGETS.filter(function (b) { return b[0] === s.budget; })[0];
    var dansBudget = function (x) { return !budget || (x >= budget[1] && x < budget[2]); };
    var liste = produits.filter(function (p) {
      return (s.need === "all" || p.needs.indexOf(s.need) >= 0) && dansBudget(p.price);
    });
    var par = {
      "prix-asc": function (a, b) { return a.price - b.price; },
      "prix-desc": function (a, b) { return b.price - a.price; },
      "economie": function (a, b) { return b.remb - a.remb; },
      "reste": function (a, b) { return (a.price - a.remb) - (b.price - b.remb); }
    }[s.sort];
    if (par) liste = liste.slice().sort(par);
    var gammes = ["essentiel", "liberte"].filter(function (r) { return GIFT[r].v.some(function (v) { return dansBudget(v[0]); }); });
    var cadeau = null;
    if (gammes.length) {
      var gamme = gammes.indexOf(s.gcRange) >= 0 ? s.gcRange : gammes[0];
      var montants = GIFT[gamme].v.filter(function (v) { return dansBudget(v[0]); });
      var cur = montants.filter(function (v) { return v[0] === s.gcAmount; })[0] ||
        montants.filter(function (v) { return v[2] === PLUS_OFFERTE; })[0] || montants[0];
      cadeau = { gammes: gammes, gamme: gamme, montants: montants, cur: cur };
    }
    return { liste: liste, montres: liste.slice(0, s.shown), cadeau: cadeau, filtre: s.need !== "all" || s.budget !== "all" };
  }

  // --- Page --------------------------------------------------------------------------------
  function demarrer() {
    var page = document.querySelector("[data-sn-page]");
    if (!page) return;
    var produits = lireProduits(page);
    var parSlug = {};
    produits.forEach(function (p) { parSlug[p.slug] = p; });
    var etat = Object.assign({}, ETAT_INITIAL);
    var catalogues = tous(page, "[data-noel-catalogue]");

    // Bandeau de logos : la liste est doublée, puis l'animation la fait défiler d'une demi-largeur.
    tous(page, "[data-noel-defile]").forEach(function (ul) {
      Array.prototype.slice.call(ul.children).forEach(function (li) {
        var copie = li.cloneNode(true);
        copie.setAttribute("aria-hidden", "true");
        ul.appendChild(copie);
      });
    });

    // En bref et tuiles du guide : nombre d'idées, fourchette des prix publics.
    var prix = produits.map(function (p) { return p.price; }).filter(function (x) { return x > 0; });
    ecrire(page, "[data-sn-nb]", produits.length + " " + idees(produits.length));
    if (prix.length) {
      ecrire(page, "[data-sn-prix-min]", montantCourt(Math.min.apply(null, prix)));
      ecrire(page, "[data-sn-prix-max]", montantCourt(Math.max.apply(null, prix)));
    }
    var compteIdees = /\d+(\s*)idées? cadeaux?/;
    tous(page, '[data-sn-clic^="needPick."]').forEach(function (tuile) {
      var id = tuile.getAttribute("data-sn-clic").split(".")[1];
      var n = produits.filter(function (p) { return p.needs.indexOf(id) >= 0; }).length;
      var marche = document.createTreeWalker(tuile, NodeFilter.SHOW_TEXT);
      while (marche.nextNode()) {
        var t = marche.currentNode;
        if (compteIdees.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(compteIdees, n + "$1" + idees(n));
      }
    });

    // Cartes : texte calculé (badge, ligne de remboursement), accroche de secours, élément de liste.
    catalogues.forEach(function (cat) {
      tous(cat, "[data-noel-carte]").forEach(function (carte) {
        var p = parSlug[carte.getAttribute("data-sn-slug")];
        var item = carte.closest('[role="listitem"]') || carte;
        if (!p) { item.style.display = "none"; return; }
        p.items = p.items || {};
        p.items[cat.getAttribute("data-noel-catalogue")] = item;
        // Produit sans remboursement (montant vide dans le CMS) : ni tag, ni « avec Elsee* », ni ligne « Remboursé ».
        var rembourse = p.remb > 0;
        var badge = carte.querySelector('[data-sn-c="badge"]');
        if (badge && rembourse) {
          badge.textContent = p.rate ? p.rate + " % remboursés" : eur(p.remb) + " remboursés";
          badge.classList.toggle("is-70", p.rate === 70);
          badge.classList.toggle("is-autre", p.rate !== 80 && p.rate !== 70);
        }
        montrer(badge, rembourse);
        tous(carte, '[data-sn-c="net"]').forEach(function (net) { montrer(net.parentElement, rembourse); });
        tous(carte, '[data-sn-c="besoin"]').forEach(function (el) { montrer(el, rembourse); });
        if (rembourse) ecrire(carte, '[data-sn-c="besoin"]', "Remboursé " + eur(p.remb) + (p.note ? " · " + p.note : ""));
        var accroche = carte.querySelector('[data-sn-c="accroche"]');
        if (accroche && !accroche.textContent.trim()) { accroche.textContent = p.hook; accroche.classList.remove("w-dyn-bind-empty"); }
      });
    });

    function setState(maj) {
      Object.assign(etat, maj);
      afficher();
    }

    function afficherCadeau(modele, c) {
      var carte = modele.cloneNode(true);
      carte.removeAttribute("data-noel-modele-cadeau");
      var cur = c.cur;
      ecrire(carte, '[data-sn-g="gamme"]', GIFT[c.gamme].label);
      ecrire(carte, '[data-sn-g="offre"]', eur0(cur[0]));
      ecrire(carte, '[data-sn-g="valeur"]', eur0(cur[1]));
      var plus = cur[2] === PLUS_OFFERTE;
      tous(carte, '[data-sn-g="etiquette"]').forEach(function (el) { montrer(el, plus); });
      // La mention (« dont 40 € hors réseau ») précède la description, sauf l'étiquette « La plus offerte ».
      var mention = cur[2] && !plus ? cur[2].charAt(0).toUpperCase() + cur[2].slice(1) + ". " : "";
      ecrire(carte, '[data-sn-g="detail"]', mention + GIFT[c.gamme].desc);
      tous(carte, "[data-sn-gamme]").forEach(function (b) {
        var r = b.getAttribute("data-sn-gamme");
        montrer(b, c.gammes.indexOf(r) >= 0);
        activer(b, r === c.gamme);
        b.onclick = function (e) { e.preventDefault(); setState({ gcRange: r, gcAmount: null }); };
      });
      tous(carte, "[data-sn-montant]").forEach(function (b, i) {
        var v = c.montants[i];
        montrer(b, !!v);
        if (!v) return;
        b.textContent = eur0(v[0]);
        activer(b, v === cur);
        b.onclick = function (e) { e.preventDefault(); setState({ gcRange: c.gamme, gcAmount: v[0] }); };
      });
      var item = document.createElement("div");
      item.setAttribute("role", "listitem");
      item.className = "noel-catalogue-item w-dyn-item";
      item.setAttribute("data-noel-cadeau", "");
      item.style.gridColumn = "span 2";
      item.appendChild(carte);
      return item;
    }

    function activer(el, oui) {
      el.classList.toggle("is-actif", oui);
      el.setAttribute("aria-pressed", oui ? "true" : "false");
    }

    function remplirApercu(ap, p) {
      montrer(ap, !!p);
      if (!p) return;
      ap.setAttribute("aria-label", p.name + ", " + p.brand);
      var img = ap.querySelector('[data-sn-a="img"]');
      if (img) {
        img.removeAttribute("srcset");
        img.src = p.img;
        img.alt = p.name + ", " + p.brand;
      }
      ecrire(ap, '[data-sn-a="marque"]', p.brand);
      ecrire(ap, '[data-sn-a="theme"]', p.theme);
      ecrire(ap, '[data-sn-a="nom"]', p.name);
      ecrire(ap, '[data-sn-a="pourquoi"]', p.why);
      ecrire(ap, '[data-sn-a="prix"]', eur(p.price));
      // Sans remboursement, les lignes « Remboursé par Elsee » et « Reste à payer » sont masquées.
      var rembourse = p.remb > 0;
      tous(ap, '[data-sn-a="taux"], [data-sn-a="remb"]').forEach(function (el) { montrer(el.parentElement, rembourse); });
      tous(ap, '[data-sn-a="net"]').forEach(function (el) {
        montrer(el, rembourse);
        montrer(el.previousElementSibling, rembourse);
      });
      ecrire(ap, '[data-sn-a="taux"]', p.rateLine);
      ecrire(ap, '[data-sn-a="remb"]', rembourse ? eur(p.remb) : "");
      ecrire(ap, '[data-sn-a="net"]', rembourse ? eur(p.price - p.remb) : "");
      ecrire(ap, '[data-sn-a="note"]', p.note || "");
      tous(ap, '[data-sn-a-bloc="note"]').forEach(function (el) { montrer(el, !!p.note); });
      tous(ap, '[data-sn-a="lien"]').forEach(function (a) {
        a.href = p.lien;
        a.textContent = "Acheter chez " + p.brand;
        a.rel = "sponsored noopener";
      });
      tous(ap, '[data-sn-a="page"]').forEach(function (a) {
        montrer(a, !!p.page);
        if (p.page) a.href = p.page;
      });
      // Les liens qui quittent la fiche (vers la marque ou vers Elsee) s'ouvrent dans un nouvel onglet.
      tous(ap, "a[href]").forEach(function (a) {
        if (a.getAttribute("href").charAt(0) === "#") return;
        a.target = "_blank";
        if (!/\bnoopener\b/.test(a.rel)) a.rel = (a.rel + " noopener").trim();
      });
    }

    function afficher() {
      var r = calculer(etat, produits);
      var sel = etat.sel ? parSlug[etat.sel] : null;
      catalogues.forEach(function (cat) {
        var variante = cat.getAttribute("data-noel-catalogue");
        var grille = cat.querySelector("[data-noel-grille]");
        if (!grille) return;
        tous(grille, "[data-noel-cadeau]").forEach(function (g) { g.parentNode.removeChild(g); });
        produits.forEach(function (p) {
          var it = p.items && p.items[variante];
          if (it) it.style.display = "none";
        });
        var modele = cat.querySelector("[data-noel-modele-cadeau]");
        var avecCadeau = !!(r.cadeau && modele);
        r.montres.forEach(function (p, i) {
          var it = p.items && p.items[variante];
          if (avecCadeau && i % 10 === 5) grille.appendChild(afficherCadeau(modele, r.cadeau));
          if (!it) return;
          it.style.display = "";
          grille.appendChild(it);
        });
        if (avecCadeau && r.montres.length > 0 && r.montres.length <= 5) grille.appendChild(afficherCadeau(modele, r.cadeau));

        var total = r.liste.length;
        ecrire(cat, "[data-sn-compte]", total + " " + idees(total));
        var reste = total - r.montres.length;
        tous(cat, "[data-sn-voir-plus]").forEach(function (b) {
          b.textContent = (variante === "mobile" ? "Voir plus d’idées (" : "Voir plus d’idées cadeaux (") + reste + ")";
          montrer(b.parentElement, reste > 0);
        });
        tous(cat, "[data-noel-vide]").forEach(function (v) { montrer(v, total === 0); });
        tous(cat, "[data-sn-reset]").forEach(function (b) {
          if (!b.closest("[data-noel-vide]")) montrer(b, r.filtre);
        });
        tous(cat, "[data-sn-envie]").forEach(function (b) { activer(b, etat.need === b.getAttribute("data-sn-envie")); });
        tous(cat, "[data-sn-budget-puce]").forEach(function (b) { activer(b, etat.budget === b.getAttribute("data-sn-budget-puce")); });
        tous(cat, "select[data-sn-tri]").forEach(function (s) { s.value = etat.sort; });
        tous(cat, "select[data-sn-budget-select]").forEach(function (s) { s.value = etat.budget; });
      });
      popins.forEach(function (po) {
        var oui = !!sel && po.variante === vue;
        if (oui) remplirApercu(po.ap, sel);
        basculer(po, oui);
      });
    }

    // --- Aperçu en popin ---------------------------------------------------------------------
    var vue = null; // catalogue d'où la popin a été ouverte : "bureau" ou "mobile"
    var ouverte = null;
    var retourFocus = null; // le lien du produit cliqué, qui reprend le focus à la fermeture
    var entreeHistorique = false;
    var popins = [];
    catalogues.forEach(function (cat) {
      var ap = cat.querySelector("[data-noel-apercu]");
      if (!ap) return;
      var voile = document.createElement("div");
      voile.setAttribute("data-noel-popin", "");
      voile.hidden = true;
      ap.setAttribute("role", "dialog");
      ap.setAttribute("aria-modal", "true");
      ap.setAttribute("tabindex", "-1");
      voile.appendChild(ap);
      document.body.appendChild(voile);
      // Un clic sur le fond (hors de l'aperçu) ou sur la croix ferme.
      voile.addEventListener("click", function (e) {
        if (e.target === voile || e.target.closest("[data-sn-a='fermer']")) {
          e.preventDefault();
          setState({ sel: null });
        }
      });
      popins.push({ variante: cat.getAttribute("data-noel-catalogue"), voile: voile, ap: ap });
    });

    function basculer(po, oui) {
      if (oui === (ouverte === po)) return; // déjà dans l'état voulu
      if (oui) {
        ouverte = po;
        po.voile.hidden = false;
        document.documentElement.style.overflow = "hidden";
        document.addEventListener("keydown", auClavier);
        window.addEventListener("popstate", auRetour);
        // Le geste retour ferme la popin : une entrée d'historique, à la même adresse.
        try {
          history.pushState({ elseeNoelApercu: true }, "");
          entreeHistorique = true;
        } catch (err) {
          entreeHistorique = false;
        }
        void po.voile.offsetWidth; // départ de la transition
        po.voile.classList.add("is-open");
        po.ap.scrollTop = 0;
        po.ap.focus({ preventScroll: true });
        return;
      }
      ouverte = null;
      po.voile.classList.remove("is-open");
      po.voile.hidden = true;
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", auClavier);
      window.removeEventListener("popstate", auRetour);
      if (entreeHistorique) {
        entreeHistorique = false;
        if (history.state && history.state.elseeNoelApercu) history.back();
      }
      // offsetParent est nul pour un lien retiré de la page ou masqué : il ne reprend pas le focus.
      if (retourFocus && retourFocus.offsetParent !== null) {
        retourFocus.focus({ preventScroll: true });
      }
    }

    // Échap ferme ; Tab et Maj+Tab restent dans la popin. Écouté seulement popin ouverte.
    function auClavier(e) {
      if (e.key === "Escape") {
        setState({ sel: null });
        return;
      }
      if (e.key !== "Tab") return;
      var focusables = tous(ouverte.ap, "a[href], button").filter(function (x) { return x.offsetParent !== null; });
      if (!focusables.length) return;
      var premier = focusables[0];
      var dernier = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === premier || document.activeElement === ouverte.ap)) {
        e.preventDefault();
        dernier.focus();
      } else if (!e.shiftKey && document.activeElement === dernier) {
        e.preventDefault();
        premier.focus();
      }
    }

    function auRetour() {
      entreeHistorique = false; // le navigateur vient de quitter l'entrée
      setState({ sel: null });
    }

    // Passage bureau ↔ mobile popin ouverte : l'autre catalogue prend la main, la popin se ferme.
    if (window.matchMedia) {
      var largeur = window.matchMedia("(max-width: 767px)");
      var auChangement = function () { if (etat.sel) setState({ sel: null }); };
      if (largeur.addEventListener) largeur.addEventListener("change", auChangement);
      else if (largeur.addListener) largeur.addListener(auChangement);
    }

    // Clics : puces, tri, aperçu, « Voir plus », remises à zéro, tuiles du guide.
    page.addEventListener("click", function (e) {
      var el = e.target.closest("[data-sn-envie], [data-sn-budget-puce], [data-sn-ouvrir], [data-sn-voir-plus], [data-sn-reset], [data-sn-clic]");
      if (!el || !page.contains(el)) return;
      var mobile = !!el.closest('[data-noel-catalogue="mobile"]');
      if (el.hasAttribute("data-sn-envie") || el.hasAttribute("data-sn-budget-puce")) {
        e.preventDefault();
        var groupe = el.hasAttribute("data-sn-envie") ? "need" : "budget";
        var id = el.getAttribute(groupe === "need" ? "data-sn-envie" : "data-sn-budget-puce");
        var o = { shown: PAR_PAGE };
        // Bureau : une puce active se décoche. Mobile : la puce choisit, « Toutes les envies » efface.
        o[groupe] = mobile ? id : (etat[groupe] === id ? "all" : id);
        setState(o);
      } else if (el.hasAttribute("data-sn-ouvrir")) {
        e.preventDefault();
        // Le lien vise #apercu : sans cet arrêt, le script de Webflow ajoute l'ancre à l'adresse et fait défiler la page.
        e.stopPropagation();
        var carte = el.closest("[data-noel-carte]");
        vue = mobile ? "mobile" : "bureau";
        retourFocus = el;
        setState({ sel: carte ? carte.getAttribute("data-sn-slug") : null });
      } else if (el.hasAttribute("data-sn-voir-plus")) {
        e.preventDefault();
        setState({ shown: etat.shown + PAR_PAGE });
      } else if (el.hasAttribute("data-sn-reset")) {
        e.preventDefault();
        setState({ need: "all", budget: "all", shown: PAR_PAGE });
      } else {
        // Tuiles du guide : elles gardent leur lien d'ancre vers le catalogue.
        var m = /^(needPick|budgetPick)\.(\w+)$/.exec(el.getAttribute("data-sn-clic"));
        if (!m) return;
        var maj = { need: "all", budget: "all", shown: PAR_PAGE };
        maj[m[1] === "needPick" ? "need" : "budget"] = m[2];
        setState(maj);
      }
    });
    page.addEventListener("change", function (e) {
      var s = e.target;
      if (s.matches("select[data-sn-tri]")) setState({ sort: s.value });
      else if (s.matches("select[data-sn-budget-select]")) setState({ budget: s.value, shown: PAR_PAGE });
    });

    afficher();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
