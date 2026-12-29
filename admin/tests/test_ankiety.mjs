// SURGITOME — panel autora. Ankiety STUDY z automatu (zbierz.mjs → ankiety()): odpowiedzi z folderu ANKIETY_DIR trafiają do
// ZASZYFROWANYCH danych panelu, tylko jako JSON ankiety, a panel liczy z nich to samo co z plików (src/study.js).
// Dane wymyślone (tests/dane), bez sieci: kody STUDY z pliku tymczasowego (STUDY_KODY), --przyklad = bez GoatCountera.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const Szyfr = require('../src/szyfr.js');
const Study = require('../src/study.js');
const TU = fileURLToPath(new URL('.', import.meta.url));
const DANE = join(TU, 'dane');

let bledy = 0;
const sprawdz = (w, m) => { if (!w) { bledy++; console.log('BŁĄD:', m); } };
const HASLO = 'test-panelu-ankiety-123';
const T = mkdtempSync(join(tmpdir(), 'panel-ankiety-'));
try {
  // folder jak w repozytorium surgitome-ankiety: pliki z jednym zgłoszeniem + plik, który nie jest ankietą (pomijany)
  const ODP = join(T, 'odpowiedzi'); mkdirSync(ODP);
  copyFileSync(join(DANE, 'ankieta_A.json'), join(ODP, '2026-11-02_AAAAAA_2.json'));
  copyFileSync(join(DANE, 'ankieta_A_stare.json'), join(ODP, '2026-11-01_AAAAAA_1.json'));
  writeFileSync(join(ODP, 'inne.json'), JSON.stringify({ to: 'nie ankieta' }));
  const kody = JSON.parse(readFileSync(join(DANE, 'kody_test.json'), 'utf8'));
  const KODY = join(T, 'kody.js'); writeFileSync(KODY, 'var STUDY_CODES = ' + JSON.stringify(kody) + ';\n');

  const uruchom = (env, out) => execFileSync(process.execPath, [join(TU, '..', 'zbierz.mjs'), '--przyklad', '--out', out],
    { env: Object.assign({}, process.env, { PANEL_HASLO: HASLO, STUDY_KODY: KODY, ANKIETY_DIR: '', ANKIETY_STAN: '' }, env), encoding: 'utf8' });
  const odczytaj = async (out) => Szyfr.odszyfruj(JSON.parse(readFileSync(join(out, 'dane.enc.json'), 'utf8')), await Szyfr.klucz(HASLO));

  // 1. z folderem odpowiedzi
  const log = uruchom({ ANKIETY_DIR: ODP, ANKIETY_STAN: '2026-12-07T15:00:00+01:00' }, join(T, 'dist1'));
  sprawdz(/Ankiety STUDY z automatu: dołączone/.test(log), 'dziennik publikacji nie mówi o dołączonych ankietach');
  sprawdz(!/\d+ (zgłosze|odpowiedz|plik)/.test(log), 'dziennik publikacji (publiczny) nie może podawać liczby ankiet');
  const d = await odczytaj(join(T, 'dist1'));
  const a = d.study && d.study.odpowiedzi;
  sprawdz(a && Array.isArray(a.lista) && a.lista.length === 2, 'w danych panelu powinny być 2 zgłoszenia (bez pliku „nie ankieta”)');
  sprawdz(a && a.zebrano === '2026-12-07T15:00:00+01:00', 'brak daty zapisu ankiet');
  sprawdz(a && a.lista.every((p) => p.study === 'SURGITOME-STUDY'), 'w danych coś innego niż ankiety');
  const surowy = readFileSync(join(T, 'dist1', 'dane.enc.json'), 'utf8');
  sprawdz(surowy.indexOf('SURGITOME-STUDY') < 0 && surowy.indexOf('AAAAAA') < 0, 'ankiety widoczne bez odszyfrowania!');

  // 2. panel liczy z automatu to samo co z oryginalnych plików
  if (a && a.lista) {
    const zAuto = await Study.analizuj([{ name: 'automat-gmail.json', text: JSON.stringify(a.lista) }], { kody, wersja: 'v1.1.0' });
    const zPlikow = await Study.analizuj(['ankieta_A_stare.json', 'ankieta_A.json'].map((n) => ({ name: n, text: readFileSync(join(DANE, n), 'utf8') })), { kody, wersja: 'v1.1.0' });
    sprawdz(JSON.stringify(zAuto.res) === JSON.stringify(zPlikow.res), 'wyniki z automatu ≠ wyniki z plików');
    sprawdz(zAuto.meta.loaded === 2 && zAuto.meta.superseded === 1, 'automat: 2 zgłoszenia, starsze zastąpione nowszym');
    // automat + ten sam eksport wczytany ręcznie: zgłoszenia się nie dublują
    const razem = await Study.analizuj([{ name: 'automat-gmail.json', text: JSON.stringify(a.lista) },
      { name: 'ankieta_A.json', text: readFileSync(join(DANE, 'ankieta_A.json'), 'utf8') }], { kody, wersja: 'v1.1.0' });
    sprawdz(JSON.stringify(razem.res) === JSON.stringify(zPlikow.res) && razem.meta.duplicates === 1, 'automat + plik ręczny: zdublowane zgłoszenie');
  }

  // 3. bez folderu (brak klucza w publikacji): odpowiedzi = null, panel działa jak dotąd
  uruchom({ ANKIETY_DIR: join(T, 'nie-ma') }, join(T, 'dist2'));
  const d2 = await odczytaj(join(T, 'dist2'));
  sprawdz(d2.study.odpowiedzi && d2.study.odpowiedzi.blad && d2.study.odpowiedzi.lista.length === 0, 'zły folder: oczekiwany błąd odczytu i pusta lista');
} finally {
  rmSync(T, { recursive: true, force: true });
}
if (bledy) { console.log(`test_ankiety: ${bledy} błędów`); process.exit(1); }
console.log('test_ankiety: OK (ankiety z automatu w zaszyfrowanych danych panelu, te same wyniki co z plików)');
