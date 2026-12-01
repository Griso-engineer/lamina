/* Cas de contrôle de l'index de la bibliothèque (js/library-index.js), sur des produits réels de
   data/igsdb-library.json. Partagés par tests.html et tests/library-index.test.mjs.
   NORM : [id IGSDB, nom, type, fabricant normalisé, famille]. */
(function (root) {
  'use strict';
  const NORM = [
    [4610, 'SGG PLANITHERM ONE 4mm', 'couche-basse-emissivite', 'Saint-Gobain', 'PLANITHERM ONE'],
    [4266, 'SGG COOL-LITE SKN 776 II 8mm', 'couche-controle-solaire', 'Saint-Gobain', 'COOL-LITE SKN 176 II'],
    [9569, 'SGG DIAMANT 6mm', 'verre-extra-clair', 'Saint-Gobain', 'DIAMANT'],
    [9576, 'SGG PLANICLEAR 4mm', 'verre-clair', 'Saint-Gobain', 'PLANICLEAR'],
    [9598, 'SGG PARSOL BRONZE 10mm', 'verre-teinte', 'Saint-Gobain', 'PARSOL BRONZE'],
    [4652, 'SGG BIOCLEAN + 6mm', 'autre', 'Saint-Gobain', 'BIOCLEAN+'],
    [2994, 'ClimaGuard Premium2 on Float ExtraClear 4mm', 'couche-basse-emissivite', 'Guardian', 'ClimaGuard Premium2'],
    [3080, 'SunGuard SN 70/37 HT on Float ExtraClear 4mm', 'couche-controle-solaire', 'Guardian', 'SunGuard SN 70/37 HT'],
    [9403, 'Float UltraClear 6mm', 'verre-extra-clair', 'Guardian', 'Float UltraClear'],
    [2004, 'iplus 1.0 4 mm', 'couche-basse-emissivite', 'AGC', 'iplus 1.0'],
    [2735, 'Stopray Ultraselect 51/23 6mm Clearvision', 'couche-controle-solaire', 'AGC', 'Stopray Ultraselect 51/23'],
    [9212, 'Planibel Clearvision 10 mm', 'verre-extra-clair', 'AGC', 'Planibel Clearvision'],
    [3529, 'SUPERSELEKT 70/33 T on Clear EUROFLOAT 6 mm', 'couche-controle-solaire', 'Glas Trösch', 'SUPERSELEKT 70/33 T'],
    [9470, 'Clear EUROFLOAT 5 mm', 'verre-clair', 'Glas Trösch', 'Clear EUROFLOAT'],
    [1949, 'K Glass N 3mm', 'couche-basse-emissivite', 'Pilkington', 'K Glass N'],
    [9205, '10mm Optifloat Grey', 'verre-teinte', 'Pilkington', 'Optifloat Grey'],
    [3333, 'arcon sunbelt A71 on float4', 'couche-controle-solaire', 'arcon', 'arcon sunbelt A71'],
    [9450, 'low-iron6', 'verre-extra-clair', 'arcon', 'low-iron'],
    [4839, 'Sisecam Prosol T 60 One 6mm', 'couche-controle-solaire', 'Şişecam', 'Sisecam Prosol T 60 One'],   // correction manuelle (data/library-overrides.json)
    [8993, 'Generic Polycarbonate 12', 'autre', 'Générique (LBNL)', 'Generic Polycarbonate']
  ];
  /* Recherche : requête → motif du nom attendu en tête (et types admis éventuels). */
  const SEARCH = [
    ['planitherm one', /^SGG PLANITHERM ONE \d/],
    ['skn176', /COOL-LITE SKN 176/],
    ['cool lite', /COOL-LITE/],
    ['extra clair', /extra-clair/i],
    ['44.2', /^Feuilleté 44\.2/],
    ['planiterm', /PLANITHERM/],                       // faute de frappe
    ['planitherm one 4 mm', /^SGG PLANITHERM ONE 4mm$/],
    ['climaguard premium2', /^ClimaGuard Premium2 /]
  ];
  /* Filtres : type + fabricant + plage de τv → compte attendu (vérifié aussi par un comptage direct). */
  const FILTERS = [
    [{ type: ['couche-controle-solaire'], maker: ['Saint-Gobain'], tauV: [0.6, 0.7] }, 45],
    [{ type: ['couche-basse-emissivite'], maker: ['Guardian'] }, null],
    [{ type: ['verre-extra-clair', 'verre-clair'], tauV: [0.9, 1] }, null]
  ];
  const api = { NORM, SEARCH, FILTERS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LaminaLibCases = api;
})(typeof window !== 'undefined' ? window : null);
