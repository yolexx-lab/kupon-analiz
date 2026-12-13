/* Kupon Analiz – arayüz */
(function () {
  'use strict';

  const M = window.KuponModel;
  const V = window.VERI;

  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s === null || s === undefined ? '' : s)
    .replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const depo = {
    al(k, v) { try { const x = localStorage.getItem(k); return x === null ? v : JSON.parse(x); } catch (e) { return v; } },
    koy(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* tarayıcı izin vermezse geç */ } },
  };

  // ---------- Biçimlendirme ----------
  const TZ = 'Europe/Istanbul';
  const gunFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  const saatFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const gunAdFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' });
  const uzunFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const kisaFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: 'numeric', month: 'short' });
  const ayFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: 'UTC', month: 'short' });
  const ondalik = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const gunKey = t => gunFmt.format(new Date(t));
  const fO = o => (o ? ondalik.format(o) : '–');
  const fG = v => ondalik.format(v);
  const fS = v => Math.round(v).toLocaleString('tr-TR');
  const fTL = v => fS(v) + ' TL';
  const fP = p => {
    if (p === null || p === undefined || isNaN(p)) return '–';
    const v = p * 100;
    if (v >= 9.95) return '%' + Math.round(v);
    if (v >= 0.995) return '%' + v.toLocaleString('tr-TR', { maximumFractionDigits: 1 });
    return '%' + v.toLocaleString('tr-TR', { maximumSignificantDigits: 2 });
  };
  const fTL1 = v => v.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' TL';
  const oranOku = s => { const x = parseFloat(String(s || '').trim().replace(',', '.')); return x > 1 ? x : null; };
  const tutarOku = s => { const x = parseFloat(String(s || '').replace(/\s/g, '').replace(/\./g, '').replace(',', '.')); return x > 0 ? x : 0; };

  if (!M || !V) {
    $('#icerik').innerHTML = location.protocol === 'file:'
      ? '<div class="hata"><b>Veriler bulunamadı.</b><p>Bu sayfayı doğrudan açmak yerine klasördeki <b>Kupon Analiz</b> dosyasına çift tıkla. Veriler indirilir ve site öyle açılır. İnternet bağlantını da kontrol et.</p></div>'
      : '<div class="hata"><b>Veriler yüklenemedi.</b><p>İnternet bağlantını kontrol edip sayfayı yenile.</p></div>';
    $('#kupon').hidden = true;
    $('.sekmeler').hidden = true;
    $('#guncelleme').textContent = 'Veri yok';
    return;
  }

  // İnternette yayınlanan sürüm mü (GitHub Pages), bilgisayarda açılan sürüm mü?
  const WEB = V.ortam === 'web';
  if (WEB) {
    $('#liste-notu').textContent = 'Önümüzdeki 7 günün maçları. Liste ve oranlar her 2 saatte bir kendiliğinden yenilenir.';
    $('#yenileme-notu').textContent = 'Site her 2 saatte bir kendiliğinden güncellenir.';
  }

  // ---------- Durum ----------
  const durum = {
    gun: null, lig: 'hepsi', ara: '',
    acik: new Set(),
    kupon: depo.al('ka-kupon', []),
    tutar: depo.al('ka-tutar', 100),
    sh: { hedef: 3, gun: null, max: 4, guven: 0.6, tur: 'hepsi', sonuc: [] },
    karne: null,
    deneme: depo.al('ka-deneme', []),
  };
  if (!Array.isArray(durum.kupon)) durum.kupon = [];
  if (!(durum.tutar >= 0)) durum.tutar = 100;

  const LIG = {};
  const MACLAR = [];
  const MAC_KEY = new Map();
  const ELLE = new Map();

  const ligKisa = kod => { const l = kod && (M.LIGLER[kod] || M.KUPALAR[kod]); return l ? `${l[1]} · ${l[0]}` : 'Diğer maç'; };
  const ONCELIK = ['T1', 'UCL', 'UEL', 'UECL'];
  const sira = k => { const i = ONCELIK.indexOf(k); return i < 0 ? 99 : i; };
  const ligSirala = (a, b) => sira(a) - sira(b) || ligKisa(a).localeCompare(ligKisa(b), 'tr');

  // ---------- Veriyi hazırla ----------
  function hazirla() {
    const simdi = Date.now();
    const fikstur = V.fikstur ? M.maclariOku(V.fikstur, null) : [];
    for (const kod of Object.keys(M.LIGLER)) {
      const ham = V.ligler && V.ligler[kod];
      if (!ham) continue;
      const bu = ham.bu ? M.maclariOku(ham.bu, kod) : [];
      const onceki = ham.onceki ? M.maclariOku(ham.onceki, kod) : [];
      if (!bu.length && !onceki.length) continue;
      const oncekiT = new Set(), buT = new Set();
      onceki.forEach(m => { oncekiT.add(m.ev); oncekiT.add(m.dep); });
      bu.forEach(m => { buT.add(m.ev); buT.add(m.dep); });
      fikstur.forEach(m => { if (m.lig === kod) { buT.add(m.ev); buT.add(m.dep); } });
      const yukselenler = oncekiT.size ? new Set([...buT].filter(t => !oncekiT.has(t))) : null;
      LIG[kod] = {
        kod, bu, onceki, yukselenler,
        model: M.modelKur(onceki.concat(bu), simdi, yukselenler),
        korner: M.sayiModeli(onceki.concat(bu), simdi, 'kE', 'kD', M.EK_AYAR.korner),
        kart: M.sayiModeli(onceki.concat(bu), simdi, 'ktE', 'ktD', M.EK_AYAR.kart),
        iy: M.iyPayi(onceki.concat(bu)),
        tablo: M.puanDurumu(bu),
        takimlar: [...(buT.size ? buT : oncekiT)].sort((a, b) => a.localeCompare(b, 'tr')),
      };
    }
    // Başlamamış maçlar
    for (const f of fikstur) {
      const L = LIG[f.lig];
      if (!L || f.bitti || f.t < simdi - 5 * 60e3) continue;
      if (L.bu.some(m => m.bitti && m.ev === f.ev && m.dep === f.dep && Math.abs(m.t - f.t) < 3 * 864e5)) continue;
      const a = M.macAnaliz(f, L.model);
      if (!a) continue;
      macEkle({ kod: f.lig, ev: f.ev, dep: f.dep, evT: { kod: f.lig, ad: f.ev }, depT: { kod: f.lig, ad: f.dep }, t: f.t, saatVar: f.saatVar, pz: f.piyasa, a });
    }
    espnEkle(simdi);
    for (const m of MACLAR) ekEkle(m);
    MACLAR.sort((x, y) => x.t - y.t || ligSirala(x.kod, y.kod) || x.ev.localeCompare(y.ev, 'tr'));

    // Kupondaki seçimleri güncelle; maçı 3 saatten önce başlamış olanları çıkar
    durum.kupon = durum.kupon.filter(x => x && x.key && M.SECIMLER[x.k] && typeof x.p === 'number' && (!x.t || x.t > simdi - 3 * 3600e3));
    for (const x of durum.kupon) {
      const mac = MAC_KEY.get(x.key);
      if (!mac) continue;
      x.p = mac.a.p[x.k];
      x.ortOran = mac.pz.ort[x.k] || null;
      if (!x.oranElle) { x.oran = x.ortOran || tahminiOran(mac, x.k); x.tahmini = !x.ortOran; }
    }
    kuponKaydet();
  }

  // İlk yarı, korner ve kart ihtimallerini maçın analizine ekler
  function sayiTahmin(alan, E, D) {
    const L1 = E && LIG[E.kod], L2 = D && LIG[D.kod];
    if (!L1 || !L2 || !L1[alan] || !L2[alan]) return null;
    if (E.kod === D.kod) return M.sayiBeklenen(L1[alan], E.ad, D.ad);
    // Farklı liglerden takımlar (kupalar): her takımın kendi ligindeki katsayısı, iki ligin ortalama tabanıyla
    const a = L1[alan], b = L2[alan], i = a.idx.get(E.ad), j = b.idx.get(D.ad);
    if (i === undefined || j === undefined) return null;
    return { l: (a.bh + b.bh) / 2 * a.ur[i] * b.ve[j], m: (a.ba + b.ba) / 2 * b.ur[j] * a.ve[i], k: Math.min(a.k, b.k), yaklasik: true };
  }
  function ekEkle(mac) {
    const L = mac.evT && LIG[mac.evT.kod];
    const ek = M.ekOlasiliklar(mac.a.gol, {
      iy: L ? L.iy : { e: 0.44, d: 0.44 },
      korner: sayiTahmin('korner', mac.evT, mac.depT),
      kart: sayiTahmin('kart', mac.evT, mac.depT),
    });
    // Oran olmayan maçlarda p ile model aynı nesne olabilir; modeli kirletmemek için kopyala
    if (mac.a.p === mac.a.model) mac.a.p = { ...mac.a.p };
    Object.assign(mac.a.p, ek.p);
    mac.a.ek = ek.bilgi;
  }

  function macEkle(mac) {
    mac.key = `${mac.kod}|${mac.ev}|${mac.dep}|${gunKey(mac.t)}`;
    if (MAC_KEY.has(mac.key)) return;
    MACLAR.push(mac);
    MAC_KEY.set(mac.key, mac);
  }

  // ESPN: kupa maçları ve football-data listesinde henüz olmayan lig maçları (oranlar DraftKings)
  function espnEkle(simdi) {
    const espn = V.espn ? M.espnOku(V.espn).filter(e => e.t >= simdi - 5 * 60e3) : [];
    if (!espn.length) return;
    // ESPN adı -> football-data takımı. Önce lig maçlarından (güvenilir), kalan kupa takımları birebir ad eşleşmesiyle.
    const harita = new Map();
    const ligAdlari = {};
    for (const e of espn) if (!e.kupa && LIG[e.lig]) (ligAdlari[e.lig] = ligAdlari[e.lig] || []).push(e.ev, e.dep);
    for (const kod in ligAdlari) {
      for (const [a, b] of M.takimEsle(ligAdlari[kod], LIG[kod].takimlar, false)) harita.set(a, { kod, ad: b });
    }
    const havuz = new Map();
    for (const kod in LIG) for (const t of LIG[kod].takimlar) if (!havuz.has(t)) havuz.set(t, kod);
    const kupaAdlari = [];
    for (const e of espn) if (e.kupa) for (const a of [e.ev, e.dep]) if (!harita.has(a)) kupaAdlari.push(a);
    for (const [a, b] of M.takimEsle(kupaAdlari, [...havuz.keys()], true)) harita.set(a, { kod: havuz.get(b), ad: b });

    // football-data listesinde zaten olan maçları atlamak için: lig|gün|takım
    const var_ = new Set();
    for (const m of MACLAR) for (const t of [m.ev, m.dep]) var_.add(`${m.kod}|${gunKey(m.t)}|${t}`);

    for (const e of espn) {
      const he = harita.get(e.ev), hd = harita.get(e.dep);
      if (e.kupa) {
        const a = M.macAnaliz({ ev: e.ev, dep: e.dep, piyasa: e.piyasa }, null);
        if (a) macEkle({ kod: e.lig, ev: e.ev, dep: e.dep, evT: he || null, depT: hd || null, t: e.t, saatVar: true, pz: e.piyasa, a });
        continue;
      }
      const L = LIG[e.lig];
      if (!L) continue;
      const ev = he && he.kod === e.lig ? he.ad : null;
      const dep = hd && hd.kod === e.lig ? hd.ad : null;
      const g = gunKey(e.t);
      if ((ev && var_.has(`${e.lig}|${g}|${ev}`)) || (dep && var_.has(`${e.lig}|${g}|${dep}`))) continue;
      const a = M.macAnaliz({ ev: ev || e.ev, dep: dep || e.dep, piyasa: e.piyasa }, ev && dep ? L.model : null);
      if (!a) continue;
      macEkle({
        kod: e.lig, ev: ev || e.ev, dep: dep || e.dep,
        evT: ev ? { kod: e.lig, ad: ev } : null, depT: dep ? { kod: e.lig, ad: dep } : null,
        t: e.t, saatVar: true, pz: e.piyasa, a,
      });
    }
  }

  function ustBilgi() {
    const g = V.guncelleme ? new Date(V.guncelleme) : null;
    const parca = [g && !isNaN(g) ? `Veriler ${uzunFmt.format(g)} itibarıyla güncel` : 'Veri tarihi bilinmiyor'];
    parca.push(`${MACLAR.length} yaklaşan maç`);
    if (V.eksik && V.eksik.length) parca.push(`İndirilemeyen: ${V.eksik.map(k => (M.LIGLER[k] ? ligKisa(k) : k)).join(', ')}`);
    $('#guncelleme').textContent = parca.join(' · ');
  }

  function gunEtiketi(k) {
    if (k === gunKey(Date.now())) return 'Bugün';
    if (k === gunKey(Date.now() + 864e5)) return 'Yarın';
    const [y, a, g] = k.split('-').map(Number);
    return gunAdFmt.format(new Date(Date.UTC(y, a - 1, g, 12)));
  }

  // ---------- Maç kartları ----------
  const KART = [['1', '1'], ['X', 'X'], ['2', '2'], ['U25', '2,5 Üst'], ['A25', '2,5 Alt'], ['KGV', 'KG Var'], ['KGY', 'KG Yok']];
  const seciliMi = (key, k) => durum.kupon.some(x => x.key === key && x.k === k);

  function secimButonu(mac, k, etiket) {
    const p = mac.a.p[k];
    const o = mac.pz && mac.pz.ort ? mac.pz.ort[k] : null;
    return `<button class="sec" data-key="${esc(mac.key)}" data-k="${k}" aria-pressed="${seciliMi(mac.key, k)}" title="${esc(M.SECIMLER[k].uzun)} · adil oran ${fO(1 / p)}">`
      + `<span class="sec-ad">${etiket}</span><span class="sec-p">${fP(p)}</span>`
      + `<span class="sec-o">${o ? fO(o) : `<i>adil ${fO(1 / p)}</i>`}</span>`
      + `<span class="sec-bar" style="width:${Math.min(100, p * 100).toFixed(1)}%"></span></button>`;
  }

  function secimlerHTML(mac) {
    const g = (a, b) => `<div class="grup">${KART.slice(a, b).map(([k, e]) => secimButonu(mac, k, e)).join('')}</div>`;
    return `<div class="secimler">${g(0, 3)}${g(3, 5)}${g(5, 7)}</div>` + ekOzet(mac);
  }
  // Favorinin kazandığı kombinelerden en yüksek ihtimallisi
  function enIyiKombine(mac) {
    const p = mac.a.p, f = p['1'] >= p['2'] ? '1' : '2';
    const l = ['U25', 'A25', 'KGV', 'KGY'].map(k => f + '_' + k).filter(k => p[k] >= 0.4);
    return l.length ? l.reduce((a, b) => (p[b] > p[a] ? b : a)) : null;
  }
  function ekOzet(mac) {
    const ek = mac.a.ek || {}, p = mac.a.p, parca = [];
    const kb = enIyiKombine(mac);
    if (kb) parca.push(`Kombine: <b>${esc(M.SECIMLER[kb].ad)} ${fP(p[kb])}</b>`);
    if (p.IYU05 !== undefined) parca.push(`İlk yarı gol: <b>${fP(p.IYU05)}</b>`);
    if (ek.korner) parca.push(`Beklenen korner: <b>${fG(ek.korner.l + ek.korner.m)}</b> <span class="soluk">(9,5 Üst ${fP(p.KU95)})</span>`);
    if (ek.kart) parca.push(`Beklenen kart: <b>${fG(ek.kart.l + ek.kart.m)}</b> <span class="soluk">(4,5 Üst ${fP(p.KTU45)})</span>`);
    return parca.length ? `<div class="ek-ozet kucuk">${parca.join('<span class="nokta">·</span>')}</div>` : '';
  }

  // T: { kod, ad } – takımın football-data'daki ligi ve adı
  const takimSatiri = T => { const L = T && LIG[T.kod]; return L ? L.tablo.get(T.ad) : null; };
  function siraRozeti(T, macKod) {
    const s = takimSatiri(T);
    if (!s) return '';
    const baska = T.kod !== macKod;
    return `<span class="sira" title="${esc(baska ? ligKisa(T.kod) + ' sırası' : 'Lig sırası')}">${s.sira}.</span>`;
  }

  function macKarti(mac, hepAcik) {
    const acik = hepAcik || durum.acik.has(mac.key);
    const ust = [];
    if (mac.t) ust.push(`<span class="saat">${mac.saatVar ? saatFmt.format(new Date(mac.t)) : 'Saat belli değil'}</span>`);
    if (mac.t && durum.gun === 'hepsi') ust.push(`<span>${esc(gunEtiketi(gunKey(mac.t)))}</span>`);
    ust.push(`<span>${esc(ligKisa(mac.kod))}</span>`);
    return `<article class="mac" data-mac="${esc(mac.key)}">`
      + `<div class="mac-ust">${ust.join('<span class="nokta">·</span>')}</div>`
      + `<div class="takimlar"><span>${siraRozeti(mac.evT, mac.kod)}${esc(mac.ev)}</span><span class="vs">–</span><span>${siraRozeti(mac.depT, mac.kod)}${esc(mac.dep)}</span></div>`
      + (hepAcik && mac.pz && mac.pz.marj !== null && mac.pz.marj !== undefined ? marjBilgisi(mac) : '')
      + secimlerHTML(mac)
      + (hepAcik ? '' : `<button class="detay-ac" data-key="${esc(mac.key)}" aria-expanded="${acik}">${acik ? 'Detayı gizle ▲' : 'Detaylı analiz ▼'}</button>`)
      + (acik ? `<div class="detay">${detayHTML(mac)}</div>` : '')
      + '</article>';
  }

  function marjBilgisi(mac) {
    const pz = mac.pz;
    const parca = [`maç sonucunda <b>${fP(pz.marj)}</b>`];
    if (pz.marjOu !== null && pz.marjOu !== undefined) parca.push(`2,5 Alt/Üst'te <b>${fP(pz.marjOu)}</b>`);
    return `<p class="marj-bilgi">Girdiğin oranlarda şirket payı ${parca.join(', ')}. Aşağıdaki ihtimaller bu pay çıkarılarak hesaplandı.</p>`;
  }

  function formHTML(T, macKod) {
    const s = takimSatiri(T);
    if (!s) return '<span class="soluk">Lig verisi yok</span>';
    const ad = { G: 'Galibiyet', B: 'Beraberlik', M: 'Mağlubiyet' };
    const son5 = s.form.slice(-5).map(f => `<span class="form f-${f}" title="${ad[f]}">${f}</span>`).join('');
    return `${T.kod !== macKod ? esc(ligKisa(T.kod)) + ': ' : ''}${s.sira}. sıra · ${s.p} puan · ${s.o} maçta ${s.ag} attı, ${s.yg} yedi · <span class="form-grup">Son 5 maç <span class="soluk">(eskiden yeniye)</span> ${son5}</span>`;
  }

  function modelNotu(mac) {
    const a = mac.a;
    if (!a.model) {
      let n;
      if (mac.elle && !mac.kod) n = 'Farklı liglerin takımlarını karşılaştıracak veri olmadığı için analiz yalnızca girdiğin oranlardan yapıldı.';
      else if (M.KUPALAR[mac.kod]) n = 'Kupa maçı: takımlar farklı liglerden olabildiği için ihtimaller yalnızca oranlardan hesaplandı (gol modeli kullanılmadı).';
      else n = 'Bu takımlar için yeterli maç verisi yok; analiz yalnızca oranlardan yapıldı.';
      return `<p class="not">${n}</p>`;
    }
    if (a.kaynak !== 'piyasa') return '<p class="not">Bu maç için oran verisi yok; ihtimaller takımların gücünden (gol modeli) hesaplandı.</p>';
    let en = null;
    for (const k of ['1', 'X', '2']) {
      const f = a.model[k] - a.p[k];
      if (!en || Math.abs(f) > Math.abs(en.f)) en = { k, f };
    }
    if (Math.abs(en.f) < 0.07) return '<p class="not">Gol modeli de oranlarla aynı şeyi söylüyor.</p>';
    const kim = en.k === '1' ? `${esc(mac.ev)} kazanır` : en.k === '2' ? `${esc(mac.dep)} kazanır` : 'beraberlik';
    return `<p class="not"><b>Farklı görüş:</b> gol modeli "${kim}" için <b>${fP(a.model[en.k])}</b> diyor, oranlar <b>${fP(a.p[en.k])}</b>. Genelde oranlar daha isabetli çıkar; Karne sekmesinde ikisini karşılaştırabilirsin.</p>`;
  }

  function detayHTML(mac) {
    const a = mac.a;
    const ort = mac.pz && mac.pz.ort ? mac.pz.ort : {};
    const satirlar = M.SECIM_SIRASI.map(k => {
      const p = a.p[k], mp = a.model ? a.model[k] : null, o = ort[k];
      const s = seciliMi(mac.key, k);
      return `<tr><td>${esc(M.SECIMLER[k].ad)}<span class="soluk"> · ${esc(M.SECIMLER[k].uzun)}</span></td>`
        + `<td><b>${fP(p)}</b></td><td>${fO(1 / p)}</td><td>${o ? fO(o) : '–'}</td><td>${mp !== null ? fP(mp) : '–'}</td>`
        + `<td><button class="ekle" data-key="${esc(mac.key)}" data-k="${k}" aria-pressed="${s}">${s ? 'Kuponda' : 'Ekle'}</button></td></tr>`;
    }).join('');
    const skorlar = a.skorlar.map(s => `<span class="skor"><b>${s.e}-${s.d}</b> ${fP(s.p)}</span>`).join('');
    const formlar = mac.evT || mac.depT
      ? `<div class="form-satiri"><b>${esc(mac.ev)}</b> · ${formHTML(mac.evT, mac.kod)}</div><div class="form-satiri"><b>${esc(mac.dep)}</b> · ${formHTML(mac.depT, mac.kod)}</div>`
      : '';
    return `<div class="detay-ust">`
      + `<div><div class="etiket">Beklenen gol</div><div class="buyuk">${fG(a.gol.l)} – ${fG(a.gol.m)}</div>`
      + `<div class="soluk kucuk">${a.kaynak === 'piyasa' ? 'Oranlardan hesaplandı' : 'Takım güçlerinden hesaplandı'}</div></div>`
      + `<div><div class="etiket">En olası skorlar</div><div class="skorlar">${skorlar}</div></div></div>`
      + formlar + modelNotu(mac)
      + `<div class="tablo-kap"><table><thead><tr><th>Seçim</th><th>İhtimal</th><th>Adil oran</th><th>${mac.elle ? 'Girdiğin oran' : (mac.pz && mac.pz.kaynakAd) || 'Ort. oran'}</th><th>Model</th><th></th></tr></thead><tbody>${satirlar}</tbody></table></div>`
      + ekBahisHTML(mac)
      + derinAnalizHTML(mac);
  }

  // İlk yarı, korner ve kart tabloları
  function ekBahisHTML(mac) {
    const a = mac.a, ek = a.ek || {};
    const tablo = (baslik, alt, anahtarlar) => {
      const var_ = anahtarlar.filter(k => a.p[k] !== undefined);
      if (!var_.length) return '';
      const satir = var_.map(k => {
        const s = seciliMi(mac.key, k);
        return `<tr><td class="sol">${esc(M.SECIMLER[k].ad)}<span class="soluk"> · ${esc(M.SECIMLER[k].uzun)}</span></td><td><b>${fP(a.p[k])}</b></td><td>${fO(1 / a.p[k])}</td>`
          + `<td><button class="ekle" data-key="${esc(mac.key)}" data-k="${k}" aria-pressed="${s}">${s ? 'Kuponda' : 'Ekle'}</button></td></tr>`;
      }).join('');
      return `<div class="bolum"><h4>${baslik}</h4>${alt ? `<p class="soluk kucuk">${alt}</p>` : ''}<div class="tablo-kap"><table class="sik"><thead><tr><th class="sol">Seçim</th><th>İhtimal</th><th>Adil oran</th><th></th></tr></thead><tbody>${satir}</tbody></table></div></div>`;
    };
    const say = (b, ad) => (b ? `Beklenen ${ad}: <b>${fG(b.l)} – ${fG(b.m)}</b> (toplam ${fG(b.l + b.m)})${b.yaklasik ? ' · takımlar farklı liglerden, yaklaşık' : ''}` : '');
    const h = tablo('Kombine (aynı maçta iki seçim)', 'İki şartın birlikte tutma ihtimali. Tek tek ihtimallerin çarpımı değildir, skor ihtimallerinden hesaplanır.', M.KOMBI_SIRASI)
      + tablo('İlk yarı', ek.iy ? `Beklenen ilk yarı golü: <b>${fG(ek.iy.l)} – ${fG(ek.iy.m)}</b>` : '', M.IY_SIRASI)
      + tablo('Korner', say(ek.korner, 'korner'), M.KORNER_SIRASI)
      + tablo('Kart (sarı + kırmızı)', say(ek.kart, 'kart'), M.KART_SIRASI);
    if (!h) return '';
    return h + '<p class="soluk kucuk">Bu bahislerin oranı veride yok; ihtimaller kombinede skor dağılımından, diğerlerinde takımların bu ve geçen sezonki korner, kart ve ilk yarı istatistiklerinden hesaplandı. Ne kadar isabetli olduğunu Karne sekmesinde görebilirsin. Kart sayısı hakemden de çok etkilenir, model hakemi bilmiyor.</p>';
  }

  // ---------- Derin analiz: geçmiş karşılaşmalar, son maçlar, iç saha/deplasman, fikstür, puan durumu ----------
  const tarihFmt = new Intl.DateTimeFormat('tr-TR', { timeZone: TZ, day: 'numeric', month: 'short', year: '2-digit' });
  const ayniTakim = (T, kod, ad) => T && T.kod === kod && T.ad === ad;
  function takimGecmis(T) {
    const L = T && LIG[T.kod];
    if (!L) return [];
    return L.onceki.concat(L.bu).filter(m => m.bitti && (m.ev === T.ad || m.dep === T.ad)).sort((a, b) => b.t - a.t);
  }
  const sonucHarfi = (m, ad) => { const a = m.ev === ad ? m.eg : m.dg, y = m.ev === ad ? m.dg : m.eg; return a > y ? 'G' : a === y ? 'B' : 'M'; };
  const harfRozet = h => `<span class="form f-${h}" title="${{ G: 'Galibiyet', B: 'Beraberlik', M: 'Mağlubiyet' }[h]}">${h}</span>`;
  const yuzde = (n, top) => (top ? fP(n / top) : '–');

  function istatistik(maclar, ad) {
    const s = { n: maclar.length, g: 0, b: 0, m: 0, at: 0, ye: 0, ust: 0, kg: 0, temiz: 0 };
    for (const m of maclar) {
      const a = m.ev === ad ? m.eg : m.dg, y = m.ev === ad ? m.dg : m.eg;
      if (a > y) s.g++; else if (a === y) s.b++; else s.m++;
      s.at += a; s.ye += y;
      if (a + y >= 3) s.ust++;
      if (a > 0 && y > 0) s.kg++;
      if (y === 0) s.temiz++;
    }
    return s;
  }

  function gecmisKarsilasmaHTML(mac) {
    const E = mac.evT, D = mac.depT;
    if (!E || !D || E.kod !== D.kod) return '';
    const L = LIG[E.kod];
    const liste = L.onceki.concat(L.bu).filter(m => m.bitti && ((m.ev === E.ad && m.dep === D.ad) || (m.ev === D.ad && m.dep === E.ad))).sort((a, b) => b.t - a.t);
    if (!liste.length) return '<div class="bolum"><h4>Aralarındaki son maçlar</h4><p class="soluk kucuk">Son iki sezonda ligde karşılaşmamışlar.</p></div>';
    const s = istatistik(liste, E.ad);
    const satir = liste.map(m => `<tr><td class="sol soluk">${tarihFmt.format(new Date(m.t))}</td><td class="sol">${esc(m.ev)}</td><td><b>${m.eg} - ${m.dg}</b></td><td class="sol">${esc(m.dep)}</td></tr>`).join('');
    return '<div class="bolum"><h4>Aralarındaki son maçlar</h4>'
      + `<p class="kucuk">Son ${liste.length} maçta <b>${esc(mac.ev)}</b> ${s.g} galibiyet, ${s.b} beraberlik, ${s.m} mağlubiyet aldı. `
      + `Maç başına ${fG((s.at + s.ye) / s.n)} gol · 2,5 Üst ${yuzde(s.ust, s.n)} · KG Var ${yuzde(s.kg, s.n)}</p>`
      + `<div class="tablo-kap"><table class="sik"><tbody>${satir}</tbody></table></div></div>`;
  }

  function sonMaclarHTML(T, gorunen) {
    if (!T) return `<div><h4>${esc(gorunen)}</h4><p class="soluk kucuk">Lig verisi yok.</p></div>`;
    const liste = takimGecmis(T).slice(0, 6);
    if (!liste.length) return `<div><h4>${esc(gorunen)}</h4><p class="soluk kucuk">Oynanmış maç yok.</p></div>`;
    const satir = liste.map(m => {
      const ev = m.ev === T.ad;
      return `<tr><td class="sol soluk">${tarihFmt.format(new Date(m.t))}</td><td class="sol soluk">${ev ? 'İç' : 'Dış'}</td>`
        + `<td class="sol">${esc(ev ? m.dep : m.ev)}</td><td><b>${ev ? `${m.eg} - ${m.dg}` : `${m.dg} - ${m.eg}`}</b></td><td>${harfRozet(sonucHarfi(m, T.ad))}</td></tr>`;
    }).join('');
    return `<div><h4>${esc(gorunen)} · son ${liste.length} lig maçı</h4><div class="tablo-kap"><table class="sik"><tbody>${satir}</tbody></table></div></div>`;
  }

  function sahaIstatistikHTML(mac) {
    const E = mac.evT, D = mac.depT;
    const L = T => T && LIG[T.kod];
    const bu = T => (L(T) ? L(T).bu.filter(m => m.bitti && (m.ev === T.ad || m.dep === T.ad)) : []);
    const kolonlar = [], gruplar = [];
    if (E) { const b = bu(E); gruplar.push(mac.ev); kolonlar.push(['İç saha', istatistik(b.filter(m => m.ev === E.ad), E.ad)], ['Genel', istatistik(b, E.ad)]); }
    if (D) { const b = bu(D); gruplar.push(mac.dep); kolonlar.push(['Deplasman', istatistik(b.filter(m => m.dep === D.ad), D.ad)], ['Genel', istatistik(b, D.ad)]); }
    if (!kolonlar.length || kolonlar.every(k => !k[1].n)) return '';
    const satirlar = [
      ['Maç', s => s.n],
      ['G - B - M', s => `${s.g} - ${s.b} - ${s.m}`],
      ['Galibiyet oranı', s => yuzde(s.g, s.n)],
      ['Attığı gol / maç', s => (s.n ? fG(s.at / s.n) : '–')],
      ['Yediği gol / maç', s => (s.n ? fG(s.ye / s.n) : '–')],
      ['2,5 Üst', s => yuzde(s.ust, s.n)],
      ['KG Var', s => yuzde(s.kg, s.n)],
      ['Gol yemedi', s => yuzde(s.temiz, s.n)],
    ];
    return '<div class="bolum"><h4>Bu sezon iç saha / deplasman</h4><div class="tablo-kap"><table class="sik">'
      + `<thead><tr><th class="sol"></th>${gruplar.map(g => `<th colspan="2" class="grup-bas">${esc(g)}</th>`).join('')}</tr>`
      + `<tr><th class="sol"></th>${kolonlar.map(k => `<th>${esc(k[0])}</th>`).join('')}</tr></thead><tbody>`
      + satirlar.map(([ad, f]) => `<tr><td class="sol">${ad}</td>${kolonlar.map(k => `<td>${f(k[1])}</td>`).join('')}</tr>`).join('')
      + '</tbody></table></div></div>';
  }

  function fiksturHTML(mac) {
    if (!mac.t) return '';
    const satir = (T, gorunen) => {
      if (!T) return '';
      const son = takimGecmis(T)[0];
      const gun = son ? Math.floor((mac.t - son.t) / 864e5) : null;
      const sonraki = MACLAR.filter(m => m !== mac && m.t > mac.t && m.t < mac.t + 7 * 864e5
        && (ayniTakim(m.evT, T.kod, T.ad) || ayniTakim(m.depT, T.kod, T.ad)));
      const once = MACLAR.filter(m => m !== mac && m.t < mac.t && m.t > Date.now() - 864e5
        && (ayniTakim(m.evT, T.kod, T.ad) || ayniTakim(m.depT, T.kod, T.ad)));
      const parca = [];
      if (gun !== null) parca.push(`son lig maçı <b>${gun} gün</b> önce${gun <= 3 ? ' <span class="eksi">(dinlenme kısa)</span>' : ''}`);
      if (once.length) parca.push(`bu maçtan önce ${once.length} maçı daha var (${once.map(m => esc(ligKisa(m.kod))).join(', ')})`);
      if (sonraki.length) parca.push(`sonraki 7 günde ${sonraki.length} maçı daha var: ${sonraki.map(m => `${esc(m.ev)} – ${esc(m.dep)} <span class="soluk">(${esc(ligKisa(m.kod))}, ${esc(gunEtiketi(gunKey(m.t)))})</span>`).join('; ')}`);
      if (!parca.length) return '';
      return `<li><b>${esc(gorunen)}:</b> ${parca.join(' · ')}</li>`;
    };
    const s = satir(mac.evT, mac.ev) + satir(mac.depT, mac.dep);
    if (!s) return '';
    return '<div class="bolum"><h4>Fikstür ve yorgunluk</h4><ul class="kucuk duz-liste">' + s + '</ul>'
      + '<p class="soluk kucuk">Arada önemli bir maçı olan takım bu maçta kadro değiştirebilir. Kupa maçları sadece önümüzdeki günler için biliniyor.</p></div>';
  }

  function puanTablosuHTML(kod, vurgu) {
    const L = LIG[kod];
    if (!L || !L.tablo.size) return '';
    const sira = [...L.tablo.values()].sort((a, b) => a.sira - b.sira);
    const satir = sira.map(s => `<tr${vurgu.includes(s.ad) ? ' class="vurgu-satir"' : ''}><td>${s.sira}</td><td class="sol">${esc(s.ad)}</td><td>${s.o}</td><td>${s.g}</td><td>${s.b}</td><td>${s.m}</td>`
      + `<td>${s.ag}:${s.yg}</td><td>${s.ag - s.yg > 0 ? '+' : ''}${s.ag - s.yg}</td><td><b>${s.p}</b></td><td class="sol">${s.form.slice(-5).map(harfRozet).join('')}</td></tr>`).join('');
    return `<details class="bolum"><summary>${esc(ligKisa(kod))} puan durumu</summary><div class="tablo-kap"><table class="sik">`
      + '<thead><tr><th>#</th><th class="sol">Takım</th><th>O</th><th>G</th><th>B</th><th>M</th><th>Gol</th><th>Av</th><th>P</th><th class="sol">Form</th></tr></thead>'
      + `<tbody>${satir}</tbody></table></div></details>`;
  }

  function derinAnalizHTML(mac) {
    if (!mac.evT && !mac.depT) return '';
    const kodlar = [...new Set([mac.evT, mac.depT].filter(Boolean).map(T => T.kod))];
    const vurgu = [mac.evT, mac.depT].filter(Boolean).map(T => T.ad);
    return '<div class="derin">'
      + gecmisKarsilasmaHTML(mac)
      + `<div class="bolum iki-kolon">${sonMaclarHTML(mac.evT, mac.ev)}${sonMaclarHTML(mac.depT, mac.dep)}</div>`
      + sahaIstatistikHTML(mac)
      + fiksturHTML(mac)
      + kodlar.map(k => puanTablosuHTML(k, vurgu)).join('')
      + '<p class="soluk kucuk">Oyuncu sakatlık ve ceza bilgisi ücretsiz güvenilir bir kaynakta olmadığı için yok. Önemli bir eksik oranlara genelde hemen yansır; üstteki ihtimaller oranlardan hesaplandığı için bunu dolaylı olarak içerir.</p>'
      + '</div>';
  }

  function oneCikanlarHTML(liste) {
    if (liste.length < 3) return '';
    const fav = m => Math.max(m.a.p['1'], m.a.p['2']);
    const gol = m => m.a.gol.l + m.a.gol.m;
    const favori = liste.reduce((a, m) => (fav(m) > fav(a) ? m : a));
    const golcu = liste.reduce((a, m) => (gol(m) > gol(a) ? m : a));
    const kisir = liste.reduce((a, m) => (gol(m) < gol(a) ? m : a));
    const denk = liste.reduce((a, m) => (m.a.p.X > a.a.p.X ? m : a));
    const fk = favori.a.p['1'] >= favori.a.p['2'] ? '1' : '2';
    const kutu = (baslik, mac, deger) => `<button class="one-cikan" data-git="${esc(mac.key)}"><span class="oc-b">${baslik}</span>`
      + `<span class="oc-m">${esc(mac.ev)} – ${esc(mac.dep)}</span><span class="oc-d">${deger}</span></button>`;
    return '<div class="one-cikanlar">'
      + kutu('En net favori', favori, `${esc(fk === '1' ? favori.ev : favori.dep)} kazanır: <b>${fP(favori.a.p[fk])}</b>`)
      + kutu('En çok gol beklenen', golcu, `Beklenen toplam gol: <b>${fG(gol(golcu))}</b>`)
      + kutu('En az gol beklenen', kisir, `Beklenen toplam gol: <b>${fG(gol(kisir))}</b>`)
      + kutu('Beraberliğe en yakın', denk, `Beraberlik ihtimali: <b>${fP(denk.a.p.X)}</b>`)
      + '</div>';
  }

  function gunleriAl() { return [...new Set(MACLAR.map(m => gunKey(m.t)))]; }

  function maclarCiz() {
    const gunler = gunleriAl();
    const bugun = gunKey(Date.now());
    if (!durum.gun || (durum.gun !== 'hepsi' && !gunler.includes(durum.gun))) durum.gun = gunler.includes(bugun) ? bugun : (gunler[0] || 'hepsi');
    $('#gun-filtre').innerHTML = gunler.map(g => `<button class="cip" data-gun="${g}" aria-pressed="${durum.gun === g}">${esc(gunEtiketi(g))}<span class="say">${MACLAR.filter(m => gunKey(m.t) === g).length}</span></button>`).join('')
      + (gunler.length > 1 ? `<button class="cip" data-gun="hepsi" aria-pressed="${durum.gun === 'hepsi'}">Tümü<span class="say">${MACLAR.length}</span></button>` : '');

    const gunMaclari = MACLAR.filter(m => durum.gun === 'hepsi' || gunKey(m.t) === durum.gun);
    const ligler = [...new Set(gunMaclari.map(m => m.kod))].sort(ligSirala);
    if (durum.lig !== 'hepsi' && !ligler.includes(durum.lig)) durum.lig = 'hepsi';
    $('#lig-filtre').innerHTML = `<option value="hepsi">Tüm ligler (${gunMaclari.length})</option>`
      + ligler.map(k => `<option value="${k}"${durum.lig === k ? ' selected' : ''}>${esc(ligKisa(k))} (${gunMaclari.filter(m => m.kod === k).length})</option>`).join('');

    const q = durum.ara.trim().toLocaleLowerCase('tr');
    const liste = gunMaclari.filter(m => (durum.lig === 'hepsi' || m.kod === durum.lig)
      && (!q || `${m.ev} ${m.dep}`.toLocaleLowerCase('tr').includes(q)));
    $('#one-cikanlar').innerHTML = !q && durum.lig === 'hepsi' ? oneCikanlarHTML(gunMaclari) : '';

    if (!MACLAR.length) {
      $('#mac-listesi').innerHTML = `<div class="bos-kutu"><b>Şu an listede yaklaşan maç yok.</b><p>${WEB ? 'Veriler güncellenemedi ya da önümüzdeki 7 günde maç yok. Biraz sonra sayfayı yenile.' : 'Veriler indirilemedi ya da önümüzdeki 7 günde maç yok. İnternetini kontrol edip Kupon Analiz dosyasını yeniden aç.'} Bu arada <button class="link-buton" data-sekme-git="analiz">Maç Analiz Et</button> sekmesinden istediğin maçı analiz edebilirsin.</p></div>`;
      return;
    }
    $('#mac-listesi').innerHTML = liste.length ? liste.map(m => macKarti(m)).join('') : '<p class="bos">Aramana uyan maç yok.</p>';
  }

  function kartBul(key) { return document.querySelector(`[data-mac="${CSS.escape(key)}"]`); }
  function kartYenile(key) {
    const mac = MAC_KEY.get(key), el = kartBul(key);
    if (mac && el) el.outerHTML = macKarti(mac);
  }
  function detayDegistir(key) {
    if (durum.acik.has(key)) durum.acik.delete(key); else durum.acik.add(key);
    kartYenile(key);
  }
  function macaGit(key) {
    durum.acik.add(key);
    kartYenile(key);
    const el = kartBul(key);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.classList.add('parla');
    setTimeout(() => el.classList.remove('parla'), 1600);
  }

  // ---------- Kupon ----------
  function kuponKaydet() { depo.koy('ka-kupon', durum.kupon); }
  function kuponDegisti() { kuponKaydet(); kuponCiz(); isaretleriGuncelle(); }

  function secimDegistir(key, k) {
    const mac = MAC_KEY.get(key) || ELLE.get(key);
    const i = durum.kupon.findIndex(x => x.key === key);
    if (i >= 0 && durum.kupon[i].k === k) {
      durum.kupon.splice(i, 1);
    } else if (mac) {
      const o = mac.pz && mac.pz.ort ? mac.pz.ort[k] || null : null;
      const oge = { key, k, ev: mac.ev, dep: mac.dep, kod: mac.kod, t: mac.t, p: mac.a.p[k], ortOran: o, oran: o || tahminiOran(mac, k), oranElle: false, tahmini: !o };
      if (i >= 0) durum.kupon[i] = oge; else durum.kupon.push(oge);
    }
    kuponDegisti();
  }

  function isaretleriGuncelle() {
    $$('.sec, .ekle[data-k]').forEach(b => {
      const s = seciliMi(b.dataset.key, b.dataset.k);
      b.setAttribute('aria-pressed', String(s));
      if (b.classList.contains('ekle')) b.textContent = s ? 'Kuponda' : 'Ekle';
    });
    const n = durum.kupon.length;
    $('#kupon-git').textContent = n ? `Kuponum (${n})` : 'Kuponum';
  }

  // ---------- Kuponu link olarak paylaşma ----------
  // Link: site adresi + #kupon=[[maç anahtarı, seçim, oran], ...]
  const SITE_ADRESI = 'https://yolexx-lab.github.io/kupon-analiz/';
  function paylasimLinki() {
    const taban = WEB ? location.origin + location.pathname : SITE_ADRESI;
    const veri = durum.kupon.filter(x => !String(x.key).startsWith('elle|')).map(x => [x.key, x.k, x.oran && !x.tahmini ? Math.round(x.oran * 100) / 100 : 0]);
    return veri.length ? taban + '#kupon=' + encodeURIComponent(JSON.stringify(veri)) : null;
  }
  async function kuponPaylas() {
    const not = $('#k-paylas-not');
    const url = paylasimLinki();
    if (!url) { not.textContent = 'Elle analiz ettiğin maçlar linkle paylaşılamıyor; sadece listedeki maçlar paylaşılabilir.'; not.hidden = false; return; }
    const P = durum.kupon.reduce((a, x) => a * x.p, 1);
    const oran = durum.kupon.every(x => x.oran) ? durum.kupon.reduce((a, x) => a * x.oran, 1) : null;
    const metin = durum.kupon.map(x => `${x.ev} – ${x.dep}: ${M.SECIMLER[x.k].ad}${x.oran ? ` (${fO(x.oran)})` : ''}`).join('\n')
      + `\n${oran ? `Toplam oran ${fO(oran)} · ` : ''}Tutma ihtimali ${fP(P)}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: 'Kuponum', text: metin, url });
        return;
      }
      await navigator.clipboard.writeText(metin + '\n' + url);
      not.textContent = 'Kupon linki kopyalandı. WhatsApp ya da Discord\'a yapıştırıp gönderebilirsin.';
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      not.innerHTML = `Link kopyalanamadı, elle kopyala:<br><input class="alan" readonly value="${esc(url)}" onclick="this.select()" style="width:100%;margin-top:6px">`;
    }
    not.hidden = false;
  }
  // Sayfa bir kupon linkiyle açıldıysa o kuponu yükle
  function gelenKupon() {
    const m = /#kupon=(.+)$/.exec(location.hash);
    if (!m) return;
    let liste;
    try { liste = JSON.parse(decodeURIComponent(m[1])); } catch (e) { return; }
    if (!Array.isArray(liste)) return;
    const yeni = [];
    for (const [key, k, oran] of liste) {
      const mac = MAC_KEY.get(key);
      if (!mac || !M.SECIMLER[k] || yeni.some(x => x.key === key)) continue;
      const ort = mac.pz && mac.pz.ort ? mac.pz.ort[k] || null : null;
      yeni.push({ key, k, ev: mac.ev, dep: mac.dep, kod: mac.kod, t: mac.t, p: mac.a.p[k], ortOran: ort, oran: oran > 1 ? oran : ort || tahminiOran(mac, k), oranElle: oran > 1 && oran !== ort, tahmini: !(oran > 1) && !ort });
    }
    history.replaceState(null, '', location.pathname + location.search);
    const kutu = $('#k-gelen');
    if (!yeni.length) {
      kutu.textContent = 'Linkteki kuponun maçları başlamış ya da artık listede değil.';
    } else {
      durum.kupon = yeni;
      kutu.textContent = `Sana gönderilen kupon yüklendi${yeni.length < liste.length ? ` (${liste.length - yeni.length} maç başladığı için çıkarıldı)` : ''}. Aşağıda gerçek tutma ihtimalini görebilirsin.`;
    }
    kutu.hidden = false;
  }

  function kuponCiz() {
    const n = durum.kupon.length;
    $('#k-say').textContent = n ? `(${n})` : '';
    $('#k-temizle').hidden = !n;
    $('#k-paylas').hidden = !n;
    $('#k-dene').hidden = !n;
    $('#k-paylas-not').hidden = true;
    if (!n) {
      $('#k-liste').innerHTML = '<p class="bos">Henüz seçim yok. Maç listesinden bir seçeneğe tıkla.</p>';
      $('#k-ozet').innerHTML = '';
      return;
    }
    $('#k-liste').innerHTML = durum.kupon.map((x, i) => '<div class="k-satir"><div>'
      + `<div class="k-mac">${esc(x.ev)} – ${esc(x.dep)}</div>`
      + `<div class="k-sec">${esc(M.SECIMLER[x.k].ad)} · ihtimal <b>${fP(x.p)}</b> · adil oran ${fO(1 / x.p)}${x.tahmini ? ' · <span class="eksi">≈ tahmini oran, gerçek oranı biliyorsan değiştir</span>' : ''}</div></div>`
      + `<input class="k-oran" data-i="${i}" inputmode="decimal" placeholder="oran" aria-label="${esc(x.ev)} – ${esc(x.dep)} oranı" value="${x.oran ? fO(x.oran) : ''}">`
      + `<button class="k-sil" data-i="${i}" aria-label="Kupondan çıkar" title="Kupondan çıkar">×</button></div>`).join('');
    ozetCiz();
  }

  function ozetCiz() {
    const k = durum.kupon;
    if (!k.length) return;
    const tutar = durum.tutar || 0;
    const P = k.reduce((a, x) => a * x.p, 1);
    const tamOran = k.every(x => x.oran);
    const oran = tamOran ? k.reduce((a, x) => a * x.oran, 1) : null;
    let h = '<div class="k-istatler">'
      + `<div><span>Toplam oran</span><b>${oran ? (k.some(x => x.tahmini) ? '≈' : '') + fO(oran) : '–'}</b></div>`
      + `<div><span>Olası kazanç</span><b>${oran ? fTL(tutar * oran) : '–'}</b></div>`
      + `<div><span>Tutma ihtimali</span><b>${fP(P)}</b></div></div>`;
    h += P >= 0.5
      ? '<p class="k-yorum">Bu kupon denemelerin yarısından fazlasında tutar.</p>'
      : `<p class="k-yorum">Bu kupon ortalama <b>${fS(1 / P)} denemede 1</b> tutar.</p>`;
    if (oran && tutar > 0) {
      const donus = P * oran * tutar, fark = donus - tutar;
      h += `<p class="k-yorum">Bu kuponu çok kez oynasan, her ${fTL(tutar)} için ortalama <b>${fTL(donus)}</b> geri alırsın `
        + `(<span class="${fark < 0 ? 'eksi' : 'arti'}">${fark < 0 ? '▼' : '▲'} ${fTL(Math.abs(fark))} ${fark < 0 ? 'zarar' : 'kâr'}</span>).</p>`;
      if (fark > 0) h += '<p class="k-not">Girdiğin oranlar adil oranların üstünde görünüyor. Oranları doğru yazdığından emin ol; bu nadir olur.</p>';
    } else if (!tamOran) {
      h += '<p class="k-not">Oranı boş olan seçimlere iddaa oranını yazarsan toplam oranı ve kazancı da hesaplarım.</p>';
    }
    if (k.length > 1) {
      const r = k.reduce((a, x) => (x.p < a.p ? x : a));
      h += `<p class="k-yorum">Kuponu en çok yatırabilecek seçim: <b>${esc(r.ev)} – ${esc(r.dep)}</b>, ${esc(M.SECIMLER[r.k].ad)} (${fP(r.p)}).</p>`;
    }
    const dusuk = k.filter(x => x.oran && x.oran < (1 / x.p) * 0.9);
    if (dusuk.length) h += `<p class="k-not">${dusuk.length === 1 ? 'Bir seçimin' : dusuk.length + ' seçimin'} oranı adil oranın %10'dan fazla altında. Orada şirket payı yüksek.</p>`;
    if (k.length >= 4) h += '<p class="k-not">Maç sayısı arttıkça her maçtaki şirket payı katlanır. Aynı orana daha az maçla ulaşmak için <button class="link-buton" data-sekme-git="sihirbaz">Kupon Sihirbazı</button>\'na bak.</p>';
    $('#k-ozet').innerHTML = h;
  }

  // ---------- Maç analiz et ----------
  function analizFormHazirla() {
    const kodlar = Object.keys(LIG).filter(k => LIG[k].takimlar.length > 1).sort(ligSirala);
    $('#ma-lig').innerHTML = kodlar.map(k => `<option value="${k}">${esc(ligKisa(k))}</option>`).join('')
      + '<option value="diger">Diğer maç (Avrupa kupaları vb.)</option>';
    takimlariDoldur();
  }

  function takimlariDoldur() {
    const kod = $('#ma-lig').value, diger = kod === 'diger';
    $('#ma-ev').hidden = diger; $('#ma-dep').hidden = diger;
    $('#ma-ev-yazi').hidden = !diger; $('#ma-dep-yazi').hidden = !diger;
    $('#ma-oran-durum').textContent = diger ? '(en az MS 1, X ve 2 gerekli)' : '(isteğe bağlı)';
    $('#ma-not').textContent = diger
      ? 'Farklı liglerden takımların gücünü karşılaştıracak veri olmadığı için bu maçlar yalnızca girdiğin oranlardan analiz edilir.'
      : '';
    if (!diger) {
      const t = LIG[kod].takimlar;
      const ops = t.map(x => `<option>${esc(x)}</option>`).join('');
      $('#ma-ev').innerHTML = ops;
      $('#ma-dep').innerHTML = ops;
      if (t.length > 1) $('#ma-dep').selectedIndex = 1;
    }
  }

  function elleAnaliz() {
    const kod = $('#ma-lig').value, diger = kod === 'diger';
    const ev = (diger ? $('#ma-ev-yazi').value : $('#ma-ev').value).trim();
    const dep = (diger ? $('#ma-dep-yazi').value : $('#ma-dep').value).trim();
    const sonuc = $('#ma-sonuc');
    if (!ev || !dep || ev === dep) { sonuc.innerHTML = '<div class="bos-kutu">İki farklı takım seç.</div>'; return; }
    const o = {};
    $$('[data-oran]').forEach(i => { o[i.dataset.oran] = oranOku(i.value); });
    const ms = o['1'] && o.X && o['2'] ? [o['1'], o.X, o['2']] : null;
    const ou = o.U25 && o.A25 ? [o.U25, o.A25] : null;
    if (diger && !ms) { sonuc.innerHTML = '<div class="bos-kutu">Bu maç için en az MS 1, X ve 2 oranlarını yazmalısın.</div>'; return; }
    const piyasa = {
      ms: ms ? M.adilOlasilik(ms) : null,
      ou: ou ? M.adilOlasilik(ou) : null,
      ort: { '1': o['1'], X: o.X, '2': o['2'], U25: o.U25, A25: o.A25 },
      marj: ms ? M.marj(ms) : null,
      marjOu: ou ? M.marj(ou) : null,
    };
    const a = M.macAnaliz({ ev, dep, piyasa }, diger ? null : LIG[kod].model);
    if (!a) { sonuc.innerHTML = '<div class="bos-kutu">Bu maç için analiz yapılamadı. Oranları girmeyi dene.</div>'; return; }
    const mac = {
      key: `elle|${kod}|${ev}|${dep}`, kod: diger ? null : kod, ev, dep,
      evT: diger ? null : { kod, ad: ev }, depT: diger ? null : { kod, ad: dep },
      t: null, saatVar: false, pz: piyasa, a, elle: true,
    };
    ekEkle(mac);
    ELLE.set(mac.key, mac);
    sonuc.innerHTML = macKarti(mac, true);
  }

  // ---------- Kupon sihirbazı ----------
  function sihirbazCiz() {
    const s = durum.sh;
    const gunler = gunleriAl();
    const bugun = gunKey(Date.now());
    if (!s.gun || (s.gun !== 'hepsi' && !gunler.includes(s.gun))) s.gun = gunler.includes(bugun) ? bugun : 'hepsi';
    $('#sh-hedef').innerHTML = [1.5, 2, 3, 5, 10, 20].map(h => `<button class="cip" data-sh-hedef="${h}" aria-pressed="${s.hedef === h}">${h.toLocaleString('tr-TR')}</button>`).join('');
    $('#sh-gun').innerHTML = gunler.map(g => `<button class="cip" data-sh-gun="${g}" aria-pressed="${s.gun === g}">${esc(gunEtiketi(g))}</button>`).join('')
      + `<button class="cip" data-sh-gun="hepsi" aria-pressed="${s.gun === 'hepsi'}">Tümü</button>`;
    $('#sh-max').innerHTML = [2, 3, 4, 5].map(n => `<button class="cip" data-sh-max="${n}" aria-pressed="${s.max === n}">${n}</button>`).join('');
    $('#sh-guven').innerHTML = GUVEN.map(([v, ad]) => `<button class="cip" data-sh-guven="${v}" aria-pressed="${s.guven === v}">${ad}</button>`).join('');
    $('#sh-tur').innerHTML = TURLER.map(([v, ad]) => `<button class="cip" data-sh-tur="${v}" aria-pressed="${s.tur === v}">${ad}</button>`).join('');

    const turSecimleri = (TURLER.find(t => t[0] === s.tur) || TURLER[0])[2];
    const maclar = MACLAR.filter(m => s.gun === 'hepsi' || gunKey(m.t) === s.gun);
    const adaylar = maclar.map(m => ({
      mac: m,
      secenekler: turSecimleri.map(k => {
        const p = m.a.p[k];
        if (!(p >= s.guven)) return null;
        const gercek = m.pz && m.pz.ort ? m.pz.ort[k] : null;
        const oran = gercek || tahminiOran(m, k);
        if (!(oran >= 1.1)) return null;
        const ekBahis = M.IY_SIRASI.includes(k) || M.KORNER_SIRASI.includes(k) || M.KART_SIRASI.includes(k);
        const mp = !ekBahis && m.a.model && m.a.model[k] !== undefined ? m.a.model[k] : null;
        // Gol modeli oranlardan daha düşük ihtimal veriyorsa seçim geri düşer; aynı ya da
        // daha yüksek veriyorsa çok az öne çıkar (modelin kendi yanılgıları seçimi domine etmesin).
        // Model yoksa (kupa maçları) küçük bir eksi puan: tek kaynağa dayanıyor.
        const oranM = mp !== null ? Math.max(mp, 0.01) / p : null;
        const carpan = oranM === null ? 0.97 : oranM >= 1 ? Math.min(1.02, Math.pow(oranM, 0.2)) : Math.pow(oranM, 0.6);
        return { k, p, oran, tahmini: !gercek, mp, carpan };
      }).filter(Boolean),
    }));
    s.sonuc = maclar.length ? M.kuponKur(adaylar, s.hedef, s.max) : [];
    const kutu = $('#sh-sonuc');
    if (!maclar.length) { kutu.innerHTML = '<div class="bos-kutu">Seçtiğin gün için maç yok.</div>'; return; }
    if (!s.sonuc.length) {
      const L = Math.pow(s.hedef, 1 / s.max), gerekli = 1 / (L * 1.06);
      const neden = gerekli < s.guven
        ? `${s.hedef.toLocaleString('tr-TR')} orana ${s.max} maçla ulaşmak için her seçimin oranı ortalama ${fO(L)} olmalı. Bu da her seçimde yaklaşık ${fP(gerekli)} ihtimal demek, seçtiğin eşiğin (${fP(s.guven)}) altında. `
        : (maclar.length < 4 ? `Seçtiğin günde sadece ${maclar.length} maç var. ` : '');
      kutu.innerHTML = `<div class="bos-kutu">Bu ayarlarla kupon bulunamadı. ${neden}Güven eşiğini düşür, en fazla maç sayısını artır, hedefi düşür ya da "Tümü"nü seç.</div>`;
      return;
    }
    const enIyi = s.sonuc.reduce((a, b) => (b.p > a.p ? b : a));
    const ayakHTML = a => {
      const ekB = M.IY_SIRASI.includes(a.k) || M.KORNER_SIRASI.includes(a.k) || M.KART_SIRASI.includes(a.k);
      const model = ekB ? '<span class="soluk">takım istatistiklerinden</span>'
        : a.mp === null ? '<span class="soluk">gol modeli yok</span>'
        : a.mp >= a.p - 0.03 ? `<span class="arti">✓ gol modeli de ${fP(a.mp)}</span>` : `<span class="soluk">gol modeli ${fP(a.mp)}</span>`;
      return `<li><span>${esc(a.mac.ev)} – ${esc(a.mac.dep)} <span class="soluk kucuk">${esc(ligKisa(a.mac.kod))}</span></span>`
        + `<span><b>${esc(M.SECIMLER[a.k].ad)}</b> <span class="soluk">(${esc(M.SECIMLER[a.k].uzun)})</span> · ihtimal <b>${fP(a.p)}</b> · `
        + `oran ${a.tahmini ? `≈${fO(a.oran)} <span class="soluk">tahmini</span>` : fO(a.oran)} · ${model}</span></li>`;
    };
    kutu.innerHTML = '<div class="sh-kartlar">' + s.sonuc.map(k => `<div class="sh-kart${k === enIyi ? ' en-iyi' : ''}">`
      + `<div class="sh-bas"><b>${k.n} maçlık kupon</b>${k === enIyi ? '<span class="rozet">En yüksek ihtimal</span>' : ''}</div>`
      + '<ul>' + k.ayaklar.map(ayakHTML).join('') + '</ul>'
      + `<div class="sh-alt"><span>Toplam oran <b>${k.ayaklar.some(a => a.tahmini) ? '≈' : ''}${fO(k.oran)}</b></span><span>Tutma ihtimali <b>${fP(k.p)}</b></span><span class="soluk">≈ ${fS(1 / k.p)} denemede 1</span>`
      + `<button class="ikincil-buton" data-sh-kullan="${k.n}">Kupona aktar</button></div></div>`).join('') + '</div>'
      + (s.sonuc.some(k => k.ayaklar.some(a => a.tahmini))
        ? '<p class="soluk kucuk">≈ işaretli oranlar tahmini: veride o seçimin oranı yok, ihtimalden ve şirket payından hesaplandı. Kupona aktardıktan sonra iddaa\'daki gerçek oranı yaz.</p>' : '');
  }

  const GUVEN = [[0.5, '%50 ve üstü'], [0.6, '%60 ve üstü'], [0.7, '%70 ve üstü']];
  const TURLER = [
    ['hepsi', 'Hepsi', ['1', 'X', '2', '1X', 'X2', '12', 'U15', 'A15', 'U25', 'A25', 'U35', 'A35', 'KGV', 'KGY'].concat(M.KOMBI_SIRASI, M.IY_SIRASI, M.KORNER_SIRASI, M.KART_SIRASI)],
    ['ms', 'Maç sonucu / Çifte şans', ['1', 'X', '2', '1X', 'X2', '12']],
    ['gol', 'Gol (Alt/Üst, KG)', ['U15', 'A15', 'U25', 'A25', 'U35', 'A35', 'KGV', 'KGY']],
    ['kombi', 'Kombine', M.KOMBI_SIRASI],
    ['iy', 'İlk yarı', M.IY_SIRASI],
    ['korner', 'Korner', M.KORNER_SIRASI],
    ['kart', 'Kart', M.KART_SIRASI],
  ];
  // Veride oranı olmayan seçimler için tahmini oran: adil oran, maçın şirket payı kadar
  // (en az %6) düşürülür. iddaa'nın gerçek oranı genelde bundan da biraz düşüktür.
  function tahminiOran(mac, k) {
    const p = mac.a.p[k];
    if (!(p > 0)) return null;
    const m = mac.pz && mac.pz.marj > 0.06 && mac.pz.marj < 0.15 ? mac.pz.marj : 0.06;
    return Math.round(100 / (p * (1 + m))) / 100;
  }

  function sihirbazKullan(n) {
    const k = durum.sh.sonuc.find(x => x.n === n);
    if (!k) return;
    durum.kupon = k.ayaklar.map(a => ({ key: a.mac.key, k: a.k, ev: a.mac.ev, dep: a.mac.dep, kod: a.mac.kod, t: a.mac.t, p: a.p, ortOran: a.tahmini ? null : a.oran, oran: a.oran, oranElle: false, tahmini: a.tahmini }));
    kuponDegisti();
    if (window.matchMedia('(max-width: 980px)').matches) $('#kupon').scrollIntoView({ behavior: 'smooth' });
  }

  // ---------- Karne ----------
  const STRATEJI = [
    ['favori', 'Favori', 'var(--s1)'],
    ['deger', 'Model değer', 'var(--s2)'],
    ['k3', '3 maçlık kupon', 'var(--s3)'],
    ['k5', '5 maçlık kupon', 'var(--s4)'],
  ];

  function ekKarneHTML(ek) {
    if (!ek || !ek.some(g => g.n)) return '';
    const sutun = ek.filter(g => g.n);
    const kova = [...new Set(sutun.flatMap(g => g.kovalar.map(k => k.alt)))].sort((a, b) => a - b);
    const hucre = (g, alt) => { const k = g.kovalar.find(x => x.alt === alt); return k ? `${fP(k.soylenen)} → <b>${fP(k.gerceklesen)}</b>` : '–'; };
    return '<h3>İlk yarı, korner ve kart tahminleri tutuyor mu?</h3>'
      + '<p class="soluk kucuk" style="margin-top:0">Bu sezonun her haftası, yalnızca o güne kadarki maçlarla tahmin edildi. Soldaki sayı sitenin söylediği ihtimal, oktan sonraki gerçekte ne sıklıkla olduğu. İkisi yakınsa ihtimaller güvenilirdir.</p>'
      + '<div class="kart-kutu tablo-kap"><table><thead><tr><th>Söylenen ihtimal</th>' + sutun.map(g => `<th>${esc(g.ad)}</th>`).join('') + '</tr></thead><tbody>'
      + kova.map(alt => `<tr><td>%${Math.round(alt * 100)}–${Math.round(alt * 100 + 10)}</td>${sutun.map(g => `<td>${hucre(g, alt)}</td>`).join('')}</tr>`).join('')
      + `<tr><td>İhtimal hatası (düşük iyi)</td>${sutun.map(g => `<td><b>${g.brier.toFixed(3).replace('.', ',')}</b> <span class="soluk">(hep lig ortalaması: ${g.brierSabit.toFixed(3).replace('.', ',')})</span></td>`).join('')}</tr>`
      + '</tbody></table></div>'
      + '<p class="kucuk">Tahminler, her maça sadece lig ortalamasını söylemekten biraz daha isabetli. Ama fark küçük: korner ve kart sayısı çok dalgalı, tek maçta neredeyse her şey olabilir.</p>';
  }

  function karneCiz() {
    if (durum.karne) { karneGoster(); return; }
    $('#karne-icerik').innerHTML = '<p class="bekle">Bu sezonun maçları tek tek yeniden hesaplanıyor…</p>';
    setTimeout(() => {
      const ligler = Object.values(LIG).map(L => ({ kod: L.kod, bu: L.bu, onceki: L.onceki, yukselenler: L.yukselenler }));
      const kayitlar = M.geriTest(ligler);
      const ekKayit = M.ekGeriTest(ligler);
      const ek = [['İlk yarı', M.IY_SIRASI], ['Korner', M.KORNER_SIRASI], ['Kart', M.KART_SIRASI]].map(([ad, k]) => ({ ad, ...M.ekKalibrasyon(ekKayit, k) }));
      durum.karne = { kayitlar, S: M.stratejiler(kayitlar, gunKey), is: M.isabet(kayitlar), kal: M.kalibrasyon(kayitlar), ek };
      karneGoster();
    }, 40);
  }

  function sonucHucre(v, kisa) {
    if (v === null || v === undefined) return '–';
    const tl = v * 100;
    return `<span class="${tl < 0 ? 'eksi' : 'arti'}">${tl < 0 ? '▼ −' : '▲ +'}${fTL1(Math.abs(tl))}${kisa ? '' : (tl < 0 ? ' zarar' : ' kâr')}</span>`;
  }

  function karneGoster() {
    const { kayitlar, S, is, kal } = durum.karne;
    const kutu = $('#karne-icerik');
    if (!kayitlar.length || !is.n) { kutu.innerHTML = '<div class="bos-kutu">Bu sezon için henüz yeterli maç yok.</div>'; return; }
    const marjlar = kayitlar.map(r => r.marj).filter(x => x > 0 && x < 0.3);
    const ortMarj = marjlar.reduce((a, b) => a + b, 0) / (marjlar.length || 1);
    const F = S.favori;
    const satirlar = STRATEJI.map(([key, , renk]) => {
      const s = S[key];
      return `<tr><td><span class="lejant-nokta" style="background:${renk}"></span>${esc(s.ad)}</td>`
        + `<td>${fS(s.sayi)}</td><td>${fS(s.tutan)} <span class="soluk">(${s.sayi ? fP(s.tutan / s.sayi) : '–'})</span></td>`
        + `<td>${s.sayi ? sonucHucre(s.getiri, true) : '–'}</td><td>${sonucHucre(s.beklenen, true)}</td></tr>`;
    }).join('');
    const piyasaIyi = is.brierPiyasa <= is.brierModel;
    const kalSatir = kal.map(k => `<tr><td>%${Math.round(k.alt * 100)}–${Math.round(k.alt * 100 + 10)} arası</td><td>${fP(k.soylenen)}</td><td><b>${fP(k.gerceklesen)}</b></td><td>${fS(k.n)}</td></tr>`).join('');

    const notlar = [];
    notlar.push(`Favori takım maçların ${fP(F.tutan / F.sayi)} kadarında kazandı. Yine de her maçta favoriyi oynamak, yatırılan her 100 TL için ${sonucHucre(F.getiri)} ile bitti. Sebep, oranlara eklenen şirket payı.`);
    if (S.k3.sayi && S.k5.sayi) {
      notlar.push(`Uzun vadede beklenen sonuç, maç sayısı arttıkça kötüleşiyor: tek maçta 100 TL başına ${sonucHucre(F.beklenen)}, 3 maçlık kuponda ${sonucHucre(S.k3.beklenen)}, 5 maçlık kuponda ${sonucHucre(S.k5.beklenen)}.`);
    }
    if (S.deger.sayi) {
      notlar.push(`Gol modelinin oranlardan farklı düşünüp "değerli" bulduğu bahisler 100 TL başına ${sonucHucre(S.deger.getiri)} ile bitti. Model ile oranlar ayrıştığında genelde oranlar haklı çıkıyor.`);
    }
    notlar.push('"Gerçekleşen" sütununda şans payı büyüktür, özellikle az sayıda kuponda. "Uzun vadede beklenen" sütunu, aynı yöntemi binlerce kez uygulasan ortalamada ne olacağını gösterir.');
    notlar.push('Bu hesaplar şirketlerin ortalama oranlarıyla yapıldı. iddaa oranları bunlardan düşükse gerçek sonuç daha da kötü olur. Maç Analiz Et sekmesinde iddaa oranlarını girip o maçtaki şirket payını görebilirsin.');

    kutu.innerHTML = '<div class="istatlar">'
      + `<div class="istat"><span>İncelenen maç</span><b>${fS(kayitlar.length)}</b><small>${kisaFmt.format(new Date(kayitlar[0].t))} – ${kisaFmt.format(new Date(kayitlar[kayitlar.length - 1].t))}</small></div>`
      + `<div class="istat"><span>Favorinin kazanma oranı</span><b>${fP(F.tutan / F.sayi)}</b><small>${fS(F.tutan)} / ${fS(F.sayi)} maç</small></div>`
      + `<div class="istat"><span>Ortalama şirket payı</span><b>${fP(ortMarj)}</b><small>Maç sonucu (1-X-2) oranlarında</small></div>`
      + '</div>'
      + '<h3>Yöntemlerin sonucu</h3>'
      + '<p class="soluk kucuk" style="margin-top:0">Sonuçlar yatırılan her 100 TL için. Banko kupon: o günün en yüksek ihtimalli seçimleriyle yapılan kupon.</p>'
      + '<div class="kart-kutu tablo-kap"><table class="karne-tablo"><thead><tr><th>Yöntem</th><th>Bahis</th><th>Tutan</th><th>Gerçekleşen</th><th>Uzun vadede beklenen</th></tr></thead>'
      + `<tbody>${satirlar}</tbody></table></div>`
      + '<h3>Zaman içinde toplam kâr ve zarar (TL)</h3>'
      + '<div class="kart-kutu"><div class="lejant">' + STRATEJI.map(([, ad, renk]) => `<span><span class="lejant-nokta" style="background:${renk}"></span>${ad}</span>`).join('') + '</div>'
      + '<div class="grafik" id="karne-grafik"></div></div>'
      + '<h3>Oranlar mı, gol modeli mi daha isabetli?</h3>'
      + '<div class="kart-kutu tablo-kap"><table><thead><tr><th></th><th>Oranlar</th><th>Gol modeli</th></tr></thead><tbody>'
      + `<tr><td>En olası sonucu doğru bilme</td><td><b>${fP(is.dogruPiyasa)}</b></td><td>${fP(is.dogruModel)}</td></tr>`
      + `<tr><td>İhtimal hatası (düşük olan daha iyi)</td><td><b>${is.brierPiyasa.toFixed(3).replace('.', ',')}</b></td><td>${is.brierModel.toFixed(3).replace('.', ',')}</td></tr>`
      + '</tbody></table></div>'
      + `<p>${piyasaIyi ? `${fS(is.n)} maçta <b>oranlar</b> gol modelinden daha isabetli çıktı. Bu yüzden sitedeki ihtimaller önce oranlardan hesaplanıyor.` : `${fS(is.n)} maçta <b>gol modeli</b> oranlardan biraz daha isabetli çıktı. Fark küçükse bu şans eseri olabilir.`}</p>`
      + '<h3>Söylenen ihtimaller tutuyor mu?</h3>'
      + '<p class="soluk kucuk" style="margin-top:0">Oranlardan çıkan ihtimal ile o sonucun gerçekte ne sıklıkla olduğu. İki sütun birbirine yakınsa ihtimaller güvenilirdir.</p>'
      + '<div class="kart-kutu tablo-kap"><table><thead><tr><th>Söylenen ihtimal</th><th>Ortalama söylenen</th><th>Gerçekleşen</th><th>Sonuç sayısı</th></tr></thead>'
      + `<tbody>${kalSatir}</tbody></table></div>`
      + ekKarneHTML(durum.karne.ek)
      + `<div class="bilgi-kutu"><b>Ne anlama geliyor?</b><ul>${notlar.map(n => `<li>${n}</li>`).join('')}</ul></div>`;
    karneGrafik();
  }

  // ---------- Çizgi grafik ----------
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(ad, oz, ebeveyn) {
    const e = document.createElementNS(SVGNS, ad);
    for (const k in oz) e.setAttribute(k, oz[k]);
    if (ebeveyn) ebeveyn.appendChild(e);
    return e;
  }
  function guzelTikler(a, b, n) {
    const aralik = b - a || 1, ham = aralik / n;
    const us = Math.pow(10, Math.floor(Math.log10(ham)));
    const adim = [1, 2, 2.5, 5, 10].map(x => x * us).find(x => x >= ham);
    const bas = Math.floor(a / adim) * adim, bit = Math.ceil(b / adim) * adim;
    const out = [];
    for (let v = bas; v <= bit + adim / 2; v += adim) out.push(Math.round(v * 1e6) / 1e6);
    return out;
  }

  function karneGrafik() {
    const kutu = $('#karne-grafik');
    if (!kutu || !durum.karne) return;
    const { S, kayitlar } = durum.karne;
    const t0 = kayitlar[0].t;
    const seriler = STRATEJI.map(([key, ad, renk]) => ({ ad, renk, nokta: [{ t: t0, v: 0 }].concat(S[key].seri) }));
    kutu.innerHTML = '';
    const W = Math.max(kutu.clientWidth, 300), H = 300;
    const m = { l: 64, r: 112, t: 12, b: 28 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const hepsi = seriler.flatMap(s => s.nokta);
    const t1 = Math.max(...hepsi.map(p => p.t));
    const tik = guzelTikler(Math.min(0, ...hepsi.map(p => p.v)), Math.max(0, ...hepsi.map(p => p.v)), 5);
    const y0 = tik[0], y1 = tik[tik.length - 1];
    const X = t => m.l + (t1 > t0 ? (t - t0) / (t1 - t0) : 0.5) * iw;
    const Y = v => m.t + ih - (v - y0) / ((y1 - y0) || 1) * ih;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': 'Yöntemlerin zaman içindeki toplam kâr ve zararı' }, kutu);

    for (const v of tik) {
      svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), stroke: v === 0 ? 'var(--eksen)' : 'var(--cizgi)', 'stroke-width': 1 }, svg);
      svgEl('text', { x: m.l - 8, y: Y(v) + 4, 'text-anchor': 'end' }, svg).textContent = (v < 0 ? '−' : '') + fS(Math.abs(v));
    }
    const d0 = new Date(t0);
    let ay = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 1);
    while (ay <= t1) {
      const x = X(ay);
      svgEl('line', { x1: x, x2: x, y1: m.t + ih, y2: m.t + ih + 4, stroke: 'var(--eksen)' }, svg);
      svgEl('text', { x, y: H - 6, 'text-anchor': 'middle' }, svg).textContent = ayFmt.format(new Date(ay));
      const d = new Date(ay);
      ay = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
    for (const s of seriler) {
      const d = s.nokta.map((p, i) => (i ? 'L' : 'M') + X(p.t).toFixed(1) + ',' + Y(p.v).toFixed(1)).join('');
      svgEl('path', { d, fill: 'none', stroke: s.renk, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    }
    // Doğrudan etiketler: çakışmasın diye aralarında en az 15 px
    const etiket = seriler.map(s => { const p = s.nokta[s.nokta.length - 1]; return { s, x: X(p.t), y: Y(p.v), ey: Y(p.v) }; });
    etiket.sort((a, b) => a.ey - b.ey);
    for (let i = 1; i < etiket.length; i++) if (etiket[i].ey - etiket[i - 1].ey < 15) etiket[i].ey = etiket[i - 1].ey + 15;
    const tasma = etiket.length ? etiket[etiket.length - 1].ey - (m.t + ih + 4) : 0;
    if (tasma > 0) etiket.forEach(e => { e.ey -= tasma; });
    for (const e of etiket) {
      svgEl('circle', { cx: e.x, cy: e.y, r: 4, fill: e.s.renk, stroke: 'var(--yuzey)', 'stroke-width': 2 }, svg);
      svgEl('text', { x: m.l + iw + 10, y: e.ey + 4, class: 'seri-etiket' }, svg).textContent = e.s.ad;
    }
    // Üzerine gelince değerler
    const cizgi = svgEl('line', { y1: m.t, y2: m.t + ih, stroke: 'var(--eksen)', 'stroke-width': 1, visibility: 'hidden' }, svg);
    const ipucu = document.createElement('div');
    ipucu.className = 'grafik-ipucu';
    kutu.appendChild(ipucu);
    const deger = (s, t) => { let v = 0; for (const p of s.nokta) { if (p.t <= t) v = p.v; else break; } return v; };
    const alan = svgEl('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent' }, svg);
    alan.addEventListener('pointermove', e => {
      const r = svg.getBoundingClientRect();
      const x = Math.min(Math.max((e.clientX - r.left) * (W / r.width), m.l), m.l + iw);
      const t = t0 + (x - m.l) / iw * (t1 - t0);
      cizgi.setAttribute('x1', x); cizgi.setAttribute('x2', x); cizgi.setAttribute('visibility', 'visible');
      ipucu.innerHTML = `<div class="soluk">${kisaFmt.format(new Date(t))}</div>`
        + seriler.map(s => { const v = deger(s, t); return `<div><span class="lejant-nokta" style="background:${s.renk}"></span>${esc(s.ad)}: <b>${v < 0 ? '−' : '+'}${fTL(Math.abs(v))}</b></div>`; }).join('');
      ipucu.style.display = 'block';
      const px = x * r.width / W, w = ipucu.offsetWidth;
      let sol = px + 14;
      if (sol + w > kutu.clientWidth) sol = px - 14 - w;
      ipucu.style.left = Math.max(0, sol) + 'px';
    });
    alan.addEventListener('pointerleave', () => { cizgi.setAttribute('visibility', 'hidden'); ipucu.style.display = 'none'; });
  }

  // ---------- Günün Analizi: gerekçeli seçimler (bahis oranına ve hedef orana bakmadan) ----------
  function analizEt(mac) {
    if (mac.analiz !== undefined) return mac.analiz;
    const L = LIG[mac.kod];
    if (!L || !mac.evT || !mac.depT || !mac.a.model) return (mac.analiz = { secim: null, yetersiz: true });
    if (!L.tum) { L.tum = L.onceki.concat(L.bu); L.dizin = M.takimDizini(L.tum); }
    return (mac.analiz = M.gerekceliAnaliz(L.dizin, L.tum, mac.evT.ad, mac.depT.ad, mac.t, mac.a.model));
  }
  // Seçimin ev sahibi / deplasman açısından anlamı
  const ANLAM = {
    '1': ['kazandı', 'kaybetti'], '2': ['kaybetti', 'kazandı'],
    '1X': ['kaybetmedi', 'kazanamadı'], X2: ['kazanamadı', 'kaybetmedi'],
    U25: ['en az 3 gol çıktı', 'en az 3 gol çıktı'], A25: ['en fazla 2 gol çıktı', 'en fazla 2 gol çıktı'],
    KGV: ['iki takım da gol attı', 'iki takım da gol attı'], KGY: ['en az bir takım gol atamadı', 'en az bir takım gol atamadı'],
  };
  for (const k of M.KOMBI_SIRASI) { const [a, b] = k.split('_'); ANLAM[k] = [0, 1].map(i => ANLAM[a][i] + ' ve ' + ANLAM[b][i]); }
  function analizKarti(mac) {
    const s = analizEt(mac).secim, L = LIG[mac.kod];
    const [eA, dA] = ANLAM[s.k], ev = esc(mac.ev), dep = esc(mac.dep);
    const once = ad => (L.dizin.get(ad) || []).filter(m => m.t < mac.t);
    const E = once(mac.evT.ad), D = once(mac.depT.ad);
    const eS = istatistik(E.filter(m => m.ev === mac.evT.ad).slice(0, 10), mac.evT.ad);
    const dS = istatistik(D.filter(m => m.dep === mac.depT.ad).slice(0, 10), mac.depT.ad);
    const neden = [
      `<b>Saha:</b> ${ev} son ${s.evSaha[1]} iç saha maçının ${s.evSaha[0]} tanesinde ${eA}. ${dep} son ${s.depSaha[1]} deplasman maçının ${s.depSaha[0]} tanesinde ${dA}.`,
      `<b>Form:</b> ${ev} son ${s.evForm[1]} maçının ${s.evForm[0]} tanesinde ${eA}, ${dep} son ${s.depForm[1]} maçının ${s.depForm[0]} tanesinde ${dA}.`,
      `<b>Gol:</b> ${ev} iç sahada maç başına ${fG(eS.at / eS.n)} atıp ${fG(eS.ye / eS.n)} yiyor. ${dep} deplasmanda ${fG(dS.at / dS.n)} atıp ${fG(dS.ye / dS.n)} yiyor.`,
      `<b>Takım gücü:</b> gol modeli bu sonuca ${fP(s.modelP)} veriyor. Ligde ortalama bir maçta bu oran ${fP(s.lig)}.`,
    ];
    const risk = [];
    const p = mac.a.p[s.k];
    if (mac.a.kaynak === 'piyasa' && s.modelP - p >= 0.07) risk.push(`Bahis oranları daha temkinli: ${fP(p)}. Sakatlık ya da kadro haberi gibi burada görünmeyen bir sebep olabilir.`);
    const ara = E.filter(m => m.ev === mac.depT.ad || m.dep === mac.depT.ad);
    if (ara.length) {
      const n = ara.filter(m => (m.ev === mac.evT.ad ? M.tuttuMu(s.k, m.eg, m.dg) : M.tuttuMu(s.k, m.dg, m.eg))).length;
      if (n === 0) risk.push(`Aralarındaki son ${ara.length} maçta bu sonuç hiç çıkmadı.`);
      else neden.push(`<b>Aralarındaki maçlar:</b> son ${ara.length} maçın ${n} tanesinde bu sonuç çıktı.`);
    }
    for (const [x, ad] of [[E[0], ev], [D[0], dep]]) {
      const g = x ? Math.floor((mac.t - x.t) / 864e5) : 99;
      if (g <= 3) risk.push(`${ad} ${g} gün önce maç oynadı, yorgun olabilir.`);
    }
    risk.push(`Bu seçim ortalama 10 maçın ${Math.max(1, Math.round((1 - p) * 10))} tanesinde tutmaz. Sakatlık ve ceza bilgisi sitede yok, maçtan önce kadroya bak.`);
    const sec = seciliMi(mac.key, s.k), kb = enIyiKombine(mac);
    return `<article class="mac yorum"><div class="mac-ust"><span class="saat">${mac.saatVar ? saatFmt.format(new Date(mac.t)) : ''}</span><span class="nokta">·</span><span>${esc(gunEtiketi(gunKey(mac.t)))}</span><span class="nokta">·</span><span>${esc(ligKisa(mac.kod))}</span></div>`
      + `<div class="takimlar"><span>${siraRozeti(mac.evT, mac.kod)}${ev}</span><span class="vs">–</span><span>${siraRozeti(mac.depT, mac.kod)}${dep}</span></div>`
      + `<p class="yorum-secim"><b>${esc(M.SECIMLER[s.k].uzun)}</b> <span class="soluk">(${esc(M.SECIMLER[s.k].ad)})</span> · ihtimal <b>${fP(p)}</b></p>`
      + (kb && kb !== s.k ? `<p class="kucuk yorum-kombi">Kombine seçenek: <b>${esc(M.SECIMLER[kb].ad)}</b> · ihtimal <b>${fP(mac.a.p[kb])}</b> <button class="ekle" data-key="${esc(mac.key)}" data-k="${kb}" aria-pressed="${seciliMi(mac.key, kb)}">${seciliMi(mac.key, kb) ? 'Kuponda' : 'Ekle'}</button></p>` : '')
      + `<h4>Neden?</h4><ul class="duz-liste kucuk">${neden.map(x => `<li>${x}</li>`).join('')}</ul>`
      + `<h4>Ne ters gidebilir?</h4><ul class="duz-liste kucuk">${risk.map(x => `<li>${x}</li>`).join('')}</ul>`
      + `<div class="yorum-alt"><button class="ekle" data-key="${esc(mac.key)}" data-k="${s.k}" aria-pressed="${sec}">${sec ? 'Kuponda' : 'Ekle'}</button><button class="link-buton" data-yo-git="${esc(mac.key)}">Tüm istatistikler</button></div></article>`;
  }
  function yorumCiz() {
    const gunler = gunleriAl(), bugun = gunKey(Date.now());
    if (!gunler.includes(durum.yoGun)) durum.yoGun = gunler.includes(bugun) ? bugun : gunler[0];
    $('#yo-gun').innerHTML = gunler.map(g => `<button class="cip" data-yo-gun="${g}" aria-pressed="${g === durum.yoGun}">${esc(gunEtiketi(g))}</button>`).join('');
    const liste = MACLAR.filter(m => gunKey(m.t) === durum.yoGun);
    const secili = liste.filter(m => analizEt(m).secim).sort((a, b) => b.analiz.secim.fark - a.analiz.secim.fark);
    const celiski = liste.filter(m => !m.analiz.secim && !m.analiz.yetersiz), eksik = liste.filter(m => m.analiz.yetersiz);
    const adlar = l => l.map(m => `${esc(m.ev)} – ${esc(m.dep)}`).join(', ');
    $('#yo-sonuc').innerHTML = `<p><b>${liste.length} maç incelendi, ${secili.length} tanesinde veriler aynı yönü gösteriyor.</b></p>`
      + secili.map(analizKarti).join('')
      + (celiski.length ? `<details class="bolum"><summary>Pas geçilen ${celiski.length} maç: veriler çelişiyor ya da belirgin bir şey söylemiyor</summary><p class="kucuk">${adlar(celiski)}</p></details>` : '')
      + (eksik.length ? `<details class="bolum"><summary>Analiz edilemeyen ${eksik.length} maç: takımların karşılaştırılabilir lig verisi yok</summary><p class="kucuk">${adlar(eksik)}</p></details>` : '');
    if (durum.yoTest) return;
    setTimeout(() => {
      const ligler = Object.values(LIG);
      const r = durum.yoTest = M.analizGeriTest(M.geriTest(ligler), ligler);
      if (!r.sayi) return;
      $('#yo-test').innerHTML = `<b>Bu yöntem ne kadar tutuyor?</b><p>Bu sezonun ${fS(r.mac)} maçında denendi, her maçta yalnızca maçtan önceki veriler kullanıldı. ${fS(r.sayi)} maçta seçim yaptı, <b>${fP(r.tutan / r.sayi)}</b> tuttu.`
        + (r.piyasaN ? ` Bahis oranlarıyla karşılaştırılabilen ${fS(r.piyasaN)} seçimde ${fP(r.piyasaTutan / r.piyasaN)} tuttu, oranlar da zaten ${fP(r.piyasaP / r.piyasaN)} diyordu; yani analiz piyasadan daha iyi bilmiyor.` : '')
        + (r.oranli ? ` Oranı bilinen ${fS(r.oranli)} seçim tek tek oynansaydı 100 TL başına sonuç: ${sonucHucre(r.donen / r.oranli - 1)}.` : '') + '</p>';
      $('#yo-test').hidden = false;
    }, 40);
  }

  // ---------- Deneme kuponları: para yatırmadan takip ----------
  if (!Array.isArray(durum.deneme)) durum.deneme = [];
  function denemeKaydet() {
    if (!durum.kupon.length) return;
    durum.deneme.unshift({
      t: Date.now(), tutar: durum.tutar || 100,
      ayaklar: durum.kupon.map(x => {
        const mac = MAC_KEY.get(x.key) || ELLE.get(x.key);
        const T = mac && mac.evT && mac.depT && mac.evT.kod === mac.depT.kod && mac.t ? { kod: mac.evT.kod, ev: mac.evT.ad, dep: mac.depT.ad } : null;
        const tahmini = !x.oran || !!x.tahmini;
        return { ev: x.ev, dep: x.dep, k: x.k, t: x.t, p: x.p, oran: x.oran || (mac ? tahminiOran(mac, x.k) : 1 / x.p), tahmini, T, sonuc: null };
      }),
    });
    depo.koy('ka-deneme', durum.deneme);
    sekmeAc('deneme');
    $('#s-deneme').scrollIntoView({ behavior: 'smooth' });
  }
  // Lig maçlarının sonucu veriye girince ayakları kendiliğinden sonuçlandırır
  function denemeSonuclandir() {
    for (const d of durum.deneme) for (const a of d.ayaklar) {
      if (a.elle || a.sonuc !== null || !a.T || !LIG[a.T.kod]) continue;
      const m = LIG[a.T.kod].bu.find(x => x.bitti && x.ev === a.T.ev && x.dep === a.T.dep && Math.abs(x.t - a.t) < 3 * 864e5);
      if (!m) continue;
      a.skor = m.eg + '-' + m.dg;
      const iy = M.IY_SIRASI.includes(a.k), kr = M.KORNER_SIRASI.includes(a.k), kt = M.KART_SIRASI.includes(a.k);
      if ((iy && m.iyE === null) || (kr && m.kE === null) || (kt && m.ktE === null)) continue;
      a.sonuc = iy || kr || kt ? M.ekTuttuMu(a.k, m) : M.tuttuMu(a.k, m.eg, m.dg);
    }
    depo.koy('ka-deneme', durum.deneme);
  }
  function denemeCiz() {
    denemeSonuclandir();
    const L = durum.deneme.map((d, i) => {
      const s = d.ayaklar.map(a => a.sonuc);
      return { d, i, oran: d.ayaklar.reduce((x, a) => x * a.oran, 1), p: d.ayaklar.reduce((x, a) => x * a.p, 1), durum: s.includes(false) ? 'yatti' : s.every(v => v === true) ? 'tuttu' : 'bekliyor' };
    });
    const kutu = $('#dn-icerik');
    if (!L.length) { kutu.innerHTML = '<div class="bos-kutu"><b>Henüz deneme kuponun yok.</b><p>Maçlardan bir kupon kur, sağdaki kupon panelinde <b>Para yatırmadan dene</b> düğmesine bas.</p></div>'; return; }
    const biten = L.filter(x => x.durum !== 'bekliyor'), tutan = biten.filter(x => x.durum === 'tuttu');
    const yat = biten.reduce((s, x) => s + x.d.tutar, 0), don = tutan.reduce((s, x) => s + x.d.tutar * x.oran, 0), net = don - yat;
    const beklenen = biten.reduce((s, x) => s + x.p, 0);
    const AD = { tuttu: ['Tuttu', 'arti'], yatti: ['Yattı', 'eksi'], bekliyor: ['Bekliyor', 'soluk'] };
    kutu.innerHTML = '<div class="istatlar">'
      + `<div class="istat"><span>Sonuçlanan kupon</span><b>${tutan.length} / ${biten.length} tuttu</b><small>İhtimallere göre beklenen: ${beklenen.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}</small></div>`
      + `<div class="istat"><span>Sanal yatırılan</span><b>${fTL(yat)}</b><small>Gerçek para değil</small></div>`
      + `<div class="istat"><span>Gerçek oynasaydın</span><b class="${net < 0 ? 'eksi' : 'arti'}">${net < 0 ? '−' : '+'}${fTL(Math.abs(net))}</b><small>Oranlar kaydettiğin andaki gibi</small></div></div>`
      + L.map(x => `<article class="mac dn"><div class="mac-ust"><span>${uzunFmt.format(new Date(x.d.t))}</span><span class="nokta">·</span><span>${fTL(x.d.tutar)} (sanal)</span><span class="nokta">·</span><b class="${AD[x.durum][1]}">${AD[x.durum][0]}</b></div><ul class="duz-liste kucuk">`
        + x.d.ayaklar.map((a, j) => `<li>${esc(a.ev)} – ${esc(a.dep)}: <b>${esc(M.SECIMLER[a.k] ? M.SECIMLER[a.k].ad : a.k)}</b> · ihtimal ${fP(a.p)} · oran ${a.tahmini ? '≈' : ''}${fO(a.oran)}${a.skor ? ' · skor <b>' + esc(a.skor) + '</b>' : ''} `
          + [[1, 'Tuttu'], [0, 'Yattı']].map(([v, y]) => `<button class="ekle" data-dn-sonuc="${x.i}|${j}|${v}" aria-pressed="${a.sonuc === !!v}">${y}</button>`).join(' ') + '</li>').join('')
        + `</ul><div class="yorum-alt"><span>Toplam oran <b>${fO(x.oran)}</b></span><span>Tutma ihtimali <b>${fP(x.p)}</b></span><button class="link-buton" data-dn-sil="${x.i}">Sil</button></div></article>`).join('');
  }

  // ---------- Sekmeler ----------
  function sekmeAc(ad) {
    if (!$('#s-' + ad)) ad = 'maclar';
    depo.koy('ka-sekme', ad);
    $$('.sekmeler [data-sekme]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.sekme === ad)));
    $$('#icerik > section').forEach(s => { s.hidden = s.id !== 's-' + ad; });
    if (ad === 'sihirbaz') sihirbazCiz();
    if (ad === 'karne') karneCiz();
    if (ad === 'yorum') yorumCiz();
    if (ad === 'deneme') denemeCiz();
  }

  // ---------- Olaylar ----------
  document.addEventListener('click', e => {
    const h = e.target.closest('button');
    if (!h) return;
    const d = h.dataset;
    if (h.matches('.sec, .ekle[data-k]')) secimDegistir(d.key, d.k);
    else if (h.matches('.detay-ac')) detayDegistir(d.key);
    else if (h.matches('.k-sil')) { durum.kupon.splice(+d.i, 1); kuponDegisti(); }
    else if (d.gun) { durum.gun = d.gun; maclarCiz(); }
    else if (d.git) macaGit(d.git);
    else if (d.yoGun) { durum.yoGun = d.yoGun; yorumCiz(); }
    else if (d.yoGit) {
      durum.gun = gunKey(MAC_KEY.get(d.yoGit).t); durum.lig = 'hepsi'; durum.ara = ''; $('#ara').value = '';
      sekmeAc('maclar'); maclarCiz(); macaGit(d.yoGit);
    }
    else if (d.sekme) sekmeAc(d.sekme);
    else if (d.sekmeGit) { sekmeAc(d.sekmeGit); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else if (d.shHedef) { durum.sh.hedef = +d.shHedef; sihirbazCiz(); }
    else if (d.shGun) { durum.sh.gun = d.shGun; sihirbazCiz(); }
    else if (d.shMax) { durum.sh.max = +d.shMax; sihirbazCiz(); }
    else if (d.shGuven) { durum.sh.guven = +d.shGuven; sihirbazCiz(); }
    else if (d.shTur) { durum.sh.tur = d.shTur; sihirbazCiz(); }
    else if (d.shKullan) sihirbazKullan(+d.shKullan);
    else if (h.id === 'k-temizle') { durum.kupon = []; $('#k-gelen').hidden = true; kuponDegisti(); }
    else if (h.id === 'k-paylas') kuponPaylas();
    else if (h.id === 'k-dene') denemeKaydet();
    else if (d.dnSonuc) {
      const [i, j, v] = d.dnSonuc.split('|').map(Number), a = durum.deneme[i].ayaklar[j];
      a.sonuc = a.sonuc === !!v ? null : !!v; a.elle = a.sonuc !== null;
      depo.koy('ka-deneme', durum.deneme); denemeCiz();
    }
    else if (d.dnSil !== undefined) { durum.deneme.splice(+d.dnSil, 1); depo.koy('ka-deneme', durum.deneme); denemeCiz(); }
    else if (h.id === 'ipucu-kapat') { $('#ipucu').hidden = true; depo.koy('ka-ipucu-kapali', true); }
    else if (h.id === 'kupon-git') $('#kupon').scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (h.id === 'ma-analiz') elleAnaliz();
  });
  $('#k-liste').addEventListener('input', e => {
    if (!e.target.matches('.k-oran')) return;
    const x = durum.kupon[+e.target.dataset.i];
    if (!x) return;
    x.oran = oranOku(e.target.value);
    x.oranElle = true;
    x.tahmini = false;
    kuponKaydet();
    ozetCiz();
  });
  $('#k-tutar').addEventListener('input', e => { durum.tutar = tutarOku(e.target.value); depo.koy('ka-tutar', durum.tutar); ozetCiz(); });
  $('#lig-filtre').addEventListener('change', e => { durum.lig = e.target.value; maclarCiz(); });
  $('#ara').addEventListener('input', e => { durum.ara = e.target.value; maclarCiz(); });
  $('#ma-lig').addEventListener('change', takimlariDoldur);
  let boyutZaman;
  window.addEventListener('resize', () => {
    clearTimeout(boyutZaman);
    boyutZaman = setTimeout(() => { if (!$('#s-karne').hidden && durum.karne) karneGrafik(); }, 150);
  });

  // ---------- Başlat ----------
  hazirla();
  gelenKupon();
  kuponKaydet();
  ustBilgi();
  analizFormHazirla();
  if (!depo.al('ka-ipucu-kapali', false)) $('#ipucu').hidden = false;
  $('#k-tutar').value = String(durum.tutar).replace('.', ',');
  maclarCiz();
  kuponCiz();
  isaretleriGuncelle();
  sekmeAc(depo.al('ka-sekme', 'maclar'));
  if (!$('#k-gelen').hidden && matchMedia('(max-width: 980px)').matches) $('#kupon').scrollIntoView();
})();
