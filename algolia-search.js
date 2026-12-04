// ============================================================================
// algolia-search.js
// ============================================================================

window.addEventListener("DOMContentLoaded", function () {
  // 1. CONSTANTES ------------------------------------------------------------
  var ALGOLIA_APP_ID = "DRTSPIHOUM";
  var ALGOLIA_SEARCH_KEY = "137b70e88a3288926c97a689cdcf4048";
  var ALGOLIA_INDEX_NAME = "elsee_index";

  // Algolia Insights (clics et vues des cartes)
  var SEARCH_INSIGHTS_URL =
    "https://cdn.jsdelivr.net/npm/search-insights@2.17.3/dist/search-insights.min.js";
  var SEARCH_INSIGHTS_SRI =
    "sha384-puGTibgj5tll4rKBSZMNWXFBG+MuObLcSQE3VnZ/PbPozbHGK7qhg0CFKG9FBUjZ";
  // jeton anonyme tiré à chaque chargement de page et gardé en mémoire : aucun cookie
  var INSIGHTS_USER_TOKEN =
    "anonymous-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  // placeholders
  var THERAPIST_PLACEHOLDER_URL =
    "https://cdn.prod.website-files.com/64708634ac0bc7337aa7acd8/690dd36e1367cf7f0391812d_Fichier%20Convertio%20(3).webp";
  var DEFAULT_PLACEHOLDER_URL =
    "https://cdn.prod.website-files.com/64708634ac0bc7337aa7acd8/690dd373de251816ebaa511c_Placeholder%20de%20marque.webp";

  // 2. ÉTAT GLOBAL -----------------------------------------------------------
  var selectedFacetTags = new Set();
  var selectedJobTags = [];
  var isNewSelected = false;
  var isRemoteSelected = false;
  var isAtHomeSelected = false;
  var speExpanded = false;
  var prestaExpanded = false;
  var jobExpanded = false;
  var currentGeoFilter = null; // {lat,lng,label,bounds} ; bounds = zone, null = cercle
  var searchInstance = null;
  var hasUserLaunchedSearch = false;
  var discountRawValues = []; // valeurs de remboursement renvoyées par Algolia
  var DIRECTORY_BASE_URL = "https://www.elsee.care/lannuaire-des-partenaires-elsee";

  // Les marques sont rangées en quatre catégories, déduites de leurs prestations par le
  // backend (dev_ops D102) : une marque peut en porter plusieurs, `type` est alors une liste.
  // Chaque catégorie a son bloc secondaire, à la place de l'ancien bloc « Marques ».
  var PRODUCT_CATEGORIES = [
    { type: "Compléments alimentaires", slug: "complements_alimentaires", label: "compléments alimentaires" },
    { type: "Cosmétiques", slug: "cosmetiques", label: "cosmétiques" },
    { type: "Soins & protections", slug: "soins_protections", label: "soins & protections" },
    { type: "Matériel & santé connectée", slug: "materiel_sante_connectee", label: "matériel & santé connectée" }
  ];
  // Ancienne valeur, encore présente dans des liens : elle vaut les quatre catégories.
  var LEGACY_BRAND_TYPE = "Marques";
  var mainHitHrefSet = new Set();
  var mainHitPathSet = new Set();
  var mainHitOdooSet = new Set();
  var urlParamsApplied = false;

  // Champ « lieu » (maps-autocomplete.js) : un champ, une croix et une liste par version
  // desktop et mobile ; #maps_input est l'ancien identifiant, encore lu s'il existe.
  var MAPS_INPUTS = "#maps_input, #maps_input_desktop, #maps_input_mobile";
  var MAPS_BOXES = "#maps_autocomplete, #maps_autocomplete_mobile";
  var MAPS_CLEARS = ".directory_search_clear";
  // Ville, adresse ou code postal : cercle de ce rayon autour du point choisi.
  var CITY_RADIUS_M = 20000;

  function eachEl(selector, fn) {
    Array.prototype.forEach.call(document.querySelectorAll(selector), fn);
  }

  // Reflète le filtre géographique dans les champs « lieu », desktop et mobile.
  function syncMapsFields(label, active) {
    eachEl(MAPS_INPUTS, function (input) {
      input.value = label || "";
      input.classList.toggle("is-selected", !!label);
    });
    eachEl(MAPS_CLEARS, function (btn) {
      btn.style.display = active ? "block" : "none";
    });
    if (!active) {
      eachEl(MAPS_BOXES, function (box) {
        box.style.display = "none";
      });
    }
  }

  // Zone (département, région, pays) : rectangle Google, sans tri par distance.
  // Autre lieu : cercle de CITY_RADIUS_M. geo = null retire le filtre.
  function setGeoParams(helper, geo) {
    var bounds = geo && geo.bounds;
    var circle = geo && !bounds;
    helper.setQueryParameter("insideBoundingBox", bounds ? [bounds] : undefined);
    helper.setQueryParameter("aroundLatLng", circle ? geo.lat + "," + geo.lng : undefined);
    helper.setQueryParameter("aroundRadius", circle ? CITY_RADIUS_M : undefined);
  }




  // 3. INIT ------------------------------------------------------------------
  function initAlgolia() {
    if (
      typeof algoliasearch === "undefined" ||
      typeof instantsearch === "undefined"
    ) {
      setTimeout(initAlgolia, 200);
      return;
    }

    var searchClient = algoliasearch(ALGOLIA_APP_ID, ALGOLIA_SEARCH_KEY);

    // 3.1 instance instantsearch
    var search = instantsearch({
  indexName: ALGOLIA_INDEX_NAME,
  searchClient: searchClient,
  searchFunction: function (helper) {
  var query = (helper.state.query || "").trim();

  var userHasFilters =
    selectedFacetTags.size > 0 ||
    selectedJobTags.length > 0 ||
    isNewSelected ||
    isRemoteSelected ||
    isAtHomeSelected ||
    currentGeoFilter;

  if (query !== "" || userHasFilters) {
    hasUserLaunchedSearch = true;
  }

  var userFilters = buildFiltersStringFromJobsAndBooleans();
  var finalFilters = composeFilters(userFilters);

  var prevFilters = helper.state.filters || undefined;
  if (prevFilters !== finalFilters) {
    helper.setQueryParameter("filters", finalFilters);
  }

  helper.search();
}



});


    searchInstance = search;

    // 3.2 événements Insights (vues et clics des cartes), envoyés par le middleware.
    // Le middleware d'InstantSearch 4.27 n'envoie rien tant que la recherche n'a pas de
    // userToken, et search-insights sans cookie n'en crée qu'au premier envoi : on fournit
    // donc le jeton nous-mêmes, à l'init et dans le widget configure.
    search.use(
      instantsearch.middlewares.createInsightsMiddleware({
        insightsClient: loadSearchInsights(),
        insightsInitParams: { useCookie: false, userToken: INSIGHTS_USER_TOKEN },
        onEvent: sendInsightsEvent
      })
    );

    // 4. UTILS ----------------------------------------------------------------
    // file d'attente window.aa (snippet Algolia), puis chargement asynchrone de search-insights
    function loadSearchInsights() {
      if (!window.aa) {
        window.AlgoliaAnalyticsObject = "aa";
        window.aa = function () {
          (window.aa.queue = window.aa.queue || []).push(arguments);
        };
        var script = document.createElement("script");
        script.src = SEARCH_INSIGHTS_URL;
        script.integrity = SEARCH_INSIGHTS_SRI;
        script.crossOrigin = "anonymous";
        script.async = true;
        document.head.appendChild(script);
      }
      return window.aa;
    }

    // Vues et clics partent par sendEvents :
    // - l'API Insights refuse (422) un événement de plus de 20 objectIDs, or InstantSearch 4.27
    //   envoie la vue d'une page entière (48 cartes) : on la découpe par 20, en une requête ;
    // - clickedObjectIDsAfterSearch garderait en localStorage la correspondance
    //   fiche → recherche (cache utile aux seules conversions).
    function sendInsightsEvent(event, aa) {
      var payload = event.payload;
      if (event.eventType === "view") {
        var MAX_OBJECT_IDS = 20;
        var views = [];
        for (var i = 0; i < payload.objectIDs.length; i += MAX_OBJECT_IDS) {
          views.push(Object.assign({}, payload, {
            eventType: "view",
            objectIDs: payload.objectIDs.slice(i, i + MAX_OBJECT_IDS)
          }));
        }
        aa("sendEvents", views);
      } else if (event.eventType === "click") {
        aa("sendEvents", [Object.assign({ eventType: "click" }, payload)]);
      } else if (event.insightsMethod) {
        aa(event.insightsMethod, payload);
      }
    }

    // Cercle de la photo et sa pastille. Partenaire nouveau dans le réseau (network_new,
    // calculé par le backend : un mois après l'entrée) : cercle et pastille « Nouveau
    // partenaire » en rose ; sinon le logo elsee sur le cercle vert habituel.
    function labelTagHTML(isNetwork, isNew) {
      if (isNew) {
        return '<div class="directory_card_label_tag is-new">Nouveau<br>partenaire</div>';
      }
      return (
        '<div class="directory_card_label_tag" style="display:' +
        (isNetwork ? "flex" : "none") +
        ';">' +
        '<img src="https://cdn.prod.website-files.com/64708634ac0bc7337aa7acd8/65a65b49a0e66151845cad61_mob_menu_logo_dark_green.svg" loading="lazy" alt="" class="directory_card_label_tag_logo">' +
        "</div>"
      );
    }

    // styles du « Nouveau partenaire », sur les variables du site Webflow (--pink…) ;
    // display:block car Webflow met la pastille en flex, où le <br> ne couperait pas la ligne
    function ensureNewPartnerCSS() {
      if (document.getElementById("new-partner-style")) return;
      var style = document.createElement("style");
      style.id = "new-partner-style";
      style.textContent =
        ".directory_card_photo.is-new{border-style:solid;border-color:var(--pink)}" +
        ".directory_card_label_tag.is-new{display:block;left:70%;right:auto;bottom:-6px;" +
        "width:auto;height:auto;padding:3px 8px;border-radius:var(--m);" +
        "background-color:var(--pink);color:var(--dark_green_op_90);" +
        "font-size:var(--fontsize_xs);font-weight:600;line-height:1.15;" +
        "text-align:center;white-space:nowrap}";
      document.head.appendChild(style);
    }

    function truncate(str, max) {
      if (!str) return "";
      return str.length > max ? str.slice(0, max) + "..." : str;
    }

    function toArray(v) {
      if (!v) return [];
      if (Array.isArray(v)) return v;
      return [v];
    }

    function isMobileDevice() {
      if (typeof window === "undefined") return false;
      if (window.matchMedia && window.matchMedia("(max-width: 767px)").matches) {
        return true;
      }
      return (window.innerWidth || 0) <= 767;
    }


    // les studios enfants stockent le taux dans percentage_invoice_reimbursed
    function getReimbursement(hit) {
      if (hit.reimbursment_percentage != null) return hit.reimbursment_percentage;
      if (hit.percentage_invoice_reimbursed != null) return hit.percentage_invoice_reimbursed;
      return "";
    }

    // `type` est un texte, ou une liste pour une marque à plusieurs catégories.
    function hitTypes(hit) {
      var t = hit && hit.type;
      if (Array.isArray(t)) return t.map(function (x) { return String(x || ""); });
      return t ? [String(t)] : [];
    }

    function isTherapeutes(hit) {
      return hitTypes(hit).some(function (t) {
        var n = t.trim().toLowerCase();
        return n === "thérapeutes" || n === "therapeutes";
      });
    }

    function updateOnlyThpVisibility(helperState, hasJobsFacet) {
      var el = document.getElementById("onlythp");
      if (!el) return;

      var disj = helperState.disjunctiveFacetsRefinements || {};
      var facets = helperState.facetsRefinements || {};

      var types =
        (disj.type && disj.type.length ? disj.type : facets.type) || [];

      var noTypeSelected = types.length === 0;

      var hasThera = types.some(function (t) {
        var tt = t.toLowerCase().trim();
        return tt === "thérapeutes" || tt === "therapeutes";
      });

      if (hasJobsFacet && (noTypeSelected || hasThera)) {
        el.style.display = "flex";
      } else {
        el.style.display = "none";
      }
    }

    
    // === Helpers CTA par type (via data-attr + CSS global) ======================
(function () {
  // 1) CSS global une fois pour toutes (priorité !important)
  function ensureCTACSS() {
    if (document.getElementById("cta-style-global")) return;
    var css = `
      .directory_sidebar_ctas_container .directory_sidebar_cta_wrapper { display: none !important; }

      body[data-cta="wellness"]    #adWellness-cta  { display: flex !important; }
      body[data-cta="therapeutes"] #adTherapist-cta { display: flex !important; }
      body[data-cta="marques"]     #adBrand-cta     { display: flex !important; }
      body[data-cta="programmes"]  #adProgram-cta   { display: flex !important; }
      body[data-cta="sports"]      #adSport-cta     { display: flex !important; }
    `;
    var style = document.createElement("style");
    style.id = "cta-style-global";
    style.type = "text/css";
    style.appendChild(document.createTextNode(css));
    document.head.appendChild(style);
  }

  // 2) Normalisation (sans accents) + mapping label → clé data-cta
  function norm(s) {
    return (s || "")
      .toString()
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  function mapLabelToKey(label) {
    var n = norm(label);
    if (n.includes("salons esthetiques") || n.includes("centres bien-etre")) return "wellness";
    if (n.includes("therapeutes")) return "therapeutes";
    if (n.includes("marques")) return "marques";
    if (PRODUCT_CATEGORIES.some(function (c) { return norm(c.type) === n; })) return "marques";
    if (n.includes("applications") || n.includes("programmes")) return "programmes";
    if (n.includes("sports")) return "sports";
    return ""; // rien
  }

  // 3) Applique en posant/unset l’attribut sur <body>
  function applyCTAFromSelectedTypes(selectedTypes) {
    var list = Array.isArray(selectedTypes) ? selectedTypes : [];

    // un seul type → on mappe; sinon on enlève l’attribut
    var key = (list.length === 1) ? mapLabelToKey(list[0]) : "";
    if (key) {
      document.body.setAttribute("data-cta", key);
    } else {
      document.body.removeAttribute("data-cta");
    }
  }

  // 4) Observer pour réappliquer après réinjections DOM
  function ensureObserver() {
    if (window.__ctaObserverAttached) return;
    window.__ctaObserverAttached = true;

    var container = document.querySelector(".directory_sidebar_ctas_container") || document.body;
    var obs = new MutationObserver(function () {
      if (window.__lastSelectedTypes) applyCTAFromSelectedTypes(window.__lastSelectedTypes);
    });
    obs.observe(container, { childList: true, subtree: true });
    window.__ctaObserver = obs;
  }

  // 5) API globale (compat avec ton appel existant)
  window.__toggleTypeCTAs = function (selectedTypes) {
    window.__lastSelectedTypes = selectedTypes ? selectedTypes.slice() : [];
    // laisse à Webflow une frame si ça réinjecte
    requestAnimationFrame(function () {
      applyCTAFromSelectedTypes(window.__lastSelectedTypes);
    });
  };
  window.__ensureCTAObserver = ensureObserver;

  // Boot
  ensureCTACSS();
})();




    // 5. FILTRES --------------------------------------------------------------
    function buildFiltersStringFromJobsAndBooleans() {
      var parts = [];

      if (selectedJobTags.length > 0) {
        var jobParts = selectedJobTags.map(function (job) {
          var safe = job.replace(/"/g, '\\"');
          return '(mainjob:"' + safe + '" OR jobs:"' + safe + '")';
        });
        parts.push(jobParts.join(" AND "));
      }

      // Plus de filtre is_elsee_network : l'index ne contient que des partenaires du réseau.
      // D17 point 2 : « La condition est `partner_in_network === true`, pour toutes les entités… »
      // D35 point 1 : « Pour `users_display`, le prédicat d'éligibilité est
      // `partner_in_network === true` et `elsee_stage_id.id !== 19`, et rien d'autre. »
      // « Nouveaux partenaires » : network_new est calculé par le backend (un mois après
      // l'entrée dans le réseau) ; aucune fiche de dev_ops:decisions/ ne le définit.
      if (isNewSelected) {
        parts.push("network_new:true");
      }
      if (isRemoteSelected) {
        parts.push("is_remote:true");
      }
      if (isAtHomeSelected) {
        parts.push("is_at_home:true");
      }

      var finalStr = parts.join(" AND ");
      return finalStr.length ? finalStr : undefined;
    }

    // filtre de visibilité commun
function getVisibilityFilter(ignoreGeo) {
  var hasGeo = !ignoreGeo && !!currentGeoFilter;

  if (hasGeo) {
    return "NOT show_home:true";
  }

  return "NOT show_search:true";
}



    function composeFilters(userFilters) {
      var visibility = getVisibilityFilter();

      if (userFilters && userFilters.length && visibility) {
        return userFilters + " AND " + visibility;
      }
      if (userFilters && userFilters.length) {
        return userFilters;
      }
      return visibility;
    }

    function updateUrlFromState(state) {
      if (typeof window === "undefined") return;
      var params = new URLSearchParams(window.location.search);

      var query = state.query || "";
      if (query.trim() !== "") {
        params.set("q", query.trim());
      } else {
        params.delete("q");
      }

      var facetRef = state.facetsRefinements || {};
      var disjRef = state.disjunctiveFacetsRefinements || {};

      var typeRef =
        (disjRef.type && disjRef.type.length ? disjRef.type : facetRef.type) ||
        [];
      var speRef =
        (disjRef.specialities && disjRef.specialities.length
          ? disjRef.specialities
          : facetRef.specialities) || [];
      var prestaRef =
        (facetRef.prestations && facetRef.prestations.length
          ? facetRef.prestations
          : []) || [];
      var reimbRef =
        (disjRef.reimbursment_percentage &&
          disjRef.reimbursment_percentage.length
          ? disjRef.reimbursment_percentage
          : []) || [];

      if (typeRef.length > 0) params.set("type", typeRef.join(","));
      else params.delete("type");

      if (speRef.length > 0) params.set("specialities", speRef.join(","));
      else params.delete("specialities");

      if (prestaRef.length > 0) params.set("prestations", prestaRef.join(","));
      else params.delete("prestations");

      if (reimbRef.length > 0)
        params.set("reimbursment_percentage", reimbRef.join(","));
      else params.delete("reimbursment_percentage");

      if (selectedJobTags.length > 0)
        params.set("jobs", selectedJobTags.join(","));
      else params.delete("jobs");

      if (currentGeoFilter && currentGeoFilter.lat && currentGeoFilter.lng) {
        params.set("geo", currentGeoFilter.lat + "," + currentGeoFilter.lng);
        if (currentGeoFilter.label) {
          params.set("geolabel", encodeURIComponent(currentGeoFilter.label));
        } else {
          params.delete("geolabel");
        }
        if (currentGeoFilter.bounds) {
          params.set("geobox", currentGeoFilter.bounds.join(","));
        } else {
          params.delete("geobox");
        }
      } else {
        params.delete("geo");
        params.delete("geolabel");
        params.delete("geobox");
      }

      params.delete("network"); // nettoie les anciens liens ?network=true (filtre réseau retiré)

      if (isNewSelected) params.set("new", "true");
      else params.delete("new");

      if (isRemoteSelected) params.set("remote", "true");
      else params.delete("remote");

      if (isAtHomeSelected) params.set("athome", "true");
      else params.delete("athome");

      var newUrl =
        window.location.pathname +
        (params.toString() ? "?" + params.toString() : "");
      window.history.replaceState({}, "", newUrl);
    }

    // 6. WIDGET CUSTOM TAGS ---------------------------------------------------
    var dynamicSuggestionsWidget = {
      render: function (opts) {
        var results = opts.results;
        if (!results) return;

        var typeWrapper = document.getElementById("tags_autocomplete_type");
        var speWrapper = document.getElementById("tags_autocomplete_spe");
        var speFilterWrapper = document.getElementById("spe_filtre");
        var prestaFilterWrapper = document.getElementById("presta_filtre");
        var jobFilterWrapper = document.getElementById("job_filtre");
        var labelFilterWrapper = document.getElementById("label-filter");
        var remoteFilterWrapper = document.getElementById(
          "works-remotely-filter"
        );
        var atHomeFilterWrapper = document.getElementById(
          "works-at-home-filter"
        );
        var discountFilterWrapper = document.getElementById("discount-tags");

        if (!typeWrapper || !speWrapper) return;

        typeWrapper.classList.add("directory_suggestions_tags_wrapper");
        speWrapper.classList.add("directory_suggestions_tags_wrapper");

        // TYPES ----------------------------------------------------------------
        var typeFacetValues =
          results.getFacetValues("type", {
            sortBy: ["count:desc", "name:asc"]
          }) || [];
        if (!Array.isArray(typeFacetValues)) typeFacetValues = [];

        // quels types sont VRAIMENT sélectionnés ?
        var selectedTypes = Array.from(selectedFacetTags)
          .filter(function (k) {
            return k.indexOf("type:::") === 0;
          })
          .map(function (k) {
            return k.split(":::")[1] || "";
          });

        var noTypeSelected = selectedTypes.length === 0;
        var hasTheraSelected = selectedTypes.some(function (t) {
          var norm = (t || "").toLowerCase();
          return norm === "thérapeutes" || norm === "therapeutes";
        });




        // c'est cette règle qui commande l'affichage visio/domicile
        var shouldShowTheraOnlyFilters = noTypeSelected || hasTheraSelected;

        var typeHtml = typeFacetValues
          .filter(function (fv) {
            return fv && fv.name;
          })
          .map(function (fv) {
            var key = "type:::" + fv.name;
            var isSelected = selectedFacetTags.has(key);
            if (fv.count === 0 && !isSelected) return "";
            return (
              '<div class="directory_suggestions_tag is-type ' +
              (isSelected ? "is-selected" : "") +
              '" data-facet-name="type" data-facet-value="' +
              fv.name +
              '">' +
              fv.name +
              "</div>"
            );
          })
          .join("");
        typeWrapper.innerHTML = typeHtml;
var typesAltWrapper = document.getElementById("directory_types");
if (typesAltWrapper) {
  var hasTypeSelected = selectedTypes.length > 0;

  var altHtml =
    '<div class="directory_category_tag_wrapper ' +
    (hasTypeSelected ? "" : "is-selected") +
    '" data-facet-name="type" data-facet-value="__ALL_TYPES__">Toutes les catégories</div>';

  altHtml += typeFacetValues
    .filter(function (fv) { return fv && fv.name; })
    .map(function (fv) {
      var key = "type:::" + fv.name;
      var isSelected = selectedFacetTags.has(key);
      var label = fv.name;
      return (
        '<div class="directory_category_tag_wrapper ' +
        (isSelected ? "is-selected" : "") +
        '" data-facet-name="type" data-facet-value="' + fv.name + '">' +
        label +
        "</div>"
      );
    })
    .join("");

  typesAltWrapper.innerHTML = altHtml;

// === CTAs par type : visible uniquement si UN seul type est sélectionné ===
if (typeof window.__toggleTypeCTAs === "function") {
  window.__toggleTypeCTAs(selectedTypes);
  if (typeof window.__ensureCTAObserver === "function") {
    window.__ensureCTAObserver();
  }
}
}



        // SPÉCIALITÉS ---------------------------------------------------------
        var speFacetValues =
          results.getFacetValues("specialities", {
            sortBy: ["count:desc", "name:asc"]
          }) || [];
        if (!Array.isArray(speFacetValues)) speFacetValues = [];

        var speFacetValuesAlpha = speFacetValues.slice().sort(function (a, b) {
          return (a.name || "").localeCompare(b.name || "");
        });

        var speContainer = document.getElementById("speContainer");
        if (speContainer) {
          var hasSpe = speFacetValues.some(function (fv) {
            return fv && fv.count > 0;
          });
          speContainer.style.display = hasSpe ? "flex" : "none";
        }

        var selectedSpe = Array.from(selectedFacetTags)
          .filter(function (k) {
            return k.indexOf("specialities:::") === 0;
          })
          .map(function (k) {
            return k.split(":::")[1];
          });

        var seen = new Set();
        var speBlocks = [];

        selectedSpe.forEach(function (value) {
          seen.add(value);
          speBlocks.push({ name: value, count: null });
        });

        for (var i = 0; i < speFacetValues.length; i++) {
          var fv = speFacetValues[i];
          if (!fv || !fv.name) continue;
          if (seen.has(fv.name)) continue;
          if (speBlocks.length >= 10) break;
          if (fv.count === 0) continue;
          speBlocks.push({ name: fv.name, count: fv.count });
          seen.add(fv.name);
        }

        var speHtml = speBlocks
          .map(function (item) {
            var key = "specialities:::" + item.name;
            var isSelected = selectedFacetTags.has(key);
            return (
              '<div class="directory_suggestions_tag ' +
              (isSelected ? "is-selected" : "") +
              '" data-facet-name="specialities" data-facet-value="' +
              item.name +
              '">' +
              item.name +
              "</div>"
            );
          })
          .join("");
        speWrapper.innerHTML = speHtml;

        if (speFilterWrapper) {
          var maxToShow = speExpanded ? speFacetValuesAlpha.length : 6;
          var speListHtml = speFacetValuesAlpha
            .filter(function (fv) {
              return fv && fv.name;
            })
            .slice(0, maxToShow)
            .map(function (fv) {
              var key = "specialities:::" + fv.name;
              var isSelected = selectedFacetTags.has(key);
              return (
                '<div class="directory_category_tag_wrapper ' +
                (isSelected ? "is-selected" : "") +
                '" data-facet-name="specialities" data-facet-value="' +
                fv.name +
                '">' +
                fv.name +
                "</div>"
              );
            })
            .join("");

          speFilterWrapper.innerHTML = speListHtml;

          var moreSpeBtn = document.getElementById("more-spe");
          if (moreSpeBtn) {
            moreSpeBtn.textContent = speExpanded
              ? "En voir moins"
              : "Voir toutes les spécialités";
          }
        }
        // idem pour le header "lessSpe" (icône chevron)
          var lessSpeBtn = document.getElementById("lessSpe");
          if (lessSpeBtn) {
            var chevron = lessSpeBtn.querySelector(".directory_chevron_icon");
            if (chevron) {
              chevron.style.transition = "transform 0.2s ease";
              chevron.style.transform = speExpanded ? "rotate(180deg)" : "rotate(0deg)";
            }
          }


        // PRESTATIONS ---------------------------------------------------------
        if (prestaFilterWrapper) {
          var prestaFacetValues =
            results.getFacetValues("prestations", {
              sortBy: ["name:asc"]
            }) || [];

          if (!Array.isArray(prestaFacetValues)) prestaFacetValues = [];

          // debug léger pour vérifier qu’on a bien des valeurs
          console.log("[PRESTA] facets", prestaFacetValues);

          var serviceContainer = document.getElementById("serviceContainer");
          if (serviceContainer) {
            var hasPresta = prestaFacetValues.some(function (fv) {
              return fv && fv.count > 0;
            });
            serviceContainer.style.display = hasPresta ? "flex" : "none";
          }

          var maxToShowPresta = prestaExpanded ? prestaFacetValues.length : 6;

          var prestaListHtml = prestaFacetValues
            .filter(function (fv) {
              return fv && fv.name;
            })
            .slice(0, maxToShowPresta)
            .map(function (fv) {
              var key = "prestations:::" + fv.name;
              var isSelected = selectedFacetTags.has(key);
              return (
                '<div class="directory_category_tag_wrapper ' +
                (isSelected ? "is-selected" : "") +
                '" data-facet-name="prestations" data-facet-value="' +
                fv.name +
                '">' +
                fv.name +
                "</div>"
              );
            })
            .join("");

          prestaFilterWrapper.innerHTML = prestaListHtml;

          var morePrestaBtn = document.getElementById("more-presta");
          if (morePrestaBtn) {
            morePrestaBtn.textContent = prestaExpanded
              ? "En voir moins"
              : "Voir tous les services";
          }

          // header "lessPrest" (chevron dans le bloc mini)
          var lessPrestBtn = document.getElementById("lessPrest");
          if (lessPrestBtn) {
            var chevronPrest = lessPrestBtn.querySelector(".directory_chevron_icon");
            if (chevronPrest) {
              chevronPrest.style.transition = "transform 0.2s ease";
              chevronPrest.style.transform = prestaExpanded ? "rotate(180deg)" : "rotate(0deg)";
            }
          }
        } 
        
        // MÉTIERS --------------------------------------------------------------
        if (jobFilterWrapper) {

          var mainFacetValues =
            results.getFacetValues("mainjob", {
              sortBy: ["name:asc"]
            }) || [];
          var jobFacetValues =
            results.getFacetValues("jobs", {
              sortBy: ["name:asc"]
            }) || [];

          if (!Array.isArray(mainFacetValues)) mainFacetValues = [];
          if (!Array.isArray(jobFacetValues)) jobFacetValues = [];

          var merged = new Map();

          mainFacetValues.forEach(function (fv) {
            if (!fv || !fv.name) return;
            merged.set(fv.name, {
              name: fv.name,
              mainCount: fv.count || 0,
              jobCount: 0
            });
          });

          jobFacetValues.forEach(function (fv) {
            var nameRaw = fv && fv.name ? fv.name.trim() : "";
            if (!nameRaw) return;
            if (merged.has(nameRaw)) {
              var cur = merged.get(nameRaw);
              cur.jobCount = fv.count || 0;
            } else {
              merged.set(nameRaw, {
                name: nameRaw,
                mainCount: 0,
                jobCount: fv.count || 0
              });
            }
          });

          var mergedArr = Array.from(merged.values()).sort(function (a, b) {
            return (a.name || "").localeCompare(b.name || "");
          });

          var hasJobsFacet =
            mainFacetValues.some(function (fv) {
              return fv && fv.count > 0;
            }) ||
            jobFacetValues.some(function (fv) {
              return fv && fv.count > 0;
            });

          if (searchInstance && searchInstance.helper) {
            updateOnlyThpVisibility(searchInstance.helper.state, hasJobsFacet);
          }

          var maxToShowJob = jobExpanded ? mergedArr.length : 6;

          var jobListHtml = mergedArr
            .slice(0, maxToShowJob)
            .map(function (item) {
              var value = (item.name || "").trim();
              var key = "jobs:::" + value;
              var isSelected =
                selectedFacetTags.has(key) ||
                selectedJobTags.indexOf(value) !== -1;
              return (
                '<div class="directory_category_tag_wrapper ' +
                (isSelected ? "is-selected" : "") +
                '" data-facet-name="jobs" data-facet-value="' +
                value +
                '">' +
                value +
                "</div>"
              );
            })
            .join("");

          jobFilterWrapper.innerHTML = jobListHtml;

          var moreJobBtn = document.getElementById("more-job");
          if (moreJobBtn) {
            moreJobBtn.textContent = jobExpanded
              ? "En voir moins"
              : "Voir tous les métiers";
          }
          
          // header "lessJob" (chevron dans le bloc mini)
          var lessJobBtn = document.getElementById("lessJob");
          if (lessJobBtn) {
            var chevronJob = lessJobBtn.querySelector(".directory_chevron_icon");
            if (chevronJob) {
              chevronJob.style.transition = "transform 0.2s ease";
              chevronJob.style.transform = jobExpanded ? "rotate(180deg)" : "rotate(0deg)";
            }
          }

        }

        // BOOLÉENS -------------------------------------------------------------
        // « Nouveaux partenaires », dans l'emplacement de l'ancien bouton « Membres réseaux »,
        // au-dessus de la visio ; affiché quel que soit le type
        if (labelFilterWrapper) {
          labelFilterWrapper.style.display = "flex";
          labelFilterWrapper.innerHTML =
            '<div class="directory_category_tag_wrapper ' +
            (isNewSelected ? "is-selected" : "") +
            '" data-bool-filter="new">' +
            '<span class="directory_option_icon">' +
            '<svg width="auto" height="auto" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path d="M10 1.5C10.5 6 14 9.5 18.5 10C14 10.5 10.5 14 10 18.5C9.5 14 6 10.5 1.5 10C6 9.5 9.5 6 10 1.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"></path></svg>' +
            "</span>" +
            "<span>Nouveaux partenaires</span>" +
            "</div>";
        }

        // filtres visio / domicile → seulement si aucun type OU thérapeutes
        if (remoteFilterWrapper) {
          remoteFilterWrapper.style.display = shouldShowTheraOnlyFilters
            ? "flex"
            : "none";
          remoteFilterWrapper.innerHTML =
            '<div class="directory_category_tag_wrapper ' +
            (isRemoteSelected ? "is-selected" : "") +
            '" data-bool-filter="remote">' +
            '<span class="directory_option_icon">' +
            '<svg width="auto" height="auto" viewBox="0 0 21 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M0 10.5697C0 4.73221 4.5667 0 10.2 0C15.8333 0 20.4 4.73222 20.4 10.5697V14.4485C20.4 14.9305 20.0229 15.3212 19.5578 15.3212C19.0927 15.3212 18.7156 14.9305 18.7156 14.4485V10.5697C18.7156 5.6962 14.903 1.74545 10.2 1.74545C5.49697 1.74545 1.6844 5.6962 1.6844 10.5697V14.4485C1.6844 14.9305 1.30734 15.3212 0.842202 15.3212C0.377067 15.3212 0 14.9305 0 14.4485V10.5697ZM2.80734 12.9939C2.80734 11.1731 4.23181 9.69697 5.98899 9.69697C7.74617 9.69697 9.17064 11.1731 9.17064 12.9939V15.903C9.17064 17.7239 7.74617 19.2 5.98899 19.2C4.23181 19.2 2.80734 17.7239 2.80734 15.903V12.9939ZM5.98899 11.4424C5.16208 11.4424 4.49174 12.1371 4.49174 12.9939V15.903C4.49174 16.7599 5.16208 17.4545 5.98899 17.4545C6.8159 17.4545 7.48624 16.7599 7.48624 15.903V12.9939C7.48624 12.1371 6.8159 11.4424 5.98899 11.4424ZM11.2294 12.9939C11.2294 11.1731 12.6538 9.69697 14.411 9.69697C16.1682 9.69697 17.5927 11.1731 17.5927 12.9939V15.903C17.5927 17.7239 16.1682 19.2 14.411 19.2C12.6538 19.2 11.2294 17.7239 11.2294 15.903V12.9939ZM14.411 11.4424C13.5841 11.4424 12.9138 12.1371 12.9138 12.9939V15.903C12.9138 16.7599 13.5841 17.4545 14.411 17.4545C15.2379 17.4545 15.9083 16.7599 15.9083 15.903V12.9939C15.9083 12.1371 15.2379 11.4424 14.411 11.4424Z" fill="currentColor"></path></svg>' +
            "</span>" +
            "<span>Travail en visio</span>" +
            "</div>";
        }

        if (atHomeFilterWrapper) {
          atHomeFilterWrapper.style.display = shouldShowTheraOnlyFilters
            ? "flex"
            : "none";
          atHomeFilterWrapper.innerHTML =
            '<div class="directory_category_tag_wrapper ' +
            (isAtHomeSelected ? "is-selected" : "") +
            '" data-bool-filter="athome">' +
            '<span class="directory_option_icon">' +
            '<svg width="auto" height="auto" viewBox="0 0 20 20" fill="none" xmlns="http://www.w3.org/2000/svg"><path fill-rule="evenodd" clip-rule="evenodd" d="M9.72983 1.95795C9.655 1.90735 9.545 1.90735 9.47017 1.95795L1.98217 7.02182C1.9314 7.05615 1.92 7.09646 1.92 7.11941V16.5967C1.92 16.9292 2.21782 17.28 2.688 17.28H16.512C16.9822 17.28 17.28 16.9292 17.28 16.5967V7.11941C17.28 7.09646 17.2686 7.05615 17.2178 7.02182L9.72983 1.95795ZM8.39461 0.367496C9.11917 -0.1225 10.0808 -0.122498 10.8054 0.367497L18.2934 5.43136C18.8504 5.80805 19.2 6.43312 19.2 7.11941V16.5967C19.2 18.0793 17.9505 19.2 16.512 19.2H2.688C1.24948 19.2 0 18.0793 0 16.5967V7.11941C0 6.43312 0.349589 5.80805 0.906605 5.43136L8.39461 0.367496Z" fill="currentColor"></path></svg>' +
            "</span>" +
            "<span>Se déplace à domicile</span>" +
            "</div>";
        }

        // REMBOURSEMENT --------------------------------------------------------
        if (discountFilterWrapper) {
          var reimburseFacetValues =
            results.getFacetValues("reimbursment_percentage", {
              sortBy: ["name:asc"]
            }) || [];
          if (!Array.isArray(reimburseFacetValues)) {
            reimburseFacetValues = [];
          }

          function hasSelectedReimbAtLeast(threshold) {
            var thresholdNumber = Number(threshold);
            var found = false;
            selectedFacetTags.forEach(function (key) {
              var parts = key.split(":::");
              if (parts[0] !== "reimbursment_percentage") return;
              var numeric = Number(parts[1]);
              if (!isNaN(numeric) && numeric >= thresholdNumber) {
                found = true;
              }
            });
            return found;
          }

          function hasSelectedReimbAtMost(threshold) {
            var thresholdNumber = Number(threshold);
            var found = false;
            selectedFacetTags.forEach(function (key) {
              var parts = key.split(":::");
              if (parts[0] !== "reimbursment_percentage") return;
              var numeric = Number(parts[1]);
              if (!isNaN(numeric) && numeric <= thresholdNumber) {
                found = true;
              }
            });
            return found;
          }

          // on nettoie / trie
          var filtered = reimburseFacetValues
            .filter(function (fv) {
              return fv && fv.name !== undefined && fv.name !== null;
            })
            .map(function (fv) {
              return {
                name: String(fv.name),
                count: fv.count || 0
              };
            })
            .filter(function (v) {
              return v.name !== "";
            })
            .sort(function (a, b) {
              return Number(a.name) - Number(b.name);
            });

          // on mémorise toutes les valeurs pour le click handler
          discountRawValues = filtered.map(function (item) {
            return item.name;
          });

          // au moins une valeur <= 50 ?
          var hasAtMost50 = filtered.some(function (item) {
            return Number(item.name) <= 50;
          });

          var above80Values = filtered.filter(function (item) {
            return Number(item.name) >= 80;
          });
          var hasAbove80 = above80Values.length > 0;

          var html = "";

          // tag virtuel <50%
          if (hasAtMost50) {
            var virtualKey = "reimbursment_percentage:::lt50";
            var isSelectedVirtual =
              selectedFacetTags.has(virtualKey) ||
              hasSelectedReimbAtMost(50);
            html +=
              '<div class="directory_category_tag_wrapper ' +
              (isSelectedVirtual ? "is-selected" : "") +
              '" data-facet-name="reimbursment_percentage" data-facet-value="lt50">' +
              "<div>- de 50 %</div></div>";
          }

          // valeurs réelles entre 50 et 80 exclusives (51 à 79)
          html += filtered
            .filter(function (item) {
              var num = Number(item.name);
              return num > 50 && num < 80;
            })
            .map(function (item) {
              var key = "reimbursment_percentage:::" + item.name;
              var isSelected = selectedFacetTags.has(key);
              return (
                '<div class="directory_category_tag_wrapper ' +
                (isSelected ? "is-selected" : "") +
                '" data-facet-name="reimbursment_percentage" data-facet-value="' +
                item.name +
                '"><div>' +
                item.name +
                "%</div></div>"
              );
            })
            .join("");

          if (hasAbove80) {
            var virtualHighKey = "reimbursment_percentage:::gt80";
            var isSelectedHigh =
              selectedFacetTags.has(virtualHighKey) ||
              hasSelectedReimbAtLeast(80);

            html +=
              '<div class="directory_category_tag_wrapper ' +
              (isSelectedHigh ? "is-selected" : "") +
              '" data-facet-name="reimbursment_percentage" data-facet-value="gt80">' +
              "<div>+ de 80 %</div></div>";
          }

          discountFilterWrapper.innerHTML = html;
        }
      }
    };

    // 7. WIDGETS ALGOLIA ------------------------------------------------------
    search.addWidgets([
      instantsearch.widgets.configure({
        facets: ["specialities", "prestations", "mainjob", "jobs"],
        disjunctiveFacets: ["type", "reimbursment_percentage"],
        hitsPerPage: 48,
        // Géoloc : distances regroupées par tranches ; à l'intérieur d'une tranche,
        // les critères suivants du classement de l'index départagent (réseau, ranking…).
        // Sans aroundLatLng, Algolia ignore ce paramètre.
        aroundPrecision: [
          { from: 0, value: 2000 },
          { from: 2000, value: 3000 },
          { from: 5000, value: 5000 },
          { from: 10000, value: 15000 },
          { from: 25000, value: 25000 }
        ],
        userToken: INSIGHTS_USER_TOKEN, // dès la 1re recherche, cf. 3.2
        attributesToRetrieve: [
          "name",
          "url",
          "photo_url",
    "is_elsee_network",
    "is_remote",
    "is_at_home",
    "reimbursment_percentage",
    "percentage_invoice_reimbursed", // studios enfants
    "city",
    "department_number",
    "mainjob",
    "jobs",
    "prestations",
    "specialities",
    "short_desc",
    "show_search",
    "show_home",
    "network_new",
    "type",
    "odoo_id" // <--- IMPORTANT
  ]
      }),
      instantsearch.widgets.searchBox({
        container: "#searchbox",
        placeholder: isMobileDevice()
          ? "Rechercher ici ..."
          : "Rechercher des thérapeutes, marques, sports, ...",
        cssClasses: {
          root: "directory_search_field_container",
          input: "directory_search_text"
        }
      }),
      instantsearch.widgets.stats({
        container: "#search_count",
        templates: {
          text: function (data) {
            if (data.nbHits === 0) return "0 résultat";
            if (data.nbHits === 1) return "1 résultat";
            return data.nbHits + " résultats";
          }
        }
      }),
      {
        render: function (opts) {
          toggleLowResults(opts.results);
        }
      },
      instantsearch.widgets.infiniteHits({
        container: "#hits",
        hitsPerPage: 48,
        showMore: true,
        cssClasses: {
          loadMore: "directory_show_more_button"
        },
        // l'ordre affiché est celui d'Algolia (réglages de l'index) : aucun re-tri ici
        transformItems: function (items) {
  // === MAJ de l'ensemble des odoo_id du bloc principal ===
  mainHitOdooSet.clear();
  items.forEach(function (hit) {
    if (hit && hit.odoo_id != null) {
      mainHitOdooSet.add(String(hit.odoo_id));
    }
  });
  console.log("[DEDUPE] mainHitOdooSet (from transformItems) =", Array.from(mainHitOdooSet));

  return items;
},


        templates: {
          item: function (hit, bindEvent) {
            var photoUrl = hit.photo_url || "";
            var isNetwork = !!hit.is_elsee_network; // vrai seulement si le record l’est
            var isNew = hit.network_new === true;
            var isRemote = !!hit.is_remote;
            var isAtHome = !!hit.is_at_home;
            var reimbursement = getReimbursement(hit);
            var name = hit.name || "";
            var city = hit.city || "";
            var depNum = hit.department_number || "";
            var url = hit.url || "#";
            var showSearch = hit.show_search !== false;
            var showHome = !!hit.show_home;
            var Therapeutes = isTherapeutes(hit);

            var remoteSvg =
              (document.querySelector(".directory_remote_icon") || {})
                .innerHTML || "";
            var atHomeSvg =
              (document.querySelector(".directory_at_home_icon") || {})
                .innerHTML || "";
            var discountSvg =
              (document.querySelector(".directory_discount_icon") || {})
                .innerHTML || "";
            var locationSvg =
              (document.querySelector(".directory_card_location_icon") || {})
                .innerHTML || "";

            var containStyle =
              "background-position:50% 50%;background-size:contain;background-repeat:no-repeat;";
            var coverStyle =
              "background-position:50% 50%;background-size:cover;background-repeat:no-repeat;";

            var finalStyle;
            if (photoUrl) {
              if (Therapeutes) {
                finalStyle =
                  coverStyle + "background-image:url('" + photoUrl + "');";
              } else {
                finalStyle =
                  containStyle + "background-image:url('" + photoUrl + "');";
              }
            } else {
              if (Therapeutes) {
                finalStyle =
                  coverStyle +
                  "background-image:url('" +
                  THERAPIST_PLACEHOLDER_URL +
                  "');";
              } else {
                finalStyle =
                  coverStyle +
                  "background-image:url('" +
                  DEFAULT_PLACEHOLDER_URL +
                  "');";
              }
            }

            var photoClasses = "directory_card_photo";
if (isNetwork) {
  photoClasses += " is-label";
}
if (Therapeutes) {
  photoClasses += " is-cover";
} else {
  photoClasses += " is-contain";
}



            var photoDiv =
              '<div class="directory_card_photo_container">' +
              '<div class="directory_card_photo' +
              (isNetwork ? " is-label" : "") +
              (isNew ? " is-new" : "") +
              '" style="' +
              finalStyle +
              '">' +
              labelTagHTML(isNetwork, isNew) +
              "</div>" +
              "</div>";

            var remoteIcon =
              '<div class="directory_remote_icon" style="display:' +
              (isRemote ? "block" : "none") +
              ';">' +
              remoteSvg +
              '<div class="tooltip">Consultation en visio</div>' +
              "</div>";

            var atHomeIcon =
              '<div class="directory_at_home_icon" style="display:' +
              (isAtHome ? "block" : "none") +
              ';">' +
              atHomeSvg +
              '<div class="tooltip">Se déplace à votre domicile</div>' +
              "</div>";

            var showDiscount = reimbursement !== "";
            var discountDiv =
              '<div class="directory_card_discount_tag" style="display:' +
              (showDiscount ? "flex" : "none") +
              ';">' +
              '<div class="directory_discount_icon">' +
              discountSvg +
              "</div>" +
              "<div>" +
              (reimbursement !== "" ? reimbursement + "%" : "") +
              "</div>" +
              "</div>";

            var titleDiv =
              '<div class="directory_card_title"><div>' +
              name +
              "</div></div>";

            var prestationsArr = toArray(hit.prestations);
            var specialitiesArr = toArray(hit.specialities);
            // bloc partenaire details 1
var partnerDetails1Html;

if (Therapeutes) {
  // cas thérapeutes : on garde le mainjob tel quel
  var mainJob = hit.mainjob || "";
  partnerDetails1Html =
    '<div class="directory_card_partner_details_1"><div>' +
    mainJob +
    "</div></div>";
} else {
  // on prend d'abord les prestations, sinon les spécialités
  var rawTop = toArray(hit.prestations);
  if (!rawTop.length) {
    rawTop = toArray(hit.specialities);
  }

  var maxTop = 3; // nombre qu’on affiche
  var visibleTop = rawTop.slice(0, maxTop);
  var extraTop = rawTop.length > maxTop ? rawTop.length - maxTop : 0;

  var topHtml = visibleTop.join(", ");

  if (extraTop > 0) {
    topHtml +=
      ', <span class="directory_card_more_specialities"><span class="directory_remote_icon">+' +
      extraTop +
      "</span></span>";
  }

  partnerDetails1Html =
    '<div class="directory_card_partner_details_1"><div>' +
    topHtml +
    "</div></div>";
}


            var partnerDetails2Html;
            if (Therapeutes) {
              var jobsArr = toArray(hit.jobs);
              var jobsTxt;
              if (jobsArr.length > 3) {
                var firstThree = jobsArr.slice(0, 3).join(", ");
                var extraCountJobs = jobsArr.length - 3;
                jobsTxt = firstThree + " +" + extraCountJobs;
              } else {
                jobsTxt = jobsArr.join(", ");
              }
              partnerDetails2Html =
                '<div class="directory_card_partner_details_2"><div>' +
                jobsTxt +
                "</div></div>";
            } else {
              var shortTxt = truncate(hit.short_desc || "", 70);
              partnerDetails2Html =
                '<div class="directory_card_partner_details_2"><div class="directory_card_partner_short_desc">' +
                shortTxt +
                "</div></div>";
            }

            var showLocation = true;
            if (!showSearch) showLocation = false;
            if (!city && !depNum) showLocation = false;

            var locationText =
              Therapeutes
                ? city + (depNum ? " (" + depNum + ")" : "")
                : city;

            var locationDiv =
              '<div class="directory_card_partner_location" style="display:' +
              (showLocation ? "flex" : "none") +
              ';">' +
              '<div class="directory_card_location_icon">' +
              locationSvg +
              "</div>" +
              '<div class="directory_card_location_text"><div>' +
              locationText +
              "</div></div>" +
              "</div>";

            var rawTags;
if (Therapeutes) {
  rawTags = toArray(hit.prestations);
} else {
  rawTags = toArray(hit.specialities);
}

var maxTags = 2;
var visibleTags = rawTags.slice(0, maxTags);
var extraCount = rawTags.length > maxTags ? rawTags.length - maxTags : 0;

var prestasHtml = visibleTags
  .map(function (p) {
    return (
      '<div class="directory_card_prestation_tag"><div>' +
      p +
      "</div></div>"
    );
  })
  .join("");

// si plus que la limite, on ajoute un tag "+X"
if (extraCount > 0) {
  prestasHtml +=
    '<div class="directory_card_prestation_tag"><div>+' +
    extraCount +
    "</div></div>";
}


            var prestationsDiv =
              '<div class="directory_card_prestations_container">' +
              prestasHtml +
              "</div>";

            return (
              '<li class="directory_card_container" ' +
              bindEvent("click", hit, "Partner Card Clicked") +
              ">" +
              '<a href="' +
              url +
              '" class="directory_card_body">' +
              '<div class="directory_card_upper_container">' +
              '<div class="directory_card_header">' +
              photoDiv +
              '<div class="directory_card_options_container">' +
              remoteIcon +
              atHomeIcon +
              discountDiv +
              "</div>" +
              "</div>" +
              titleDiv +
partnerDetails1Html +
partnerDetails2Html +

              "</div>" +
              locationDiv +
              prestationsDiv +
              "</a>" +
              "</li>"
            );
          },
          empty: "<div>Aucun résultat trouvé.</div>",
          showMoreText: "Afficher plus de résultat"
        }
      }),
      dynamicSuggestionsWidget
    ]);
// === Fabrique HTML d'une carte (même logique que le template principal) ===
function buildCardHTML(hit) {
  var photoUrl = hit.photo_url || "";
  var isNetwork = !!hit.is_elsee_network;
  var isNew = hit.network_new === true;
  var isRemote = !!hit.is_remote;
  var isAtHome = !!hit.is_at_home;
  var reimbursement = getReimbursement(hit);
  var name = hit.name || "";
  var city = hit.city || "";
  var depNum = hit.department_number || "";
  var url = hit.url || "#";
  var showSearch = hit.show_search !== false;
  var Therapeutes = isTherapeutes(hit);

  var remoteSvg = (document.querySelector(".directory_remote_icon") || {}).innerHTML || "";
  var atHomeSvg  = (document.querySelector(".directory_at_home_icon") || {}).innerHTML || "";
  var discountSvg = (document.querySelector(".directory_discount_icon") || {}).innerHTML || "";
  var locationSvg = (document.querySelector(".directory_card_location_icon") || {}).innerHTML || "";

  var containStyle = "background-position:50% 50%;background-size:contain;background-repeat:no-repeat;";
  var coverStyle   = "background-position:50% 50%;background-size:cover;background-repeat:no-repeat;";

  var finalStyle;
  if (photoUrl) {
    finalStyle = (Therapeutes ? coverStyle : containStyle) + "background-image:url('" + photoUrl + "');";
  } else {
    finalStyle = coverStyle + "background-image:url('" + (Therapeutes ? THERAPIST_PLACEHOLDER_URL : DEFAULT_PLACEHOLDER_URL) + "');";
  }

  var photoClasses = "directory_card_photo";
  if (isNetwork) photoClasses += " is-label";
  if (isNew) photoClasses += " is-new";
  photoClasses += Therapeutes ? " is-cover" : " is-contain";

  var photoDiv =
    '<div class="directory_card_photo_container">' +
      '<div class="' + photoClasses + '" style="' + finalStyle + '">' +
        labelTagHTML(isNetwork, isNew) +
      "</div>" +
    "</div>";

  var remoteIcon =
    '<div class="directory_remote_icon" style="display:' + (isRemote ? "block" : "none") + ';">' +
      remoteSvg + '<div class="tooltip">Consultation en visio</div>' +
    "</div>";

  var atHomeIcon =
    '<div class="directory_at_home_icon" style="display:' + (isAtHome ? "block" : "none") + ';">' +
      atHomeSvg + '<div class="tooltip">Se déplace à votre domicile</div>' +
    "</div>";

  var showDiscount = reimbursement !== "";
  var discountDiv =
    '<div class="directory_card_discount_tag" style="display:' + (showDiscount ? "flex" : "none") + ';">' +
      '<div class="directory_discount_icon">' + discountSvg + "</div>" +
      "<div>" + (reimbursement !== "" ? reimbursement + "%" : "") + "</div>" +
    "</div>";

  var titleDiv = '<div class="directory_card_title"><div>' + name + "</div></div>";

  // détails 1 & 2
  var partnerDetails1Html, partnerDetails2Html;

  if (Therapeutes) {
    var mainJob = hit.mainjob || "";
    partnerDetails1Html = '<div class="directory_card_partner_details_1"><div>' + mainJob + "</div></div>";

    var jobsArr = toArray(hit.jobs);
    var jobsTxt;
    if (jobsArr.length > 3) {
      jobsTxt = jobsArr.slice(0, 3).join(", ") + " +" + (jobsArr.length - 3);
    } else {
      jobsTxt = jobsArr.join(", ");
    }
    partnerDetails2Html = '<div class="directory_card_partner_details_2"><div>' + jobsTxt + "</div></div>";
  } else {
    var rawTop = toArray(hit.prestations);
    if (!rawTop.length) rawTop = toArray(hit.specialities);
    var maxTop = 3, visibleTop = rawTop.slice(0, maxTop), extraTop = rawTop.length > maxTop ? rawTop.length - maxTop : 0;
    var topHtml = visibleTop.join(", ");
    if (extraTop > 0) {
      topHtml += ', <span class="directory_card_more_specialities"><span class="directory_remote_icon">+' + extraTop + "</span></span>";
    }
    partnerDetails1Html = '<div class="directory_card_partner_details_1"><div>' + topHtml + "</div></div>";

    var shortTxt = truncate(hit.short_desc || "", 70);
    partnerDetails2Html = '<div class="directory_card_partner_details_2"><div class="directory_card_partner_short_desc">' + shortTxt + "</div></div>";
  }

  var showLocation = !!showSearch && (city || depNum);
  var locationText = Therapeutes ? (city + (depNum ? " (" + depNum + ")" : "")) : city;
  var locationDiv =
    '<div class="directory_card_partner_location" style="display:' + (showLocation ? "flex" : "none") + ';">' +
      '<div class="directory_card_location_icon">' + locationSvg + "</div>" +
      '<div class="directory_card_location_text"><div>' + (locationText || "") + "</div></div>" +
    "</div>";

  var rawTags = Therapeutes ? toArray(hit.prestations) : toArray(hit.specialities);
  var maxTags = 2, visibleTags = rawTags.slice(0, maxTags), extraCount = rawTags.length > maxTags ? rawTags.length - maxTags : 0;
  var prestasHtml = visibleTags.map(function (p) {
    return '<div class="directory_card_prestation_tag"><div>' + p + "</div></div>";
  }).join("");
  if (extraCount > 0) {
    prestasHtml += '<div class="directory_card_prestation_tag"><div>+' + extraCount + "</div></div>";
  }
  var prestationsDiv = '<div class="directory_card_prestations_container">' + prestasHtml + "</div>";

  return (
    '<a href="' + url + '" class="directory_card_body">' +
      '<div class="directory_card_upper_container">' +
        '<div class="directory_card_header">' +
          photoDiv +
          '<div class="directory_card_options_container">' + remoteIcon + atHomeIcon + discountDiv + '</div>' +
        '</div>' +
        titleDiv + partnerDetails1Html + partnerDetails2Html +
      '</div>' +
      locationDiv + prestationsDiv +
    '</a>'
  );
}




    // 8. START ---------------------------------------------------------------
    ensureNewPartnerCSS();
    // Une requête Algolia qui échoue (réseau, 404) émet « error » : sans écouteur, instantsearch la
    // relance en exception non attrapée (« Uncaught, unspecified "error" event »).
    search.on("error", function (e) {
      console.warn("[annuaire] Algolia :", (e && e.error && e.error.message) || e);
    });
    search.start();
// === Index direct (requêtes secondaires sans géoloc) ===
var rawIndex = null;
try { rawIndex = algoliasearch(ALGOLIA_APP_ID, ALGOLIA_SEARCH_KEY).initIndex(ALGOLIA_INDEX_NAME); } catch(e) {}

// Normalisation simple sans accents
function normTxt(s){
  return (s||"").toString().trim().toLowerCase()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

// Récupère tags sélectionnés
function getSelectedArray(prefix) {
  return Array.from(selectedFacetTags)
    .filter(function (k) { return k.indexOf(prefix + ":::") === 0; })
    .map(function (k) { return k.split(":::")[1]; });
}

function buildFacetFiltersForTherapeutes() {
  var arr = [];
  // type Thérapeutes (avec et sans accent pour robustesse)
  arr.push(["type:Thérapeutes", "type:therapeutes"]);

  // appliquer les sélections prestas / specialities si présentes
  var selectedPrestas = getSelectedArray("prestations");
  var selectedSpecs   = getSelectedArray("specialities");

  selectedPrestas.forEach(function (p) { arr.push("prestations:" + p); });
  selectedSpecs.forEach(function (s) { arr.push("specialities:" + s); });

  return arr;
}

function buildFacetFiltersFor(label) {
  var arr = [];

  // type ciblé
  arr.push(["type:" + label]);

  // on réutilise les mêmes helpers que pour les thérapeutes
  var selectedPrestas = getSelectedArray("prestations");
  var selectedSpecs   = getSelectedArray("specialities");

  selectedPrestas.forEach(function (p) {
    arr.push("prestations:" + p);
  });
  selectedSpecs.forEach(function (s) {
    arr.push("specialities:" + s);
  });

  return arr;
}


function makeFiltersString(extra, ignoreGeo) {
  // jobs + booléens (new / remote / athome)
  var userFilters = buildFiltersStringFromJobsAndBooleans();
  var visibility  = getVisibilityFilter(!!ignoreGeo);

  var parts = [];
  if (userFilters && userFilters.length) parts.push(userFilters);
  if (visibility && visibility.length)   parts.push(visibility);
  if (extra && extra.length)             parts.push(extra);

  return parts.join(" AND ");
}

// Construit l’URL "Voir plus de X" pour les hits secondaires
function buildMoreUrlForType(typeFacetValue) {
  if (!searchInstance || !searchInstance.helper) {
    return DIRECTORY_BASE_URL;
  }

  var helper = searchInstance.helper;
  var state  = helper.state;

  // --- Query ---------------------------------------------------
  var params = new URLSearchParams();
  var query = (state.query || "").trim();
  if (query) {
    params.set("q", query);
  }

  // --- Facets / disjunctiveFacets ------------------------------
  var facetRef = state.facetsRefinements || {};
  var disjRef  = state.disjunctiveFacetsRefinements || {};

  var typeRef =
    (disjRef.type && disjRef.type.length ? disjRef.type : facetRef.type) || [];

  var speRef =
    (disjRef.specialities && disjRef.specialities.length
      ? disjRef.specialities
      : facetRef.specialities) || [];

  var prestaRef =
    (facetRef.prestations && facetRef.prestations.length
      ? facetRef.prestations
      : []) || [];

  var reimbRef =
    (disjRef.reimbursment_percentage &&
      disjRef.reimbursment_percentage.length
      ? disjRef.reimbursment_percentage
      : []) || [];

  var hasSpeOrPresta =
    (speRef && speRef.length > 0) ||
    (prestaRef && prestaRef.length > 0);

  // --- Types ---------------------------------------------------
  var finalTypes;

  if (!hasSpeOrPresta) {
    // cas demandé : aucune presta/spe → on force le type du bloc
    finalTypes = typeFacetValue ? [typeFacetValue] : [];
  } else {
    // on garde les types déjà sélectionnés
    finalTypes = typeRef;
  }

  if (finalTypes && finalTypes.length) {
    params.set("type", finalTypes.join(","));
  } else {
    params.delete("type");
  }

  // --- Specialities / Prestations ------------------------------
  if (hasSpeOrPresta) {
    if (speRef && speRef.length) {
      params.set("specialities", speRef.join(","));
    } else {
      params.delete("specialities");
    }

    if (prestaRef && prestaRef.length) {
      params.set("prestations", prestaRef.join(","));
    } else {
      params.delete("prestations");
    }
  } else {
    // aucune presta/spe dans ce cas → rien dans l’URL
    params.delete("specialities");
    params.delete("prestations");
  }

  // --- Remboursement -------------------------------------------
  if (reimbRef && reimbRef.length) {
    params.set("reimbursment_percentage", reimbRef.join(","));
  } else {
    params.delete("reimbursment_percentage");
  }

  // --- Jobs (gardés dans tous les cas) -------------------------
  if (selectedJobTags && selectedJobTags.length > 0) {
    params.set("jobs", selectedJobTags.join(","));
  } else {
    params.delete("jobs");
  }

  // --- Booléens (new / remote / athome) ------------------------
  if (isNewSelected) params.set("new", "true");
  else params.delete("new");

  if (isRemoteSelected) params.set("remote", "true");
  else params.delete("remote");

  if (isAtHomeSelected) params.set("athome", "true");
  else params.delete("athome");

  // --- Géoloc : JAMAIS dans l’URL des hits secondaires ---------
  params.delete("geo");
  params.delete("geolabel");

  var qs = params.toString();
  var finalUrl = DIRECTORY_BASE_URL + (qs ? "?" + qs : "");

  console.log("[MORE] buildMoreUrlForType", {
    typeFacetValue: typeFacetValue,
    hasSpeOrPresta: hasSpeOrPresta,
    finalTypes: finalTypes,
    speRef: speRef,
    prestaRef: prestaRef,
    reimbRef: reimbRef,
    jobs: (selectedJobTags || []).slice(),
    isNewSelected: isNewSelected,
    isRemoteSelected: isRemoteSelected,
    isAtHomeSelected: isAtHomeSelected,
    finalUrl: finalUrl
  });

  return finalUrl;
}



function renderInto(containerId, hits, opts) {
  var container = document.getElementById(containerId);
  if (!container) return;

  opts = opts || {};
  var typeFacetValue = opts.typeFacetValue || ""; // ex: "Thérapeutes", "Marques", "Applications & Programmes"
  var label = (opts.label || typeFacetValue || "").toLowerCase(); // pour le texte

  // Retire les hits déjà présents dans le bloc principal (on compare href ET pathname)
    // Retire les hits déjà présents dans le bloc principal (on compare par odoo_id)
  var pruned = (hits || []).filter(function (hit) {
    if (!hit) return false;

    if (hit.odoo_id != null) {
      var key = String(hit.odoo_id);
      if (mainHitOdooSet.has(key)) {
        console.log("[DEDUPE] secondaire supprimé (odoo_id déjà vu)", key);
        return false;
      }
    }

    return true;
  });




  // ordre d'Algolia conservé : on limite à 5
  var visible = pruned.slice(0, 5);

  // liste HTML : <ol> -> <li class="ais-InfiniteHits-item"><div class="directory_card_container">…</div></li>
  var itemsHtml = visible
    .map(function (hit) {
      return (
        '<li class="ais-InfiniteHits-item">' +
          '<div class="directory_card_container">' +
            buildCardHTML(hit) + // buildCardHTML doit retourner le <a class="directory_card_body">…</a> SEUL
          '</div>' +
        '</li>'
      );
    })
    .join("");

  // 6e : carte “voir plus”
  console.log("[MORE] renderInto() – containerId =", containerId,
            "typeFacetValue =", typeFacetValue,
            "label =", label,
            "visible.length =", visible.length);

  var moreUrl = buildMoreUrlForType(typeFacetValue);
  var moreItemHtml =
    '<li class="ais-InfiniteHits-item">' +
      '<div class="more-card">' +
        '<a href="' + moreUrl + '" class="directory_more_card_body">' +
          '<div class="directory_more_card_title"><div>voir plus de ' + (label || "résultats") + '</div></div>' +
        '</a>' +
      '</div>' +
    '</li>';

  var html =
    '<ol class="ais-InfiniteHits-list">' +
      itemsHtml +
      moreItemHtml +
    '</ol>';

  container.innerHTML = html;
}
// <-- ferme bien renderInto ici

function toggleWrapper(wrapperId, count) {
  var wrap = document.getElementById(wrapperId);
  if (!wrap) return;
  wrap.style.display = count > 0 ? "flex" : "none";
}

function toggleProductWrappers(count) {
  PRODUCT_CATEGORIES.forEach(function (cat) {
    toggleWrapper("hits_" + cat.slug + "_wrapper", count);
  });
}

// Remplace le bloc « Marques » posé dans Webflow (#hits_marques_wrapper) par un bloc par
// catégorie de produits, clonés de lui pour garder sa mise en page : rien à créer dans
// le Designer. Sans ce bloc sur la page, les catégories n'ont pas de bloc secondaire.
function ensureProductBlocks() {
  var original = document.getElementById("hits_marques_wrapper");
  if (!original || !original.parentNode) return;
  PRODUCT_CATEGORIES.forEach(function (cat) {
    if (document.getElementById("hits_" + cat.slug + "_wrapper")) return;
    var clone = original.cloneNode(true);
    clone.id = "hits_" + cat.slug + "_wrapper";
    clone.style.display = "none";
    var title = clone.querySelector(".directory_search_results_count");
    if (title) title.textContent = cat.type + " :";
    var list = clone.querySelector("#hits_marques");
    if (list) {
      list.id = "hits_" + cat.slug;
      list.innerHTML = "";
    }
    original.parentNode.insertBefore(clone, original);
  });
  original.parentNode.removeChild(original);
}
ensureProductBlocks();

function toggleLowResults(results) {
  if (!results) return;
  var lowResults = document.getElementById("low-results");
  if (!lowResults) return;
  lowResults.style.display = results.nbHits < 5 ? "flex" : "none";
}

async function fetchAndRenderMoreBlocks() {
  var more = document.getElementById("more-results");
  if (!rawIndex || !more) return;

  // Afficher ces blocs SEULEMENT quand une recherche géoloc a été lancée
  var hasGeo = !!currentGeoFilter;
  if (!hasGeo) {
    more.style.display = "none";
    toggleWrapper("hits_therapeutes_wrapper", 0);
    toggleProductWrappers(0);
    toggleWrapper("hits_applications_programmes_wrapper", 0);
    return;
  }

  more.style.display = "flex";

  var hasJobFilter = (selectedJobTags && selectedJobTags.length > 0);
  var queryStr =
    (searchInstance &&
      searchInstance.helper &&
      searchInstance.helper.state &&
      searchInstance.helper.state.query) || "";

  // === THÉRAPEUTES SECONDAIRES : seulement visio, pas d'impact géoloc ===
  var thFacetFilters = buildFacetFiltersForTherapeutes();
  // on force ici is_remote:true et on ignore la géoloc dans la visibilité
  var thFilters = makeFiltersString("is_remote:true", true);

  var thRes = await rawIndex
    .search(queryStr, {
      hitsPerPage: 24,
      facetFilters: thFacetFilters,
      filters: thFilters
    })
    .catch(() => ({ hits: [] }));

  var thHits = (thRes && thRes.hits) || [];
  renderInto("hits_therapeutes", thHits, {
    typeFacetValue: "Thérapeutes",
    label: "thérapeutes en visio"
  });
  toggleWrapper("hits_therapeutes_wrapper", thHits.length);

  // === Catégories de produits + Applications seulement si pas de job ===
  if (!hasJobFilter) {
    // --- Une requête par catégorie de produits, en parallèle ---
    var pdFilters = makeFiltersString("", true); // ignore géoloc
    await Promise.all(PRODUCT_CATEGORIES.map(function (cat) {
      return rawIndex
        .search(queryStr, {
          hitsPerPage: 24,
          facetFilters: buildFacetFiltersFor(cat.type),
          filters: pdFilters
        })
        .catch(() => ({ hits: [] }))
        .then(function (res) {
          var hits = (res && res.hits) || [];
          renderInto("hits_" + cat.slug, hits, {
            typeFacetValue: cat.type,
            label: cat.label
          });
          toggleWrapper("hits_" + cat.slug + "_wrapper", hits.length);
        });
    }));

    // --- Applications et programmes ---
    var apFacetFilters = buildFacetFiltersFor("Applications et programmes");
    var apFilters = makeFiltersString("", true); // ignore géoloc

    var apRes = await rawIndex
      .search(queryStr, {
        hitsPerPage: 24,
        facetFilters: apFacetFilters,
        filters: apFilters
      })
      .catch(() => ({ hits: [] }));

    var apHits = (apRes && apRes.hits) || [];
    renderInto("hits_applications_programmes", apHits, {
      typeFacetValue: "Applications et programmes",
      label: "applications et programmes"
    });
    toggleWrapper("hits_applications_programmes_wrapper", apHits.length);
  } else {
    // job sélectionné → on masque les catégories de produits + Applications
    toggleProductWrappers(0);
    toggleWrapper("hits_applications_programmes_wrapper", 0);
  }
}

   
    // 9. RENDER GLOBAL --------------------------------------------------------
    search.on("render", function () {
      // 1) S’assurer que les params URL sont appliqués une fois que tout est prêt
  if (!urlParamsApplied && searchInstance && searchInstance.helper) {
    urlParamsApplied = true;
    applyUrlParamsToSearch();
    // on laisse applyUrlParamsToSearch déclencher son propre helper.search()
    // le prochain render utilisera déjà l’état construit depuis l’URL
    return;
  }

  // 2) Rendu normal
  renderClearButton();
  renderCurrentSearchList();

  if (search.helper && search.helper.state) {
    updateUrlFromState(search.helper.state);
  }

    var perPage = 48;

  // cartes visibles
  var cards = Array.prototype.slice
    .call(document.querySelectorAll("#hits .directory_card_container"))
    .filter(function (el) {
      return el.offsetParent !== null;
    });

  // bouton lui-même
  var showMoreBtn = document.querySelector(".directory_show_more_button");

  // wrapper algolia autour du bouton
  var showMoreWrapper = document.querySelector(
    "#hits .ais-InfiniteHits-loadMore"
  );

  // état réel d'infiniteHits côté Algolia
  var infState =
    searchInstance &&
    searchInstance.renderState &&
    searchInstance.renderState[ALGOLIA_INDEX_NAME] &&
    searchInstance.renderState[ALGOLIA_INDEX_NAME].infiniteHits;

  var isLastPage = !!(infState && infState.isLastPage);

  // on masque si :
  // - on est sur la dernière page
  // - OU il y a moins que 48 cartes (donc une seule page)
  var mustHide = isLastPage || cards.length < perPage;

  if (mustHide) {
    if (showMoreBtn) {
      showMoreBtn.style.display = "none";
    }
    if (showMoreWrapper) {
      showMoreWrapper.style.display = "none";
    }
  } else {
    if (showMoreWrapper) {
      showMoreWrapper.style.display = "";
    }
    if (showMoreBtn) {
      showMoreBtn.style.display = "inline-flex";
    }
  }

  // Laisse finir le cycle de rendu puis lance les secondaires
  setTimeout(fetchAndRenderMoreBlocks, 0);
});




    // 10. CLIC GLOBAL SHOW MORE ----------------------------------------------
//    document.addEventListener("click", function (e) {
//  var btn = e.target.closest(".directory_show_more_button");
//  if (!btn) return;

//  console.log("[DEBUG SHOW MORE] click", {
//    renderState: searchInstance && searchInstance.renderState
//  });

//  var inf =
//    searchInstance &&
//    searchInstance.renderState &&
//    searchInstance.renderState[ALGOLIA_INDEX_NAME] &&
//    searchInstance.renderState[ALGOLIA_INDEX_NAME].infiniteHits;
//
//  if (inf && typeof inf.showMore === "function") {
//    e.preventDefault();
//    inf.showMore();
//  } else {
//    console.warn("[DEBUG SHOW MORE] infiniteHits introuvable");
//  }
// });

    document.addEventListener(
  "click",
  function (e) {
    var link = e.target.closest(
      ".directory_card_container.more-card a.directory_card_body"
    );
    if (!link) return;

    var href = link.getAttribute("href");
    console.log("[MORE FORCE NAV]", href, { target: e.target });

    // On stoppe tout ce que d'autres scripts pourraient faire
    e.preventDefault();
    e.stopPropagation();

    if (href) {
      window.location.href = href;
    }
  },
  true // <--- capture: on passe AVANT les autres listeners
);



    // 11. AUTRES LISTENERS ----------------------------------------------------
    setupSearchDropdown();
    setupSuggestionClicks();
    setupCurrentSearchListListeners();
    setupTypeBlockClicks();
    setupSpePrestaBlockClicks();
    setupJobBlockClicks();
    setupBooleanBlockClicks();
    setupDiscountBlockClicks();

    // Croix du champ « lieu », desktop et mobile.
    eachEl(MAPS_CLEARS, function (mapsClearBtn) {
      mapsClearBtn.addEventListener("click", function () {
        if (!searchInstance || !searchInstance.helper) return;
        var helper = searchInstance.helper;

        currentGeoFilter = null;
        setGeoParams(helper, null);
        syncMapsFields("", false);

        helper.search();
      });
    });

    var clearBtnMobile = document.getElementById("clear_button_mobile");
    if (clearBtnMobile) {
      clearBtnMobile.addEventListener("click", function () {
        if (!searchInstance || !searchInstance.helper) return;
        var helper = searchInstance.helper;

        selectedFacetTags.clear();
        selectedJobTags.length = 0;
        isNewSelected = false;
        isRemoteSelected = false;
        isAtHomeSelected = false;
        helper.setQuery("");
        helper.clearRefinements();
        helper.setQueryParameter("filters", undefined);
        setGeoParams(helper, null);
        currentGeoFilter = null;
        hasUserLaunchedSearch = false;

        syncMapsFields("", false);

        helper.search();
      });
    }

    // 12. FONCTIONS DE SETUP --------------------------------------------------
    function setupBooleanBlockClicks() {
      var newFilterWrapper = document.getElementById("label-filter");
      var remoteFilterWrapper = document.getElementById(
        "works-remotely-filter"
      );
      var atHomeFilterWrapper = document.getElementById(
        "works-at-home-filter"
      );

      function toggleAndSearch(flagName) {
        if (!searchInstance || !searchInstance.helper) return;
        if (flagName === "new") {
          isNewSelected = !isNewSelected;
        }
        if (flagName === "remote") {
          isRemoteSelected = !isRemoteSelected;
        }
        if (flagName === "athome") {
          isAtHomeSelected = !isAtHomeSelected;
        }

        var helper = searchInstance.helper;
        var filtersStr = buildFiltersStringFromJobsAndBooleans();
        helper.setQueryParameter("filters", filtersStr);
        helper.search();
      }

      if (newFilterWrapper) {
        newFilterWrapper.addEventListener("click", function (e) {
          var btn = e.target.closest("[data-bool-filter]");
          if (!btn) return;
          var flagName = btn.getAttribute("data-bool-filter");
          toggleAndSearch(flagName);
        });
      }
      if (remoteFilterWrapper) {
        remoteFilterWrapper.addEventListener("click", function (e) {
          var btn = e.target.closest("[data-bool-filter]");
          if (!btn) return;
          var flagName = btn.getAttribute("data-bool-filter");
          toggleAndSearch(flagName);
        });
      }
      if (atHomeFilterWrapper) {
        atHomeFilterWrapper.addEventListener("click", function (e) {
          var btn = e.target.closest("[data-bool-filter]");
          if (!btn) return;
          var flagName = btn.getAttribute("data-bool-filter");
          toggleAndSearch(flagName);
        });
      }
    }

    function setupDiscountBlockClicks() {
      var discountWrapper = document.getElementById("discount-tags");
      if (!discountWrapper) return;

      discountWrapper.addEventListener("click", function (e) {
        var tag = e.target.closest(".directory_category_tag_wrapper");
        if (!tag || !searchInstance || !searchInstance.helper) return;

        var facetName = tag.getAttribute("data-facet-name");
        var facetValue = tag.getAttribute("data-facet-value");
        var helper = searchInstance.helper;

        // cas spécial: tag virtuel "<=50%"
        if (facetValue === "lt50") {
          var virtualKey = "reimbursment_percentage:::lt50";
          var keysToRemoveBelow = [];

          selectedFacetTags.forEach(function (k) {
            var parts = k.split(":::");
            if (parts[0] !== "reimbursment_percentage") return;
            var numeric = Number(parts[1]);
            if (!isNaN(numeric) && numeric <= 50) {
              keysToRemoveBelow.push(k);
            }
          });

          var isSelectedVirtual =
            selectedFacetTags.has(virtualKey) || keysToRemoveBelow.length > 0;

          if (isSelectedVirtual) {
            selectedFacetTags.delete(virtualKey);
            keysToRemoveBelow.forEach(function (k) {
              selectedFacetTags.delete(k);
            });
            discountRawValues.forEach(function (val) {
              if (Number(val) <= 50) {
                helper.removeDisjunctiveFacetRefinement(
                  "reimbursment_percentage",
                  val
                );
              }
            });
          } else {
            selectedFacetTags.delete(virtualKey);
            keysToRemoveBelow.forEach(function (k) {
              selectedFacetTags.delete(k);
            });
            selectedFacetTags.add(virtualKey);
            discountRawValues.forEach(function (val) {
              if (Number(val) <= 50) {
                helper.addDisjunctiveFacetRefinement(
                  "reimbursment_percentage",
                  val
                );
              }
            });
          }

          helper.search();
          return;
        }

        // cas spécial: tag virtuel ">=80%"
        if (facetValue === "gt80") {
          var virtualHighKey = "reimbursment_percentage:::gt80";
          var keysToRemove = [];

          selectedFacetTags.forEach(function (k) {
            var parts = k.split(":::");
            if (parts[0] !== "reimbursment_percentage") return;
            var numeric = Number(parts[1]);
            if (!isNaN(numeric) && numeric >= 80) {
              keysToRemove.push(k);
            }
          });

          var isSelectedHigh = selectedFacetTags.has(virtualHighKey) || keysToRemove.length > 0;

          if (isSelectedHigh) {
            selectedFacetTags.delete(virtualHighKey);
            keysToRemove.forEach(function (k) {
              selectedFacetTags.delete(k);
            });
            discountRawValues.forEach(function (val) {
              if (Number(val) >= 80) {
                helper.removeDisjunctiveFacetRefinement(
                  "reimbursment_percentage",
                  val
                );
              }
            });
          } else {
            selectedFacetTags.delete(virtualHighKey);
            keysToRemove.forEach(function (k) {
              selectedFacetTags.delete(k);
            });
            selectedFacetTags.add(virtualHighKey);
            discountRawValues.forEach(function (val) {
              if (Number(val) >= 80) {
                helper.addDisjunctiveFacetRefinement(
                  "reimbursment_percentage",
                  val
                );
              }
            });
          }

          helper.search();
          return;
        }

        // cas normal (valeur réelle >= 50)
        var key = facetName + ":::" + facetValue;
        var isSelected = selectedFacetTags.has(key);

        if (isSelected) {
          selectedFacetTags.delete(key);
          helper.removeDisjunctiveFacetRefinement(facetName, facetValue);
        } else {
          selectedFacetTags.add(key);
          helper.addDisjunctiveFacetRefinement(facetName, facetValue);
        }

        helper.search();
      });
    }

    function setupSearchDropdown() {
      var input = document.querySelector(".directory_search_field_container");
      var dropdown =
        document.getElementById("tags_autocomplete") ||
        document.querySelector(".directory_search_dropdown_wrapper");
      if (!input || !dropdown) return;

      function openDropdown() {
        dropdown.style.display = "flex";
      }

      function closeDropdown(e) {
        if (dropdown.contains(e.target) || input.contains(e.target)) return;
        dropdown.style.display = "none";
      }

      input.addEventListener("focus", openDropdown);
      input.addEventListener("click", openDropdown);
      document.addEventListener("click", closeDropdown);
    }

    function renderClearButton() {
      var clearBtn = document.getElementById("clear_button");
      if (!clearBtn) return;

      var hasQuery =
        searchInstance &&
        searchInstance.helper &&
        (searchInstance.helper.state.query || "").trim() !== "";
      var hasFacets = selectedFacetTags.size > 0;
      var hasGeo = !!currentGeoFilter;
      var hasJobs = selectedJobTags.length > 0;
      var hasBools = isNewSelected || isRemoteSelected || isAtHomeSelected;

      clearBtn.style.display =
        hasQuery || hasFacets || hasGeo || hasJobs || hasBools
          ? "flex"
          : "none";
    }

    var clearBtnInit = document.getElementById("clear_button");
    if (clearBtnInit) {
      clearBtnInit.addEventListener("click", function () {
        if (!searchInstance || !searchInstance.helper) return;
        var helper = searchInstance.helper;

        selectedFacetTags.clear();
        selectedJobTags.length = 0;
        isNewSelected = false;
        isRemoteSelected = false;
        isAtHomeSelected = false;
        helper.setQuery("");
        helper.clearRefinements();
        helper.setQueryParameter("filters", undefined);
        setGeoParams(helper, null);
        currentGeoFilter = null;
        hasUserLaunchedSearch = false;

        syncMapsFields("", false);

        helper.search();
      });
    }

    function formatPercentageLabel(value) {
      if (value === "lt50") return "- de 50 %";
      if (value === "gt80") return "+ de 80 %";
      var clean = (value || "").toString().trim();
      if (!clean) return "";
      return clean.endsWith("%") ? clean : clean + "%";
    }

    function renderCurrentSearchList() {
      var container = document.getElementById("currentList");
      if (!container) return;

      var tags = [];
      var seen = new Set();

      function addTag(tag) {
        var uniqueKey = tag.key || tag.facetName + ":::" + (tag.value || tag.label || "");
        if (!uniqueKey || seen.has(uniqueKey)) return;
        seen.add(uniqueKey);
        tags.push(tag);
      }

      var hasAbove80Selection = selectedFacetTags.has(
        "reimbursment_percentage:::gt80"
      );
      var hasBelow50Selection = selectedFacetTags.has(
        "reimbursment_percentage:::lt50"
      );
      selectedFacetTags.forEach(function (key) {
        var parts = key.split(":::");
        var facetName = parts[0];
        var facetValue = parts.slice(1).join(":::");
        if (!facetName || facetValue === undefined) return;

        var normFacet = (facetName || "").toLowerCase();
        if (normFacet === "geo" || normFacet === "geo_search" || normFacet === "show_home" || normFacet === "show_search") {
          return;
        }

        if (facetName === "reimbursment_percentage") {
          var numVal = Number(facetValue);
          if (!hasAbove80Selection && !isNaN(numVal) && numVal >= 80) {
            hasAbove80Selection = true;
          }
          if (!hasBelow50Selection && !isNaN(numVal) && numVal <= 50) {
            hasBelow50Selection = true;
          }

          if (facetValue === "gt80") {
            if (!seen.has("reimbursment_percentage:::gt80")) {
              addTag({
                key: "reimbursment_percentage:::gt80",
                facetName: "reimbursment_percentage",
                value: "gt80",
                label: formatPercentageLabel("gt80"),
                type: "reimb"
              });
            }
            return;
          }

          if (facetValue === "lt50") {
            if (!seen.has("reimbursment_percentage:::lt50")) {
              addTag({
                key: "reimbursment_percentage:::lt50",
                facetName: "reimbursment_percentage",
                value: "lt50",
                label: formatPercentageLabel("lt50"),
                type: "reimb"
              });
            }
            return;
          }

          if (!isNaN(numVal) && (numVal >= 80 || numVal <= 50)) {
            return;
          }
        }

        var label = facetName === "reimbursment_percentage"
          ? formatPercentageLabel(facetValue)
          : facetValue;

        addTag({
          key: key,
          facetName: facetName,
          value: facetValue,
          label: label,
          type: facetName === "reimbursment_percentage" ? "reimb" : "facet"
        });
      });

      if (hasAbove80Selection && !seen.has("reimbursment_percentage:::gt80")) {
        addTag({
          key: "reimbursment_percentage:::gt80",
          facetName: "reimbursment_percentage",
          value: "gt80",
          label: formatPercentageLabel("gt80"),
          type: "reimb"
        });
      }

      if (hasBelow50Selection && !seen.has("reimbursment_percentage:::lt50")) {
        addTag({
          key: "reimbursment_percentage:::lt50",
          facetName: "reimbursment_percentage",
          value: "lt50",
          label: formatPercentageLabel("lt50"),
          type: "reimb"
        });
      }

      (selectedJobTags || []).forEach(function (job) {
        if (!job) return;
        addTag({
          key: "jobs:::" + job,
          facetName: "jobs",
          value: job,
          label: job,
          type: "job"
        });
      });

      if (isNewSelected) {
        addTag({
          key: "bool:::new",
          facetName: "new",
          value: "true",
          label: "Nouveaux partenaires",
          type: "boolean"
        });
      }

      if (isRemoteSelected) {
        addTag({
          key: "bool:::remote",
          facetName: "remote",
          value: "true",
          label: "En visio",
          type: "boolean"
        });
      }

      if (isAtHomeSelected) {
        addTag({
          key: "bool:::athome",
          facetName: "athome",
          value: "true",
          label: "travaille à domicile",
          type: "boolean"
        });
      }

      if (!tags.length) {
        container.innerHTML = "";
        container.style.display = "none";
        return;
      }

      container.innerHTML = "";
      container.style.display = "flex";

      tags.forEach(function (tag) {
        var tagEl = document.createElement("div");
        tagEl.className = "directory_current_selected_tag";
        tagEl.setAttribute("data-tag-type", tag.type || "facet");
        if (tag.facetName) tagEl.setAttribute("data-facet-name", tag.facetName);
        if (tag.value !== undefined) tagEl.setAttribute("data-facet-value", tag.value);
        if (tag.key) tagEl.setAttribute("data-tag-key", tag.key);

        var labelSpan = document.createElement("span");
        labelSpan.textContent = tag.label;

        var clearBtn = document.createElement("span");
        clearBtn.className = "clear_tag_button";
        clearBtn.textContent = "x";

        tagEl.appendChild(labelSpan);
        tagEl.appendChild(clearBtn);
        container.appendChild(tagEl);
      });
    }

    function clearTagSelection(tagEl) {
      if (!tagEl || !searchInstance || !searchInstance.helper) return;

      var helper = searchInstance.helper;
      var tagType = tagEl.getAttribute("data-tag-type") || "facet";
      var facetName = tagEl.getAttribute("data-facet-name") || "";
      var facetValue = tagEl.getAttribute("data-facet-value") || "";
      var key = tagEl.getAttribute("data-tag-key") || facetName + ":::" + facetValue;

      if (tagType === "boolean") {
        if (facetName === "new") isNewSelected = false;
        if (facetName === "remote") isRemoteSelected = false;
        if (facetName === "athome") isAtHomeSelected = false;

        var filtersStr = buildFiltersStringFromJobsAndBooleans();
        helper.setQueryParameter("filters", filtersStr);
        helper.search();
        return;
      }

      if (facetName === "jobs") {
        var idx = selectedJobTags.indexOf(facetValue);
        if (idx > -1) selectedJobTags.splice(idx, 1);
        selectedFacetTags.delete(key);
        var filtersStr = buildFiltersStringFromJobsAndBooleans();
        helper.setQueryParameter("filters", filtersStr);
        helper.search();
        return;
      }

      if (facetName === "reimbursment_percentage") {
        selectedFacetTags.delete(key);
        if (facetValue === "lt50") {
          var keysBelowToDelete = [];
          selectedFacetTags.forEach(function (k) {
            var parts = k.split(":::");
            if (parts[0] !== "reimbursment_percentage") return;
            var numeric = Number(parts[1]);
            if (!isNaN(numeric) && numeric <= 50) {
              keysBelowToDelete.push(k);
            }
          });
          keysBelowToDelete.forEach(function (k) {
            selectedFacetTags.delete(k);
          });
          discountRawValues.forEach(function (val) {
            if (Number(val) <= 50) {
              helper.removeDisjunctiveFacetRefinement("reimbursment_percentage", val);
            }
          });
        } else if (facetValue === "gt80") {
          var keysToDelete = [];
          selectedFacetTags.forEach(function (k) {
            var parts = k.split(":::");
            if (parts[0] !== "reimbursment_percentage") return;
            var numeric = Number(parts[1]);
            if (!isNaN(numeric) && numeric >= 80) {
              keysToDelete.push(k);
            }
          });
          keysToDelete.forEach(function (k) {
            selectedFacetTags.delete(k);
          });
          discountRawValues.forEach(function (val) {
            if (Number(val) >= 80) {
              helper.removeDisjunctiveFacetRefinement("reimbursment_percentage", val);
            }
          });
        } else {
          helper.removeDisjunctiveFacetRefinement("reimbursment_percentage", facetValue);
        }
        helper.search();
        return;
      }

      selectedFacetTags.delete(key);
      if (facetName === "type") {
        helper.removeDisjunctiveFacetRefinement(facetName, facetValue);
      } else {
        helper.removeFacetRefinement(facetName, facetValue);
      }
      helper.search();
    }

    function setupCurrentSearchListListeners() {
      var container = document.getElementById("currentList");
      if (!container) return;

      container.addEventListener("click", function (e) {
        var btn = e.target.closest(".clear_tag_button");
        if (!btn) return;
        var tagEl = btn.closest(".directory_current_selected_tag");
        clearTagSelection(tagEl);
      });
    }

    function setupSuggestionClicks() {
      var dropdown =
        document.getElementById("tags_autocomplete") ||
        document.querySelector(".directory_search_dropdown_wrapper");
      if (!dropdown) return;

      dropdown.addEventListener("click", function (e) {
        var tag = e.target.closest(".directory_suggestions_tag");
        if (!tag || !searchInstance) return;

        var facetName = tag.getAttribute("data-facet-name");
        var facetValue = tag.getAttribute("data-facet-value");
        if (!facetName || !facetValue) return;

        var helper = searchInstance.helper;
        var key = facetName + ":::" + facetValue;
        var isSelected = tag.classList.contains("is-selected");

        if (helper) {
          if (facetName === "type") {
            if (isSelected) {
              tag.classList.remove("is-selected");
              selectedFacetTags.delete(key);
              helper
                .removeDisjunctiveFacetRefinement(facetName, facetValue)
                .search();
            } else {
              tag.classList.add("is-selected");
              selectedFacetTags.add(key);
              helper
                .addDisjunctiveFacetRefinement(facetName, facetValue)
                .search();
            }
          } else {
            if (isSelected) {
              tag.classList.remove("is-selected");
              selectedFacetTags.delete(key);
              helper.removeFacetRefinement(facetName, facetValue).search();
            } else {
              tag.classList.add("is-selected");
              selectedFacetTags.add(key);
              helper.addFacetRefinement(facetName, facetValue).search();
            }
          }
        }

        dropdown.style.display = "flex";
      });
    }

    function setupTypeBlockClicks() {
      var typesAltWrapper = document.getElementById("directory_types");
      if (!typesAltWrapper) return;

      typesAltWrapper.addEventListener("click", function (e) {
        var tag = e.target.closest(".directory_category_tag_wrapper");
        if (!tag || !searchInstance || !searchInstance.helper) return;

        var facetName = tag.getAttribute("data-facet-name");
        var facetValue = (tag.getAttribute("data-facet-value") || "").trim();
        var helper = searchInstance.helper;

        if (facetValue === "__ALL_TYPES__") {
          helper.clearRefinements("type");
          Array.from(selectedFacetTags)
            .filter(function (k) {
              return k.indexOf("type:::") === 0;
            })
            .forEach(function (k) {
              selectedFacetTags.delete(k);
            });
          helper.search();
          return;
        }

        var key = facetName + ":::" + facetValue;
        var isSelected = selectedFacetTags.has(key);

        if (isSelected) {
          selectedFacetTags.delete(key);
          helper
            .removeDisjunctiveFacetRefinement(facetName, facetValue)
            .search();
        } else {
          selectedFacetTags.add(key);
          helper.addDisjunctiveFacetRefinement(facetName, facetValue).search();
        }
      });
    }

    function setupSpePrestaBlockClicks() {
  // ---------- SPÉCIALITÉS ----------
  var speWrapper = document.getElementById("spe_filtre");
  var moreSpe = document.getElementById("more-spe");
  var lessSpe = document.getElementById("lessSpe");

  if (speWrapper) {
    speWrapper.addEventListener("click", function (e) {
      var tag = e.target.closest(".directory_category_tag_wrapper");
      if (!tag || !searchInstance || !searchInstance.helper) return;
      var facetName = tag.getAttribute("data-facet-name");
      var facetValue = tag.getAttribute("data-facet-value");
      var key = facetName + ":::" + facetValue;
      var helper = searchInstance.helper;
      var isSelected = selectedFacetTags.has(key);
      if (isSelected) {
        selectedFacetTags.delete(key);
        helper.removeFacetRefinement(facetName, facetValue).search();
      } else {
        selectedFacetTags.add(key);
        helper.addFacetRefinement(facetName, facetValue).search();
      }
    });
  }

  function toggleSpeExpanded() {
    speExpanded = !speExpanded;
    if (searchInstance) searchInstance.refresh();
  }

  if (moreSpe) {
    moreSpe.addEventListener("click", toggleSpeExpanded);
  }
  if (lessSpe) {
    lessSpe.addEventListener("click", toggleSpeExpanded);
  }

  // ---------- PRESTATIONS ----------
  var prestaWrapper = document.getElementById("presta_filtre");
  var morePresta = document.getElementById("more-presta");
  var lessPrest = document.getElementById("lessPrest");

  if (prestaWrapper) {
    prestaWrapper.addEventListener("click", function (e) {
      var tag = e.target.closest(".directory_category_tag_wrapper");
      if (!tag || !searchInstance || !searchInstance.helper) return;
      var facetName = tag.getAttribute("data-facet-name");
      var facetValue = tag.getAttribute("data-facet-value");
      var key = facetName + ":::" + facetValue;
      var helper = searchInstance.helper;
      var isSelected = selectedFacetTags.has(key);
      if (isSelected) {
        selectedFacetTags.delete(key);
        helper.removeFacetRefinement(facetName, facetValue).search();
      } else {
        selectedFacetTags.add(key);
        helper.addFacetRefinement(facetName, facetValue).search();
      }
    });
  }

  function togglePrestaExpanded() {
    prestaExpanded = !prestaExpanded;
    if (searchInstance) searchInstance.refresh();
  }

  if (morePresta) {
    morePresta.addEventListener("click", togglePrestaExpanded);
  }
  if (lessPrest) {
    lessPrest.addEventListener("click", togglePrestaExpanded);
  }
}


    function setupJobBlockClicks() {
  var jobWrapper = document.getElementById("job_filtre");
  var moreJob = document.getElementById("more-job");
  var lessJob = document.getElementById("lessJob");

  if (jobWrapper) {
    jobWrapper.addEventListener("click", function (e) {
      var tag = e.target.closest(".directory_category_tag_wrapper");
      if (!tag || !searchInstance || !searchInstance.helper) return;
      var value = (tag.getAttribute("data-facet-value") || "").trim();
      var helper = searchInstance.helper;
      var key = "jobs:::" + value;
      var idx = selectedJobTags.indexOf(value);

      if (idx > -1) {
        selectedJobTags.splice(idx, 1);
        selectedFacetTags.delete(key);
      } else {
        selectedJobTags.push(value);
        selectedFacetTags.add(key);
      }

      var filtersStr = buildFiltersStringFromJobsAndBooleans();
      helper.setQueryParameter("filters", filtersStr);
      helper.search();
    });
  }

  function toggleJobExpanded() {
    jobExpanded = !jobExpanded;
    if (searchInstance) searchInstance.refresh();
  }

  if (moreJob) {
    moreJob.addEventListener("click", toggleJobExpanded);
  }
  if (lessJob) {
    lessJob.addEventListener("click", toggleJobExpanded);
  }
}


    // 13. PARAMS URL ----------------------------------------------------------
    // Appelée par maps-autocomplete.js. bounds = [latNE, lngNE, latSO, lngSO] pour une
    // zone (département, région, pays) ; absent pour une ville ou une adresse.
    function applyGeoFilterFromMaps(lat, lng, label, bounds) {
      currentGeoFilter = { lat: lat, lng: lng, label: label || "", bounds: bounds || null };
      if (searchInstance && searchInstance.helper) {
        var helper = searchInstance.helper;
        setGeoParams(helper, currentGeoFilter);
        helper.search();
      }
      syncMapsFields(currentGeoFilter.label, true);
    }

    function applyUrlParamsToSearch() {
      if (typeof window === "undefined") return;
      var params = new URLSearchParams(window.location.search);
      var query = params.get("q") || "";
      var types = (params.get("type") || "").split(",").filter(Boolean);
      if (types.indexOf(LEGACY_BRAND_TYPE) !== -1) {
        types = types
          .filter(function (t) { return t !== LEGACY_BRAND_TYPE; })
          .concat(PRODUCT_CATEGORIES.map(function (c) { return c.type; }))
          .filter(function (t, i, all) { return all.indexOf(t) === i; });
      }
      var spes = (params.get("specialities") || "").split(",").filter(Boolean);
      var geo = params.get("geo") || "";
      var prestas = (params.get("prestations") || "").split(",").filter(Boolean);
      var jobs = (params.get("jobs") || "").split(",").filter(Boolean);
      var reimb = (params.get("reimbursment_percentage") || "")
        .split(",")
        .filter(Boolean);
      var geolabel = params.get("geolabel") || "";
      var geobox = params.get("geobox") || "";
      var urlNew = params.get("new") === "true";
      var urlRemote = params.get("remote") === "true";
      var urlAtHome = params.get("athome") === "true";

      if (!searchInstance || !searchInstance.helper) return;
      var helper = searchInstance.helper;

      if (query) {
        helper.setQuery(query);
      }

      helper.clearRefinements("type");
      helper.clearRefinements("specialities");
      helper.clearRefinements("prestations");
      helper.clearRefinements("jobs");
      helper.clearRefinements("reimbursment_percentage");

      types.forEach(function (t) {
        helper.addDisjunctiveFacetRefinement("type", t);
      });
      spes.forEach(function (s) {
        helper.addFacetRefinement("specialities", s);
      });
      prestas.forEach(function (p) {
        helper.addFacetRefinement("prestations", p);
      });
      reimb.forEach(function (r) {
        helper.addDisjunctiveFacetRefinement("reimbursment_percentage", r);
      });

      types.forEach(function (t) {
        selectedFacetTags.add("type:::" + t);
      });
      spes.forEach(function (s) {
        selectedFacetTags.add("specialities:::" + s);
      });
      prestas.forEach(function (p) {
        selectedFacetTags.add("prestations:::" + p);
      });
      reimb.forEach(function (r) {
        selectedFacetTags.add("reimbursment_percentage:::" + r);
      });

      jobs.forEach(function (j) {
        var cleanJob = j.trim();
        if (!cleanJob) return;
        if (selectedJobTags.indexOf(cleanJob) === -1) {
          selectedJobTags.push(cleanJob);
        }
      });

      isNewSelected = urlNew;
      isRemoteSelected = urlRemote;
      isAtHomeSelected = urlAtHome;

      var filtersStr = buildFiltersStringFromJobsAndBooleans();
      helper.setQueryParameter("filters", filtersStr);

      if (geo) {
        var parts = geo.split(",");
        var lat = parseFloat(parts[0]);
        var lng = parseFloat(parts[1]);
        if (!isNaN(lat) && !isNaN(lng)) {
          var bounds = geobox.split(",").map(parseFloat);
          currentGeoFilter = {
            lat: lat,
            lng: lng,
            label: geolabel ? decodeURIComponent(geolabel) : "",
            bounds: bounds.length === 4 && bounds.every(isFinite) ? bounds : null
          };
          setGeoParams(helper, currentGeoFilter);
          syncMapsFields(currentGeoFilter.label, true);
        }
      }

      helper.search();
    }

    window.applyGeoFilterFromMaps = applyGeoFilterFromMaps;
  }

  initAlgolia();
});
