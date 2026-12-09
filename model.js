/* Kupon Analiz – hesaplama motoru.
   Tarayıcıda window.KuponModel olarak, node'da module.exports olarak yüklenir. */
(function (kok) {
  'use strict';

  const LIGLER = {
    T1: ['Süper Lig', 'Türkiye'],
    E0: ['Premier Lig', 'İngiltere'],
    E1: ['Championship', 'İngiltere'],
    E2: ['League One', 'İngiltere'],
    E3: ['League Two', 'İngiltere'],
    EC: ['National League', 'İngiltere'],
    SP1: ['La Liga', 'İspanya'],
    SP2: ['La Liga 2', 'İspanya'],
    D1: ['Bundesliga', 'Almanya'],
    D2: ['2. Bundesliga', 'Almanya'],
    I1: ['Serie A', 'İtalya'],
    I2: ['Serie B', 'İtalya'],
    F1: ['Ligue 1', 'Fransa'],
    F2: ['Ligue 2', 'Fransa'],
    N1: ['Eredivisie', 'Hollanda'],
    B1: ['Pro Lig', 'Belçika'],
    P1: ['Liga Portugal', 'Portekiz'],
    G1: ['Süper Lig', 'Yunanistan'],
    SC0: ['Premiership', 'İskoçya'],
    SC1: ['Championship', 'İskoçya'],
    SC2: ['League One', 'İskoçya'],
    SC3: ['League Two', 'İskoçya'],
  };

  // Kupalar: football-data'da yok, ESPN'den gelir (yalnızca oranlarla analiz edilir)
  const KUPALAR = {
    UCL: ['Şampiyonlar Ligi', 'UEFA'],
    UEL: ['Avrupa Ligi', 'UEFA'],
    UECL: ['Konferans Ligi', 'UEFA'],
    FAC: ['FA Cup', 'İngiltere'],
    EFL: ['Lig Kupası', 'İngiltere'],
    CDR: ['Kral Kupası', 'İspanya'],
    CI: ['İtalya Kupası', 'İtalya'],
    DFB: ['Almanya Kupası', 'Almanya'],
    CDF: ['Fransa Kupası', 'Fransa'],
  };
  // ESPN yarışma kodu -> sitedeki kod (guncelle.ps1 içindeki listeyle aynı olmalı)
  const ESPN_KOD = {
    'uefa.champions': 'UCL', 'uefa.europa': 'UEL', 'uefa.europa.conf': 'UECL', 'eng.fa': 'FAC', 'eng.league_cup': 'EFL',
    'esp.copa_del_rey': 'CDR', 'ita.coppa_italia': 'CI', 'ger.dfb_pokal': 'DFB', 'fra.coupe_de_france': 'CDF',
    'tur.1': 'T1', 'eng.1': 'E0', 'eng.2': 'E1', 'eng.3': 'E2', 'eng.4': 'E3', 'eng.5': 'EC', 'esp.1': 'SP1', 'esp.2': 'SP2',
    'ger.1': 'D1', 'ger.2': 'D2', 'ita.1': 'I1', 'ita.2': 'I2', 'fra.1': 'F1', 'fra.2': 'F2', 'ned.1': 'N1', 'bel.1': 'B1',
    'por.1': 'P1', 'gre.1': 'G1', 'sco.1': 'SC0', 'sco.2': 'SC1', 'sco.3': 'SC2', 'sco.4': 'SC3',
  };

  const SECIMLER = {
    '1': { ad: 'MS 1', uzun: 'Ev sahibi kazanır' },
    X: { ad: 'MS X', uzun: 'Beraberlik' },
    '2': { ad: 'MS 2', uzun: 'Deplasman kazanır' },
    '1X': { ad: 'ÇŞ 1-X', uzun: 'Ev sahibi kaybetmez' },
    X2: { ad: 'ÇŞ X-2', uzun: 'Deplasman kaybetmez' },
    '12': { ad: 'ÇŞ 1-2', uzun: 'Beraberlik olmaz' },
    U15: { ad: '1,5 Üst', uzun: 'En az 2 gol' },
    A15: { ad: '1,5 Alt', uzun: 'En fazla 1 gol' },
    U25: { ad: '2,5 Üst', uzun: 'En az 3 gol' },
    A25: { ad: '2,5 Alt', uzun: 'En fazla 2 gol' },
    U35: { ad: '3,5 Üst', uzun: 'En az 4 gol' },
    A35: { ad: '3,5 Alt', uzun: 'En fazla 3 gol' },
    KGV: { ad: 'KG Var', uzun: 'İki takım da gol atar' },
    KGY: { ad: 'KG Yok', uzun: 'En az bir takım gol atamaz' },
  };
  // Nesne anahtar sırası sayısal anahtarları öne aldığı için sıra ayrıca tutulur
  const SECIM_SIRASI = ['1', 'X', '2', '1X', 'X2', '12', 'U15', 'A15', 'U25', 'A25', 'U35', 'A35', 'KGV', 'KGY'];
  // Veride bahis oranı bulunan seçimler
  const ORANLI = ['1', 'X', '2', 'U15', 'A15', 'U25', 'A25', 'U35', 'A35'];

  // Model ayarları
  const XG_PAYI = 0.6;        // xG varsa gol değeri: %60 xG + %40 gerçek gol
  const YARI_OMUR = 150;      // gün: bir maçın etkisi bu sürede yarıya iner
  const XI = Math.LN2 / YARI_OMUR;
  const ONCUL = 4;            // az maçlı takımları lig ortalamasına çeken öncülün gücü (gol cinsinden)
  const NG = 10;              // skor matrisinde takım başına en fazla gol
  const NN = NG + 1;
  const GUN = 864e5;

  // ---------- CSV ----------
  function csvOku(metin) {
    if (!metin) return [];
    const satirlar = metin.replace(/^﻿/, '').split(/\r?\n/);
    const bas = satirlar[0].split(',').map(s => s.trim());
    const out = [];
    for (let i = 1; i < satirlar.length; i++) {
      const s = satirlar[i];
      if (!s || !s.replace(/,/g, '').trim()) continue;
      const h = s.split(',');
      const o = {};
      for (let j = 0; j < bas.length; j++) if (bas[j]) o[bas[j]] = (h[j] || '').trim();
      out.push(o);
    }
    return out;
  }

  // ---------- Zaman: football-data saatleri İngiltere saatidir ----------
  function sonPazar(y, ay) {
    const d = new Date(Date.UTC(y, ay + 1, 0));
    d.setUTCDate(d.getUTCDate() - d.getUTCDay());
    return d.getTime();
  }
  function zamanCoz(tarih, saat) {
    const p = String(tarih || '').split('/');
    if (p.length !== 3) return null;
    const g = +p[0], a = +p[1] - 1;
    let y = +p[2];
    if (y < 100) y += 2000;
    if (!g || !(a >= 0) || !y) return null;
    let hh = 12, mm = 0, saatVar = false;
    const m = /^(\d{1,2}):(\d{2})/.exec(saat || '');
    if (m) { hh = +m[1]; mm = +m[2]; saatVar = true; }
    const yerel = Date.UTC(y, a, g, hh, mm);
    const yaz = yerel >= sonPazar(y, 2) + 3600e3 && yerel < sonPazar(y, 9) + 3600e3;
    return { t: yerel - (yaz ? 3600e3 : 0), saatVar };
  }

  // ---------- Oranlar ----------
  function sayi(v) {
    if (v === undefined || v === null || v === '') return null;
    const x = parseFloat(v);
    return isFinite(x) ? x : null;
  }
  function oranAl(r, k) { const x = sayi(r[k]); return x && x > 1.001 ? x : null; }
  function marj(o) {
    if (!o || o.some(x => !x)) return null;
    return o.reduce((a, x) => a + 1 / x, 0) - 1;
  }
  // Şirket payını "üs yöntemi" ile çıkarıp adil olasılıkları bulur
  function adilOlasilik(o) {
    if (!o || o.some(x => !x)) return null;
    const ters = o.map(x => 1 / x);
    const top = ters.reduce((a, b) => a + b, 0);
    if (top <= 1) return ters.map(v => v / top);
    let lo = 1, hi = 6;
    for (let i = 0; i < 60; i++) {
      const k = (lo + hi) / 2;
      const s = ters.reduce((a, v) => a + Math.pow(v, k), 0);
      if (s > 1) lo = k; else hi = k;
    }
    const k = (lo + hi) / 2;
    const p = ters.map(v => Math.pow(v, k));
    const s = p.reduce((a, b) => a + b, 0);
    return p.map(v => v / s);
  }
  // En keskin kaynak önce: bahis borsası, sonra Pinnacle, sonra şirket ortalaması
  function piyasaOku(r) {
    const al = ks => ks.map(k => oranAl(r, k));
    const bfe = al(['BFEH', 'BFED', 'BFEA']), ps = al(['PSH', 'PSD', 'PSA']), ort = al(['AvgH', 'AvgD', 'AvgA']);
    const bfeOu = al(['BFE>2.5', 'BFE<2.5']), psOu = al(['P>2.5', 'P<2.5']), ortOu = al(['Avg>2.5', 'Avg<2.5']);
    const uygun = (o, ust) => { const m = marj(o); return m !== null && m > -0.03 && m < ust; };
    let ms = null, kaynak = null;
    if (uygun(bfe, 0.06)) { ms = adilOlasilik(bfe); kaynak = 'borsa'; }
    else if (uygun(ps, 0.06)) { ms = adilOlasilik(ps); kaynak = 'pinnacle'; }
    else if (uygun(ort, 0.25)) { ms = adilOlasilik(ort); kaynak = 'ortalama'; }
    let ou = null;
    if (uygun(bfeOu, 0.06)) ou = adilOlasilik(bfeOu);
    else if (uygun(psOu, 0.06)) ou = adilOlasilik(psOu);
    else if (uygun(ortOu, 0.25)) ou = adilOlasilik(ortOu);
    return {
      ms, ou, kaynak,
      ort: { '1': ort[0], X: ort[1], '2': ort[2], U25: ortOu[0], A25: ortOu[1] },
      marj: marj(ort),
    };
  }

  // ---------- Maçlar ----------
  function maclariOku(metin, lig) {
    const out = [];
    for (const r of csvOku(metin)) {
      const kod = lig || r.Div;
      const ev = r.HomeTeam || r.HT, dep = r.AwayTeam || r.AT;
      if (!kod || !ev || !dep) continue;
      const z = zamanCoz(r.Date, r.Time);
      if (!z) continue;
      const eg = sayi(r.FTHG !== undefined ? r.FTHG : r.HG);
      const dg = sayi(r.FTAG !== undefined ? r.FTAG : r.AG);
      out.push({
        lig: kod, t: z.t, saatVar: z.saatVar, ev, dep, eg, dg,
        bitti: eg !== null && dg !== null,
        xe: sayi(r.HxG), xd: sayi(r.AxG),
        piyasa: piyasaOku(r),
      });
    }
    out.sort((a, b) => a.t - b.t);
    return out;
  }

  // ---------- ESPN maçları ----------
  // Amerikan oranı (+150, -200) -> ondalık oran (2,50, 1,50)
  function amerikanOran(v) {
    if (v === null || v === undefined || v === '') return null;
    if (/even/i.test(String(v))) return 2;
    const x = parseFloat(v);
    if (!isFinite(x) || x === 0) return null;
    const o = x > 0 ? 1 + x / 100 : 1 + 100 / -x;
    return o > 1.001 ? Math.round(o * 1000) / 1000 : null;
  }
  function espnOku(liste) {
    const out = [];
    for (const r of liste || []) {
      const kod = ESPN_KOD[r.s];
      const t = Date.parse(r.t);
      if (!kod || !isFinite(t) || !r.ev || !r.dep) continue;
      const o = (r.ml || []).map(amerikanOran);
      const ouO = (r.to || []).map(amerikanOran);
      const cizgi = parseFloat(String(r.tl || '').replace(/^[ou]/i, ''));
      const uygun = (x, ust) => { const m = marj(x); return m !== null && m > -0.03 && m < ust; };
      const ms = o.length === 3 && uygun(o, 0.2) ? adilOlasilik(o) : null;
      const ouGecerli = [1.5, 2.5, 3.5].includes(cizgi) && ouO.length === 2 && uygun(ouO, 0.2);
      const ort = { '1': o[0] || null, X: o[1] || null, '2': o[2] || null };
      if (ouGecerli) { const k = Math.round(cizgi * 10); ort['U' + k] = ouO[0]; ort['A' + k] = ouO[1]; }
      out.push({
        lig: kod, kupa: !!KUPALAR[kod], id: r.id, t, saatVar: true, ev: r.ev, dep: r.dep,
        piyasa: {
          ms, ou: ouGecerli ? adilOlasilik(ouO) : null, ouCizgi: ouGecerli ? cizgi : null,
          kaynak: 'draftkings', kaynakAd: 'DraftKings', ort,
          marj: ms ? marj(o) : null, marjOu: ouGecerli ? marj(ouO) : null,
        },
      });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  // ---------- Takım adı eşleştirme (ESPN adı -> football-data adı) ----------
  const ESANLAM = {
    man: 'manchester', utd: 'united', nottm: 'nottingham', weds: 'wednesday', wolves: 'wolverhampton',
    ein: 'eintracht', mgladbach: 'monchengladbach', gladbach: 'monchengladbach', sg: 'saint germain', st: 'saint',
    ste: 'saint', olympiakos: 'olympiacos', buyuksehyr: 'basaksehir', inter: 'internazionale', espanol: 'espanyol',
    rennais: 'rennes', qpr: 'queens park rangers', mk: 'milton keynes', psv: 'psv eindhoven', sp: 'sporting',
    leverkusen: 'leverkusen', bayern: 'bayern', munchen: 'munich', koln: 'cologne', nurnberg: 'nuremberg',
    gilloise: 'gilloise', vallecano: 'vallecano', for: 'fortuna', 'sittard': 'sittard', 'karagumruk': 'karagumruk',
    olympique: '', sint: 'saint',
  };
  // football-data'nın kısalttığı ve kurala sığmayan adlar
  const OZEL = {
    'ath madrid': 'atletico madrid', 'ath bilbao': 'athletic club', 'sp lisbon': 'sporting cp', 'sp braga': 'braga',
    'sp gijon': 'sporting gijon', 'paris sg': 'paris saint germain', 'nott m forest': 'nottingham forest',
    'man united': 'manchester united', 'man city': 'manchester city', 'm gladbach': 'monchengladbach',
    'west brom': 'west bromwich albion', 'sheffield weds': 'sheffield wednesday', 'st gilloise': 'union saint gilloise',
    'la coruna': 'deportivo coruna', 'for sittard': 'fortuna sittard', 'buyuksehyr': 'basaksehir',
    'oh leuven': 'oud heverlee leuven', 'levadeiakos': 'levadiakos', 'inverness c': 'inverness caledonian thistle',
    'hearts': 'heart of midlothian',
  };
  const DOLGU = new Set(['fc', 'afc', 'cf', 'sc', 'ac', 'as', 'ss', 'us', 'sk', 'fk', 'bk', 'cd', 'ud', 'sd', 'rc', 'rcd',
    'ca', 'club', 'calcio', 'sv', 'vfb', 'vfl', 'tsg', 'bsc', 'fsv', 'spvgg', 'de', 'la', 'el', 'the', 'and', 'of', 'real',
    'borussia', 'olympique', 'stade', 'ogc', 'losc', 'aj', 'kv', 'krc', 'kaa', 'rsc', 'if', 'ik', 'bb', 'nec', 'jk',
    'kas', 'cp', 'sad', 'hsc', 'ssc', 'acf', 'us', 'sco', 'rb', 'cfc', 'f', 'k', 'r', 'bv']);
  function sade(ad) {
    let s = String(ad).toLowerCase()
      .replace(/ı/g, 'i').replace(/ø/g, 'o').replace(/æ/g, 'ae').replace(/ß/g, 'ss').replace(/ł/g, 'l').replace(/đ/g, 'd')
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
    if (OZEL[s]) s = OZEL[s];
    const out = [];
    for (const p of s.split(' ')) {
      if (!p || /^\d+$/.test(p)) continue;
      const e = ESANLAM[p] !== undefined ? ESANLAM[p] : p;
      for (const q of e.split(' ')) if (q && !DOLGU.has(q)) out.push(q);
    }
    return out.length ? out : s.split(' ').filter(Boolean);
  }
  function benzerlik(a, b) {
    let es = 0;
    const kul = new Set();
    for (const x of a) {
      let en = 0, ej = -1;
      b.forEach((y, j) => {
        if (kul.has(j)) return;
        const v = x === y ? 1 : (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))) ? 0.9 : 0;
        if (v > en) { en = v; ej = j; }
      });
      if (ej >= 0) { es += en; kul.add(ej); }
    }
    const zar = (2 * es) / (a.length + b.length);
    const kapsar = es >= Math.min(a.length, b.length) - 0.15;
    return { zar, kapsar };
  }
  // adlar: ESPN adları; adaylar: football-data adları. Dönüş: Map(ESPN adı -> football-data adı)
  // kati: farklı liglerden geniş bir havuzda arama; yalnızca adı birebir tutan tek aday kabul edilir
  function takimEsle(adlar, adaylar, kati) {
    const A = [...new Set(adlar)].map(ad => ({ ad, t: sade(ad) }));
    const B = [...new Set(adaylar)].map(ad => ({ ad, t: sade(ad) }));
    const ciftler = [];
    for (const a of A) {
      const sk = B.map(b => ({ b, ...benzerlik(a.t, b.t) })).filter(x => x.zar >= 0.5 || (x.kapsar && x.zar > 0))
        .sort((x, y) => y.zar - x.zar);
      if (!sk.length) continue;
      if (kati) {
        const [bir, iki] = sk;
        if (bir.zar >= 0.99 && (!iki || iki.zar < 0.99)) ciftler.push({ a: a.ad, b: bir.b.ad, v: bir.zar });
      } else {
        for (const x of sk) ciftler.push({ a: a.ad, b: x.b.ad, v: x.zar + (x.kapsar ? 0.05 : 0) });
      }
    }
    ciftler.sort((x, y) => y.v - x.v);
    const sonuc = new Map(), alinan = new Set();
    for (const c of ciftler) {
      if (sonuc.has(c.a) || (!kati && alinan.has(c.b))) continue;
      sonuc.set(c.a, c.b);
      alinan.add(c.b);
    }
    return sonuc;
  }

  // ---------- Gol modeli (Dixon-Coles) ----------
  function tau(i, j, l, m, r) {
    if (i === 0 && j === 0) return 1 - l * m * r;
    if (i === 0 && j === 1) return 1 + l * r;
    if (i === 1 && j === 0) return 1 + m * r;
    if (i === 1 && j === 1) return 1 - r;
    return 1;
  }
  function golDegeri(g, x) { return x !== null && x !== undefined ? XG_PAYI * x + (1 - XG_PAYI) * g : g; }

  // Takımların hücum gücü (al) ve savunma zaafı (be) katsayılarını
  // zamana göre ağırlıklandırılmış en çok olabilirlik yöntemiyle bulur.
  function modelKur(maclar, ref, yukselenler, baslangic) {
    const idx = new Map(), ad = [];
    const id = n => { let i = idx.get(n); if (i === undefined) { i = ad.length; idx.set(n, i); ad.push(n); } return i; };
    const H = [], A = [], G1 = [], G2 = [], R1 = [], R2 = [], W = [];
    for (const m of maclar) {
      if (!m.bitti || m.t >= ref) continue;
      const w = Math.exp(-XI * (ref - m.t) / GUN);
      if (w < 0.03) continue;
      H.push(id(m.ev)); A.push(id(m.dep));
      G1.push(golDegeri(m.eg, m.xe)); G2.push(golDegeri(m.dg, m.xd));
      R1.push(m.eg); R2.push(m.dg); W.push(w);
    }
    const n = ad.length, nm = W.length;
    if (nm < 30 || n < 4) return null;

    // Ligden yeni çıkan takımlar genelde daha zayıftır: öncülleri buna göre
    const a0 = new Float64Array(n).fill(1), b0 = new Float64Array(n).fill(1);
    if (yukselenler) for (let i = 0; i < n; i++) if (yukselenler.has(ad[i])) { a0[i] = 0.8; b0[i] = 1.2; }

    const al = new Float64Array(n).fill(1), be = new Float64Array(n).fill(1);
    if (baslangic) for (let i = 0; i < n; i++) {
      const j = baslangic.idx.get(ad[i]);
      if (j !== undefined) { al[i] = baslangic.al[j]; be[i] = baslangic.be[j]; }
    }
    let sw = 0, s1 = 0, s2 = 0;
    for (let k = 0; k < nm; k++) { sw += W[k]; s1 += W[k] * G1[k]; s2 += W[k] * G2[k]; }
    let ch = baslangic ? baslangic.ch : s1 / sw, ca = baslangic ? baslangic.ca : s2 / sw;

    const S = new Float64Array(n), D = new Float64Array(n);
    const tur = baslangic ? 20 : 60;
    for (let it = 0; it < tur; it++) {
      S.fill(0); D.fill(0);
      for (let k = 0; k < nm; k++) {
        const h = H[k], a = A[k], w = W[k];
        S[h] += w * G1[k]; D[h] += w * ch * be[a];
        S[a] += w * G2[k]; D[a] += w * ca * be[h];
      }
      for (let i = 0; i < n; i++) al[i] = (S[i] + ONCUL * a0[i]) / (D[i] + ONCUL);
      S.fill(0); D.fill(0);
      for (let k = 0; k < nm; k++) {
        const h = H[k], a = A[k], w = W[k];
        S[a] += w * G1[k]; D[a] += w * ch * al[h];
        S[h] += w * G2[k]; D[h] += w * ca * al[a];
      }
      for (let i = 0; i < n; i++) be[i] = (S[i] + ONCUL * b0[i]) / (D[i] + ONCUL);
      let ma = 0, mb = 0;
      for (let i = 0; i < n; i++) { ma += al[i]; mb += be[i]; }
      ma /= n; mb /= n;
      for (let i = 0; i < n; i++) { al[i] /= ma; be[i] /= mb; }
      let n1 = 0, d1 = 0, n2 = 0, d2 = 0;
      for (let k = 0; k < nm; k++) {
        const h = H[k], a = A[k], w = W[k];
        n1 += w * G1[k]; d1 += w * al[h] * be[a];
        n2 += w * G2[k]; d2 += w * al[a] * be[h];
      }
      ch = n1 / d1; ca = n2 / d2;
    }

    // Düşük skorlu sonuçlar için Dixon-Coles düzeltmesi (rho)
    let rho = 0, enIyi = -Infinity;
    for (let r = -0.2; r <= 0.1001; r += 0.01) {
      let L = 0;
      for (let k = 0; k < nm; k++) {
        if (R1[k] > 1 || R2[k] > 1) continue;
        const t = tau(R1[k], R2[k], ch * al[H[k]] * be[A[k]], ca * al[A[k]] * be[H[k]], r);
        if (t <= 0) { L = -Infinity; break; }
        L += W[k] * Math.log(t);
      }
      if (L > enIyi) { enIyi = L; rho = Math.round(r * 100) / 100; }
    }
    return { idx, ad, al, be, ch, ca, rho, macSayisi: nm };
  }

  function modelGol(md, ev, dep) {
    if (!md) return null;
    const i = md.idx.get(ev), j = md.idx.get(dep);
    const aE = i === undefined ? 0.8 : md.al[i], bE = i === undefined ? 1.2 : md.be[i];
    const aD = j === undefined ? 0.8 : md.al[j], bD = j === undefined ? 1.2 : md.be[j];
    return { l: md.ch * aE * bD, m: md.ca * aD * bE, rho: md.rho, eksik: i === undefined || j === undefined };
  }

  // ---------- Skor olasılıkları ----------
  function poisson(l) {
    const a = new Float64Array(NN);
    a[0] = Math.exp(-l);
    for (let k = 1; k < NN; k++) a[k] = a[k - 1] * l / k;
    return a;
  }
  function skorMatrisi(l, m, rho) {
    const a = poisson(l), b = poisson(m), M = new Float64Array(NN * NN);
    let s = 0;
    for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) {
      let v = a[i] * b[j];
      if (i < 2 && j < 2) v *= Math.max(tau(i, j, l, m, rho), 0);
      M[i * NN + j] = v; s += v;
    }
    for (let k = 0; k < M.length; k++) M[k] /= s;
    return M;
  }
  function matrisOlasilik(M) {
    let p1 = 0, px = 0, p2 = 0, u15 = 0, u25 = 0, u35 = 0, kg = 0;
    for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) {
      const v = M[i * NN + j];
      if (i > j) p1 += v; else if (i === j) px += v; else p2 += v;
      const t = i + j;
      if (t >= 2) u15 += v;
      if (t >= 3) u25 += v;
      if (t >= 4) u35 += v;
      if (i > 0 && j > 0) kg += v;
    }
    return {
      '1': p1, X: px, '2': p2, '1X': p1 + px, X2: px + p2, '12': p1 + p2,
      U15: u15, A15: 1 - u15, U25: u25, A25: 1 - u25, U35: u35, A35: 1 - u35, KGV: kg, KGY: 1 - kg,
    };
  }
  function enOlasiSkorlar(M, adet) {
    const l = [];
    for (let i = 0; i < NN; i++) for (let j = 0; j < NN; j++) l.push({ e: i, d: j, p: M[i * NN + j] });
    l.sort((a, b) => b.p - a.p);
    return l.slice(0, adet || 6);
  }
  // Oranlardaki adil olasılıklarla uyumlu beklenen golleri bulur
  // (fark: ev - deplasman beklenen gol; toplam: 2,5 Alt/Üst ya da beraberlik ihtimalinden)
  function piyasaGol(ms, ou, rho, T0, cizgi) {
    const hedef = ms[0] - ms[2];
    const uk = 'U' + Math.round((cizgi || 2.5) * 10);
    const olc = (T, s) => matrisOlasilik(skorMatrisi((T + s) / 2, (T - s) / 2, rho));
    let T = T0 > 0.8 && T0 < 6 ? T0 : 2.6, s = 0;
    for (let it = 0; it < 5; it++) {
      let lo = -T + 0.04, hi = T - 0.04;
      for (let k = 0; k < 32; k++) {
        const md = (lo + hi) / 2, P = olc(T, md);
        if (P['1'] - P['2'] < hedef) lo = md; else hi = md;
      }
      s = (lo + hi) / 2;
      let tlo = Math.abs(s) + 0.08, thi = 8;
      for (let k = 0; k < 32; k++) {
        const md = (tlo + thi) / 2, P = olc(md, s);
        if (ou ? P[uk] < ou[0] : P.X > ms[1]) tlo = md; else thi = md;
      }
      T = (tlo + thi) / 2;
    }
    return { l: (T + s) / 2, m: (T - s) / 2 };
  }

  // Bir maçın tüm analizi. İhtimaller önce oranlardan, oran yoksa modelden.
  function macAnaliz(mac, md) {
    const pz = mac.piyasa || {};
    const mg = modelGol(md, mac.ev, mac.dep);
    const rho = md ? md.rho : -0.06;
    const model = mg ? matrisOlasilik(skorMatrisi(mg.l, mg.m, rho)) : null;
    let gol, p, kaynak;
    if (pz.ms) {
      gol = piyasaGol(pz.ms, pz.ou, rho, mg ? mg.l + mg.m : 0, pz.ouCizgi);
      p = matrisOlasilik(skorMatrisi(gol.l, gol.m, rho));
      p['1'] = pz.ms[0]; p.X = pz.ms[1]; p['2'] = pz.ms[2];
      p['1X'] = pz.ms[0] + pz.ms[1]; p.X2 = pz.ms[1] + pz.ms[2]; p['12'] = pz.ms[0] + pz.ms[2];
      if (pz.ou) { const k = Math.round((pz.ouCizgi || 2.5) * 10); p['U' + k] = pz.ou[0]; p['A' + k] = pz.ou[1]; }
      kaynak = 'piyasa';
    } else if (mg) {
      gol = { l: mg.l, m: mg.m }; p = model; kaynak = 'model';
    } else {
      return null;
    }
    return { p, model, modelGol: mg, gol, kaynak, skorlar: enOlasiSkorlar(skorMatrisi(gol.l, gol.m, rho), 6) };
  }

  // ---------- Sonuçlar ----------
  function tuttuMu(k, e, d) {
    switch (k) {
      case '1': return e > d;
      case 'X': return e === d;
      case '2': return e < d;
      case '1X': return e >= d;
      case 'X2': return e <= d;
      case '12': return e !== d;
      case 'U15': return e + d >= 2;
      case 'A15': return e + d <= 1;
      case 'U25': return e + d >= 3;
      case 'A25': return e + d <= 2;
      case 'U35': return e + d >= 4;
      case 'A35': return e + d <= 3;
      case 'KGV': return e > 0 && d > 0;
      case 'KGY': return e === 0 || d === 0;
      default: return false;
    }
  }

  function puanDurumu(maclar) {
    const T = new Map();
    const al = n => {
      if (!T.has(n)) T.set(n, { ad: n, o: 0, g: 0, b: 0, m: 0, ag: 0, yg: 0, p: 0, form: [] });
      return T.get(n);
    };
    for (const m of maclar) {
      if (!m.bitti) continue;
      const e = al(m.ev), d = al(m.dep);
      e.o++; d.o++;
      e.ag += m.eg; e.yg += m.dg; d.ag += m.dg; d.yg += m.eg;
      if (m.eg > m.dg) { e.g++; d.m++; e.p += 3; e.form.push('G'); d.form.push('M'); }
      else if (m.eg < m.dg) { d.g++; e.m++; d.p += 3; e.form.push('M'); d.form.push('G'); }
      else { e.b++; d.b++; e.p++; d.p++; e.form.push('B'); d.form.push('B'); }
    }
    const liste = [...T.values()].sort((a, b) => b.p - a.p || (b.ag - b.yg) - (a.ag - a.yg) || b.ag - a.ag);
    liste.forEach((t, i) => { t.sira = i + 1; });
    return new Map(liste.map(t => [t.ad, t]));
  }

  // ---------- Geriye dönük test ----------
  function haftaBasi(t) {
    const d = new Date(t);
    const g = (d.getUTCDay() + 6) % 7;
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - g);
  }
  // Her haftanın maçlarını yalnızca o haftadan önceki verilerle tahmin eder
  function geriTest(ligler) {
    const kayitlar = [];
    for (const L of ligler) {
      const bitenler = L.bu.filter(m => m.bitti);
      if (!bitenler.length) continue;
      const tum = L.onceki.filter(m => m.bitti).concat(bitenler);
      const gruplar = new Map();
      for (const m of bitenler) {
        const h = haftaBasi(m.t);
        if (!gruplar.has(h)) gruplar.set(h, []);
        gruplar.get(h).push(m);
      }
      let son = null;
      for (const h of [...gruplar.keys()].sort((a, b) => a - b)) {
        const md = modelKur(tum, h, L.yukselenler, son);
        if (md) son = md;
        for (const m of gruplar.get(h)) {
          const mg = modelGol(md, m.ev, m.dep);
          const pz = m.piyasa;
          kayitlar.push({
            lig: L.kod, t: m.t, ev: m.ev, dep: m.dep, eg: m.eg, dg: m.dg,
            model: mg ? matrisOlasilik(skorMatrisi(mg.l, mg.m, md.rho)) : null,
            adil: pz.ms ? {
              '1': pz.ms[0], X: pz.ms[1], '2': pz.ms[2],
              U25: pz.ou ? pz.ou[0] : null, A25: pz.ou ? pz.ou[1] : null,
            } : null,
            ort: pz.ort, marj: pz.marj,
          });
        }
      }
    }
    kayitlar.sort((a, b) => a.t - b.t);
    return kayitlar;
  }

  function stratejiler(kayitlar, gunAnahtari) {
    const S = {
      favori: { ad: 'Her maçta favoriyi oyna', bahisler: [] },
      deger: { ad: 'Modelin "değerli" bulduklarını oyna', bahisler: [] },
      k3: { ad: 'Her gün 3 maçlık banko kupon', bahisler: [] },
      k5: { ad: 'Her gün 5 maçlık banko kupon', bahisler: [] },
    };
    const gunler = new Map();
    for (const r of kayitlar) {
      const o = r.ort;
      const adilP = k => (r.adil && r.adil[k] !== null && r.adil[k] !== undefined ? r.adil[k] : null);
      if (o['1'] && o.X && o['2']) {
        const k = ['1', 'X', '2'].reduce((a, b) => (o[b] < o[a] ? b : a));
        S.favori.bahisler.push({ t: r.t, oran: o[k], tuttu: tuttuMu(k, r.eg, r.dg), p: adilP(k) });
      }
      if (r.model) {
        let en = null;
        for (const k of ORANLI) {
          if (!o[k]) continue;
          const ev = r.model[k] * o[k] - 1;
          if (ev >= 0.05 && (!en || ev > en.ev)) en = { k, ev };
        }
        if (en) S.deger.bahisler.push({ t: r.t, oran: o[en.k], tuttu: tuttuMu(en.k, r.eg, r.dg), p: adilP(en.k) });
      }
      if (r.adil) {
        let en = null;
        for (const k of ORANLI) {
          const p = r.adil[k], oo = o[k];
          if (p === null || p === undefined || !oo || oo < 1.1) continue;
          if (!en || p > en.p) en = { k, p, oran: oo };
        }
        if (en) {
          const g = gunAnahtari(r.t);
          if (!gunler.has(g)) gunler.set(g, []);
          gunler.get(g).push(Object.assign(en, { r }));
        }
      }
    }
    for (const liste of gunler.values()) {
      liste.sort((a, b) => b.p - a.p);
      for (const [n, key] of [[3, 'k3'], [5, 'k5']]) {
        if (liste.length < n) continue;
        const sec = liste.slice(0, n);
        S[key].bahisler.push({
          t: Math.max(...sec.map(s => s.r.t)),
          oran: sec.reduce((a, s) => a * s.oran, 1),
          tuttu: sec.every(s => tuttuMu(s.k, s.r.eg, s.r.dg)),
          p: sec.reduce((a, s) => a * s.p, 1),
        });
      }
    }
    for (const s of Object.values(S)) {
      s.bahisler.sort((a, b) => a.t - b.t);
      let kum = 0, tutan = 0, bek = 0, bekN = 0;
      s.seri = [];
      for (const b of s.bahisler) {
        kum += b.tuttu ? 100 * (b.oran - 1) : -100;
        if (b.tuttu) tutan++;
        if (b.p !== null) { bek += b.p * b.oran - 1; bekN++; }
        s.seri.push({ t: b.t, v: kum });
      }
      // Adil ihtimallere göre uzun vadede beklenen getiri (şans payından arındırılmış)
      s.beklenen = bekN ? bek / bekN : null;
      s.sayi = s.bahisler.length;
      s.tutan = tutan;
      s.yatirilan = 100 * s.sayi;
      s.donen = s.yatirilan + kum;
      s.kar = kum;
      s.getiri = s.sayi ? kum / s.yatirilan : 0;
    }
    return S;
  }

  function isabet(kayitlar) {
    let n = 0, bP = 0, bM = 0, dP = 0, dM = 0;
    const brier = (P, g) => ['1', 'X', '2'].reduce((a, k) => a + Math.pow(P[k] - (k === g ? 1 : 0), 2), 0);
    const tahmin = P => ['1', 'X', '2'].reduce((a, b) => (P[b] > P[a] ? b : a));
    for (const r of kayitlar) {
      if (!r.adil || !r.model) continue;
      const g = r.eg > r.dg ? '1' : r.eg === r.dg ? 'X' : '2';
      bP += brier(r.adil, g); bM += brier(r.model, g);
      if (tahmin(r.adil) === g) dP++;
      if (tahmin(r.model) === g) dM++;
      n++;
    }
    return n ? { n, brierPiyasa: bP / n, brierModel: bM / n, dogruPiyasa: dP / n, dogruModel: dM / n } : { n: 0 };
  }

  // Oranların söylediği ihtimal ile gerçekleşme sıklığının karşılaştırması
  function kalibrasyon(kayitlar) {
    const kova = Array.from({ length: 10 }, (_, i) => ({ alt: i / 10, n: 0, p: 0, t: 0 }));
    for (const r of kayitlar) {
      if (!r.adil) continue;
      for (const k of ['1', 'X', '2']) {
        const p = r.adil[k], b = Math.min(9, Math.floor(p * 10));
        kova[b].n++; kova[b].p += p;
        if (tuttuMu(k, r.eg, r.dg)) kova[b].t++;
      }
    }
    return kova.filter(k => k.n >= 30).map(k => ({ alt: k.alt, n: k.n, soylenen: k.p / k.n, gerceklesen: k.t / k.n }));
  }

  // ---------- Kupon sihirbazı ----------
  // Hedef orana (hedef ile hedef×1,3 arası) ulaşan kuponları her maç sayısı için kurar.
  // Aynı toplam orana ulaşan kuponların tutma ihtimali zaten neredeyse aynıdır (≈ 1 ÷ oran),
  // bu yüzden seçim şunlara göre yapılır: oranı hedefe uygun seçimler (dengeli kupon),
  // gol modelinin de desteklediği seçimler, mümkünse gerçek oranı bilinen seçimler ve
  // çeşitlilik (bir türden en fazla yarısı kadar). Bir maçtan en fazla bir seçim.
  const AILE = { '1': 'ms', X: 'ms', '2': 'ms', '1X': 'cs', X2: 'cs', '12': 'cs', KGV: 'kg', KGY: 'kg' };
  const aile = k => AILE[k] || 'au';
  function kuponKur(adaylar, hedef, maxMac) {
    const sonuc = [];
    for (let n = 1; n <= maxMac; n++) {
      let k = kuponDene(adaylar, hedef, n, Math.max(1, Math.ceil(n / 2)));
      if (!k && n > 1) k = kuponDene(adaylar, hedef, n, n);
      if (k) sonuc.push(k);
    }
    return sonuc;
  }
  function kuponDene(adaylar, hedef, n, kota) {
    const ayaklar = [], kullanilan = new Set(), aileSay = {};
    let top = 1;
    for (let i = 0; i < n; i++) {
      const kalan = n - i;
      const R = hedef / top;
      const L = Math.pow(R * 1.05, 1 / kalan);                 // kalan her seçim için ideal oran
      let en = null;
      for (const a of adaylar) {
        if (kullanilan.has(a.mac.key)) continue;
        for (const s of a.secenekler) {
          const f = aile(s.k);
          if ((aileSay[f] || 0) >= kota) continue;
          if (kalan === 1) { if (s.oran < R || s.oran > R * 1.3) continue; }
          else if (Math.abs(Math.log(s.oran / L)) > Math.log(1.35)) continue;
          const puan = Math.log(s.carpan || 1) - 0.6 * Math.abs(Math.log(s.oran / L))
            + (s.tahmini ? 0 : 0.02) + (aileSay[f] ? 0 : 0.015) + 0.05 * s.p;
          if (!en || puan > en.puan) en = { a, s, puan };
        }
      }
      if (!en) return null;
      ayaklar.push({ mac: en.a.mac, k: en.s.k, p: en.s.p, oran: en.s.oran, tahmini: !!en.s.tahmini, mp: en.s.mp === undefined ? null : en.s.mp });
      kullanilan.add(en.a.mac.key);
      aileSay[aile(en.s.k)] = (aileSay[aile(en.s.k)] || 0) + 1;
      top *= en.s.oran;
    }
    if (top < hedef || top > hedef * 1.3) return null;
    return { n, ayaklar, oran: top, p: ayaklar.reduce((x, y) => x * y.p, 1) };
  }

  // (Eski yöntem: toplam ihtimali en büyüten dinamik programlama. Artık kullanılmıyor.)
  function sihirbaz(adaylar, hedef, maxMac) {
    const COZ = 0.004;
    const bMin = Math.ceil(Math.log(hedef) / COZ - 1e-9);
    const bMax = Math.floor(Math.log(hedef * 1.3) / COZ);
    const gruplar = [];
    for (const a of adaylar) {
      const sec = [];
      for (const s of a.secenekler) {
        if (!(s.oran >= 1.05) || !(s.p > 0)) continue;
        const b = Math.floor(Math.log(s.oran) / COZ);
        if (b > bMax) continue;
        sec.push({ ...s, b, lp: Math.log(s.puan > 0 ? s.puan : s.p) });
      }
      if (sec.length) gruplar.push({ mac: a.mac, sec });
    }
    const NB = bMax + 1, NK = maxMac + 1;
    let dp = new Float64Array(NK * NB).fill(-Infinity);
    dp[0] = 0;
    const izler = [];
    for (const g of gruplar) {
      const yeni = dp.slice();
      const iz = new Uint8Array(NK * NB);
      for (let n = 0; n < maxMac; n++) {
        for (let b = 0; b < NB; b++) {
          const v = dp[n * NB + b];
          if (v === -Infinity) continue;
          for (let c = 0; c < g.sec.length; c++) {
            const nb = b + g.sec[c].b;
            if (nb > bMax) continue;
            const hucre = (n + 1) * NB + nb, nv = v + g.sec[c].lp;
            if (nv > yeni[hucre]) { yeni[hucre] = nv; iz[hucre] = c + 1; }
          }
        }
      }
      izler.push(iz);
      dp = yeni;
    }
    const sonuc = [];
    for (let n = 1; n <= maxMac; n++) {
      let en = -Infinity, bb = -1;
      for (let b = bMin; b <= bMax; b++) { const v = dp[n * NB + b]; if (v > en) { en = v; bb = b; } }
      if (bb < 0) continue;
      const ayaklar = [];
      let cn = n, cb = bb;
      for (let g = gruplar.length - 1; g >= 0 && cn > 0; g--) {
        const c = izler[g][cn * NB + cb];
        if (c) {
          const s = gruplar[g].sec[c - 1];
          ayaklar.push({ mac: gruplar[g].mac, k: s.k, p: s.p, oran: s.oran, tahmini: !!s.tahmini, mp: s.mp === undefined ? null : s.mp });
          cn--; cb -= s.b;
        }
      }
      if (cn !== 0) continue;
      ayaklar.reverse();
      sonuc.push({
        n, ayaklar,
        oran: ayaklar.reduce((a, x) => a * x.oran, 1),
        p: ayaklar.reduce((a, x) => a * x.p, 1),
      });
    }
    return sonuc;
  }

  const api = {
    LIGLER, KUPALAR, ESPN_KOD, SECIMLER, SECIM_SIRASI, ORANLI,
    csvOku, zamanCoz, adilOlasilik, marj, piyasaOku, maclariOku, amerikanOran, espnOku, sade, takimEsle,
    modelKur, modelGol, skorMatrisi, matrisOlasilik, enOlasiSkorlar, piyasaGol, macAnaliz,
    tuttuMu, puanDurumu, geriTest, stratejiler, isabet, kalibrasyon, sihirbaz, kuponKur,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else kok.KuponModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
