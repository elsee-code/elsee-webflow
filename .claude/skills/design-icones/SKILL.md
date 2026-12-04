---
name: design-icones
description: Trouver, créer, décliner ou retoucher un visuel Elsee — icône, pictogramme, illustration 3D (collection en trait 24 px, plume sur galet 48 px, 3D 96 px), planche d'icônes, composants d'icônes dans Figma, ou image générée par IA — en piochant d'abord dans le fichier Figma « Banque média - claude ». À charger dès qu'une demande parle d'icône, de picto, d'illustration, de visuel, d'image IA, de galet, de pastille, de planche d'icônes ou de déclinaison, et dès qu'un autre skill (elsee-design, session-dev) a besoin d'une illustration pour un écran, avant de dessiner ou de générer quoi que ce soit.
---

# design-icones — produire une icône Elsee au niveau de la collection

Forme opposable de la décision
[`dev_ops:decisions/D121-referentiel-icones-et-skill-design-icones.md`](https://github.com/elsee-code/dev_ops/blob/main/decisions/D121-referentiel-icones-et-skill-design-icones.md).
La source de ce fichier est `dev_ops:claude/common/skills/design-icones/SKILL.md` ; la copie dans
`.claude/skills/` d'un dépôt ne se modifie pas sur place, elle se resynchronise (`dev_ops:claude/sync-stack.sh`).

## La Banque média : toujours piocher là d'abord

Le fichier Figma **« Banque média - claude »**, <https://www.figma.com/design/hN2pIocBeJCVENXLG0tJiC>, est la
source de tous les visuels Elsee : le système d'icônes, les illustrations 3D, les écrans de l'app et leurs
intégrations mobiles, les images générées par IA. Ses pages, dans l'ordre du panneau de gauche :

| Rubrique | Pages |
|---|---|
| — | **Cover** (la miniature du fichier dans l'accueil Figma) |
| ICÔNES & ILLUSTRATIONS | **Triptyque**, **Icons24**, **Icons48**, **Illu** |
| APP MOBILE | **Mobile** (gabarits et écrans intégrés) |
| SITE WEB | **Mega-menu — gabarit**, **Mega-menu** |
| IMAGES GÉNÉRÉES | **Images IA** |

1. **Chercher d'abord dans la banque.** Une icône ou une illustration qui existe se pose en **instance** de
   son composant (`Icône 24/<Nom>`, `Icône 48/<Nom>`, `Illustration/<Nom>`, `Triptyque/<Nom>`), jamais en
   copie détachée ni en nouvelle génération. Une image IA déjà faite se reprend depuis la page Images IA.
   Dire ce qui a été repris, et d'où.
2. **Créer seulement si rien ne convient**, et le dire. Une icône ou une illustration 3D suit l'ordre de
   travail ci-dessous. Une **image générée par IA** (photo d'ambiance, visuel d'écran, fond) se fait au
   besoin, avec `generate_image` du MCP Figma, directement dans la page **Images IA** : un cadre nommé
   `IA/<sujet>`, et sous l'image un texte avec le prompt, le modèle et la date. Annoncer les crédits
   consommés, comme pour la 3D.
3. **Ce qu'une image IA ne montre jamais** : le logo Elsee (règle du logo, plus bas), une vraie personne
   reconnaissable, une membre ou un avis présentés comme réels, une scène médicale. Les règles de marque
   d'`elsee-design` s'appliquent : photos chaleureuses en lumière naturelle, couleurs Elsee.
4. **Ce qui est créé rejoint la banque** : composant dans la bonne page pour une icône ou une 3D, cadre dans
   Images IA pour une image générée. La prochaine session le trouvera.
5. **Appelé par un autre skill** (`elsee-design` pour un écran, `session-dev` pour une intégration) : rendre le
   lien du nœud Figma et, si l'écran est en code, le fichier exporté. Le skill appelant pose le visuel ; celui-ci
   ne dessine pas l'écran.

## Avant de dessiner

1. **Lire le référentiel** dans `dev_ops:design/icones/` : [`README.md`](https://github.com/elsee-code/dev_ops/blob/main/design/icones/README.md)
   (le style, les formats, Figma) puis [`methode.md`](https://github.com/elsee-code/dev_ops/blob/main/design/icones/methode.md)
   (les étapes, les refus déjà essuyés, les pièges). Si `dev_ops` est rattaché, les lire sur le disque
   (`/home/user/dev_ops/design/icones/`). Sur claude.ai (Claude Design compris), ils sont dans le dossier
   `references/` de ce skill, avec `prompts-3d.md`, `icones.json`, `interface.json` et `app.md` (le README
   de `design/app/`). Sinon, par le lien.
2. **Chercher si l'icône existe** dans `design/icones/sources/icones.json` (55 thèmes au 2026-12-02). Une
   icône existante se reprend, et se dit reprise.

## Les règles qui ne bougent pas

- **Un thème = un triptyque** : trait 24 px (1,5, `round`, `currentColor`), plume 48 px sur galet vert
  `#DDEDC8`, jaune `#FBEAB5` ou rose `#F9D8D2`, 3D 96 px mate et douce. Les trois racontent la même chose.
- **Organique, pas géométrique**, lisible à 24 px, encre `#0D3328`, couleurs Elsee sur fond clair seulement.
- **La feuille Elsee n'est jamais un décor** ; une image positive (jamais canne, fragilité) ; jamais un objet
  que l'offre ne rembourse pas (pas de lunettes) ; un sujet direct plutôt qu'un symbole indirect.
- **3D : jamais de pâte à modeler, jamais de jouet**, prompt commun de `sources/prompts-3d.md` recopié tel quel.
- **Jamais de logo redessiné par l'IA** : son tracé exact, copié du vecteur.
- **Illustrations de l'app** (téléphones) : règles et outils dans `dev_ops:design/app/README.md`, écran jamais généré.
- **Icônes d'interface** (menu, fermer…) : droites et géométriques, 24 px seulement, dans `sources/interface.json`.

## L'ordre de travail

1. Trait 24 px dessiné à la main en SVG, sans crédits ; au plus deux variantes, avec une recommandation.
2. Contrôle avec `design/icones/outils/apercu.js` (en grand et à taille réelle) avant de montrer.
3. Montrer une image, attendre le choix, appliquer sans reformuler.
4. Plume 48 px : entrée dans `sources/icones.json` (galet tiré par `outils/galet.py`), puis `outils/generer.py`.
5. **3D seulement après validation des SVG** : `generate_image` du MCP Figma, une génération par thème,
   détourage `outils/detoure.py`, contrôle à côté de deux 3D de la série ; annoncer les crédits consommés.
6. Livrer partout : fichiers dans `design/icones/bibliotheque/`, zip, Figma (pages Icons24, Icons48, Illu,
   Triptyque de la Banque média, couleurs liées aux variables `icone/encre` et `icone/galet/*`).

## Ce qui n'est pas ce skill

- **Le design d'un écran** : les maquettes fournies restent la seule source (D21 § 6). Les écrans de la page
  Mobile se dessinent avec `elsee-design`, d'après leur maquette ; ce skill leur fournit icônes, illustrations
  et images, il ne dessine pas l'écran.
- **Écrire dans un dépôt applicatif** : poser une icône dans `webapp`, `elsee-webflow` ou le Studio est une
  demande de dev, traitée par `session-dev`.
- **Modifier `design/icones/`** (ajouter un thème, changer un réglage) : c'est une PR `dev_ops`, comme le reste.
