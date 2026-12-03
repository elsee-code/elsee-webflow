# Garde-fous Elsee pour les animations GSAP (D127)

Ce fichier n'existe pas en amont (`greensock/gsap-skills`). Il porte les règles de la plateforme pour
les trois skills `gsap-core`, `gsap-scrolltrigger` et `gsap-performance`. Il s'applique avant tout conseil
et avant toute ligne de code d'animation. Source : `dev_ops:decisions/D127-skills-gsap-animation-du-site.md`.

## 1. Qui décide de l'animation

Les skills GSAP disent **comment** écrire une animation, pas **laquelle** faire. D21 § 6 : « Aucun skill ni
plugin de conseil UI : les maquettes fournies sont la seule source de design. » L'élément animé, le
mouvement, la durée et le moment viennent d'une maquette ou d'une demande écrite de l'humain.

Une session qui voit une animation utile la **propose** sous forme de liste (élément, mouvement, page) et
attend le choix de l'humain avant d'écrire le code. Elle n'en ajoute aucune de son propre chef.

## 2. Les règles de performance

Elles tiennent le coût d'une page animée à quelques dizaines de kilo-octets et à rien de visible sur les
Core Web Vitals. Un écart se déclare dans la PR, jamais en silence.

1. **GSAP se charge seulement sur les pages qui animent**, jamais dans `webflow/site/head.html` ni
   `webflow/site/footer.html` (toutes les pages).
2. **Rien de visible au chargement ne démarre caché.** Le titre, l'image ou le bloc du haut de page
   n'entre pas en fondu ni en glissé : c'est l'élément mesuré par le LCP. On anime ce qui arrive en
   défilant.
3. **N'animer que `transform` et `opacity`** (`x`, `y`, `scale`, `rotation`, `autoAlpha`). Jamais `width`,
   `height`, `top`, `left`, `margin` ni `padding`.
4. **Rien ne pousse la mise en page.** Un élément animé garde sa place pendant et après l'animation ; un
   bloc épinglé (`pin`) se teste à la souris et au doigt, sur mobile, avant la PR. Un `pin` est une
   exception à justifier, pas un réglage par défaut.
5. **`prefers-reduced-motion` est respecté** par `gsap.matchMedia()` : en mouvement réduit, aucune
   animation, l'élément est directement à son état final. Comme `menu-principal.js` et
   `bandeau-freemium.js` le font déjà.
6. **Le contenu reste lisible si GSAP ne charge pas.** Aucun CSS ne cache un élément en attendant
   l'animation : seul le script le masque, au moment où il démarre (`gsap.from`, `autoAlpha`). Sans
   jsDelivr, la page s'affiche statique.
7. **Pas deux moteurs sur le même élément.** Un élément qui porte déjà une Interaction Webflow ne reçoit
   pas d'animation GSAP du dépôt : les deux écrivent `transform` et se contredisent.
8. **Mesurer avant et après.** PageSpeed Insights, mobile, sur la page publiée, avant le collage et
   après : LCP, CLS et INP ne se dégradent pas au-delà du bruit de mesure. Les chiffres vont dans la
   PR ; une page qui se dégrade revient au kit du commit précédent.

## 3. Charger GSAP sur `www.elsee.care` (`elsee-webflow`)

Même forme que les bibliothèques déjà chargées (Algolia, InstantSearch) : version exacte, `integrity`,
`crossorigin`, et `defer` pour garder l'ordre d'exécution sans bloquer l'affichage (invariant 6 du dépôt).
GSAP d'abord, ScrollTrigger ensuite, le script du dépôt en dernier, dans le `footer.html` de la page.

```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/gsap.min.js" integrity="sha384-3vCAhD+a3BOliP3QqjQINn6ZWiZxoqu0WFxX5ZQZgqekDZuSb1mJBrrLMmu94H8f" crossorigin="anonymous" defer></script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.1/dist/ScrollTrigger.min.js" integrity="sha384-H2WL1iy/jKQQ7MTHU2hskZKNHTYWWD/KgKE1vCNnaWY8An2ESTh23KN/fTp8XS3j" crossorigin="anonymous" defer></script>
```

Poids relevé le 2026-12-02 : 28,4 Ko et 18,0 Ko compressés (gzip), 46 Ko pour les deux. Une montée de
version recalcule les deux empreintes (`openssl dgst -sha384 -binary <fichier> | openssl base64 -A`) et
change la version dans tous les emplacements qui la chargent.

Ne pas activer en plus un chargement de GSAP pour tout le site depuis les réglages Webflow : la règle 1
tomberait, et la page chargerait deux copies de la bibliothèque.

## 4. Ce que les skills amont renvoient ailleurs

`gsap-core` et `gsap-scrolltrigger` citent `gsap-timeline`, `gsap-react`, `gsap-plugins`, `gsap-utils` et
`gsap-frameworks`. Ces skills ne sont pas installés (D127). Un besoin réel passe par `find-skills` et un
amendement de la fiche. `ScrollSmoother` (défilement lissé) n'est pas retenu : il prend la main sur le
défilement natif de toute la page.
