# ==========================================================================
#  Lamina - extraction LOCALE d'une bibliotheque de verres et de couches depuis l'IGSDB (LBNL).
#  Les donnees (fabricants, (c) LBNL) ne doivent PAS etre ajoutees au depot public :
#  le fichier produit va par defaut dans .refs/ (ignore par git) et s'importe dans l'onglet Build-Up.
#
#  Source : https://igsdb-v2.herokuapp.com/api/v2/products/?type=glazing (liste publique ;
#  site signale "a des fins de test" ; valeurs integrees calculees selon NFRC, et non NF EN 410).
#
#  Usage :  powershell -ExecutionPolicy Bypass -File tools/igsdb-extract.ps1 [-All] [-Out chemin.json]
#           -All : tous les fabricants (sinon verriers europeens et produits generiques du LBNL)
# ==========================================================================
param([switch]$All, [string]$Out = "")
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not $Out) { $Out = Join-Path $root '.refs\igsdb-library.json' }
$url = 'https://igsdb-v2.herokuapp.com/api/v2/products/?type=glazing'
$makers = '^(AGC Glass Europe|arcon|Generic|Glas Tr.sch AG|Guardian Europe|Pilkington|Saint-Gobain Glass|Sisecam Flat Glass)$'   # verriers europeens + generiques LBNL

Write-Host "Telechargement de la liste IGSDB..."
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$raw = (New-Object Net.WebClient)
$raw.Encoding = [Text.Encoding]::UTF8
$raw.Headers.Add('User-Agent', 'lamina-igsdb-extract')
$list = $raw.DownloadString($url) | ConvertFrom-Json
Write-Host ("{0} vitrages dans la liste" -f $list.Count)

$xclear = 'diamant|optiwhite|clearvision|starphire|ultra ?clear|low ?iron|eurowhite|ultrawhite|optiblanc|crystal ?clear'   # extra-clairs (chez Guardian, "ExtraClear" = float clair standard)
$items = New-Object System.Collections.ArrayList
foreach ($p in $list) {
  if ($p.hidden) { continue }
  if ($p.subtype -ne 'COATED' -and $p.subtype -ne 'MONOLITHIC') { continue }
  if (-not $All -and $p.manufacturer_name -notmatch $makers) { continue }
  $s = $p.integrated_spectral_averages_summary
  $e = [double]$p.physical_properties.thickness
  if (-not $s -or $null -eq $s.tf_sol -or $null -eq $s.rf_sol -or $null -eq $s.rb_sol -or -not ($e -gt 0)) { continue }
  $ef = $p.emissivity_front; $eb = $p.emissivity_back
  if ($null -eq $ef -or $null -eq $eb) { continue }
  $coated = $p.subtype -eq 'COATED' -and $p.coated_side -in @('FRONT', 'BACK')
  $o = [ordered]@{
    id = 'igsdb-' + $p.id
    kind = $(if ($coated) { 'coated' } else { 'glass' })
    maker = $p.manufacturer_name
    name = $p.name
    coating = $p.coating_name
    e = [math]::Round($e, 3)
    sub = $(if (($p.name + ' ' + $p.appearance) -match $xclear) { 'xclear' } else { 'clear' })
    tauv = [math]::Round([double]$s.tf_vis, 4)
    igdb = $p.igdb_id
    nfrc = $p.nfrc_id
  }
  if ($coated) {
    $front = $p.coated_side -eq 'FRONT'
    # valeurs du verre a couche, couche cote "ext." : rho = cote couche, rhop = cote verre
    $o.tau = [math]::Round([double]$s.tf_sol, 4)
    $o.rho = [math]::Round([double]$(if ($front) { $s.rf_sol } else { $s.rb_sol }), 4)
    $o.rhop = [math]::Round([double]$(if ($front) { $s.rb_sol } else { $s.rf_sol }), 4)
    $o.eps = [math]::Round([double]$(if ($front) { $ef } else { $eb }), 4)
    $o.epsGlass = [math]::Round([double]$(if ($front) { $eb } else { $ef }), 4)
  } else {
    $o.tau = [math]::Round([double]$s.tf_sol, 4)
    $o.rho = [math]::Round([double]$s.rf_sol, 4)
    $o.rhop = [math]::Round([double]$s.rb_sol, 4)
    $o.eps = [math]::Round([double]$ef, 4)
    $o.epsGlass = [math]::Round([double]$eb, 4)
  }
  [void]$items.Add($o)
}
$doc = [ordered]@{
  schema = 'lamina-glazing-library/2'
  source = 'IGSDB v2 (LBNL), donnees soumises par les fabricants ; valeurs integrees NFRC ; usage local uniquement'
  url = $url
  extracted = (Get-Date).ToString('yyyy-MM-dd')
  products = $items
}
$dir = Split-Path -Parent $Out
if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Force $dir | Out-Null }
$json = $doc | ConvertTo-Json -Depth 4 -Compress
[IO.File]::WriteAllText($Out, $json, (New-Object Text.UTF8Encoding($false)))
$nc = ($items | Where-Object { $_.kind -eq 'coated' }).Count
Write-Host ("{0} produits ecrits ({1} verres a couche, {2} verres) -> {3}" -f $items.Count, $nc, ($items.Count - $nc), $Out)
