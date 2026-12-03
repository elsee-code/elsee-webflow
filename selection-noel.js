// ============================================================================
// selection-noel.js — page « Sélection bien-être Noël » (/selection-bien-etre-noel-2026)
// ============================================================================
// La page reprend la maquette Claude Design « Version Noël » (artefact Elsee, plan Noel et
// NoelMobile). Les sections fixes sont du HTML statique, rendu une fois depuis la maquette et
// collé dans des blocs Embed (webflow/embeds/selection-noel-*.html). Le catalogue, lui, se
// rend ici, dans le navigateur, avec le gabarit et la logique de la maquette :
//   - les produits viennent de la liste de collection Webflow « Sélection Noël 2026 », posée
//     masquée dans la page ([data-sn-source], une fiche [data-sn-fiche] par produit) ; seuls
//     ceux de l'année de la page restent (data-sn-annee sur [data-sn-page]) ;
//   - les gabarits du catalogue sont dans <template data-sn-gabarit="bureau|mobile"> et se
//     rendent dans [data-sn-catalogue="bureau|mobile"] ; un seul des deux, selon la largeur
//     (767 px, la coupure mobile de Webflow) ;
//   - les sections fixes déclenchent les filtres par [data-sn-clic="needPick.stress"], etc.
// Les montants (prix public, remboursé, reste à payer) sont calculés dans le CMS : ce script
// les lit, il ne les recalcule pas. Le moteur ne lit que des chemins (« p.name »), jamais du
// code, et n'écrit que du texte et des attributs : pas d'innerHTML.

(function () {
  if (window.__elseeSelectionNoel) return;
  window.__elseeSelectionNoel = true;

  // --- Moteur de gabarits : <sc-for list as>, <sc-if value>, [[ chemin ]] -----------------
  // Les gabarits de la maquette écrivent {{ chemin }} ; la construction les passe en [[ chemin ]],
  // parce que {{ … }} est réservé dans webflow/ aux marqueurs du kit de collage.
  var EXPR = /\[\[\s*([^\]]+?)\s*\]\]/g;
  var SEULE = /^\s*\[\[\s*([^\]]+?)\s*\]\]\s*$/;

  function lire(chemin, portee) {
    chemin = chemin.trim();
    if (chemin === "true") return true;
    if (chemin === "false") return false;
    var parts = chemin.split(".");
    var v = portee[parts[0]];
    for (var i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }

  function texte(modele, portee) {
    return modele.replace(EXPR, function (m, chemin) {
      var v = lire(chemin, portee);
      return v == null ? "" : String(v);
    });
  }

  // options.statique : les attributs on* deviennent data-sn-clic (rendu des sections fixes).
  function rendre(noeud, portee, cible, options) {
    if (noeud.nodeType === 3) {
      cible.appendChild(document.createTextNode(texte(noeud.nodeValue, portee)));
      return;
    }
    if (noeud.nodeType !== 1) return;
    var nom = noeud.localName;
    if (nom === "sc-for") {
      var liste = lire(SEULE.exec(noeud.getAttribute("list"))[1], portee) || [];
      var alias = noeud.getAttribute("as");
      liste.forEach(function (element) {
        var p = Object.create(portee);
        p[alias] = element;
        enfants(noeud, p, cible, options);
      });
      return;
    }
    if (nom === "sc-if") {
      if (lire(SEULE.exec(noeud.getAttribute("value"))[1], portee)) enfants(noeud, portee, cible, options);
      return;
    }
    var el = document.importNode(noeud, false);
    Array.prototype.slice.call(noeud.attributes).forEach(function (a) {
      if (a.name.indexOf("hint-") === 0) {
        el.removeAttribute(a.name);
        return;
      }
      if (a.value.indexOf("[[") < 0) return;
      if (/^on/i.test(a.name)) {
        var chemin = SEULE.exec(a.value)[1];
        el.removeAttribute(a.name);
        if (options && options.statique) el.setAttribute("data-sn-clic", chemin);
        else {
          var fn = lire(chemin, portee);
          if (typeof fn === "function") el.addEventListener(a.name.slice(2).toLowerCase(), fn);
        }
        return;
      }
      el.setAttribute(a.name, texte(a.value, portee));
    });
    enfants(noeud, portee, el, options);
    if (nom === "select" && noeud.hasAttribute("value")) el.value = texte(noeud.getAttribute("value"), portee);
    cible.appendChild(el);
  }

  function enfants(noeud, portee, cible, options) {
    var source = noeud.localName === "template" ? noeud.content : noeud;
    Array.prototype.forEach.call(source.childNodes, function (n) {
      rendre(n, portee, cible, options);
    });
  }

  // --- Logique de la maquette (renderVals du composant Noel) -----------------------------
  var NEEDS = [["fertilite", "Nouvelles mamans"], ["energie", "Sportif.ves"], ["stress", "Sérénité & sommeil"], ["cycle", "Règles plus douces"], ["menopause", "Ménopause"], ["peau", "Passionné.es de bien-être"]];
  var BUDGETS = [["b1", "Moins de 30 €", 0, 30], ["b2", "30 à 60 €", 30, 60], ["b3", "60 à 100 €", 60, 100], ["b4", "Plus de 100 €", 100, Infinity]];
  // Profil de la case CMS → identifiant d'envie de la maquette.
  var PROFILS = {
    "nouvelles-mamans": "fertilite",
    "sportif-ves": "energie",
    "adeptes-de-la-serenite": "stress",
    "regles-plus-douces": "cycle",
    "menopause-sereine": "menopause",
    "passionne-es-de-bien-etre": "peau"
  };
  var ETAT_INITIAL = { need: "all", budget: "all", sort: "pertinence", shown: 12, sel: null, gcRange: "essentiel", gcAmount: null };

  // variante : "bureau" (plan Noel) ou "mobile" (plan NoelMobile), qui diffèrent sur les puces
  // d'envie (« Toutes les envies »), le budget (liste déroulante) et le libellé de « Voir plus ».
  function valeurs(s, PRODUCTS, setState, variante) {
    var mobile = variante === "mobile";
    var eur = function (n) { return n.toFixed(2).replace(".", ",") + " €"; };
    var reset = { need: "all", budget: "all", shown: 12 };
    var only = function (group, id) {
      return function () {
        var o = Object.assign({}, reset);
        o[group] = id;
        setState(o);
      };
    };
    var needPick = {};
    NEEDS.forEach(function (n) { needPick[n[0]] = only("need", n[0]); });
    var budgetPick = {};
    BUDGETS.forEach(function (b) { budgetPick[b[0]] = only("budget", b[0]); });
    var budget = BUDGETS.filter(function (b) { return b[0] === s.budget; })[0];
    var list = PRODUCTS.filter(function (p) {
      return (s.need === "all" || p.needs.indexOf(s.need) >= 0) && (!budget || (p.price >= budget[2] && p.price < budget[3]));
    });
    if (s.sort === "prix-asc") list = list.slice().sort(function (a, b) { return a.price - b.price; });
    if (s.sort === "prix-desc") list = list.slice().sort(function (a, b) { return b.price - a.price; });
    if (s.sort === "economie") list = list.slice().sort(function (a, b) { return b.remb - a.remb; });
    if (s.sort === "reste") list = list.slice().sort(function (a, b) { return (a.price - a.remb) - (b.price - b.remb); });
    var total = list.length;
    var products = list.slice(0, s.shown).map(function (p) {
      return {
        img: p.img,
        alt: p.name + ", " + p.brand,
        brand: p.brand,
        name: p.name,
        coup: !!p.coup,
        needTxt: "Remboursé " + eur(p.remb) + (p.note ? " · " + p.note : ""),
        rembTxt: "Remboursé " + eur(p.remb) + (p.note ? " · " + p.note : ""),
        rateTxt: p.rate ? p.rate + " % remboursés" : eur(p.remb) + " remboursés",
        rateShort: p.rate ? p.rate + " % remboursés" : eur(p.remb) + " remb.",
        badgeBg: p.rate === 80 ? "var(--brand-lime)" : (p.rate === 70 ? "var(--surface-tinted)" : "var(--surface-beige)"),
        priceTxt: eur(p.price),
        hasBarre: false,
        barreTxt: "",
        netTxt: eur(p.price - p.remb),
        hook: p.hook,
        lien: p.lien,
        open: function () { setState({ sel: p.id }); }
      };
    });
    var sel = PRODUCTS.filter(function (p) { return p.id === s.sel; })[0];
    var ap = sel ? {
      img: sel.img, alt: sel.name + ", " + sel.brand, brand: sel.brand, name: sel.name, theme: sel.theme,
      why: sel.why, note: sel.note || "", hasNote: !!sel.note, lien: sel.lien, page: sel.page, hasPage: !!sel.page,
      priceTxt: eur(sel.price), hasBarre: false, barreTxt: "",
      rembTxt: eur(sel.remb), rateLine: sel.rateLine, netTxt: eur(sel.price - sel.remb),
      buyTxt: "Acheter chez " + sel.brand
    } : {};
    var left = total - products.length;
    // Carte cadeau Elsee : un seul produit à variantes (gamme × montant). Visible pour tous les profils ;
    // le filtre de budget ne garde que les montants de la tranche, et la retire si aucun n'y entre.
    var GIFT = {
      essentiel: { label: "Essentiel", desc: "100 % réseau, chez les partenaires labellisés Elsee. Activable en ligne, valable 1 an.",
        v: [[50, 75, ""], [100, 150, "La plus offerte"], [200, 300, ""]] },
      liberte: { label: "Liberté", desc: "Le reste chez les partenaires labellisés Elsee.",
        v: [[100, 130, "dont 40 € hors réseau"], [200, 260, "dont 80 € hors réseau"], [300, 390, "dont 120 € hors réseau"]] }
    };
    var eur0 = function (n) { return n + " €"; };
    var inB = function (x) { return !budget || (x >= budget[2] && x < budget[3]); };
    var ranges = ["essentiel", "liberte"].filter(function (r) { return GIFT[r].v.some(function (v) { return inB(v[0]); }); });
    var gift = null;
    if (ranges.length) {
      var range = ranges.indexOf(s.gcRange) >= 0 ? s.gcRange : ranges[0];
      var vs = GIFT[range].v.filter(function (v) { return inB(v[0]); });
      var cur = vs.filter(function (v) { return v[0] === s.gcAmount; })[0] || vs.filter(function (v) { return v[2] === "La plus offerte"; })[0] || vs[0];
      var pill = function (on) {
        return {
          bg: on ? "var(--brand-lime)" : "transparent",
          fg: on ? "var(--brand-green)" : "var(--text-on-dark)",
          bd: on ? "var(--brand-lime)" : "rgba(246,250,239,.45)",
          pressed: on ? "true" : "false"
        };
      };
      gift = {
        isGift: true, isProduct: false,
        rangeLabel: GIFT[range].label,
        rangeChips: ranges.map(function (r) {
          return Object.assign({ label: GIFT[r].label, pick: function () { setState({ gcRange: r, gcAmount: null }); } }, pill(r === range));
        }),
        amountChips: vs.map(function (v) {
          return Object.assign({ label: eur0(v[0]), pick: function () { setState({ gcRange: range, gcAmount: v[0] }); } }, pill(v === cur));
        }),
        offerTxt: eur0(cur[0]), valueTxt: eur0(cur[1]),
        tag: cur[2] === "La plus offerte" ? cur[2] : "", hasTag: cur[2] === "La plus offerte",
        detail: (cur[2] && cur[2] !== "La plus offerte" ? cur[2].charAt(0).toUpperCase() + cur[2].slice(1) + ". " : "") + GIFT[range].desc
      };
    }
    var items = [];
    products.forEach(function (p, i) {
      if (gift && i % 10 === 5) items.push(gift);
      items.push(Object.assign({ isProduct: true, isGift: false }, p));
    });
    if (gift && products.length > 0 && products.length <= 5) items.push(gift);
    var hasFilters = s.need !== "all" || s.budget !== "all";

    var chips = function (group, rows) {
      return rows.map(function (row) {
        var id = row[0];
        var on = s[group] === id;
        return {
          label: row[1],
          pressed: on ? "true" : "false",
          bg: on ? "var(--brand-green)" : "#ffffff",
          fg: on ? "var(--text-on-dark)" : "var(--text-body)",
          bd: on ? "var(--brand-green)" : "var(--border-strong)",
          pick: function () {
            var o = { shown: 12 };
            // Bureau : une puce active se décoche. Mobile : la puce choisit, « Toutes les envies » efface.
            o[group] = mobile ? id : (on ? "all" : id);
            setState(o);
          }
        };
      });
    };
    // Chiffres de « En bref » et des questions : nombre d'idées et fourchette des prix publics.
    var prix = PRODUCTS.map(function (p) { return p.price; }).filter(function (x) { return x > 0; });
    var montantCourt = function (n) { return n % 1 === 0 ? String(n) : n.toFixed(2).replace(".", ","); };
    return {
      nbIdees: PRODUCTS.length + (PRODUCTS.length > 1 ? " idées cadeaux" : " idée cadeau"),
      prixMin: prix.length ? montantCourt(Math.min.apply(null, prix)) : "",
      prixMax: prix.length ? montantCourt(Math.max.apply(null, prix)) : "",
      showFreemium: true,
      needPick: needPick,
      budgetPick: budgetPick,
      needChips: chips("need", mobile ? [["all", "Toutes les envies"]].concat(NEEDS) : NEEDS),
      budgetChips: chips("budget", BUDGETS),
      budget: s.budget,
      onBudget: function (e) { setState({ budget: e.target.value, shown: 12 }); },
      products: items,
      isEmpty: total === 0,
      countTxt: total + (total > 1 ? " idées cadeaux" : " idée cadeau"),
      hasFilters: hasFilters,
      hasApercu: !!sel,
      ap: ap,
      closeApercu: function () { setState({ sel: null }); },
      hasMore: left > 0,
      moreTxt: (mobile ? "Voir plus d’idées (" : "Voir plus d’idées cadeaux (") + left + ")",
      showMore: function () { setState({ shown: s.shown + 12 }); },
      reset: function () { setState(reset); },
      sort: s.sort,
      onSort: function (e) { setState({ sort: e.target.value }); }
    };
  }

  // --- Produits : la liste de collection Webflow ------------------------------------------
  function nombre(texteBrut) {
    var n = String(texteBrut || "").replace(/[^\d,.-]/g, "").replace(",", ".");
    return n ? parseFloat(n) : NaN;
  }

  function lireProduits(page) {
    var annee = page.getAttribute("data-sn-annee") || "";
    var fiches = page.querySelectorAll("[data-sn-source] [data-sn-fiche]");
    var produits = [];
    Array.prototype.forEach.call(fiches, function (f) {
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
      Array.prototype.forEach.call(f.querySelectorAll("[data-sn-p]"), function (m) {
        var id = PROFILS[m.getAttribute("data-sn-p")];
        if (id && visible(m)) needs.push(id);
      });
      var img = f.querySelector("img");
      var lien = f.querySelector("[data-sn-cta]") || f.querySelector("a[href]");
      var pourquoi = attr("pourquoi");
      var slug = attr("marque-slug");
      produits.push({
        ordre: nombre(attr("ordre")) || 0,
        brand: texteDe(".sn-card-marque"),
        name: texteDe("h3"),
        price: nombre(attr("prix")),
        remb: nombre(attr("remb")),
        rate: fixe ? null : taux,
        rateLine: fixe ? fixe + " € remboursés (montant fixe)" : (taux ? taux + " % du prix" + (plafond ? ", plafond " + plafond + " € par remboursement" : "") : ""),
        note: texteDe("[data-sn-condition]") || null,
        coup: visible(f.querySelector("[data-sn-coup]")),
        img: img ? (img.currentSrc || img.src) : "",
        lien: lien ? lien.href : "",
        hook: texteDe("[data-sn-accroche]") || pourquoi,
        why: pourquoi,
        theme: attr("theme"),
        page: slug ? "https://www.elsee.care/marques/" + slug : null,
        needs: needs,
        need: needs[0] || ""
      });
    });
    produits.sort(function (a, b) { return a.ordre - b.ordre; });
    produits.forEach(function (p, i) { p.id = i; });
    return produits;
  }

  // --- Page ------------------------------------------------------------------------------
  function demarrer() {
    var page = document.querySelector("[data-sn-page]");
    if (!page) return;
    var produits = lireProduits(page);
    var etat = Object.assign({}, ETAT_INITIAL);
    var vals = null;
    var mobile = window.matchMedia("(max-width: 767px)");

    function setState(maj) {
      Object.assign(etat, maj);
      afficher();
    }

    function afficher() {
      var variante = mobile.matches ? "mobile" : "bureau";
      vals = valeurs(etat, produits, setState, variante);
      Array.prototype.forEach.call(page.querySelectorAll("[data-sn-catalogue]"), function (cible) {
        while (cible.firstChild) cible.removeChild(cible.firstChild);
        if (cible.getAttribute("data-sn-catalogue") !== variante) return;
        var gabarit = page.querySelector('template[data-sn-gabarit="' + variante + '"]');
        if (gabarit) enfants(gabarit, vals, cible);
      });
    }

    // Nombre d'idées par profil sur les tuiles des sections fixes.
    Array.prototype.forEach.call(page.querySelectorAll('[data-sn-clic^="needPick."]'), function (tuile) {
      var id = tuile.getAttribute("data-sn-clic").split(".")[1];
      var n = produits.filter(function (p) { return p.needs.indexOf(id) >= 0; }).length;
      var marche = document.createTreeWalker(tuile, NodeFilter.SHOW_TEXT);
      while (marche.nextNode()) {
        var t = marche.currentNode;
        if (/\d+\s*idées? cadeaux?/.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(/\d+(\s*)idées? cadeaux?/, n + "$1" + (n > 1 ? "idées cadeaux" : "idée cadeau"));
      }
    });

    // Clics des sections fixes (tuiles de profil et de budget) : ils gardent leur lien d'ancre.
    page.addEventListener("click", function (e) {
      var el = e.target.closest("[data-sn-clic]");
      if (!el || !page.contains(el) || !vals) return;
      var fn = lire(el.getAttribute("data-sn-clic"), vals);
      if (typeof fn === "function") fn(e);
    });

    if (mobile.addEventListener) mobile.addEventListener("change", afficher);
    afficher();
  }

  window.ElseeSelectionNoel = { rendre: rendre, enfants: enfants, valeurs: valeurs, ETAT_INITIAL: ETAT_INITIAL };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer);
  else demarrer();
})();
