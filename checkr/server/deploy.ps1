<#
.SYNOPSIS
  Bringt ReplyR (Testbetrieb) auf den Strato-Server (ssh asterisk-live): Dienst replyr, Ordner /srv/replyr,
  Adresse https://replyr.pickadoc.de (Homepage) und https://replyr.pickadoc.de/app/ (App). Caddy-Eintrag mit -Caddy (nur beim ersten Mal).

.DESCRIPTION
  Prüft vorher Tests und TypeScript. Lädt nur Programm, Wissensdatenbank und nachgestellte Prüffälle hoch,
  niemals app\daten (Briefe, Einstellungen, Zugangsdaten vom Praxis-PC).
  Beim ersten Lauf wird ein Passwort erzeugt und NUR auf diesem PC abgelegt: app\daten\server-zugang.txt.
  Auf den Server geht nur der Hash (scrypt) und ein Sitzungsschlüssel, als Datei /etc/replyr/replyr.env (600).
  PlanR und andere Dienste auf dem Server werden nicht angefasst.
#>
param([switch]$Caddy, [switch]$NeuesPasswort)
$ErrorActionPreference = 'Stop'
$checkr = (Resolve-Path "$PSScriptRoot\..").Path
$app = Join-Path $checkr 'app'
$hier = $PSScriptRoot
$server = 'asterisk-live'
$utf8 = New-Object Text.UTF8Encoding($false)

Push-Location $app
npx vitest run --reporter=dot
if ($LASTEXITCODE) { Pop-Location; throw 'Tests rot – Deploy abgebrochen.' }
npx tsc --noEmit
if ($LASTEXITCODE) { Pop-Location; throw 'TypeScript-Fehler – Deploy abgebrochen.' }
Pop-Location

# Zugang: Passwort nur lokal, auf den Server nur Hash + Sitzungsschlüssel
$daten = Join-Path $app 'daten'
New-Item -ItemType Directory -Force $daten | Out-Null
$zugang = Join-Path $daten 'server-zugang.txt'
$serverEnv = Join-Path $daten 'server.env'
if ($NeuesPasswort -or -not (Test-Path $zugang) -or -not (Test-Path $serverEnv)) {
  $zeichen = 'abcdefghjkmnpqrstuvwxyz23456789'.ToCharArray()
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $b = New-Object byte[] 16; $rng.GetBytes($b)
  $roh = -join ($b | ForEach-Object { $zeichen[$_ % $zeichen.Length] })
  $passwort = ($roh.Substring(0, 4), $roh.Substring(4, 4), $roh.Substring(8, 4), $roh.Substring(12, 4)) -join '-'
  $g = New-Object byte[] 32; $rng.GetBytes($g)
  $geheim = -join ($g | ForEach-Object { $_.ToString('x2') })
  Push-Location $app
  $hash = ($passwort | npx tsx src/api/anmeldung.ts hash).Trim()
  Pop-Location
  if (-not $hash.StartsWith('scrypt:')) { throw 'Passwort-Hash ließ sich nicht erzeugen.' }
  [IO.File]::WriteAllText($zugang, "ReplyR Testbetrieb – Anmeldung`r`nAdresse: https://replyr.pickadoc.de/app/`r`nPasswort: $passwort`r`n`r`nDiese Datei bleibt auf diesem PC. Neues Passwort: deploy.ps1 -NeuesPasswort`r`n", $utf8)
  [IO.File]::WriteAllText($serverEnv, "REPLYR_PASSWORT_HASH=$hash`nREPLYR_SITZUNG_GEHEIM=$geheim`nREPLYR_MANDANT=praxis`n", $utf8)
  Write-Host "Neues Passwort abgelegt in $zugang"
}

# Geräte-Link für die Entwicklungszeit: Token nur lokal und in /etc/replyr/replyr.env
if (-not (Select-String -Path $serverEnv -Pattern '^REPLYR_DEV_TOKEN=' -Quiet)) {
  $t = New-Object byte[] 24; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($t)
  $token = -join ($t | ForEach-Object { $_.ToString('x2') })
  [IO.File]::AppendAllText($serverEnv, "REPLYR_DEV_TOKEN=$token`n", $utf8)
  [IO.File]::AppendAllText($zugang, "`r`nGeräte-Link (Entwicklungszeit, einmal öffnen, dann ein Jahr ohne Passwort):`r`nhttps://replyr.pickadoc.de/api/dev-zugang?t=$token`r`n", $utf8)
  Write-Host "Geräte-Link abgelegt in $zugang"
}

# Paket: app ohne node_modules/daten/index/cache/berichte, dazu wissen und beispiele
$bau = Join-Path $env:TEMP 'replyr-strato'
Remove-Item $bau -Recurse -Force -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force "$bau\paket" | Out-Null
robocopy $app "$bau\paket\app" /E /XD node_modules daten index cache berichte .vite /NFL /NDL /NJH /NJS /NP | Out-Null
robocopy (Join-Path $checkr 'wissen') "$bau\paket\wissen" /E /NFL /NDL /NJH /NJS /NP | Out-Null
robocopy (Join-Path $checkr 'beispiele') "$bau\paket\beispiele" /E /NFL /NDL /NJH /NJS /NP | Out-Null
# PlanR-Abrechnungswissen (Kopie aus MAS, für die Chatzeile)
robocopy (Join-Path $checkr 'wissen-planr') "$bau\paket\wissen-planr" /E /NFL /NDL /NJH /NJS /NP | Out-Null
if (-not (Test-Path "$bau\paket\wissen-planr\abrechnung.json")) { throw 'PlanR-Wissen fehlt: npx tsx tools/planr-wissen-holen.ts' }
if (Test-Path "$bau\paket\app\daten") { throw 'daten im Paket – Abbruch.' }
tar -czf "$bau\replyr.tgz" -C "$bau\paket" .
# Homepage aus dem Homepage-Ordner; der Anmelden-Knopf zeigt auf /app/
$homepage = Join-Path $checkr 'homepage'
$mitHomepage = Test-Path "$homepage\index.html"
if ($mitHomepage) {
  New-Item -ItemType Directory -Force "$bau\homepage" | Out-Null
  Copy-Item "$homepage\*" "$bau\homepage\" -Recurse
  $hp = [IO.File]::ReadAllText("$bau\homepage\index.html").Replace('http://127.0.0.1:8231/', '/app/')
  [IO.File]::WriteAllText("$bau\homepage\index.html", $hp, $utf8)
  tar -czf "$bau\replyr-homepage.tgz" -C "$bau\homepage" .
} else { Write-Warning "Keine Homepage in $homepage – Server behält die vorige." }
Copy-Item $serverEnv "$bau\replyr.env"
# PVS-Kontext über PlanR (nur lesende interne PlanR-Schnittstelle, wie Clara/MAS): Schlüssel und Praxis aus F:\MAS-2\backend\.env
# (Michaels Ja vom 01.12.2026). Nur in /etc/replyr/replyr.env auf dem Server, nie im Repo.
$masEnv = 'F:\MAS-2\backend\.env'
if (Test-Path $masEnv) {
  $zeilen = Get-Content $masEnv
  $wert = { param($n) (($zeilen -match "^\s*$n\s*=" | Select-Object -First 1) -replace "^\s*$n\s*=\s*", '').Trim().Trim('"', "'") }
  $k = & $wert 'PLANR_HKP_KEY'; $c = & $wert 'DEFAULT_CLIENT_ID'
  if ($k -and $c) { [IO.File]::AppendAllText("$bau\replyr.env", "REPLYR_PLANR_URL=http://127.0.0.1:5189`nREPLYR_PLANR_KEY=$k`nREPLYR_PLANR_CLIENT=$c`nREPLYR_NADINE_URL=https://mas.pickadoc-tunnel.com/planr`nREPLYR_NADINE_KEY=$k`nREPLYR_NADINE_CLIENT=$c`n", $utf8) }
  else { Write-Warning 'PLANR_HKP_KEY oder DEFAULT_CLIENT_ID fehlt – ReplyR ohne PVS-Kontext.' }
}
foreach ($s in 'einrichten.sh', 'caddy.sh', 'caddy-replyr.txt') {
  [IO.File]::WriteAllText("$bau\$s", ([IO.File]::ReadAllText("$hier\$s")).Replace("`r`n", "`n"), $utf8)
}
scp -q "$bau\replyr.tgz" "$bau\replyr.env" "${server}:/tmp/"
$rc = $LASTEXITCODE
if ($mitHomepage) { scp -q "$bau\replyr-homepage.tgz" "${server}:/tmp/"; if ($LASTEXITCODE) { $rc = 1 } }
scp -q "$bau\einrichten.sh" "${server}:/tmp/replyr-einrichten.sh"
scp -q "$bau\caddy.sh" "${server}:/tmp/replyr-caddy.sh"
scp -q "$bau\caddy-replyr.txt" "${server}:/tmp/caddy-replyr.txt"
Remove-Item "$bau\replyr.env"
if ($rc) { throw 'Hochladen fehlgeschlagen.' }

ssh -o BatchMode=yes $server 'bash /tmp/replyr-einrichten.sh'
if ($LASTEXITCODE) { throw 'Einrichten auf dem Server fehlgeschlagen.' }
if ($Caddy) {
  ssh -o BatchMode=yes $server 'bash /tmp/replyr-caddy.sh'
  if ($LASTEXITCODE) { throw 'Caddy-Eintrag fehlgeschlagen.' }
}
Write-Host 'ReplyR auf dem Server eingerichtet.'
