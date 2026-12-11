// SURGITOME — panel autora. Zgodność modułu STUDY (src/study.js) z analizą w Pythonie (tools/analiza_ankiety.py w surgitome-study):
// te same pliki (tests/dane — dane wymyślone), wyniki Pythona w tests/dane/oczekiwane.json (tworzy je tests/fixture_study.py).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const S = require('../src/study.js');
const D = new URL('./dane/', import.meta.url);
const read = (n) => readFileSync(new URL(n, D), 'utf8');
const ocz = JSON.parse(read('oczekiwane.json'));
const kody = JSON.parse(read('kody_test.json'));
const pliki = ['ankieta_A_stare.json', 'ankieta_A.json', 'ankieta_web3forms.csv'].map((name) => ({ name, text: read(name) }));
// dane przykładowe — jak pilotaż (atlas v1.1.0, schemat 1–2); osobno niżej: v1.2.0 (schemat 3) i rozdzielenie wersji
const V1 = { wersja: 'v1.1.0' };
const OPCJE = { domyslnie: V1, grupa_wszyscy: { ...V1, grupa: 'wszyscy' }, dostep_wszyscy: { ...V1, dostep: 'wszyscy' }, pomin_C: { ...V1, pomin: 'cccccc' } };

let bledy = 0;
const blisko = (a, b) => (a === null || a === undefined) ? (b === null || b === undefined) : (typeof a === 'number' ? Math.abs(a - b) < 1e-9 : a === b);
function rowne(nazwa, js, py) {
  const ok = Array.isArray(py) ? py.length === js.length && py.every((v, i) => blisko(js[i], v)) : blisko(js, py);
  if (!ok) { bledy++; console.log('RÓŻNICA', nazwa, 'JS =', JSON.stringify(js), 'Python =', JSON.stringify(py)); }
}
const opis = (d) => [d.n, d.srednia, d.sd, d.mediana, d.q1, d.q3];

for (const [wariant, o] of Object.entries(OPCJE)) {
  const py = ocz[wariant];
  const { meta, res } = await S.analizuj(pliki, Object.assign({ kody }, o));
  const w = (n) => wariant + ': ' + n;
  rowne(w('wczytane'), meta.loaded, py.meta.loaded);
  rowne(w('błędne kody'), meta.invalid.sort(), py.meta.invalid);
  rowne(w('pominięte'), meta.skipped.sort(), py.meta.skipped);
  rowne(w('zastąpione'), meta.superseded, py.meta.superseded);
  rowne(w('duplikaty'), meta.duplicates, py.meta.duplicates);
  rowne(w('przekodowane dziedziny'), meta.recoded, py.meta.recoded);
  rowne(w('grupa CVI'), res.n_group, py.n_group);
  rowne(w('chirurdzy z otwartego dostępu'), res.n_open_surgeons, py.n_open_surgeons);
  rowne(w('oceny zrozumiałości'), res.n_comprehension, py.n_comprehension);
  py.items.forEach((r, i) => {
    const j = res.items[i];
    rowne(w(r.id + ' id'), j.id, r.id);
    [['N', 'oceniajacych_N'], ['A', 'ocen_3_4'], ['icvi', 'I_CVI'], ['kappa', 'kappa'], ['kappa_ocena', 'kappa_ocena'], ['n1', 'n1'], ['n2', 'n2'], ['n3', 'n3'], ['n4', 'n4'],
      ['n_poza', 'n_poza_dziedzina'], ['n_niewybrane', 'n_niewybrane'], ['n_brak', 'n_brak_oceny'], ['srednia', 'srednia_ocena'], ['komentarzy', 'komentarzy']]
      .forEach(([a, b]) => rowne(w(r.id + ' ' + a), j[a], r[b]));
  });
  rowne(w('S-CVI'), res.scvi_all, py.scvi_all);
  rowne(w('S-CVI operacje'), res.scvi_ops, py.scvi_ops);
  rowne(w('S-CVI N≥3'), res.scvi_n3, py.scvi_n3);
  for (const rl of Object.keys(py.scvi_roles)) rowne(w('S-CVI rola ' + rl), res.scvi_roles[rl], py.scvi_roles[rl]);
  rowne(w('zrozumiałość'), res.comprehension_ave, py.comprehension_ave);
  rowne(w('SUS'), opis(res.sus), opis(py.sus));
  for (const rl of Object.keys(py.sus_roles)) rowne(w('SUS ' + rl), opis(res.sus_roles[rl]), opis(py.sus_roles[rl]));
  const P = res.participants.slice().sort((a, b) => (a.kod < b.kod ? -1 : 1));
  rowne(w('uczestnicy'), P.length, py.participants.length);
  py.participants.forEach((p, i) => ['kod', 'rola', 'dostep', 'w_grupie_cvi', 'SUS', 'wybranych', 'ocenionych'].forEach((k) => rowne(w(p.kod + ' ' + k), P[i] && P[i][k], p[k])));
  rowne(w('komentarze'), res.comments.length, py.comments);
}
// bez skrótów kodów (weryfikacja wyłączona): kod spoza listy ZZZZZZ wchodzi do analizy
const bez = await S.analizuj(pliki, V1);
rowne('bez weryfikacji: uczestnicy', bez.res.participants.length, ocz.domyslnie.participants.length + 1);
// wersje atlasu: pozycje v1.2.0 (45, w kolejności z surgitome-study), zgłoszenie schematu 3 liczone tylko w v1.2.0, pilotaż — tylko w v1.1.0
const ST_IDS = ['esoph','dg','gebp','gstom','sleeve','rygb','ds','chole','whip','dp','hj','drain','liver','lv-guz','lv-rh','sb','witzel','zakres','rh','sf','lh','sig','ira',
  'ar','apr','hartmann','hrev','ileo','iclo','appy','lich','tapp','tep','umb','tar','acs','thyr','ptx','adr','bcs','mast','ibr','axilla','ktx','oltx'];
rowne('pozycje v1.2.0', S.ITEMS_BY_BASE['v1.2.0'].map((x) => x[0]).join(','), ST_IDS.join(','));
rowne('pozycje v1.1.0', S.ITEMS_BY_BASE['v1.1.0'].length, 31);
const p3 = { study: 'SURGITOME-STUDY', schema: 3, code: 'E-00000000abcd', access: 'open', submitted: '2026-12-20T10:00:00.000Z', started: '2026-12-20T09:30:00.000Z', submission: 1,
  version: { sha: 'c'.repeat(40), base: 'v1.2.0' }, demographics: { role: 'surgeon', field: 'hernia' }, sus: [4, 2, 4, 2, 4, 2, 4, 2, 4, 2], ratingMeasure: 'accuracy',
  items: ST_IDS.map((id, k) => ({ n: k + 1, id, kind: id === 'liver' || id === 'zakres' ? 'module' : 'operation', selected: id === 'tapp' || id === 'esoph', rating: id === 'tapp' ? 4 : id === 'esoph' ? 2 : null, na: false, comment: '', ms: 0, variants: 1, variantsSeen: 1, ratedAt: null })) };
const razem = [...pliki, { name: 'v120.json', text: JSON.stringify(p3) }];
const n12 = await S.analizuj(razem, { dostep: 'wszyscy' });
rowne('v1.2.0: wersja', n12.wersja, 'v1.2.0'); rowne('v1.2.0: pozycji', n12.res.items.length, 45); rowne('v1.2.0: uczestnicy', n12.res.participants.length, 1);
rowne('v1.2.0: inne wersje (pilotaż)', n12.meta.inne_wersje['v1.1.0'], ocz.domyslnie.meta.loaded);
rowne('v1.2.0: I-CVI TAPP', n12.res.items[ST_IDS.indexOf('tapp')].icvi, 1); rowne('v1.2.0: I-CVI esofagektomii', n12.res.items[0].icvi, 0);
const n11 = await S.analizuj(razem, Object.assign({ kody }, V1));
rowne('v1.1.0: zgłoszenie v1.2.0 pominięte', n11.meta.inne_wersje['v1.2.0'], 1); rowne('v1.1.0: uczestnicy bez zmian', n11.res.participants.length, ocz.domyslnie.participants.length);
let zla = null; try { await S.analizuj(pliki, { wersja: 'v9' }); } catch (e) { zla = e.message; }
rowne('nieznana wersja', !!zla, true);
console.log(bledy ? 'BŁĘDY: ' + bledy : 'study: zgodne z analizą w Pythonie (' + Object.keys(OPCJE).length + ' warianty) — errors []');
process.exit(bledy ? 1 : 0);
