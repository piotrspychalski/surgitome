// SURGITOME — panel autora. Test admin/src/gc.js na udawanych odpowiedziach API GoatCountera (bez sieci):
// zdarzenia i odwiedziny dzień po dniu, tytuły zdarzeń, listy dla zakresów, sprawdzenie uprawnień klucza (tylko „Read statistics”).
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const GC = require('../src/gc.js');
let bledy = 0;
const ok = (w, opis) => { if (!w) { bledy++; console.log('BŁĄD:', opis); } };

const dzis = new Date().toISOString().slice(0, 10);
const wczoraj = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
let perm = 64, zapytania = [], stronicowanie = false, awarie = {}, zawszeZle = '';
const SZYBKO = { odstep: 0, przerwy: [1, 1, 1, 1] };  // bez czekania w teście
globalThis.fetch = async (u, o) => {
  const url = new URL(u), p = url.pathname.replace('/api/v0', '');
  zapytania.push({ p, auth: o.headers.Authorization, q: Object.fromEntries(url.searchParams) });
  if (awarie[p] && awarie[p].length) { const a = awarie[p].shift(); if (a === 'siec') throw new TypeError('Failed to fetch'); return { ok: false, status: a, headers: { get: (h) => (h === 'x-rate-limit-reset' ? '0' : null) }, json: async () => ({ error: 'chwilowo' }) }; }
  if (zawszeZle && p === zawszeZle) return { ok: false, status: 500, headers: { get: () => null }, json: async () => ({ error: 'serwer' }) };
  const json = (j, status = 200) => ({ ok: status < 300, status, headers: { get: () => null }, json: async () => j });
  if (o.headers.Authorization !== 'Bearer dobry') return json({ error: 'unknown token' }, 401);
  if (p === '/me') return json({ token: { name: 't', permissions: perm } });
  if (p === '/stats/hits' && stronicowanie && url.searchParams.get('exclude_paths')) return json({ error: 'not found' }, 404);  // jak GoatCounter od 28.11.2026
  if (p === '/stats/hits') return json({ more: stronicowanie, hits: [
    { path_id: 1, path: '/surgitome', title: 'SURGITOME', event: false, count: 7, stats: [{ day: wczoraj, daily: 3 }, { day: dzis, daily: 4 }] },
    { path_id: 2, path: 'zabieg/dg/b1', title: 'Resekcja dystalna — B-I', event: true, count: 2, stats: [{ day: dzis, daily: 2 }] },
    { path_id: 3, path: 'rola-wybor/student', title: 'Rola — wybór: student', event: true, count: 1, stats: [{ day: wczoraj, daily: 1 }, { day: '1999-01-01', daily: 9 }] }] });
  if (p === '/stats/total') return json({ total: 10, total_events: 3, stats: [{ day: wczoraj, daily: 4 }, { day: dzis, daily: 6 }] });
  if (p.startsWith('/stats/')) return json({ stats: [{ id: 'PL', name: 'Poland', count: 5 }, { id: null, name: '', count: 1 }] });
  return json({ error: 'nie ma' }, 404);
};

const postep = [];
const w = await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'dobry', postep: (n, r) => postep.push([n, r]) }, SZYBKO));
const d = w.dane;
ok(d.dni.length === 2 && d.dni[0] === wczoraj && d.dni[1] === dzis, 'dni od startu do dziś');
ok(JSON.stringify(d.odwiedziny) === '[3,4]', 'odwiedziny bez zdarzeń: ' + JSON.stringify(d.odwiedziny));
ok(JSON.stringify(d.zdarzenia['zabieg/dg/b1']) === '[0,2]', 'zdarzenie zabiegu dzień po dniu');
ok(JSON.stringify(d.zdarzenia['rola-wybor/student']) === '[1,0]', 'zdarzenie roli; dzień spoza zakresu pominięty');
ok(d.tytuly['zabieg/dg/b1'] === 'Resekcja dystalna — B-I' && !d.tytuly['/surgitome'], 'tytuły tylko dla zdarzeń');
ok(JSON.stringify(d.lacznie) === '[4,6]' && d.total === 10 && d.total_events === 3, 'suma ze zdarzeniami');
ok(Object.keys(d.listy).join() === '7,30,90,all' && d.listy['7'].locations.length === 2 && d.listy.all.toprefs[1].name === '' && d.listy.all.toprefs[0].id === 'PL', 'listy dla zakresów (nazwa i kod pozycji)');
ok(zapytania.filter((z) => /^\/stats\/(toprefs|campaigns|sizes|locations|browsers|systems)$/.test(z.p)).every((z) => z.q.include_paths === '1'), 'listy tylko z odwiedzin stron (include_paths = ścieżki bez zdarzeń)');
ok(w.zapytan === 26 && zapytania.every((z) => z.auth === 'Bearer dobry'), 'liczba zapytań i nagłówek klucza: ' + w.zapytan);
ok(postep.length === 26 && postep[25][0] === 26 && postep[25][1] === 26, 'postęp 1…26');
ok(zapytania[0].q.start.endsWith('T00:00:00Z') && /T\d\d:00:00Z$/.test(zapytania[0].q.end), 'start i koniec zaokrąglone do pełnej godziny');

// > 100 ścieżek: pierwsza strona z „more”, następna kończy się 404 — koniec listy, nie błąd (panel znikał przez to od 28.11.2026)
stronicowanie = true; zapytania = [];
const w2 = await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'dobry' }, SZYBKO));
ok(JSON.stringify(w2.dane.odwiedziny) === '[3,4]' && Object.keys(w2.dane.zdarzenia).length === 2, '404 na drugiej stronie wyników = koniec listy');
ok(zapytania.filter((z) => z.p === '/stats/hits').length === 2 && zapytania.find((z) => z.p === '/stats/hits' && z.q.exclude_paths === '1,2,3'), 'druga strona pyta z exclude_paths');
stronicowanie = false;

for (const [p, oczek] of [[64, true], [65, true], [64 | 2, false], [64 | 4, false], [4, false], [64 | 8, false], [0, false]]) {
  perm = p;
  ok((await GC.uprawnienia('surgitome', 'dobry', SZYBKO)).tylkoOdczyt === oczek, `uprawnienia ${p} → tylko odczyt: ${oczek}`);
}
let blad = null;
try { await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'zly' }, SZYBKO)); } catch (e) { blad = e; }
ok(blad && blad.status === 401 && /zły klucz/.test(blad.message), 'zły klucz → wyjątek 401');
// przejściowe błędy GoatCountera (7.12.2026: 429, „Failed to fetch” przy preflight, chwilowe 404) — ponowienie, nie porażka
perm = 64; awarie = { '/stats/hits': ['siec', 404], '/stats/total': [503, 429] }; zapytania = [];
const w3 = await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'dobry' }, SZYBKO));
ok(JSON.stringify(w3.dane.odwiedziny) === '[3,4]' && w3.dane.total === 10 && w3.zapytan === 26, 'po błędzie sieci, 404, 503 i 429 dane są pobrane');
ok(zapytania.filter((z) => z.p === '/stats/hits').length === 3 && zapytania.filter((z) => z.p === '/stats/total').length === 3, 'ponowienia: hits ×3, total ×3');
// jedna lista stale zawodzi → reszta danych wraca, lista oznaczona jako niepełna
awarie = {}; zawszeZle = '/stats/browsers';
const w4 = await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'dobry' }, SZYBKO));
ok(w4.dane.niepelne.length === 4 && w4.dane.niepelne[0] === 'browsers (7 dni)' && w4.dane.listy['7'].browsers.length === 0 && w4.dane.listy['7'].locations.length === 2, 'niepełne listy: ' + JSON.stringify(w4.dane.niepelne));
ok(JSON.stringify(w.dane.niepelne) === '[]', 'bez awarii lista niepełnych jest pusta');
zawszeZle = '';
// stały błąd na pierwszej stronie → po próbach wyjątek z kodem
awarie = { '/stats/hits': [404, 404, 404, 404, 404] }; blad = null;
try { await GC.pobierz(Object.assign({ site: 'surgitome', start: wczoraj, token: 'dobry' }, SZYBKO)); } catch (e) { blad = e; }
ok(blad && blad.status === 404 && /po 5 próbach/.test(blad.message), 'stały 404 na pierwszej stronie → błąd po 5 próbach: ' + (blad && blad.message));
awarie = {};
console.log(bledy ? 'BŁĘDY: ' + bledy : 'gc: errors []');
process.exit(bledy ? 1 : 0);
