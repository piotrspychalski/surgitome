// SURGITOME — panel autora. Eksport ankiety STUDY do statystyki (src/eksport.js): tabele zgodne z analizą panelu i z tools/analiza_ankiety.py
// (oczekiwane_eksport.json z tests/fixture_study.py), poprawny CSV (wraca do tych samych wartości, tekst z formularza nie staje się formułą),
// poprawny ZIP (sumy CRC) i XLSX (każda część to poprawny XML — sprawdza Python, jeśli jest). Dane wymyślone (tests/dane), bez sieci.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const S = require('../src/study.js');
const E = require('../src/eksport.js');
const D = new URL('./dane/', import.meta.url);
const read = (n) => readFileSync(new URL(n, D), 'utf8');
const kody = JSON.parse(read('kody_test.json'));
const py = JSON.parse(read('oczekiwane_eksport.json'));
const pliki = ['ankieta_A_stare.json', 'ankieta_A.json', 'ankieta_web3forms.csv'].map((name) => ({ name, text: read(name) }));

let bledy = 0;
const sprawdz = (w, m) => { if (!w) { bledy++; console.log('BŁĄD:', m); } };
const blisko = (a, b) => (a === null || a === undefined) ? (b === null || b === undefined) : (typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) < 1e-9 : a === b);
const WSZYSTKIE = E.TABELE.map((t) => t.id);
const kolumna = (t, k) => t.kolumny.indexOf(k);
const wiersz = (t, r) => Object.fromEntries(t.kolumny.map((k, i) => [k, r[i]]));

const w = await S.analizuj(pliki, { kody, wersja: 'v1.1.0' });  // dane przykładowe — pilotaż (atlas v1.1.0)
const o = { kody, zrodla: pliki.map((f) => f.name) };
const tabs = E.tabele(w, o, WSZYSTKIE, new Date('2026-12-07T12:00:00Z'));
const T = Object.fromEntries(tabs.map((t) => [t.id, t]));

// 1. kształt: wybrane tabele + opis na końcu, każdy wiersz pełny, kolumny bez powtórzeń
sprawdz(JSON.stringify(tabs.map((t) => t.id)) === JSON.stringify(WSZYSTKIE.concat(['opis'])), 'kolejność tabel: ' + tabs.map((t) => t.id));
tabs.forEach((t) => {
  sprawdz(new Set(t.kolumny).size === t.kolumny.length, t.id + ': powtórzone kolumny');
  sprawdz(t.wiersze.every((r) => r.length === t.kolumny.length), t.id + ': wiersz o złej długości');
  sprawdz(t.kolumny.every((k) => /^[A-Za-z][A-Za-z0-9_]*$/.test(k)), t.id + ': nazwa kolumny nie nadaje się na zmienną w R / SPSS');
  sprawdz(t.wiersze.every((r) => r.every((v) => v === null || ['number', 'string'].includes(typeof v))), t.id + ': wartość inna niż liczba / tekst / puste');
});
const tylko = E.tabele(w, o, ['oceny_dlugi']);
sprawdz(tylko.map((t) => t.id).join() === 'oceny_dlugi,opis', 'wybór jednej tabeli: ' + tylko.map((t) => t.id));

// 2. uczestnicy = analiza w Pythonie (wspólne kolumny: tak/nie → 1/0, liczby zapisane tekstem → liczby)
const U = T.uczestnicy, P = U.wiersze.map((r) => wiersz(U, r)).sort((a, b) => (a.kod < b.kod ? -1 : 1));
sprawdz(P.length === py.participants.length && P.length === w.res.participants.length, 'liczba uczestników: ' + P.length + ' vs Python ' + py.participants.length);
const norm = (k, v) => typeof v === 'boolean' ? (v ? 1 : 0) : (['rok_rezydentury', 'lata_od_specjalizacji', 'rok_studiow'].includes(k) && /^\d{1,3}$/.test(v || '') ? +v : v);
py.participants.forEach((p, i) => Object.keys(p).forEach((k) => {
  if (kolumna(U, k) < 0) { bledy++; console.log('BŁĄD: brak kolumny z analizy w Pythonie:', k); return; }
  if (!blisko(P[i] && P[i][k], norm(k, p[k]))) { bledy++; console.log('RÓŻNICA', p.kod, k, 'eksport =', JSON.stringify(P[i] && P[i][k]), 'Python =', JSON.stringify(p[k])); }
}));

// 3. format długi = uczestnicy × pozycje wersji atlasu (tu pilotaż v1.1.0: 31), te same oceny co w tabeli szerokiej; z grupy CVI wychodzi dokładnie tabela I-CVI panelu
const L = T.oceny_dlugi, LW = L.wiersze.map((r) => wiersz(L, r));
sprawdz(LW.length === U.wiersze.length * w.items.length && w.items.length === 31, 'format długi: ' + LW.length + ' wierszy');
const poKodzie = Object.fromEntries(U.wiersze.map((r) => wiersz(U, r)).map((x) => [x.kod, x]));
LW.forEach((x) => {
  const u = poKodzie[x.kod], k = x.pozycja.replace(/-/g, '_');
  if (u['ocena_' + k] !== x.ocena || u['status_' + k] !== x.status || u.w_grupie_cvi !== x.w_grupie_cvi) { bledy++; console.log('BŁĄD: długi ≠ szeroki', x.kod, x.pozycja); }
});
w.res.items.forEach((it) => {
  const g = LW.filter((x) => x.pozycja === it.id && x.w_grupie_cvi === 1 && x.ocena !== null);
  sprawdz(g.length === it.N && g.filter((x) => x.ocena_3_4 === 1).length === it.A && g.filter((x) => x.ocena === 4).length === it.n4,
    'format długi ≠ I-CVI dla ' + it.id + ': N ' + g.length + '/' + it.N);
});
sprawdz(LW.some((x) => x.status === 'poza dziedziną') && LW.some((x) => x.status === 'niewybrana') && LW.some((x) => x.status === 'oceniona'), 'brak któregoś statusu pozycji w przykładzie');

// 4. CVI, komentarze, SUS po pozycjach
sprawdz(T.wyniki_cvi.wiersze.length === 31 && T.wyniki_cvi.wiersze.every((r, i) => blisko(r[kolumna(T.wyniki_cvi, 'icvi')], w.res.items[i].icvi)), 'wyniki_cvi ≠ panel');
sprawdz(T.komentarze.wiersze.length === w.res.comments.length && T.komentarze.wiersze.length > 0, 'komentarze: ' + T.komentarze.wiersze.length);
py.sus_items.forEach((s, i) => Object.keys(s).forEach((k) => sprawdz(blisko(T.sus_pozycje.wiersze[i][kolumna(T.sus_pozycje, k)], s[k]), 'SUS pozycja ' + (i + 1) + ' ' + k)));
const op = T.opis.wiersze.map((r) => r.join('|'));
sprawdz(op.some((x) => x.startsWith('eksport|uczestnikow|' + P.length)) && op.some((x) => x.startsWith('pozycje|lv_guz|')) && op.some((x) => x.startsWith('role|surgeon|')), 'opis: brak ustawień / pozycji / ról');

// 5. CSV: wraca do tych samych wartości (cudzysłowy, przecinki, nowe linie); tekst z formularza nie staje się formułą
const zlosliwy = JSON.parse(read('ankieta_A.json'));
zlosliwy.items[0].comment = '=HYPERLINK("http://x","a, b")\nlinia 2';
zlosliwy.open = { missing: '+1 "cudzysłów"', incorrect: '@SUM(1)' };
const w2 = await S.analizuj([{ name: 'z.json', text: JSON.stringify(zlosliwy) }], { wersja: 'v1.1.0' });
const K2 = E.tabele(w2, {}, ['komentarze'])[0];
const wrocone = S.parseCSV(E.csv(K2));
sprawdz(wrocone.length === K2.wiersze.length, 'CSV komentarzy: ' + wrocone.length + ' wierszy po odczycie');
sprawdz(wrocone.every((r) => !/^[=+\-@]/.test(r.komentarz)), 'CSV: komentarz zaczyna się od = + - @ (formuła w Excelu!)');
sprawdz(wrocone.some((r) => r.komentarz === '\'=HYPERLINK("http://x","a, b")\nlinia 2'), 'CSV: komentarz z cudzysłowem, przecinkiem i nową linią zmieniony');
const UC = S.parseCSV(E.csv(U));
sprawdz(UC.length === U.wiersze.length && UC.every((r, i) => U.kolumny.every((k, j) => { const v = U.wiersze[i][j]; return r[k] === (v === null ? '' : typeof v === 'number' ? String(+v.toFixed(6)) : String(v)); })),
  'CSV uczestników nie wraca do tych samych wartości');

// 6. ZIP: nagłówki, sumy CRC, nazwy UTF-8
function czytajZip(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), e = b.length - 22, n = v.getUint16(e + 10, true), out = [];
  let c = v.getUint32(e + 16, true);
  for (let i = 0; i < n; i++) {
    const dl = v.getUint16(c + 28, true), naz = new TextDecoder().decode(b.subarray(c + 46, c + 46 + dl)), lok = v.getUint32(c + 42, true);
    const roz = v.getUint32(c + 24, true), crc = v.getUint32(c + 16, true), start = lok + 30 + v.getUint16(lok + 26, true);
    const dane = b.subarray(start, start + roz);
    out.push({ naz, dane, ok: v.getUint32(lok, true) === 0x04034b50 && E.crc32(dane) === crc && v.getUint32(c, true) === 0x02014b50 });
    c += 46 + dl;
  }
  return out;
}
const zipB = E.zipCSV(tabs), zp = czytajZip(zipB);
sprawdz(zp.map((f) => f.naz).join() === tabs.map((t) => t.id + '.csv').join() && zp.every((f) => f.ok), 'ZIP z CSV: zła struktura albo suma CRC');
sprawdz(new TextDecoder().decode(zp[0].dane) === E.csv(tabs[0]), 'ZIP: treść pliku ≠ CSV');
const xB = E.xlsx(tabs), xp = czytajZip(xB);
sprawdz(xp.every((f) => f.ok) && xp[0].naz === '[Content_Types].xml' && xp.filter((f) => /^xl\/worksheets\/sheet\d+\.xml$/.test(f.naz)).length === tabs.length, 'XLSX: zła struktura ZIP');
const ark = new TextDecoder().decode(xp.find((f) => f.naz === 'xl/worksheets/sheet1.xml').dane);
sprawdz(!/<f>/.test(ark) && (ark.match(/<row /g) || []).length === U.wiersze.length + 1, 'XLSX: formuły albo zła liczba wierszy w arkuszu uczestników');
const xk = new TextDecoder().decode(czytajZip(E.xlsx([K2])).find((f) => /sheet1/.test(f.naz)).dane);
sprawdz(xk.includes('=HYPERLINK(&quot;http://x&quot;,&quot;a, b&quot;)') && !/<f>/.test(xk), 'XLSX: komentarz z formularza musi zostać tekstem');

// 7. XLSX — każda część to poprawny XML, wartości w komórkach (Python, jeśli jest; w publikacji jest)
const TMP = mkdtempSync(join(tmpdir(), 'panel-eksport-'));
try {
  const plik = join(TMP, 'test.xlsx'); writeFileSync(plik, xB);
  const kod = `import sys, zipfile, xml.etree.ElementTree as ET
z = zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
for n in z.namelist(): ET.fromstring(z.read(n))
ns = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
wb = ET.fromstring(z.read('xl/workbook.xml')); print(','.join(s.get('name') for s in wb.find('m:sheets', ns)))
sh = ET.fromstring(z.read('xl/worksheets/sheet1.xml')); rows = sh.find('m:sheetData', ns)
def val(c):
    t = c.find('m:is/m:t', ns); v = c.find('m:v', ns)
    return t.text if t is not None else v.text
print('|'.join(val(c) for c in rows[1][:6])); print(len(rows))`;
  let wynik = null;
  try { wynik = execFileSync('python3', ['-c', kod, plik], { encoding: 'utf8' }).trim().split('\n'); } catch (e) {
    if (e.code === 'ENOENT') console.log('UWAGA: brak python3 — pominięto sprawdzenie XML w XLSX'); else { bledy++; console.log('BŁĄD: XLSX nie jest poprawnym XML:', String(e.stderr || e.message).slice(0, 300)); }
  }
  if (wynik) {
    sprawdz(wynik[0] === WSZYSTKIE.concat(['opis']).join(), 'XLSX: arkusze ' + wynik[0]);
    const r1 = U.wiersze[0].slice(0, 6).map((v) => (v === null ? '' : String(v))).filter((v) => v !== '').join('|');
    sprawdz(wynik[1] === r1, 'XLSX: pierwszy wiersz danych ' + wynik[1] + ' ≠ ' + r1);
    sprawdz(+wynik[2] === U.wiersze.length + 1, 'XLSX: wierszy ' + wynik[2]);
  }
} finally { rmSync(TMP, { recursive: true, force: true }); }

if (bledy) { console.log(`test_eksport: ${bledy} błędów`); process.exit(1); }
console.log('test_eksport: OK (tabele zgodne z panelem i z analizą w Pythonie; CSV, ZIP i XLSX poprawne; tekst z formularza nie staje się formułą)');
