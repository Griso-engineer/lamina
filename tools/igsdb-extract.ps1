# ==========================================================================
#  Lamina - extraction de la bibliotheque de verres et de verres a couche depuis l'IGSDB (LBNL).
#
#  Donnees : LBNL International Glazing Database (IGDB), licence CC BY-ND 4.0
#  (https://windows.lbl.gov/igdb-license) : partage autorise, en tout ou partie, avec attribution,
#  SANS modification. Le fichier produit est donc un sous-ensemble des enregistrements de l'API, champs
#  recopies tels quels (aucun arrondi, aucune conversion) ; l'interpretation est faite par Lamina au chargement.
#
#  Sorties : data/igsdb-library.json (produits) et data/igsdb-library.meta.json (version, nombre, licence).
#
#  Jeton : facultatif. S'il est defini dans la variable d'environnement IGSDB_TOKEN, il est envoye dans
#  l'en-tete HTTP "Authorization: Token ..." et n'est JAMAIS ecrit dans un fichier.
#  Adresse : variable IGSDB_URL, sinon la liste publique v2 ci-dessous.
#
#  Usage :  powershell -ExecutionPolicy Bypass -File tools/igsdb-extract.ps1 [-All] [-OutDir dossier]
#           -All : tous les fabricants (sinon verriers europeens et produits generiques du LBNL)
#           -Spectra [-SpectraIds 1234,5678] : donnees spectrales (data/spectra/<id>.json, ~75 ko par produit,
#           champs recopies sans modification) des produits extraits, ou des seuls identifiants IGSDB indiques.
# ==========================================================================
param([switch]$All, [string]$OutDir = "", [switch]$Spectra, [string]$SpectraIds = "")
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $OutDir) { $OutDir = Join-Path $root 'data' }
$url = $(if ($env:IGSDB_URL) { $env:IGSDB_URL } else { 'https://igsdb-v2.herokuapp.com/api/v2/products/?type=glazing' })
$makers = '^(AGC Glass Europe|arcon|Generic|Glas Tr.sch AG|Guardian Europe|Pilkington|Saint-Gobain Glass|Sisecam Flat Glass)$'   # verriers europeens + generiques LBNL
$fields = @('id', 'igdb_id', 'nfrc_id', 'igdb_database_version', 'name', 'manufacturer_name', 'subtype', 'appearance',
            'coating_name', 'coated_side', 'emissivity_front', 'emissivity_back')
$sumFields = @('calculation_standard_name', 'tf_sol', 'tb_sol', 'rf_sol', 'rb_sol', 'tf_vis', 'rf_vis', 'rb_vis')

Write-Host "Telechargement de la liste IGSDB ($url)..."
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$wc = New-Object Net.WebClient
$wc.Encoding = [Text.Encoding]::UTF8
$wc.Headers.Add('User-Agent', 'lamina-igsdb-extract')
if ($env:IGSDB_TOKEN) { $wc.Headers.Add('Authorization', 'Token ' + $env:IGSDB_TOKEN); Write-Host "Jeton IGSDB_TOKEN utilise (non enregistre)." }
$list = $wc.DownloadString($url) | ConvertFrom-Json
Write-Host ("{0} vitrages dans la liste" -f $list.Count)

$items = New-Object System.Collections.ArrayList
$versions = @{}
foreach ($p in $list) {
  if ($p.hidden) { continue }
  if ($p.subtype -ne 'COATED' -and $p.subtype -ne 'MONOLITHIC') { continue }
  if (-not $All -and $p.manufacturer_name -notmatch $makers) { continue }
  $s = $p.integrated_spectral_averages_summary
  if (-not $s -or $null -eq $s.tf_sol -or $null -eq $s.rf_sol -or $null -eq $s.rb_sol) { continue }
  if ($null -eq $p.emissivity_front -or $null -eq $p.emissivity_back) { continue }
  if (-not ([double]$p.physical_properties.thickness -gt 0)) { continue }
  $o = [ordered]@{}
  foreach ($f in $fields) { $o[$f] = $p.$f }
  $o['thickness'] = $p.physical_properties.thickness
  $o['integrated_spectral_averages_summary'] = [ordered]@{}
  foreach ($f in $sumFields) { $o['integrated_spectral_averages_summary'][$f] = $s.$f }
  [void]$items.Add($o)
  if ($p.igdb_database_version) { $versions[$p.igdb_database_version] = 1 }
}
$ver = ($versions.Keys | Sort-Object { [double]$_ } -Descending | Select-Object -First 1)
$meta = [ordered]@{
  schema = 'lamina-igsdb/1'
  source = 'LBNL International Glazing Database (IGDB), via IGSDB'
  igdb_version = $ver
  license = 'CC BY-ND 4.0'
  license_url = 'https://windows.lbl.gov/igdb-license'
  attribution = "Donnees : LBNL IGDB v$ver, CC BY-ND 4.0 - valeurs mesurees non modifiees"
  note = 'Sous-ensemble des enregistrements de la liste IGSDB, champs recopies sans modification ; valeurs integrees calculees par l''IGSDB (methode indiquee par calculation_standard_name).'
  url = $url
  extracted = (Get-Date).ToString('yyyy-MM-dd')
  count = $items.Count
}
$doc = [ordered]@{}
foreach ($k in $meta.Keys) { $doc[$k] = $meta[$k] }
$doc['products'] = $items
if (-not (Test-Path $OutDir)) { New-Item -ItemType Directory -Force $OutDir | Out-Null }
$utf8 = New-Object Text.UTF8Encoding($false)
[IO.File]::WriteAllText((Join-Path $OutDir 'igsdb-library.json'), ($doc | ConvertTo-Json -Depth 5 -Compress), $utf8)
[IO.File]::WriteAllText((Join-Path $OutDir 'igsdb-library.meta.json'), ($meta | ConvertTo-Json -Depth 3), $utf8)
$size = (Get-Item (Join-Path $OutDir 'igsdb-library.json')).Length
Write-Host ("{0} produits, IGDB v{1}, {2:N0} octets -> {3}" -f $items.Count, $ver, $size, $OutDir)
if ($size -gt 2MB) { Write-Warning 'Fichier > 2 Mo : prevoir un index leger et un fichier par fabricant.' }

# ---------- donnees spectrales (facultatif) ----------
if ($Spectra) {
  $want = @{}
  if ($SpectraIds) { $SpectraIds.Split(',') | ForEach-Object { $want[[int]$_.Trim()] = 1 } }
  $sdir = Join-Path $OutDir 'spectra'
  if (-not (Test-Path $sdir)) { New-Item -ItemType Directory -Force $sdir | Out-Null }
  $base = ($url -replace '\?.*$', '').TrimEnd('/')
  $n = 0
  foreach ($p in $list) {
    if (-not ($items | Where-Object { $_.id -eq $p.id })) { continue }
    if ($want.Count -and -not $want.ContainsKey([int]$p.id)) { continue }
    $raw = $wc.DownloadString("$base/$($p.token)/")
    $d = $raw | ConvertFrom-Json
    $wd = $d.physical_properties.optical_properties.optical_data.angle_blocks[0].wavelength_data
    $doc = [ordered]@{ id = $p.id; igdb_id = $p.igdb_id; name = $p.name; igdb_version = $ver; license = 'CC BY-ND 4.0'; license_url = 'https://windows.lbl.gov/igdb-license'; wavelength_data = $wd }
    [IO.File]::WriteAllText((Join-Path $sdir ("{0}.json" -f $p.id)), ($doc | ConvertTo-Json -Depth 6 -Compress), $utf8)
    $n++
  }
  $ids = Get-ChildItem $sdir -Filter '*.json' | Where-Object { $_.BaseName -match '^\d+$' } | ForEach-Object { [int]$_.BaseName } | Sort-Object
  [IO.File]::WriteAllText((Join-Path $sdir 'index.json'), ([ordered]@{ ids = @($ids); license = 'CC BY-ND 4.0'; igdb_version = $ver } | ConvertTo-Json -Compress), $utf8)
  Write-Host ("{0} fichiers spectraux -> {1}" -f $n, $sdir)
}
