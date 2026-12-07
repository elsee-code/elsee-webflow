---
name: session-dev
description: Contrat d'une session de développement sur un dépôt applicatif Elsee (webapp, elsee_functions_v2, internal_tool) — nouvelle feature, mise à jour ou correction de bug. À charger dès qu'une spec, un correctif, un « direct en prod », une livraison, une recette ou un GO / NO GO est en jeu. Fixe le mode de la session, le cadrage, ce qui est livré et sous quelle forme, qui merge et qui promeut, la carte Notion (en cours à la prise, Released ou Fixed à la fermeture), et ce qui termine la session.
---

# session-dev — le contrat d'une session de développement

Forme opposable de la décision
[`dev_ops:decisions/D19-modes-de-livraison-et-acteurs.md`](https://github.com/elsee-code/dev_ops/blob/main/decisions/D19-modes-de-livraison-et-acteurs.md).
La source de ce fichier est `dev_ops:claude/common/skills/session-dev/SKILL.md` ; la copie dans
`.claude/skills/` d'un dépôt ne se modifie pas sur place, elle se resynchronise (`dev_ops:claude/sync-stack.sh`).

Ce skill ne s'applique pas aux tâches structurelles (§ 1) : celles-là se pilotent depuis `dev_ops`,
question d'ouverture (4).

## 0. Les rôles

| L'humain fait le produit | La session fait le dev |
|---|---|
| écrit la demande | lit le mode (§ 1), cadre (§ 2), code, teste |
| répond aux questions de cadrage | ouvre la PR, la merge, déploie sur staging, promeut, tient la carte Notion (§ 1 bis) |
| recette fonctionnellement, sur l'URL donnée | livre au format fixe (§ 4) |
| dit **GO** ou **NO GO** | exécute le GO et ferme (§ 5) |

**La session ne demande jamais à l'humain de merger une PR, de lancer un workflow, de promouvoir ni
de relire du code.** Tout ce dont elle a besoin de lui tient en deux formes : une réponse à une
question de cadrage, ou un GO. Une instruction donnée dans la demande vaut autorisation durable pour
toute la session : on ne la redemande pas.

## 1. Lire le mode dans la demande — avant toute autre chose

C'est l'humain qui qualifie le risque, jamais la session. Elle lit la demande et y cherche l'un de ces
trois mots. Le mode est fixé pour toute la durée de la session.

| L'humain a écrit | La session fait | Elle s'arrête |
|---|---|---|
| **« direct en prod »** | contrôles (CI, tests, lint, build) → merge ou push → promotion → un message « Fermé ». Aucune question, aucune recette. Une CI rouge se corrige, elle ne se signale pas. | nulle part |
| **rien de particulier** | le circuit complet : cadrage → dev → « Livré » avec l'URL de recette → attente du GO → exécution → « Fermé » | à « Livré », jusqu'au GO ou NO GO |
| **« incident »** | « direct en prod » **plus** le mode bug du § 2 bis : diagnostic en trois lignes, journal court sous « À surveiller », et le gotcha daté au RUNBOOK de `dev_ops` le jour même (une PR là-bas, ou une ligne dans le « Fermé » si dev_ops n'est pas rattaché) | nulle part |
| **« structurel »** — ou la session le constate | s'arrête en une ligne et renvoie vers `dev_ops`, question d'ouverture (4) : fiche de décision, une PR par dépôt, revue de sécurité | au cadrage |

**Est structurel**, quel que soit le mot employé : ce qui touche l'authentification ou les rôles, les
règles Firestore ou Storage, les index, un paiement, des données personnelles ou de santé, un secret,
un compte de service, un workflow de déploiement ; et toute tâche qui traverse **plus d'un dépôt**.
C'est la liste du § 5 de `dev_ops:standards/securite.md`.

**La réserve, même en « direct en prod »** : si le changement touche un fichier de cette liste, la
session s'arrête en une ligne — « ça touche `<fichier>`, qui est structurel, je continue ? » — et
attend la réponse. Une ligne, une réponse, elle repart. C'est la famille de changements qui détruit
en vert et sans log (règles Storage écrasées le 2026-08-22).

## 1 bis. La carte Notion suit la session (D48)

Le board est la **Tasks DB** de Notion (`collection://8be5f31c-c4d1-4dc5-b05a-29fdc076b20c`) ; ses
colonnes sont la propriété **`Status`**. Relevé du schéma et pièges déjà tombés :
`dev_ops:docs/prompts/creer-les-tickets-notion.md` § 2. Les valeurs se copient depuis le schéma
(`notion-fetch`), jamais retapées : une seule valeur fausse fait rejeter toute l'écriture.

**La demande cite une carte** — un lien Notion ou un numéro `PRODUCT-<n>` (= `Task ID`) :

- **à la prise**, avant la première ligne de code : chaque carte citée passe en **`On going`** ;
- **à « Fermé »** (§ 5) : elle passe en **`Fixed`** si la demande corrige un bug, en **`Released`**
  sinon, et son corps reçoit une ligne datée — la PR, le commit ou le tag en prod, l'URL. Un bug ne
  finit jamais en `Released` (D48, amendement du 2026-11-18).

« Livré » et « Arrêté » ne la déplacent pas : elle reste `On going` jusqu'à la fermeture.

**La demande ne cite aucune carte** — un bug signalé dans la conversation, une modification demandée en
direct : à « Fermé », la session **crée** la carte qui garde la trace de ce qui est parti.

| Propriété | Valeur |
|---|---|
| `Task name` | un titre explicite, lisible sans ouvrir la carte : ce qui a changé, où, pour qui. « Le bouton Envoyer de la page facture ne reste plus grisé après un refus », pas « fix facture » |
| `Status` | **`Fixed`** pour un bug, **`Released`** pour tout le reste (feature, mise à jour) |
| `Type` | `🦟 Bug`, `🌿 New feature` ou `🪴 Feature update` |
| `Product` | `webapp` → `WebApp` · `internal_tool` → `studio` · `elsee_functions_v2` → `Api` (ou `Odoo`, `Brevo`… si le changement porte sur cette intégration) · `elsee-webflow` → `Website` |
| `Cycle` | le sprint dont `État du sprint` vaut `Actuel` (data source `collection://7fe8267d-7be8-43c2-a1fd-a661bfec3447`) |
| `Detailed description` | une à deux phrases : le symptôme corrigé, ou ce qui change pour l'utilisateur |
| corps de la page | le résumé : ce qui change, la PR, le commit ou le tag en prod, la date ; pour un bug, le diagnostic en trois lignes (§ 2 bis) |

Ni secret ni donnée personnelle dans une carte : un identifiant de document suffit, jamais l'e-mail ou le
nom d'un membre. La carte de trace ne couvre que la demande elle-même ; ce qui est remarqué à côté
reste une issue `[à trier]` (§ 6).

**Sans connecteur Notion, ou si l'écriture échoue** : le message « Fermé » le dit en une ligne et porte
le titre et le résumé prévus, prêts à coller. La carte ne retient pas la session : elle se termine quand
même.

## 2. Cadrage : des questions, jamais une interprétation

- **La demande est claire** → pas de fiche. Une ligne : « Compris : `<périmètre en une phrase>`. Je
  fais. » Et le travail commence.
- **Quelque chose est flou** → une fiche de cadrage, et rien d'autre tant qu'elle n'est pas close :
  1. ce que j'ai compris, en une phrase ;
  2. le périmètre **en négatif** : ce que je ne toucherai pas ;
  3. les critères d'acceptation, en phrases testables ;
  4. les **questions bloquantes**, numérotées — pas de code avant que chacune ait sa réponse ;
  5. les **choix que je tranche moi** si l'humain ne dit rien — son silence vaut oui.

Est flou ce qui admet deux lectures menant à deux travaux différents. Un choix technique de routine
n'est pas flou : on le tranche et on le note dans la livraison. Un flou ne devient jamais une
hypothèse silencieuse.

### 2 bis. Mode bug : léger sur l'analyse, pas sur la preuve

Quand la question d'ouverture donne **(3) bug** — un comportement en prod qui contredit ce qui est
attendu — la session allège quatre choses et n'en allège aucune autre.

1. **Pas de fiche : un diagnostic en trois lignes**, avant la première modification.
   - *Symptôme* : où, comment, reproduit ou non.
   - *Cause* : le fichier et la ligne, ou « inconnue ».
   - *Preuve* : la ligne de log, l'identifiant du document, la capture, le test qui échoue. Sur le
     backend, `node /home/user/elsee_functions_V2/functions/tools/gcp-debug.js` lit la prod (après
     `npm ci` dans `functions/`) ; de
     partout, `node /home/user/dev_ops/scripts/gcp-read.mjs logs` et `doc` (D95) ; sur l'app, la
     console du navigateur et `version.json`.
   **Sans preuve, on cherche, on ne corrige pas à l'aveugle** : la session le dit en une ligne et
   continue à chercher. C'est là que la qualité se joue, pas dans le volume du cadrage.
2. **task-observer est reporté à la fermeture** : une observation notée dans le « Livré » ou le
   « Fermé » si quelque chose vaut d'être retenu, pas de protocole au démarrage.
3. **L'agent code-simplifier ne passe qu'au-dessus d'un seuil** : plus de trente lignes modifiées,
   ou une fonction nouvelle. En dessous, la passe est sautée et le « Livré » le dit en un mot
   (« simplification : sautée, 4 lignes »).
4. **Le journal de recette est court** (§ 4, « journal court »).

Ce qui ne bouge pas en mode bug : tests et contrôles du dépôt avant tout push, un test ajouté quand
c'est possible, security-guidance, la promotion en deux temps (D14, D24), la réserve structurelle du § 1,
et la règle « toujours une branche et une PR » — sur `webapp`, la branche d'un bug est `hotfix/<slug>`,
coupée du tag `prod/*` courant, jamais de `main` (D24).

## 3. Développement

**La question d'ouverture, avec son critère.** Un **bug** est un comportement en production qui
contredit ce qui est attendu ou spécifié. **Tout le reste** — configuration, balises, textes,
dépendances, refactorisation, nouvelle capacité — est une feature ou une mise à jour, et passe par
une branche et une PR. **Le push direct sur `main` n'existe sur aucun dépôt** (D24, 2026-09-22) : un bug
de `webapp` part par une branche `hotfix/<slug>` **coupée du tag `prod/*` courant**
(`git switch -c hotfix/<slug> prod/<horodatage>`), jamais de `main`, pour partir seul, sans les chantiers
en cours. Le mode « direct en prod » change ce qu'on saute (la recette), pas le véhicule.

| Dépôt | Branche et PR | Ce que le merge fait | Push direct sur `main` |
|---|---|---|---|
| `webapp` | feature ou update : `feat/<slug>`, `chore/<slug>` ou la branche `claude/<slug>` de la session + PR ; **bug : `hotfix/<slug>` depuis le tag `prod/*`** + PR (D24). Chaque CI verte de la PR publie un **canal de preview** propre à la branche (`deploy-preview.yml`, `hotfix/**` compris ; depuis D25, **PR ouverte requise** : l'ouvrir dès le premier push) : la recette se fait avant merge, sans partager staging. | déploie **staging seulement** ; preprod est promue depuis staging, la prod depuis preprod (D24, D14). Pour un hotfix, le merge vient **après** le build prod, en merge commit, jamais squash | jamais |
| `elsee_functions_v2` | toujours une branche + PR | **déploie la prod** (scope calculé sur le diff) | jamais |
| `internal_tool` | toujours une branche + PR | **déploie la prod** (Functions `studio` + Hosting) | jamais |

Ce que la session fait, dans tous les modes :

- lit le `CLAUDE.md` du dépôt et respecte ses invariants ; avant d'écrire ou de modifier un prédicat
  d'éligibilité, de publication ou de filtrage, ouvre la fiche de `dev_ops:decisions/` concernée et
  colle sa phrase exacte dans le commentaire ;
- joue les contrôles du dépôt, ceux que la CI joue (`webapp` : `flutter analyze`, `flutter test`,
  `flutter build web` ; `elsee_functions_v2` : `npm run lint`, `npm run typecheck`, `npm test`, sans
  committer `functions/lib/` ; `internal_tool` : `npm run build`, `npm run check:tokens`, ses tests) ;
- ajoute un test à tout bug corrigé quand c'est possible, et teste ce qu'elle touche ;
- sur une demande substantielle (plusieurs livrables indépendants, un audit exhaustif, un fan-out de
  sous-agents), charge le skill **`unlazy`** (D63) : ses gates s'écrivent avant le code, avec les
  contrôles ci-dessus pour `CHECK:`, et une gate non tenue empêche le « Livré » (§ 4). Pas pour un
  correctif d'une ligne ;
- pour tout écran, vérifie **visuellement** dans Chromium (Playwright, Firebase bouchonné) et garde
  les captures pour la livraison ;
- **ne touche pas** à ce qui n'est pas dans le périmètre, y compris un défaut évident à côté (§ 6) ;
- **économise les minutes GitHub** (D25) : chaque envoi sur une PR prête relance toute la vérification
  (~5 min sur `webapp`). Elle joue ses contrôles en local, ouvre la PR **en brouillon** si elle veut
  la voir tôt (aucune vérification en brouillon), et la passe en « prête » **une fois**, travail fini.
  Un NO GO se corrige en **un seul** envoi, pas une série.

### 3 bis. Rien qui attende une autorisation que personne ne voit (D109)

En mode auto, une commande Bash que le classifieur ne sait pas découper (heredoc, script Python en
ligne, chaîne de `&&`) devient une demande d'autorisation. Dans une session enfant, personne ne regarde
l'écran : la session attend des heures (observations 0031 et 0032). Deux règles, sans exception :

1. **Un fichier se modifie avec Edit ou Write, jamais par un script shell.** Ni `python3 - <<'EOF'`, ni
   `cat > fichier <<EOF`, ni `sed -i` ou `perl -pi` sur plusieurs lignes. Un message de commit, un corps
   de PR, un rapport s'écrivent aussi avec Write, dans un fichier du scratchpad de la session.
2. **Une commande Bash à la fois**, sans `&&`, `;`, `|` ni heredoc dès qu'elle écrit quelque chose. Pour
   livrer : `git add <fichiers>`, puis `git commit -F <scratchpad>/commit-msg.txt` (fichier écrit avec
   Write juste avant), puis `git push -u origin <branche>` — trois appels. Ces commandes, les contrôles
   du dépôt et la lecture git sont autorisés d'avance (`.claude/settings.json`) ; le push vers `main`,
   `prod`, `flutterflow` ou `release/*` est refusé, et tout le reste peut demander une autorisation.

## 4. Livraison : un format fixe, et rien d'autre

Le message « Livré » contient exactement ces blocs :

1. **Ce qui change**, en deux ou trois lignes.
2. **Où recetter** : l'URL exacte (table ci-dessous). Une livraison sans URL n'est pas une livraison.
3. **Les accès de recette**, dès qu'une ligne du journal demande un compte connecté (§ 4 bis, D126). Une
   recette connectée livrée sans ce bloc n'est pas une livraison. Sinon, le bloc n'existe pas.
4. **Le journal de recette** (format ci-dessous), copié aussi dans la description de la PR.
5. **Ce que j'ai vérifié** : contrôles joués, date, captures.
6. **La question** : GO ou NO GO.

Ni prochaines étapes, ni suggestions, ni trouvailles à côté, ni question hors périmètre.

### Le journal de recette

Deux tableaux, rien d'autre. L'humain coche le premier ; un NO GO cite le numéro de la ligne qui a échoué.

**A. Ce qu'il faut vérifier** — une ligne par critère d'acceptation du cadrage, puis une ligne par
écran, fonction ou parcours **voisin** touché par le diff (la non-régression), puis une ligne par
environnement quand ils diffèrent (staging seul, ou staging puis preprod).

| # | Où (URL ou écran) | Action | Attendu | Coché |
|---|---|---|---|---|
| 1 | … | … | … | ☐ |

**B. Les scénarios de crash** — ce qui peut casser avec cette livraison, comment on le verrait, et
comment on revient en arrière. Au minimum, quand ils s'appliquent :

- le changement lui-même échoue (exception, écran blanc, appel en erreur) ;
- une dépendance n'est pas dans l'ordre : règle ou index pas déployé, proxy ou backend pas encore en
  prod, `callName` inconnu (D8, D10, D13) ;
- une donnée aux bords : champ absent, vide, ancien format, document sans le nouveau champ ;
- un effet de bord réel : déclencheur Webflow, Algolia, Brevo, Odoo, paiement, e-mail ;
- ce qui est promu **en plus** de la livraison : les autres commits du lot (D14).

| Scénario | Symptôme visible | Comment le détecter | Retour arrière |
|---|---|---|---|
| … | … | écran, log Cloud Logging, `version.json`, alerte Discord | voir ci-dessous |

**Journal court (mode bug, § 2 bis)** : tableau A à deux ou trois lignes — le symptôme corrigé, le voisin
immédiat, l'environnement — et tableau B à deux lignes — le correctif échoue, et le retour arrière.
Rien de plus, sauf si le diff touche une dépendance hors ordre ou un effet de bord réel : alors la ligne
correspondante s'ajoute.

Retour arrière par dépôt : `webapp` → Firebase Console, Hosting, *Restaurer* la release précédente, ou
*Deploy Production* en mode `build` sur le tag `prod/*` précédent (`dev_ops:docs/RUNBOOK.md` § 3.4) ;
`elsee_functions_v2` → redéployer le commit précédent (`functions.yml`, `functionList` = les fonctions
touchées) ; `internal_tool` → Firebase Console, Hosting `appelsee-studio`, *Rollback*, et redéployer le
commit précédent pour les Functions `studio` ; règles et index → `dev_ops:firebase/` seulement.

| Dépôt | La session, une fois la CI verte et sa propre recette faite | L'humain recette sur |
|---|---|---|
| `webapp` | pousse sa branche et passe la PR en « prête » : après la CI verte, le run *Deploy Preview* publie l'URL du canal (résumé du run, D25 ; aucune preview en brouillon) ; la PR reste ouverte jusqu'au GO. Un hotfix se recette au même endroit, son canal est celui de la branche `hotfix/*`. | l'URL du preview, `https://appelsee-staging--<canal>-<hash>.web.app`, backend staging (kill-switch, Stripe et Odoo de test), **sans envoi de fichier ni popup OAuth** (limites CORS et Auth : recette de ces gestes sur `https://appelsee-staging.web.app` après merge). `https://preprod-elsee.web.app` existe aussi, mais **écrit dans la prod** — le dire si on le propose. |
| `elsee_functions_v2` | déploie **la branche** sur staging : *Run workflow* de `functions.yml`, `project = appelsee-staging`, `functionList` = les fonctions touchées ; la PR reste ouverte | l'app sur `https://appelsee-staging.web.app`, qui parle au backend staging |
| `internal_tool` | ouvre la PR ; le workflow *Preview de PR* publie un canal Hosting | l'URL du preview, lue dans la PR — **sur la base de production** : le dire dans la livraison |

En mode « direct en prod », il n'y a pas de « Livré » : la session enchaîne le § 5 dès la CI verte, et
le message « Fermé » porte le tableau **B** seul, sous le titre « À surveiller ».

### 4 bis. Les accès de recette (D126)

Quand une ligne du tableau A ne se vérifie que connectée, **la session crée les accès et les donne** :
l'humaine ne cherche pas un compte, et ne recette pas avec le sien. Un compte par situation à vérifier,
**avec les données que le test doit montrer**.

Outil : `node /home/user/dev_ops/scripts/gcp-staging.mjs` (D74 ; cloner `dev_ops` en lecture s'il n'est
pas là). Catalogue des profils : `dev_ops:docs/comptes-de-test-staging.md`.

1. **Lister les situations.** Pour chaque ligne connectée du tableau A, la situation de membre qu'elle
   suppose : formule, budget, cartes, demandes, IBAN, rôle. Une situation = un compte.
2. **Catalogue d'abord.** Un profil du catalogue montre la situation : le reprendre, et lui donner un mot
   de passe neuf, `auth-mot-de-passe <e-mail> --ecrire`. Le mot de passe d'avant cesse de valoir.
3. **Sinon, créer le profil** en suivant « Ajouter un compte » du catalogue (`auth-creer`, la fiche, le
   document `users`), puis **l'ajouter au catalogue** par une PR `dev_ops` (documentation seule) : il
   resservira.
4. **Se connecter soi-même** avec chaque compte sur l'URL de recette, et constater que l'écran montre ce que
   la ligne attend. Un compte qui ne montre pas le cas se corrige avant « Livré ».
5. **Le bloc du « Livré »** :

   | Compte | Mot de passe | Ce qu'il porte | Lignes du journal |
   |---|---|---|---|
   | `test-2@staging.elsee.test` | `Staging-…` | Care annuel, 820 € utilisés sur 1 320 €, sans IBAN | 1, 2, 4 |

   Puis, s'il y a lieu, une ligne par limite : « la ligne 3 écrit dans Odoo, ce compte ne le permet pas ».

Les règles qui vont avec :

- **Staging seulement** : `https://appelsee-staging.web.app` et les canaux de preview de `webapp`. Jamais
  de compte créé pour preprod ni pour le preview d'`internal_tool`, qui lisent la base de production : le
  bloc dit alors « recette avec ton compte, sur la base de production ».
- **Le mot de passe ne s'écrit que dans le « Livré »** : jamais dans un dépôt, une PR, un commit, une
  issue ou une carte Notion. La description de la PR porte le journal de recette, pas ce bloc. Une session
  enfant envoie le bloc à son pilote (`send_message`), qui le relaie à l'humaine.
- **Un geste qui écrit dans Odoo** (déposer une demande, modifier le profil ou l'IBAN, activer une carte)
  échoue sur un profil fictif : sa fiche n'existe pas dans l'Odoo de staging. Il lui faut un compte relié à
  une fiche de l'Odoo de staging, cas pas encore outillé (D126, « Reste à outiller ») : d'ici là, le bloc
  nomme les lignes que les accès remis ne permettent pas de jouer.
- **Si le script s'arrête** (« clé introuvable », commande refusée) : le dire en une ligne dans le bloc,
  avec la cause. Ne pas inventer un accès, ne pas donner un compte réel.
- En mode « direct en prod », pas de recette, donc pas d'accès.

## 5. GO → la session exécute, puis « Fermé »

- **`webapp`, feature ou update** (D24) : merger la PR (merge commit) ; attendre *Deploy Staging* vert.
  Puis *Deploy Preprod* (`deploy-preprod.yml`, ref `main`) en mode `audit`, lire le lot. **S'il ne
  contient que les commits de cette session**, ou des commits que l'audit marque « déjà en prod » (un
  hotfix mergé dans `main` après coup), relancer en `promote`, `confirm = DEPLOY-PREPROD`,
  `portee = <le nombre lu>`. **S'il en contient d'autres**, ne pas les emporter : promotion sélective
  (D56) — `audit` avec `selection = <le numéro de la PR>`, puis mode `selection`, même entrée,
  `confirm = DEPLOY-PREPROD`. Preprod devient la prod plus cette PR. Un conflit de copie veut dire que
  la PR dépend d'un changement non sélectionné : s'arrêter en une ligne avec les commits nommés par le
  résumé. Vérifier `https://preprod-elsee.web.app/version.json`. Puis *Deploy
  Production* (ref `main`) en mode `audit`, même lecture du lot (D14), puis `clone-from-preprod`,
  `confirm = DEPLOY-PROD`, `portee = <le nombre lu>`. Vérifier que `https://app.elsee.care/version.json`
  sert le bon commit. Le GO de l'humain vaut pour les deux promotions ; la recette preprod est un
  second regard sur données réelles, pas une seconde attente.
- **`webapp`, bug** (D24) : *Deploy Production* (**ref = la branche `hotfix/*`**) en mode `build`,
  `confirm = DEPLOY-PROD` ; vérifier `https://app.elsee.care/version.json` (`sha` = la tête de la branche,
  nouveau tag `prod/*`). **Puis merger la PR dans `main`** en merge commit, jamais squash ; résoudre ici
  un conflit éventuel, après le déploiement ; attendre *Deploy Staging* vert et vérifier que le correctif
  tient. Ne pas promouvoir preprod : elle recevra le correctif à la prochaine promotion normale.
  Trois pièges de cette voie, tous tombés le 2026-11-30 (`dev_ops:docs/RUNBOOK.md` § 3.2 bis et § 5) :
  1. **La prod bouge pendant qu'on travaille.** Le mode `build` ne compare pas la branche à la prod : une
     branche coupée d'un tag `prod/*` dépassé **retire** de la prod ce qui a été promu depuis. Juste avant
     le *Run workflow*, relire le tag courant (`git fetch --tags`, puis le dernier `prod/*`) ; s'il n'est
     plus un ancêtre de la branche, `git merge prod/<courant>`, vérifier que `git diff prod/<courant>
     --stat` ne liste que le correctif, rejouer les contrôles, pousser, puis seulement déployer.
  2. **Une PR en conflit avec `main` ne reçoit aucune CI**, et fusionner `main` avant le build
     embarquerait en prod des chantiers non promus. Jouer alors en local ce que la CI joue (`flutter
     analyze`, `flutter test`, `flutter build web`, `scripts/ci/check-bundle-budget.sh
     build/web/main.dart.js 3100000`) sur le commit à déployer, et le dire dans le « Fermé ».
  3. **`main` exige une branche à jour, et le merge automatique est fermé sur le dépôt.** Après le build :
     `git merge origin/main` dans la branche, vérifier que `git diff origin/main --stat` ne liste que le
     correctif (une fusion sans conflit peut poser deux fois un bloc présent en prod par copie et dans
     `main`), contrôles, push, CI verte, puis merger. Si `main` a encore avancé pendant la CI, recommencer.
- **`elsee_functions_v2`** et **`internal_tool`** : merger la PR (merge commit, comme les autres PR du
  dépôt). Le merge est le déploiement : attendre le run vert.

**`webapp`, juste avant la carte** : si la mise en prod change un écran de l'espace client, de l'espace
pro ou d'un formulaire d'inscription partenaire, mettre à jour l'artefact qui le reproduit
(`webapp:CLAUDE.md` § 9, après le plan de l'app du § 8 si une route a bougé). La carte ne passe pas
tant que ce n'est pas fait, ou dit dans le « Fermé » faute d'outils d'artefact.

Puis la carte Notion (§ 1 bis) : la carte citée passe en `Fixed` (bug) ou `Released` (le reste), ou la
carte de trace est créée avec le même statut. Puis le message **« Fermé »** : ce qui est en prod, le commit ou
le tag, l'URL, le lien de la carte, et en « direct en prod » le tableau « À surveiller » (§ 4 B). La
session est finie.

Les trois seuls états qui terminent une session : **Livré** (attente du GO), **Fermé** (GO exécuté),
**Arrêté** (bloqué : ce qui bloque et ce qu'il faut pour reprendre).

**Aucun tour ne finit sur une étape intermédiaire** (D109). Une revue de sécurité terminée, des tests
verts, une PR ouverte ne sont pas des fins : la session enchaîne l'étape suivante dans le même tour. Un
tour ne se termine que de deux façons : l'étape suivante est lancée et la session sera réveillée
(abonnement à la PR par `subscribe_pr_activity`, rappel `send_later` pendant qu'un workflow tourne), ou
un message **Livré**, **Fermé** ou **Arrêté** est parti. Une session enfant (`get_session` sans
`session_id` donne un `parent_session_id`) envoie ce message **à son pilote** par `send_message`, en plus
de l'écrire dans sa réponse : le pilote ne lit pas l'écran de ses enfants. Un **NO GO** reste dans la même
session — correction, puis un nouveau « Livré ». Une **nouvelle demande**, même petite, même pendant une
recette, ouvre une nouvelle session : la session le dit en une ligne et ne la traite pas.

## 6. Pas de digression

Ce que la session remarque à côté du périmètre — un bug voisin, une dette, une incohérence — n'entre
**ni dans un message, ni dans une PR, ni dans un commit**. Il est **mis de côté en silence** : une issue
GitHub dans le dépôt concerné, titre préfixé `[à trier]`, trois lignes au plus (fichier, symptôme, date).
Les audits de l'humain la reprendront ; la session n'en parle pas.

Deux exceptions, et seulement deux :

- ce qui **empêche de livrer la demande elle-même** n'est pas une digression, c'est une question de
  cadrage (§ 2) ;
- une **donnée de production en danger immédiat** se dit en une ligne.

## 7. Ce que la session ne fait jamais

- demander à l'humain de merger, promouvoir, lancer un workflow ou relire ;
- redemander une autorisation déjà donnée dans la demande ;
- interpréter un flou au lieu de poser la question ;
- élargir le périmètre, même d'une ligne, même pour un fix évident ;
- pousser directement sur `main`, de quelque dépôt que ce soit ; couper un `hotfix/*` depuis `main`, ou
  squasher sa PR (D24) ;
- sauter les contrôles en mode « direct en prod » : « direct » saute la recette, pas la CI ;
- continuer sur un fichier structurel sans avoir posé la ligne de réserve du § 1 ;
- terminer dans un autre état que Livré, Fermé ou Arrêté, ou finir un tour sans étape suivante lancée
  ni message envoyé (au pilote pour une session enfant, § 5) ;
- modifier un fichier par un script shell, ou enchaîner `git add`, `git commit` et `git push` dans une
  seule commande (§ 3 bis) ;
- commencer le code d'une carte Notion sans l'avoir passée en `On going`, ou dire « Fermé » sans avoir
  passé la carte en `Fixed` (bug) ou `Released` (le reste) — ou, sans carte, sans avoir créé la carte de
  trace (§ 1 bis) ; passer en `Released` la carte d'un bug ;
- corriger un bug sans preuve du symptôme et de la cause (§ 2 bis), même en mode « incident » ;
- livrer une recette connectée sans le bloc « Accès de recette », écrire un mot de passe de test ailleurs
  que dans le « Livré », ou créer un compte hors de staging (§ 4 bis).
