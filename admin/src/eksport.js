/* SURGITOME — panel autora. (c) 2026 Piotr Spychalski · MIT License
 * Eksport ankiety SURGITOME-STUDY do statystyki: Excel (.xlsx, jeden plik z arkuszami) albo CSV (pliki w ZIP) — bez bibliotek z zewnątrz,
 * plik powstaje w tej przeglądarce i nic nie jest nigdzie wysyłane. Tabele powstają z wyniku Study.analizuj (te same reguły co panel:
 * z każdego kodu ostatnie zgłoszenie, duplikaty usunięte, kody z „Pomiń kody” i spoza listy zaproszeń pominięte). Do eksportu trafiają
 * WSZYSCY pozostali uczestnicy — kolumna w_grupie_cvi zaznacza grupę CVI ustawioną w panelu (decyzja autora 7.12.2026: wszyscy + flagi,
 * tabele do wyboru, domyślnie „uczestnicy” i „format długi”). Nazwy kolumn jak w tools/analiza_ankiety.py (surgitome-study).
 * Wartości: liczby jako liczby, tak/nie jako 1/0, brak jako puste pole; w CSV przecinek jako separator i kropka dziesiętna. */
(function (root) {
  'use strict';
  var Study = root.Study || (typeof require === 'function' ? require('./study.js') : null);

  // część B ankiety (przydatność, 1–5): stwierdzenia ze wszystkich zestawów; zestaw zależy od roli (jak USE w analiza_ankiety.py)
  var USE = [['teaching', 'przydatny w nauczaniu studentów i rezydentów'], ['patients', 'przydatny w rozmowie z pacjentem o operacji'],
    ['imaging', 'ułatwia interpretację TK / endoskopii po operacji'], ['recommend', 'poleciłbym koleżankom i kolegom'],
    ['myPatients', 'pomaga zrozumieć anatomię pooperacyjną moich pacjentów'], ['learn', 'pomaga mi zrozumieć anatomię po operacjach'],
    ['exam', 'przydatny w nauce i przed egzaminem'], ['textbook', 'lepiej niż ryciny w podręcznikach'], ['recommendPeers', 'poleciłbym innym studentom'],
    ['patientAnatomy', 'pomaga zrozumieć przewód pokarmowy pacjenta po operacji'], ['dailyWork', 'korzystał(a)bym w codziennej pracy'],
    ['understandOp', 'pomógł mi zrozumieć, na czym polega operacja'], ['prepare', 'pomógłby przygotować się do operacji / zrozumieć stan po niej'],
    ['layIntelligible', 'zrozumiały bez wiedzy medycznej'], ['recommendPatients', 'poleciłbym innym pacjentom']];
  var SUS_SHORT = ['chciał(a)bym często używać', 'niepotrzebnie skomplikowany (−)', 'łatwy w użyciu', 'potrzebna pomoc techniczna (−)', 'funkcje dobrze zintegrowane',
    'zbyt wiele niespójności (−)', 'szybko się nauczyć', 'uciążliwy (−)', 'czuję się pewnie', 'wiele trzeba się nauczyć (−)'];

  var TABELE = [
    { id: 'uczestnicy', nazwa: 'Uczestnicy — dane surowe', opis: 'jeden wiersz na uczestnika: demografia, ocena każdej z 31 pozycji, SUS 1–10, przydatność, czasy', domyslnie: true },
    { id: 'oceny_dlugi', nazwa: 'Format długi', opis: 'jeden wiersz na uczestnika × pozycję — do modeli mieszanych w R / SPSS', domyslnie: true },
    { id: 'wyniki_cvi', nazwa: 'Wyniki CVI po pozycjach', opis: 'I-CVI, k*, rozkład ocen 1–4 w grupie CVI — jak tabela w panelu', domyslnie: false },
    { id: 'komentarze', nazwa: 'Komentarze', opis: 'komentarze do pozycji i odpowiedzi na pytania otwarte', domyslnie: false },
    { id: 'sus_pozycje', nazwa: 'SUS po pozycjach', opis: 'każde z 10 pytań SUS: n, średnia i mediana odpowiedzi, średni wkład 0–4', domyslnie: false }];

  var ROLA_PL = {}; (Study ? Study.ROLES : []).forEach(function (r) { ROLA_PL[r[0]] = r[1]; });
  var GRUPA_PL = { chirurdzy: 'chirurdzy (specjaliści + rezydenci)', specjalisci: 'tylko specjaliści', wszyscy: 'wszyscy oceniający trafność' };
  var DOSTEP_PL = { zaproszeni: 'tylko zaproszeni', wszyscy: 'zaproszeni + otwarty' };

  function kol(id) { return String(id).replace(/[^A-Za-z0-9_]/g, '_'); }  // nazwa zmiennej bez myślników (R, SPSS)
  function liczbaZTekstu(v) { return typeof v === 'string' && /^\d{1,3}$/.test(v) ? +v : v; }  // rok rezydentury „1” → 1 (zakresy „0-9” zostają tekstem)
  function b01(v) { return v === true ? 1 : v === false ? 0 : null; }
  function minuty(a, b) { var t0 = Date.parse(a || ''), t1 = Date.parse(b || ''); return isNaN(t0) || isNaN(t1) ? null : (t1 - t0) / 60000; }
  function ocenaPozycji(x) {  // wpis pozycji z ankiety → { wybrana, ocena 1–4 | null, poza, status }
    var sel = !x || x.selected !== false, r = x ? x.rating : null, na = !!(x && x.na);
    var oc = sel && Number.isInteger(r) && r >= 1 && r <= 4 && !na ? r : null;
    return { wybrana: sel, ocena: oc, poza: sel && na, status: !sel ? 'niewybrana' : na ? 'poza dziedziną' : oc !== null ? 'oceniona' : 'bez oceny' };
  }
  function prosta(v) {  // każda wartość: liczba, tekst albo puste (obiekt z nieznanego schematu → tekst JSON, tak/nie → 1/0)
    if (v === undefined || v === null || (typeof v === 'number' && !isFinite(v))) return null;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return typeof v === 'object' ? JSON.stringify(v) : v;
  }
  function tab(id, kolumny, wiersze) { return { id: id, kolumny: kolumny, wiersze: wiersze.map(function (r) { return r.map(prosta); }) }; }

  /* ---------- tabele ---------- */
  function uczestnicy(w) {
    var K = ['kod', 'schemat', 'zgloszenie_nr', 'wyslano', 'start', 'minuty_od_startu', 'minuty_aktywne', 'wersja_sha', 'jezyk', 'urzadzenie', 'dostep', 'rola', 'rola_opis',
      'miara_oceny', 'w_grupie_cvi', 'zestaw_przydatnosci', 'kraj', 'dziedzina', 'dziedzina_inna', 'dziedzina_przekodowana', 'rok_rezydentury', 'lata_od_specjalizacji',
      'resekcje_rocznie', 'specjalnosc', 'specjalnosc_inna', 'rok_studiow', 'zawod', 'zawod_inny', 'wczesniej_uzywal', 'wybranych_pozycji', 'ocenionych_pozycji',
      'poza_dziedzina_pozycji', 'zakonczyl_wczesniej', 'SUS']
      .concat([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(function (i) { return 'SUS_' + i; }))
      .concat(USE.map(function (u) { return 'przydatnosc_' + u[0]; }))
      .concat((w.items || Study.ITEMS).map(function (it) { return 'ocena_' + kol(it[0]); }))
      .concat((w.items || Study.ITEMS).map(function (it) { return 'status_' + kol(it[0]); }));
    var W = w.parts.map(function (p, i) {
      var u = w.res.participants[i], d = p.demographics || {}, us = p.usefulness || {};
      var sus = Array.isArray(p.sus) && p.sus.length === 10 ? p.sus : [];
      var poz = {}; (p.items || []).forEach(function (x) { poz[x.id] = x; });
      var oc = (w.items || Study.ITEMS).map(function (it) { return ocenaPozycji(poz[it[0]]); });
      return [p.code, p.schema, p.submission, p.submitted, p.started, minuty(p.started, p.submitted), (p.activeMs || 0) / 60000, (p.version || {}).sha, p.lang,
        (p.device || {}).type, u.dostep, u.rola, ROLA_PL[u.rola] || '', u.miara, b01(u.w_grupie_cvi), p.usefulnessSet || 'surgeon', d.country, d.field, d.fieldOther,
        d.fieldRecoded ? 1 : 0, liczbaZTekstu(d.residentYear), liczbaZTekstu(d.yearsSinceSpec), d.resectionsPerYear, d.specialty, d.specialtyOther, liczbaZTekstu(d.studyYear), d.profession, d.professionOther,
        b01(d.usedBefore), u.wybranych, u.ocenionych, oc.filter(function (o) { return o.poza; }).length, b01(p.finishedEarly), u.SUS]
        .concat([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (k) { return Number.isInteger(sus[k]) ? sus[k] : null; }))
        .concat(USE.map(function (x) { return Number.isInteger(us[x[0]]) ? us[x[0]] : null; }))
        .concat(oc.map(function (o) { return o.ocena; }))
        .concat(oc.map(function (o) { return o.status; }));
    });
    return tab('uczestnicy', K, W);
  }
  function ocenyDlugi(w) {
    var K = ['kod', 'rola', 'dostep', 'miara_oceny', 'w_grupie_cvi', 'nr', 'pozycja', 'nazwa', 'rodzaj', 'wybrana', 'ocena', 'ocena_3_4', 'poza_dziedzina', 'status',
      'czas_s', 'warianty', 'warianty_obejrzane', 'ma_komentarz'];
    var W = [];
    w.parts.forEach(function (p, i) {
      var u = w.res.participants[i], poz = {};
      (p.items || []).forEach(function (x) { poz[x.id] = x; });
      (w.items || Study.ITEMS).forEach(function (it, n) {
        var x = poz[it[0]], o = ocenaPozycji(x);
        W.push([p.code, u.rola, u.dostep, u.miara, b01(u.w_grupie_cvi), n + 1, it[0], it[1], it[0] === 'liver' || it[0] === 'zakres' ? 'moduł' : 'operacja',
          o.wybrana ? 1 : 0, o.ocena, o.ocena === null ? null : o.ocena >= 3 ? 1 : 0, o.poza ? 1 : 0, o.status,
          x && typeof x.ms === 'number' ? x.ms / 1000 : null, x && Number.isInteger(x.variants) ? x.variants : null,
          x && Number.isInteger(x.variantsSeen) ? x.variantsSeen : null, x && o.wybrana && String(x.comment || '').trim() ? 1 : 0]);
      });
    });
    return tab('oceny_dlugi', K, W);
  }
  function wynikiCvi(w) {
    var K = ['n', 'id', 'nazwa', 'rodzaj', 'N', 'A', 'icvi', 'pc', 'kappa', 'kappa_ocena', 'n1', 'n2', 'n3', 'n4', 'n_poza', 'n_niewybrane', 'n_brak', 'srednia', 'komentarzy'];
    return tab('wyniki_cvi', K, w.res.items.map(function (r) { return K.map(function (k) { return r[k]; }); }));
  }
  function komentarze(w) {
    var K = ['kod', 'rola', 'pozycja', 'ocena', 'komentarz'];
    return tab('komentarze', K, w.res.comments.map(function (c) { return K.map(function (k) { return c[k] === '' ? null : c[k]; }); }));
  }
  function susPozycje(w) {
    var K = ['pozycja', 'opis', 'n', 'srednia_odpowiedz', 'mediana_odpowiedz', 'srednia_wklad_0_4'];
    var W = SUS_SHORT.map(function (opis, i) {
      var v = w.parts.map(function (p) { return Array.isArray(p.sus) && p.sus.length === 10 ? p.sus[i] : null; })
        .filter(function (a) { return Number.isInteger(a) && a >= 1 && a <= 5; });
      var dd = Study.describe(v), dc = Study.describe(v.map(function (a) { return i % 2 === 0 ? a - 1 : 5 - a; }));
      return [i + 1, opis, dd.n, dd.srednia, dd.mediana, dc.srednia];
    });
    return tab('sus_pozycje', K, W);
  }

  var OPIS_KOLUMN = {
    uczestnicy: [['kod', 'kod uczestnika (6 znaków = zaproszenie, E-… = otwarty dostęp)'], ['schemat', 'wersja schematu ankiety'], ['zgloszenie_nr', 'numer zgłoszenia z tego kodu (liczy się ostatnie)'],
      ['wyslano / start', 'czas wysłania i rozpoczęcia ankiety (ISO 8601, UTC)'], ['minuty_od_startu', 'od rozpoczęcia do wysłania'], ['minuty_aktywne', 'czas aktywnej pracy w ankiecie'],
      ['dostep', 'invited = zaproszenie, open = otwarty dostęp'], ['rola / rola_opis', 'kod roli i jej nazwa (lista ról niżej)'],
      ['miara_oceny', 'accuracy = ocena trafności (CVI), comprehensibility = ocena zrozumiałości (pacjenci, studenci)'],
      ['w_grupie_cvi', '1 = uczestnik w grupie CVI ustawionej w panelu (grupa i dostęp — wiersze „eksport”)'],
      ['dziedzina_przekodowana', '1 = „inna” dziedzina w rodzaju „wszystkie / ogólna” przekodowana na chirurgię ogólną (oryginał w dziedzina_inna)'],
      ['wczesniej_uzywal', '1 = używał(a) SURGITOME przed ankietą'], ['wybranych_pozycji / ocenionych_pozycji / poza_dziedzina_pozycji', 'liczba pozycji wybranych do oceny / ocenionych (z „poza dziedziną”) / ocenionych jako poza dziedziną'],
      ['zakonczyl_wczesniej', '1 = wysłał(a) przed oceną wszystkich wybranych pozycji'], ['SUS', 'wynik SUS 0–100 (Brooke 1996)'],
      ['SUS_1 … SUS_10', 'odpowiedzi 1–5 na pytania SUS; pytania parzyste sformułowane negatywnie (wkład = 5 − odpowiedź)'],
      ['przydatnosc_…', 'część B, zgoda 1–5; zestaw stwierdzeń zależy od roli (zestaw_przydatnosci), pozostałe puste'],
      ['ocena_<pozycja>', 'ocena 1–4 (trafność albo zrozumiałość — patrz miara_oceny); puste = brak oceny liczbowej'],
      ['status_<pozycja>', 'oceniona / poza dziedziną / niewybrana / bez oceny']],
    oceny_dlugi: [['nr / pozycja / nazwa / rodzaj', 'pozycja ankiety (numer w wersji atlasu: v1.1.0 — 1–31, v1.2.0 — 1–42), jej identyfikator, nazwa, operacja albo moduł'], ['wybrana', '1 = uczestnik wybrał pozycję do oceny'],
      ['ocena', 'ocena 1–4; puste = brak oceny liczbowej'], ['ocena_3_4', '1 = ocena 3 lub 4 (trafna do I-CVI), 0 = ocena 1 lub 2, puste = brak oceny'],
      ['poza_dziedzina', '1 = oznaczona „poza moją dziedziną”'], ['status', 'oceniona / poza dziedziną / niewybrana / bez oceny'],
      ['czas_s', 'czas spędzony na pozycji w sekundach'], ['warianty / warianty_obejrzane', 'liczba wariantów pozycji i ile z nich obejrzano'],
      ['ma_komentarz', '1 = komentarz do pozycji (treść w tabeli komentarze)']],
    wyniki_cvi: [['N / A', 'oceniających w grupie CVI / ocen 3–4'], ['icvi', 'I-CVI = A / N'], ['pc / kappa / kappa_ocena', 'prawdopodobieństwo zgody przypadkowej, zmodyfikowana kappa k* i jej ocena (Polit, Beck, Owen 2007)'],
      ['n1 … n4', 'liczba ocen 1, 2, 3, 4'], ['n_poza / n_niewybrane / n_brak', 'poza dziedziną / pozycja niewybrana / bez oceny'], ['srednia', 'średnia ocena 1–4'], ['komentarzy', 'liczba komentarzy do pozycji (wszyscy uczestnicy)']],
    komentarze: [['pozycja', 'identyfikator pozycji albo „pytanie: …” (pytania otwarte)'], ['ocena', 'ocena 1–4, NA = poza dziedziną, puste przy pytaniach otwartych']],
    sus_pozycje: [['srednia_odpowiedz / mediana_odpowiedz', 'odpowiedzi 1–5 wszystkich uczestników'], ['srednia_wklad_0_4', 'średni wkład do wyniku SUS (pytania nieparzyste: odpowiedź − 1, parzyste: 5 − odpowiedź)']]
  };
  function opis(w, o, wybrane, kiedy) {
    var m = w.meta, W = [];
    var e = function (k, v) { W.push(['eksport', k, v]); };
    e('utworzono', kiedy.toISOString());
    e('zrodla', (o.zrodla || []).join(', '));
    e('wersja_atlasu', (w.wersja || '') + ' (' + (w.items || Study.ITEMS).length + ' pozycji)');
    e('uczestnikow', w.parts.length);
    e('w_grupie_cvi', w.res.participants.filter(function (u) { return u.w_grupie_cvi; }).length);
    e('grupa_cvi', GRUPA_PL[o.grupa || 'chirurdzy'] || o.grupa);
    e('dostep_cvi', DOSTEP_PL[o.dostep || 'zaproszeni'] || o.dostep);
    e('kody_sprawdzane', o.kody ? 'tak — kody spoza listy zaproszeń pominięte' : 'nie');
    e('pominiete_kody', m.skipped.join(', ') || 'brak');
    e('odrzucone_kody', m.invalid.join(', ') || 'brak');
    e('zasady', 'z każdego kodu ostatnie zgłoszenie (zastąpionych: ' + m.superseded + '), duplikaty usunięte (' + m.duplicates + '); te same reguły co panel i tools/analiza_ankiety.py');
    e('format', 'liczby jako liczby; 1 = tak, 0 = nie; puste = brak. W CSV: kodowanie UTF-8, separator przecinek, kropka dziesiętna; tekst zaczynający się od = + - @ poprzedzony apostrofem (ochrona przed formułami w Excelu)');
    wybrane.forEach(function (id) { (OPIS_KOLUMN[id] || []).forEach(function (r) { W.push([id, r[0], r[1]]); }); });
    (w.items || Study.ITEMS).forEach(function (it) { W.push(['pozycje', kol(it[0]), it[1] + (it[0] === 'liver' || it[0] === 'zakres' ? ' (moduł)' : '')]); });
    Study.ROLES.forEach(function (r) { W.push(['role', r[0], r[1]]); });
    USE.forEach(function (u) { W.push(['przydatnosc', 'przydatnosc_' + u[0], u[1]]); });
    SUS_SHORT.forEach(function (s, i) { W.push(['sus', 'SUS_' + (i + 1), s]); });
    return tab('opis', ['tabela', 'kolumna', 'opis'], W);
  }

  /* w = wynik Study.analizuj (z parts); o = opcje analizy + zrodla (nazwy plików); wybrane = lista id z TABELE. Zwraca tabele + „opis” na końcu. */
  function tabele(w, o, wybrane, kiedy) {
    var f = { uczestnicy: uczestnicy, oceny_dlugi: ocenyDlugi, wyniki_cvi: wynikiCvi, komentarze: komentarze, sus_pozycje: susPozycje };
    var ids = TABELE.map(function (t) { return t.id; }).filter(function (id) { return wybrane.indexOf(id) >= 0; });
    return ids.map(function (id) { return f[id](w); }).concat([opis(w, o || {}, ids, kiedy || new Date())]);
  }

  /* ---------- CSV ---------- */
  function liczba(v) { return Number.isInteger(v) ? String(v) : v.toFixed(6).replace(/0+$/, '').replace(/\.$/, ''); }
  function poleCSV(v) {
    if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return '';
    if (typeof v === 'number') return liczba(v);
    if (typeof v === 'boolean') return v ? '1' : '0';
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;  // tekst z formularza nie może stać się formułą po otwarciu w Excelu
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(t) { return [t.kolumny].concat(t.wiersze).map(function (r) { return r.map(poleCSV).join(','); }).join('\r\n') + '\r\n'; }

  /* ---------- ZIP (bez kompresji) ---------- */
  var CRC = (function () { var t = [], c, n, k; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function utf8(s) { return new TextEncoder().encode(s); }
  function zip(pliki, kiedy) {  // pliki: [{ nazwa, dane: Uint8Array | string }]
    var d = kiedy || new Date();
    var czas = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), data = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    var czesci = [], centralny = [], off = 0;
    pliki.forEach(function (f) {
      var nazwa = utf8(f.nazwa), dane = typeof f.dane === 'string' ? utf8(f.dane) : f.dane, crc = crc32(dane);
      var h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, czas, true); h.setUint16(12, data, true); h.setUint32(14, crc, true); h.setUint32(18, dane.length, true); h.setUint32(22, dane.length, true);
      h.setUint16(26, nazwa.length, true); h.setUint16(28, 0, true);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, czas, true); c.setUint16(14, data, true); c.setUint32(16, crc, true); c.setUint32(20, dane.length, true); c.setUint32(24, dane.length, true);
      c.setUint16(28, nazwa.length, true); c.setUint32(42, off, true);
      czesci.push(new Uint8Array(h.buffer), nazwa, dane);
      centralny.push(new Uint8Array(c.buffer), nazwa);
      off += 30 + nazwa.length + dane.length;
    });
    var dl = centralny.reduce(function (s, x) { return s + x.length; }, 0);
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, pliki.length, true); e.setUint16(10, pliki.length, true); e.setUint32(12, dl, true); e.setUint32(16, off, true);
    var wszystko = czesci.concat(centralny, [new Uint8Array(e.buffer)]), out = new Uint8Array(off + dl + 22), p = 0;
    wszystko.forEach(function (x) { out.set(x, p); p += x.length; });
    return out;
  }
  function zipCSV(tabs, kiedy) { return zip(tabs.map(function (t) { return { nazwa: t.id + '.csv', dane: csv(t) }; }), kiedy); }

  /* ---------- XLSX (SpreadsheetML: tekst w komórkach jako inlineStr — nigdy formuła) ---------- */
  function xml(s) {
    return String(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function litera(n) { var s = ''; n++; while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; }
  function komorka(v, adr, styl) {
    if (v === null || v === undefined || (typeof v === 'number' && !isFinite(v))) return '';
    if (typeof v === 'boolean') v = v ? 1 : 0;
    if (typeof v === 'number') return '<c r="' + adr + '"' + (styl ? ' s="' + styl + '"' : '') + '><v>' + v + '</v></c>';
    var s = String(v); if (s.length > 32000) s = s.slice(0, 32000) + ' […]';
    return '<c r="' + adr + '" t="inlineStr"' + (styl ? ' s="' + styl + '"' : '') + '><is><t xml:space="preserve">' + xml(s) + '</t></is></c>';
  }
  function arkusz(t, pierwszy) {
    var n = t.kolumny.length, ost = litera(n - 1) + (t.wiersze.length + 1);
    var szer = t.kolumny.map(function (k, j) {
      var m = String(k).length;
      for (var i = 0; i < Math.min(t.wiersze.length, 200); i++) { var v = t.wiersze[i][j]; if (v !== null && v !== undefined) m = Math.max(m, Math.min(String(v).length, 60)); }
      return Math.max(6, Math.min(m + 2, 62));
    });
    var wiersze = [[t.kolumny, 1]].concat(t.wiersze.map(function (r) { return [r, 0]; })).map(function (x, i) {
      return '<row r="' + (i + 1) + '">' + x[0].map(function (v, j) { return komorka(v, litera(j) + (i + 1), x[1]); }).join('') + '</row>';
    }).join('');
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
      '<sheetViews><sheetView workbookViewId="0"' + (pierwszy ? ' tabSelected="1"' : '') + '><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
      '<sheetFormatPr defaultRowHeight="15"/><cols>' + szer.map(function (w, j) { return '<col min="' + (j + 1) + '" max="' + (j + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>' +
      '<sheetData>' + wiersze + '</sheetData><autoFilter ref="A1:' + ost + '"/></worksheet>';
  }
  function xlsx(tabs, kiedy) {
    var NS = 'http://schemas.openxmlformats.org/', REL = NS + 'officeDocument/2006/relationships';
    var pliki = [
      { nazwa: '[Content_Types].xml', dane: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="' + NS + 'package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
        tabs.map(function (t, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>' },
      { nazwa: '_rels/.rels', dane: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="' + NS + 'package/2006/relationships">' +
        '<Relationship Id="rId1" Type="' + REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { nazwa: 'xl/workbook.xml', dane: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="' + NS + 'spreadsheetml/2006/main" xmlns:r="' + REL + '"><sheets>' +
        tabs.map(function (t, i) { return '<sheet name="' + xml(t.id.slice(0, 31)) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets><definedNames>' +
        tabs.map(function (t, i) { return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">\'' + xml(t.id.slice(0, 31)) + '\'!$A$1:$' + litera(t.kolumny.length - 1) + '$' + (t.wiersze.length + 1) + '</definedName>'; }).join('') +
        '</definedNames></workbook>' },
      { nazwa: 'xl/_rels/workbook.xml.rels', dane: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="' + NS + 'package/2006/relationships">' +
        tabs.map(function (t, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') +
        '<Relationship Id="rId' + (tabs.length + 1) + '" Type="' + REL + '/styles" Target="styles.xml"/></Relationships>' },
      { nazwa: 'xl/styles.xml', dane: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="' + NS + 'spreadsheetml/2006/main">' +
        '<fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="11"/><name val="Calibri"/><family val="2"/></font></fonts>' +
        '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>' }
    ].concat(tabs.map(function (t, i) { return { nazwa: 'xl/worksheets/sheet' + (i + 1) + '.xml', dane: arkusz(t, i === 0) }; }));
    return zip(pliki, kiedy);
  }

  var API = { TABELE: TABELE, USE: USE, SUS_SHORT: SUS_SHORT, tabele: tabele, csv: csv, zip: zip, zipCSV: zipCSV, xlsx: xlsx, crc32: crc32, litera: litera };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Eksport = API;
})(typeof window !== 'undefined' ? window : globalThis);
