/* =====================================================================
   PRZESZCZEPIENIE WĄTROBY (OLTx): slajd „Dostęp” na wspólnym modelu powłok (GAM, etap 3)
   Cztery warianty OLTx (10-watroba.js) dostają slajd „Dostęp” (m −1 → −0,02) jak resekcje wątroby (11-watroba-resekcje.js):
   powłoki GAM przeniesione do układu wątroby tą samą skalą i przesunięciem (xf) i z tym samym ujęciem kamery co ANAT.ACCESS['lv-rh'].
   Zabieg na narządzie jamy brzusznej, więc powłoki tylko na slajdzie „Dostęp” (ankieta autora 2026-12-12).
   Dostęp tylko otwarty (bez laparoskopii i robota). Cięcie: podżebrowe obustronne z przedłużeniem pośrodkowym do wyrostka
   mieczykowatego („Mercedes”, klasyczne cięcie Starzla); w tekście warianty: samo podżebrowe obustronne (chevron), odwrócone L / J.
   Technika klasyczna: wzmianka o omijającym krążeniu żylno-żylnym (Shaw i wsp., Ann Surg 1984).
   Cięcia w układzie powłok (x+ lewa strona chorego, y+ dogłowowo; pępek [0, −5,5], wyrostek mieczykowaty [0, 8,7]).
   ===================================================================== */
(function (G) {
  var A = G.ANAT, LV = A.ACCESS['lv-rh'], XF = LV.xf;
  function bodyPt(p) { return [p[0] / XF.s, (p[1] - XF.d[1]) / XF.s, (p[2] - XF.d[2]) / XF.s]; }   // punkt powłok → układ wątroby
  // ramiona podżebrowe ok. 2–3 cm poniżej łuków, równolegle do nich (jak cięcie chevron w 05-trzustka-drogi-zolciowe.js), od linii pachowej przedniej do linii pośrodkowej
  var SUBC_R = [[-8.5, -0.35], [-6.7, 1.35], [-4.7, 3.15], [-2.7, 4.75], [-0.3, 6.5]];
  var CHEV = SUBC_R.slice(0, -1).concat([[0, 6.6]], SUBC_R.slice(0, -1).reverse().map(function (p) { return [-p[0], p[1]]; }));
  var MERC = [{ pts: CHEV, name: 'Cięcie podżebrowe obustronne', sub: 'ok. 2–3 cm poniżej łuków żebrowych', t: [-0.86, -0.5], open: [-0.42, -0.12], w: 1.1, humps: 2, lt: 0.22 },
    { pts: [[0, 6.6], [0, 7.6], [0, 8.5]], name: 'Przedłużenie pośrodkowe', sub: 'do wyrostka mieczykowatego', t: [-0.56, -0.46], open: [-0.42, -0.12], w: 0.55 }];
  var TXT = 'Chory na plecach, z odwiedzionymi ramionami. Cięcie „Mercedes” (klasyczne cięcie Starzla): podżebrowe obustronne, ok. 2–3 cm poniżej obu łuków żebrowych i równolegle do nich, od prawej linii pachowej przedniej ku lewej (lewe ramię bywa krótsze), z przecięciem obu mięśni prostych, oraz pionowe przedłużenie w linii pośrodkowej do wyrostka mieczykowatego (często usuwanego). Przedłużenie odsłania żyły wątrobowe i nadwątrobowy odcinek IVC. Rozwieracz samotrzymający zaczepiony o łuki żebrowe unosi je ku górze. Inne cięcia: samo podżebrowe obustronne (chevron) albo odwrócone L / J.';
  var BYPASS = ' W technice klasycznej, gdy chory źle znosi zaciśnięcie IVC, stosuje się omijające krążenie żylno-żylne (bypass): krew z żyły udowej i wrotnej wraca do żyły pachowej lub szyjnej wewnętrznej, zwykle lewej; kaniule wprowadza się przezskórnie albo z małych cięć (lewa pachwina, lewa pacha).';
  function acc(cav) {
    return { target: bodyPt([-2.0, 1.2, 0]), cam: LV.cam, xf: XF,
      open: { title: 'Dostęp otwarty: cięcie „Mercedes”', short: 'cięcie „Mercedes” (podżebrowe obustronne z przedłużeniem pośrodkowym)', side: 0,
        text: TXT + (cav === 'classic' ? BYPASS : ''), cuts: MERC, ports: [] } };
  }
  A.ACCESS['oltx-classic'] = acc('classic');
  A.ACCESS['oltx-pb'] = acc('pb');
  var OLT = A.PROCS.filter(function (p) { return p.id === 'oltx'; })[0];
  OLT.variants.forEach(function (v) { v.access = 'oltx-' + v.ax.ivc; });
})(typeof window !== 'undefined' ? window : globalThis);
