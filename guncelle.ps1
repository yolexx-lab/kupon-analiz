<#
  Kupon Analiz - veri guncelleme
  football-data.co.uk sitesinden mac sonuclarini, xG degerlerini, bahis oranlarini
  ve yaklasan maclari indirir; sitenin okudugu veri.js dosyasini olusturur.

  Kullanim:  powershell -ExecutionPolicy Bypass -File guncelle.ps1 [-Zorla]
  -Zorla : dosyalar yeni olsa bile hepsini yeniden indirir.
#>
param([switch]$Zorla)

$kok = $PSScriptRoot
$veriDir = Join-Path $kok 'veri'
if (-not (Test-Path $veriDir)) { New-Item -ItemType Directory -Path $veriDir | Out-Null }

$site = 'https://football-data.co.uk'
$ligler = @('T1','E0','E1','E2','E3','EC','SP1','SP2','D1','D2','I1','I2','F1','F2','N1','B1','P1','G1','SC0','SC1','SC2','SC3')

# Sezon kodlari: temmuzdan itibaren yeni sezon (or. 2026/27 -> 2627)
$simdi = Get-Date
$basYil = if ($simdi.Month -ge 7) { $simdi.Year } else { $simdi.Year - 1 }
function Get-SezonKodu([int]$yil) { return ('{0:D2}{1:D2}' -f ($yil % 100), (($yil + 1) % 100)) }
$bu = Get-SezonKodu $basYil
$onceki = Get-SezonKodu ($basYil - 1)

function Test-Taze([string]$yol, [double]$saat) {
    if ($Zorla -or -not (Test-Path $yol)) { return $false }
    return (((Get-Date) - (Get-Item $yol).LastWriteTime).TotalHours -lt $saat)
}

# Indirilecek dosyalar (yeni olanlar tekrar indirilmez)
$isler = New-Object System.Collections.Generic.List[object]
$fiksturYol = Join-Path $veriDir 'fixtures.csv'
if (-not (Test-Taze $fiksturYol 2)) { $isler.Add(@{ url = "$site/fixtures.csv"; yol = $fiksturYol }) }
foreach ($l in $ligler) {
    $y1 = Join-Path $veriDir "$l-$bu.csv"
    if (-not (Test-Taze $y1 3)) { $isler.Add(@{ url = "$site/mmz4281/$bu/$l.csv"; yol = $y1 }) }
    $y2 = Join-Path $veriDir "$l-$onceki.csv"
    if (-not (Test-Taze $y2 480)) { $isler.Add(@{ url = "$site/mmz4281/$onceki/$l.csv"; yol = $y2 }) }
}

# ESPN: Avrupa kupalari ve onumuzdeki 7 gunun lig maclari (oranlar: DraftKings)
# Bu liste model.js icindeki ESPN_KOD ile ayni olmali.
$espnSite = 'https://site.api.espn.com/apis/site/v2/sports/soccer'
$espnListe = @('uefa.champions','uefa.europa','uefa.europa.conf','eng.fa','eng.league_cup','esp.copa_del_rey','ita.coppa_italia','ger.dfb_pokal','fra.coupe_de_france',
    'tur.1','eng.1','eng.2','eng.3','eng.4','eng.5','esp.1','esp.2','ger.1','ger.2','ita.1','ita.2','fra.1','fra.2','ned.1','bel.1','por.1','gre.1','sco.1','sco.2','sco.3','sco.4')
$espnDir = Join-Path $veriDir 'espn'
if (-not (Test-Path $espnDir)) { New-Item -ItemType Directory -Path $espnDir | Out-Null }
$espnGunler = 0..6 | ForEach-Object { $simdi.AddDays($_).ToString('yyyyMMdd') }
$espnIstenen = @{}
foreach ($s in $espnListe) {
    foreach ($g in $espnGunler) {
        $y = Join-Path $espnDir "$s-$g.json"
        $espnIstenen[$y] = $true
        if (-not (Test-Taze $y 2)) { $isler.Add(@{ url = "$espnSite/$s/scoreboard?dates=$g"; yol = $y; json = $true }) }
    }
}
# Gecmis gunlerin dosyalarini sil
Get-ChildItem $espnDir -Filter '*.json' | Where-Object { -not $espnIstenen.ContainsKey($_.FullName) } | Remove-Item -ErrorAction SilentlyContinue

function Get-Bas([string]$yol) {
    $fs = [IO.File]::OpenRead($yol)
    try { $b = New-Object byte[] 64; $n = $fs.Read($b, 0, 64); return [Text.Encoding]::UTF8.GetString($b, 0, $n) } finally { $fs.Close() }
}

# football-data cevap vermiyorsa onun dosyalarini bu sefer atla (eski dosyalar kullanilir)
if (@($isler | Where-Object { -not $_.json }).Count -gt 0) {
    & curl.exe --silent --location --fail --connect-timeout 8 --max-time 15 --user-agent "KuponAnaliz/1.0" -o NUL "$site/fixtures.csv"
    if ($LASTEXITCODE -ne 0) {
        Write-Host 'football-data.co.uk su an cevap vermiyor; lig sonuclari icin eski dosyalar kullanilacak.' -ForegroundColor Yellow
        [void]$isler.RemoveAll([Predicate[object]] { param($i) -not $i.json })
    }
}

if ($isler.Count -gt 0) {
    Write-Host "Veriler indiriliyor ($($isler.Count) dosya)..." -ForegroundColor Cyan
    # Tek curl islemiyle, ayni anda birkac dosya indir
    $ayar = Join-Path $veriDir 'indir.txt'
    $satirlar = foreach ($i in $isler) {
        'url = "' + $i.url + '"'
        'output = "' + (($i.yol + '.yeni') -replace '\\', '/') + '"'
    }
    [IO.File]::WriteAllLines($ayar, [string[]]$satirlar, (New-Object Text.UTF8Encoding $false))
    & curl.exe --silent --compressed --location --fail --connect-timeout 10 --max-time 45 --retry 1 --parallel --parallel-max 12 --user-agent "KuponAnaliz/1.0" --config $ayar
    Remove-Item $ayar -ErrorAction SilentlyContinue

    $tamam = 0
    foreach ($i in $isler) {
        $yeni = $i.yol + '.yeni'
        $gecerli = $false
        if ((Test-Path $yeni) -and (Get-Item $yeni).Length -gt 50) {
            $bas = Get-Bas $yeni
            $gecerli = if ($i.json) { $bas.StartsWith('{') } else { $bas -match 'Div,' }
        }
        if ($gecerli) { Move-Item -Force $yeni $i.yol; $tamam++ }
        else { Remove-Item $yeni -ErrorAction SilentlyContinue }
    }
    if ($tamam -eq $isler.Count) { Write-Host "$tamam dosya guncellendi." -ForegroundColor Green }
    else { Write-Host "$tamam / $($isler.Count) dosya guncellendi. Indirilemeyenler icin eski veriler kullanilacak." -ForegroundColor Yellow }
} else {
    Write-Host 'Veriler zaten guncel.' -ForegroundColor Green
}

# Sitenin okuyacagi veri.js dosyasini olustur
Add-Type -AssemblyName System.Web
function ConvertTo-JsMetin([string]$yol) {
    if (-not (Test-Path $yol)) { return 'null' }
    $metin = [IO.File]::ReadAllText($yol)
    return '"' + [System.Web.HttpUtility]::JavaScriptStringEncode($metin) + '"'
}

$eksik = New-Object System.Collections.Generic.List[string]
$sb = New-Object System.Text.StringBuilder
[void]$sb.Append('window.VERI={"guncelleme":"').Append($simdi.ToString('yyyy-MM-ddTHH:mm:ss')).Append('",')
[void]$sb.Append('"sezon":"').Append($bu).Append('","oncekiSezon":"').Append($onceki).Append('",')
if (-not (Test-Path $fiksturYol)) { $eksik.Add('fikstur') }
[void]$sb.Append('"fikstur":').Append((ConvertTo-JsMetin $fiksturYol)).Append(',"ligler":{')
$ilk = $true
foreach ($l in $ligler) {
    $y1 = Join-Path $veriDir "$l-$bu.csv"
    $y2 = Join-Path $veriDir "$l-$onceki.csv"
    if (-not (Test-Path $y1) -and -not (Test-Path $y2)) { $eksik.Add($l); continue }
    if (-not $ilk) { [void]$sb.Append(',') }
    $ilk = $false
    [void]$sb.Append('"').Append($l).Append('":{"bu":').Append((ConvertTo-JsMetin $y1))
    [void]$sb.Append(',"onceki":').Append((ConvertTo-JsMetin $y2)).Append('}')
}
[void]$sb.Append('},')

# ESPN dosyalarindan baslamamis maclari ve oranlarini cikar
Add-Type -AssemblyName System.Web.Extensions
$jss = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$jss.MaxJsonLength = [int]::MaxValue
function Get-Yol($o, [string[]]$yol) {
    foreach ($k in $yol) {
        if ($o -is [System.Collections.Generic.IDictionary[string,object]] -and $o.ContainsKey($k)) { $o = $o[$k] } else { return $null }
    }
    return $o
}
function Get-Fiyat($o, [string]$pazar, [string]$taraf) {
    $v = Get-Yol $o @($pazar, $taraf, 'close', 'odds')
    if (-not $v) { $v = Get-Yol $o @($pazar, $taraf, 'open', 'odds') }
    return $v
}
$espnMaclar = New-Object System.Collections.Generic.List[object]
$gorulen = @{}
foreach ($s in $espnListe) {
    foreach ($g in $espnGunler) {
        $y = Join-Path $espnDir "$s-$g.json"
        if (-not (Test-Path $y)) { continue }
        $metin = [IO.File]::ReadAllText($y)
        if ($metin.IndexOf('"competitors"') -lt 0) { continue }
        try { $j = $jss.DeserializeObject($metin) } catch { continue }
        foreach ($e in @($j['events'])) {
            $id = [string]$e['id']
            if ($gorulen.ContainsKey($id)) { continue }
            $gorulen[$id] = $true
            $c = $e['competitions'][0]
            if ((Get-Yol $c @('status', 'type', 'state')) -ne 'pre') { continue }
            $ev = $null; $dep = $null
            foreach ($t in @($c['competitors'])) {
                if ($t['homeAway'] -eq 'home') { $ev = $t['team']['displayName'] } else { $dep = $t['team']['displayName'] }
            }
            if (-not $ev -or -not $dep) { continue }
            $ml = @($null, $null, $null); $tl = $null; $to = @($null, $null)
            $o = $null
            if ($c.ContainsKey('odds') -and @($c['odds']).Count -gt 0) { $o = $c['odds'][0] }
            if ($o) {
                $ml = @((Get-Fiyat $o 'moneyline' 'home'), (Get-Fiyat $o 'moneyline' 'draw'), (Get-Fiyat $o 'moneyline' 'away'))
                if (-not $ml[0]) { $ml[0] = Get-Yol $o @('homeTeamOdds', 'moneyLine') }
                if (-not $ml[1]) { $ml[1] = Get-Yol $o @('drawOdds', 'moneyLine') }
                if (-not $ml[2]) { $ml[2] = Get-Yol $o @('awayTeamOdds', 'moneyLine') }
                $tl = Get-Yol $o @('total', 'over', 'close', 'line')
                if (-not $tl) { $tl = Get-Yol $o @('total', 'over', 'open', 'line') }
                $to = @((Get-Fiyat $o 'total' 'over'), (Get-Fiyat $o 'total' 'under'))
            }
            $espnMaclar.Add(@{ s = $s; id = $id; t = $e['date']; ev = $ev; dep = $dep; ml = $ml; tl = $tl; to = $to })
        }
    }
}
[void]$sb.Append('"espn":').Append($jss.Serialize($espnMaclar)).Append(',')
[void]$sb.Append('"eksik":[').Append((($eksik | ForEach-Object { '"' + $_ + '"' }) -join ',')).Append(']};')
[IO.File]::WriteAllText((Join-Path $kok 'veri.js'), $sb.ToString(), (New-Object Text.UTF8Encoding $false))
Write-Host 'Site hazir.' -ForegroundColor Green
