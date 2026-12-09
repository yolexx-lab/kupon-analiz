// Kupon Analiz – veri güncelleme (Node 20+, her işletim sisteminde çalışır)
// football-data.co.uk ve ESPN'den verileri indirir, sitenin okuduğu veri.js dosyasını yazar.
// Kullanım:  node guncelle.mjs [--zorla] [--web]
//   --zorla : dosyalar yeni olsa bile hepsini yeniden indirir
//   --web   : site internette yayınlanıyor (sayfadaki yönlendirme yazıları buna göre değişir)
import { mkdir, readFile, writeFile, rename, readdir, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const KOK = dirname(fileURLToPath(import.meta.url));
const VERI = join(KOK, 'veri');
const ESPN_DIR = join(VERI, 'espn');
const ZORLA = process.argv.includes('--zorla');
const WEB = process.argv.includes('--web');
const AJAN = 'KuponAnaliz/1.0';

const SITE = 'https://football-data.co.uk';
const LIGLER = ['T1', 'E0', 'E1', 'E2', 'E3', 'EC', 'SP1', 'SP2', 'D1', 'D2', 'I1', 'I2', 'F1', 'F2', 'N1', 'B1', 'P1', 'G1', 'SC0', 'SC1', 'SC2', 'SC3'];
// model.js içindeki ESPN_KOD ile aynı olmalı
const ESPN_SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_LISTE = ['uefa.champions', 'uefa.europa', 'uefa.europa.conf', 'eng.fa', 'eng.league_cup', 'esp.copa_del_rey', 'ita.coppa_italia', 'ger.dfb_pokal', 'fra.coupe_de_france',
  'tur.1', 'eng.1', 'eng.2', 'eng.3', 'eng.4', 'eng.5', 'esp.1', 'esp.2', 'ger.1', 'ger.2', 'ita.1', 'ita.2', 'fra.1', 'fra.2', 'ned.1', 'bel.1', 'por.1', 'gre.1', 'sco.1', 'sco.2', 'sco.3', 'sco.4'];

// Sezon kodları: temmuzdan itibaren yeni sezon (ör. 2026/27 -> 2627)
const simdi = new Date();
const basYil = simdi.getMonth() >= 6 ? simdi.getFullYear() : simdi.getFullYear() - 1;
const sezon = y => String(y % 100).padStart(2, '0') + String((y + 1) % 100).padStart(2, '0');
const BU = sezon(basYil), ONCEKI = sezon(basYil - 1);

// Dosyaların ne zaman indirildiği (sunucuda dosya tarihine güvenilmediği için ayrıca tutulur)
const ZAMAN_YOL = join(VERI, 'zamanlar.json');
let zamanlar = {};
const taze = (ad, saat) => !ZORLA && existsSync(join(VERI, ad)) && zamanlar[ad] && (Date.now() - zamanlar[ad]) / 36e5 < saat;

function gunKodu(d) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
  return p.replace(/-/g, '');
}

async function indir(url, sure) {
  for (let deneme = 0; deneme < 2; deneme++) {
    try {
      const r = await fetch(url, { headers: { 'User-Agent': AJAN }, redirect: 'follow', signal: AbortSignal.timeout(sure) });
      if (r.ok) return await r.text();
      if (r.status >= 400 && r.status < 500) return null;
    } catch { /* tekrar dene */ }
  }
  return null;
}

async function main() {
  await mkdir(ESPN_DIR, { recursive: true });
  try { zamanlar = JSON.parse(await readFile(ZAMAN_YOL, 'utf8')); } catch { zamanlar = {}; }

  const isler = [];
  if (!taze('fixtures.csv', 2)) isler.push({ url: `${SITE}/fixtures.csv`, ad: 'fixtures.csv', fd: true });
  for (const l of LIGLER) {
    if (!taze(`${l}-${BU}.csv`, 3)) isler.push({ url: `${SITE}/mmz4281/${BU}/${l}.csv`, ad: `${l}-${BU}.csv`, fd: true });
    if (!taze(`${l}-${ONCEKI}.csv`, 480)) isler.push({ url: `${SITE}/mmz4281/${ONCEKI}/${l}.csv`, ad: `${l}-${ONCEKI}.csv`, fd: true });
  }
  const gunler = Array.from({ length: 7 }, (_, i) => gunKodu(new Date(Date.now() + i * 864e5)));
  const istenen = new Set();
  for (const s of ESPN_LISTE) for (const g of gunler) {
    const ad = `espn/${s}-${g}.json`;
    istenen.add(`${s}-${g}.json`);
    if (!taze(ad, 2)) isler.push({ url: `${ESPN_SITE}/${s}/scoreboard?dates=${g}`, ad, json: true });
  }
  for (const f of await readdir(ESPN_DIR)) {
    if (!istenen.has(f)) { await unlink(join(ESPN_DIR, f)).catch(() => {}); delete zamanlar[`espn/${f}`]; }
  }

  // football-data cevap vermiyorsa onun dosyalarını bu sefer atla (eldeki dosyalar kullanılır)
  let liste = isler;
  if (isler.some(i => i.fd) && !(await indir(`${SITE}/fixtures.csv`, 15000))) {
    console.log('football-data.co.uk şu an cevap vermiyor; lig sonuçları için eldeki dosyalar kullanılacak.');
    liste = isler.filter(i => !i.fd);
  }

  if (liste.length) {
    console.log(`Veriler indiriliyor (${liste.length} dosya)...`);
    let tamam = 0, sira = 0;
    const isci = async () => {
      while (sira < liste.length) {
        const i = liste[sira++];
        const metin = await indir(i.url, 45000);
        const gecerli = metin && metin.length > 50 && (i.json ? metin.trimStart().startsWith('{') : metin.includes('Div,'));
        if (!gecerli) continue;
        const yol = join(VERI, i.ad);
        await writeFile(yol + '.yeni', metin);
        await rename(yol + '.yeni', yol);
        zamanlar[i.ad] = Date.now();
        tamam++;
      }
    };
    await Promise.all(Array.from({ length: 10 }, isci));
    console.log(`${tamam} / ${liste.length} dosya güncellendi.`);
  } else {
    console.log('Veriler zaten güncel.');
  }
  await writeFile(ZAMAN_YOL, JSON.stringify(zamanlar));

  // veri.js
  const oku = async ad => { try { return await readFile(join(VERI, ad), 'utf8'); } catch { return null; } };
  const eksik = [];
  const fikstur = await oku('fixtures.csv');
  if (!fikstur) eksik.push('fikstur');
  const ligler = {};
  for (const l of LIGLER) {
    const bu = await oku(`${l}-${BU}.csv`), onceki = await oku(`${l}-${ONCEKI}.csv`);
    if (!bu && !onceki) { eksik.push(l); continue; }
    ligler[l] = { bu, onceki };
  }
  const espn = [];
  const gorulen = new Set();
  const yol = (o, ...k) => k.reduce((a, x) => (a && typeof a === 'object' ? a[x] : undefined), o);
  const fiyat = (o, pazar, taraf) => yol(o, pazar, taraf, 'close', 'odds') || yol(o, pazar, taraf, 'open', 'odds') || null;
  for (const s of ESPN_LISTE) for (const g of gunler) {
    const metin = await oku(`espn/${s}-${g}.json`);
    if (!metin || !metin.includes('"competitors"')) continue;
    let j;
    try { j = JSON.parse(metin); } catch { continue; }
    for (const e of j.events || []) {
      if (gorulen.has(e.id)) continue;
      gorulen.add(e.id);
      const c = (e.competitions || [])[0];
      if (!c || yol(c, 'status', 'type', 'state') !== 'pre') continue;
      const ev = (c.competitors || []).find(t => t.homeAway === 'home');
      const dep = (c.competitors || []).find(t => t.homeAway === 'away');
      if (!ev || !dep) continue;
      const o = (c.odds || [])[0];
      espn.push({
        s, id: e.id, t: e.date, ev: yol(ev, 'team', 'displayName'), dep: yol(dep, 'team', 'displayName'),
        ml: o ? [fiyat(o, 'moneyline', 'home') || yol(o, 'homeTeamOdds', 'moneyLine') || null,
          fiyat(o, 'moneyline', 'draw') || yol(o, 'drawOdds', 'moneyLine') || null,
          fiyat(o, 'moneyline', 'away') || yol(o, 'awayTeamOdds', 'moneyLine') || null] : [null, null, null],
        tl: o ? yol(o, 'total', 'over', 'close', 'line') || yol(o, 'total', 'over', 'open', 'line') || null : null,
        to: o ? [fiyat(o, 'total', 'over'), fiyat(o, 'total', 'under')] : [null, null],
      });
    }
  }
  const p = n => String(n).padStart(2, '0');
  const yerel = `${simdi.getFullYear()}-${p(simdi.getMonth() + 1)}-${p(simdi.getDate())}T${p(simdi.getHours())}:${p(simdi.getMinutes())}:${p(simdi.getSeconds())}`;
  const veri = {
    // Sunucuda saat dilimi farklı olabileceği için UTC olarak yazılır
    guncelleme: WEB ? simdi.toISOString() : yerel,
    sezon: BU, oncekiSezon: ONCEKI, ortam: WEB ? 'web' : 'yerel',
    fikstur, ligler, espn, eksik,
  };
  await writeFile(join(KOK, 'veri.js'), 'window.VERI=' + JSON.stringify(veri) + ';');
  console.log(`Site hazır (${espn.length} ESPN maçı).`);
}

main().catch(e => { console.error(e); process.exit(1); });
