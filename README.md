# Lamina — calcul des vitrages (Tracés)

*Lamina* : la feuille, la lame — le verre plat et ses plis de feuilleté.

Application web statique qui regroupe des calculs de vitrages. Même présentation et même mode d'emploi que
Firmitas (onglets de calcul, projets dans le navigateur, fiche NDC en PDF ou Word), thème bleu-gris.

## Onglets

- **Pré-dimensionnement** : vitrage rectangulaire chargé normalement à son plan. On définit d'abord les appuis et
  les dimensions (hors épaisseur, vue en élévation), puis un tableau de cas de charge : une ligne par cas, ELU
  (contrainte ≤ f_g;d) ou ELS (flèche), pression uniforme, charge linéique ou ponctuelle, épaisseur équivalente h
  et résistance f_g;d saisies (reprises des onglets Épaisseur équivalente et Résistance).
  - *Plaques* appuyées sur 4, 3 ou 2 côtés adjacents (appuis simples, encastrements, bords libres) :
    W. C. Young & R. G. Budynas, *Roark's Formulas for Stress and Strain*, tableau 11.4, coefficients α, β, γ
    interpolés en a/b (reprise de l'onglet Plaques de Firmitas) ; pression uniforme, variable ou concentrée.
  - *Bandes et consoles* tenues sur 1 ou 2 côtés opposés (appuis simples, encastré–appuyé, bi-encastré,
    console) : statique de poutre de largeur unité, pression uniforme, charge linéique parallèle aux appuis
    (main courante) ou charge ponctuelle en position quelconque, avec largeur participante b_eff ;
    rigidité de poutre E·h³/12 ou de plaque E·h³/12(1 − ν²) ; flèche par intégration exacte.
  - *Flèche* : critère FD P78-468 § 10.5 (4 côtés : min(a, b)/60 ≤ 30 mm ; 2 ou 3 côtés : b/100 ou b/150 en
    vitrage isolant, ≤ 50 mm) ou limite et plafond saisis par ligne ; ν = 0,23 par défaut.
  - *Visualisation* d'un cas choisi, en vue 3D orientable (glisser, molette, double-clic ; js/view3d.js) : ELU —
    contrainte principale maximale sur la déformée (bleu → rouge) et répartition sur l'épaisseur ; ELS — déformée
    hors plan. Plaques : méthode de
    Ritz (plaque de Kirchhoff, js/plate-ritz.js, recoupée avec Roark) ; bandes et consoles : solution de poutre.
  - Les calculs enregistrés avec l'ancien onglet « Roark » sont convertis (h et f_g;d recalculés par ligne).
- **Résistance** : f_g;d pour toutes les durées de charge (tableau 25 de FD P78-468, tableau A.3 de NF EN 19100-1
  pour les charges d'exploitation, d'entretien et de foule sur garde-corps, et durées cumulées) et tous
  les traitements (recuit, durci, trempé, trempé chimiquement) ; coefficients γ au choix FD P78-468 (France,
  1,5 / 1,5, par défaut) ou NF EN 16612 (1,8 / 1,2) ; k_sp selon la surface, k_e (verre recuit seulement selon
  FD P78-468), k_v.
- **Épaisseur équivalente** : verre feuilleté de n plis, intercalaires d'épaisseurs différentes ; NF EN 16612 annexe D avec ω
  par cas de charge selon FD P78-468 tableau 32 (PVB/EVA, PVB acoustique, gel) ou DTA 6/15-2253_V5 (SentryGlas®,
  SentryGlas® Xtra™), ou ω saisis ; distances h_m depuis le plan de symétrie du feuilleté (NF EN 16612) ; cas
  dédoublés verre extérieur / intérieur quand ω dépend de la position dans un vitrage isolant ; méthode EET de l'EN 19100-2 annexe A (η à partir de G et Ψ, ω équivalent).
  Reprise du classeur « Effective Thickness - prEN16612-2017 - LG », conforme à l'annexe D.
- **Build-Up** : composition d'un vitrage élément par élément et températures des verres et des lames sous
  rayonnement solaire.
  - Saisie : une ligne par élément (boutons ⊕), de l'extérieur vers l'intérieur : verre (clair ou extra-clair,
    épaisseur), intercalaire (PVB, PVB acoustique, SentryGlas, SentryGlas Xtra, EVA, épaisseur), couche
    (basse émissivité ou contrôle solaire ; valeurs du verre à couche saisies depuis la fiche fabricant, ou
    produit de la bibliothèque locale) ou lame (air, argon, krypton ; remplissage conventionnel 90 %,
    indiqué dans les hypothèses). Contrôle de l'ordre des éléments, numéro de face des couches.
  - Propriétés optiques des composants calculées à partir des éléments (js/glazing-optics.js, valeurs intégrées) :
    réflexion 4,4 % par interface air / verre, absorption exponentielle (verres calés sur les fiches Euroglas
    EUROFLOAT et EUROWHITE NG, intercalaire sur un 44.2 clair Guardian à τ_e = 0,76), réflexions multiples ;
    couche représentée par un film déduit des valeurs du verre à couche sur sa feuille porteuse.
  - Moteur NF P 78-470 (2015) § 6 à 9 : absorptions effectives (éq. 3-8 ; dénominateur de l'éq. 5 sous sa forme
    physique, la forme imprimée étant une coquille), émissivité corrigée (éq. 9), lames h_s = h_g + h_r
    (éq. 10-15), gaz de l'annexe A (identiques à la NF EN 673:2024) et mélanges par fractions volumiques
    (NF EN 673 éq. 10), h_e et h_i (éq. 18-21), bilan éq. 22-26, convergence au 1/100 de degré.
  - Conditions : conventionnelles § 6.2.2 (35 / 25 °C, 800 W/m², vertical), réelles § 6.2.1 (Cahier CSTB 3242)
    ou personnalisées ; inclinaison (A et n interpolés, h_ce / h_ci à 9 / 2,5 sous 60°).
  - Affichage « Températures » : échelle bleu → rouge, profil T_ext → faces → T_int, T_m des lames, légende et
    bandeau des conditions ; export SVG et PNG ; fiche NDC.
  - Limites : régime permanent, valeurs intégrées (écarts de plusieurs degrés possibles avec le calcul spectral),
    verre isotherme (option « conduction dans le verre », hors norme) ; doubles et triples vitrages ; pas de
    stores (NF P 78-477-1) ; pas encore de Ug, g, τ_v (EN 673, EN 410), de verres teintés ni d'import IGDB.
  - Bibliothèque de produits : `data/igsdb-library.json` (verres et verres à couche des verriers européens et
    verres génériques du LBNL, ≈ 1 400 produits, extraits de l'IGSDB), chargée à la demande à la première ouverture
    du sélecteur de produits ; `data/igsdb-library.meta.json` donne le nombre de produits et la version de la base.
    Données : LBNL IGDB, licence [CC BY-ND 4.0](https://windows.lbl.gov/igdb-license) — sous-ensemble des
    enregistrements, valeurs non modifiées ; l'interprétation (face de la couche, verre extra-clair, ε hémisphérique
    → ε_n, absorption d'un verre déduite de son τ_e) est faite par Lamina au chargement. Valeurs intégrées calculées
    par l'IGSDB selon la méthode NFRC (et non NF EN 410). Produits personnels : import d'un .json (format Lamina ou
    IGSDB), conservés dans le navigateur et affichés à part (« mes produits »), sans modifier la bibliothèque publiée.
  - Recherche dans la bibliothèque (`js/library-index.js`, module pur testé sous Node) : à chaque produit, Lamina
    ajoute un type normalisé (verre clair, extra-clair, teinté, couche basse émissivité, couche de contrôle solaire,
    feuilleté, intercalaire, autre), un fabricant regroupé (AGC, Guardian, Saint-Gobain…), une famille commerciale
    (nom de couche sans épaisseur ni substrat, nom commercial chez AGC) et un texte de recherche avec synonymes ; les
    valeurs mesurées ne sont jamais modifiées. Corrections manuelles : `data/library-overrides.json`.
    Recherche tolérante (préfixes, ordre libre, une faute de frappe ; famille exacte > début de nom > contenu > approché).
  - Saisie : la cellule « Type / produit » de chaque ligne est un champ avec suggestions (`js/product-field.js`,
    combobox ARIA, ↑ ↓ Entrée Échap), filtré selon la nature de la ligne (verre : substrats, verres revêtus et
    feuilletés génériques à déplier ; couche : couches ; intercalaire ; lame : gaz), avec favoris ★ et produits
    récents (navigateur). Un verre revêtu choisi sur une ligne « Verre » pose le substrat et la couche côté lame.
  - Panneau « Parcourir… » (`js/browse-panel.js`) : recherche, filtres avec comptes (type, fabricant, épaisseur, face
    revêtue, origine dont « mes produits »), curseurs τ_v, τ_e, ε avec histogramme, pastilles de filtres actifs,
    résultats triables regroupés par famille (plages de valeurs, variantes dépliables), fiche détail (valeurs, source,
    licence, courbe spectrale si publiée) et comparaison de 2 à 4 produits. Ouverture ≈ 50 ms, filtrage < 10 ms.
  - Spectres : non publiés par défaut (≈ 75 ko par produit, ≈ 106 Mo pour la bibliothèque, non réductibles sous
    CC BY-ND) ; `tools/igsdb-extract.ps1 -Spectra [-SpectraIds 4610,2994]` les extrait dans `data/spectra/` avec un
    index, et le panneau les affiche alors (T, R avant, R arrière de 300 à 2 500 nm). Captures : `docs/captures/`.
  - Indépendant du Joint de scellement : seuls des modules JS purs sont partagés.
  - Validation : 8 cas de la NF P 78-470 annexe C (moteur thermique, ± 1 °C ; α_e ± 0,0005), modèle optique
    recoupé avec les fiches citées, dans `tests.html` et `tests/thermal.test.mjs`.
- **Joint de scellement** : effort de traction dans le joint de scellement d'un vitrage isolant double ou triple
  sous l'effet de la température de lame et de l'altitude, comparé aux seuils français.
  - Composition : une ligne par élément (feuille de verre, intercalaire de feuilleté avec son type, lame), boutons ⊕
    pour ajouter ou insérer ; contrôle de l'ordre des éléments ; double ou triple vitrage déduit des lames.
  - Coupe : détail du bord supérieur à l'échelle (intercalaire de bord et joint de scellement sur h_b), pression
    résiduelle et état du joint (tendu / comprimé) ; h_b (10 mm, NF P 78-470) dans les paramètres avancés.
  - Méthode NF P 78-470 (2015) : pression de lame par la loi des gaz parfaits non linéarisée (double : racine
    du trinôme, éq. 37-43 ; triple : Newton 2 × 2, § 10.2), plaque appuyée sur 4 côtés (coefficients α, γ, δ de
    Timoshenko), réaction au milieu du grand côté R = δ·A·Δp (éq. 69-71) ; feuilletés avec ω = 0.
  - Températures : forfaitaires FD P 78-468 tableaux 12-13 (DV1, DV2, TV1, TV2, avec contrôle de l'écart
    d'altitude), températures des verres saisies ou température de lame saisie.
  - Seuils : 1,12 N/mm (FD P 78-468 B.3.2, VI en feuillure) ; 0,95 N/mm pour les types B et C (CEKAL) ; ou saisi.
  - VEC : hauteur de mastic d'un double vitrage, FD P 78-468 annexe C, partage NF EN 16612 tableau C.1,
    combinaison BV8 ; collage structurel sur le verre extérieur : minimum de 6 mm.
  - Limites : élasticité linéaire, joint infiniment raide, verres plats (bombés : éléments finis), pas de bilan
    thermique intégré (EN 410 / EN 673), triples vitrages VEC non couverts ; E = 70 GPa et ν = 0,20 (NF P 78-470,
    CEKAL), modifiables.
  - Validation : 14 cas de la NF P 78-470 annexe C et des essais CEKAL (± 0,02 N/mm, § 11.3) et abaque CEKAL
    Pvi 013js09 (169 cases), dans `tests.html` et `tests/igu-seal.test.mjs` (`node --test tests/`).
- **Projets** : enregistrement dans le navigateur (localStorage), export / import .json, fiches NDC du projet.

## Classeurs d'origine et contre-vérification

- « Glass behaviour under different restraints.xlsx » : formules de Roark (4 côtés) et de poutre (2 côtés, console).
  Anomalies corrigées : moment de la console sous pression (q·a·b²/2 au lieu de q·b·a²/2, contrainte
  sous-estimée d'un facteur a/b) ; encastré–appuyé sous charge ponctuelle ou linéique (seul le moment
  d'encastrement retenu, flèche sous la charge au lieu de la flèche maximale) ; flèche limite sur le grand
  côté ; E codé en dur ; charge ponctuelle répartie sur toute la largeur.
- « Glass Strength Spreadsheet.xlsx » : f_g;d prEN 16612 (repris tel quel, k_e ajouté).
- « Effective Thickness - prEN16612-2017 - LG.xlsx » (copies Bureau et OneDrive, mêmes formules) : h_ef;w et
  h_ef;σ conformes à NF EN 16612 annexe D, distances depuis le plan de symétrie du feuilleté ; limité à un ω et
  une épaisseur d'intercalaire. Lamina : ω par cas de charge (FD P78-468, DTA), centre de gravité en option.

`tests.html` exécute les recoupements (classeurs, formules fermées de la RDM, cas limites du feuilleté).

## Lancer en local

```
powershell -ExecutionPolicy Bypass -File serve.ps1
```

Avant chaque publication : `sh stamp.sh` (suffixe ?v=empreinte sur les scripts et la feuille de style).

## Hors champ (à ce stade)

Double vitrage (partage des charges, lame de gaz), stabilité des verres porteurs, choc, attaches et calages,
contraintes thermiques, effet membrane dans les vérifications.

## Mettre à jour la bibliothèque de produits (IGSDB)

1. Facultatif : définir le jeton IGSDB dans une variable d'environnement de la session PowerShell (il n'est
   écrit dans aucun fichier ; la liste publique v2 n'en demande pas aujourd'hui) :
   `$env:IGSDB_TOKEN = '…'` — et, pour interroger une autre adresse, `$env:IGSDB_URL = '…'`.
2. Lancer l'extraction depuis la racine du dépôt :
   `powershell -ExecutionPolicy Bypass -File tools/igsdb-extract.ps1` (option `-All` pour tous les fabricants).
   Le script écrit `data/igsdb-library.json` et `data/igsdb-library.meta.json` et signale un fichier de plus de 2 Mo.
3. Vérifier qu'aucun jeton n'apparaît dans les fichiers produits (`git diff`, recherche de `Token`), puis
   `sh stamp.sh`, commiter les deux fichiers JSON et publier.
