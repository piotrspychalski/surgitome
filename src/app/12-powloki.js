  /* ---------- WSPÓLNY MODEL ŚCIANY (GAM) — część rysunkowa (ANAT.GAM = ANAT.BODY: warstwy, kolory, naczynia, nerwy; 03z-powloki.js). Używają go slajd „Dostęp”
     (12-dostep: tylko lod 0 — skóra, punkty orientacyjne, mięśnie proste, naczynia nabrzuszne), przekrój w herniologii (12-przepukliny), pachwina
     (12-pachwina) i przeszczepienie nerki (12-nerka). Tu: materiały w kolorach modelu, wybór struktur według poziomu szczegółu (lod), rury naczyń
     (tętnica i żyła obok siebie) w dowolnym odwzorowaniu (x, y, głębokość) → punkt, oraz wyróżniona siatka chirurgiczna (dzianina z oczkami,
     świecąca, z obramowaniem) — jedna dla wszystkich zabiegów. ---------- */
  function wallCol(id) { return A.BODY.COL[id] || id; }
  // struktury modelu do pokazania przy danym poziomie szczegółu (0 — slajd „Dostęp”, 1 — herniologia)
  function wallVesselsLod(lod, ids) { return A.BODY.VESSELS.filter(function (v) { return v.lod <= lod && (!ids || ids.indexOf(v.id) >= 0); }); }
  // punkty osi naczynia: map(x, y, d) → V3 (x ze znakiem strony); kind 'a' — tętnica, 'v' — żyła (obok, bocznie)
  function wallVesselPts(v, side, kind, map, fat) {
    var B = A.BODY, dx = kind === 'v' ? 0.16 : 0;
    return v.pts.map(function (p) { var x = p[0] + dx; return map(side * x, p[1], B.depth(p[2], x, p[1], fat)); });
  }
  function wallTubeGeo(pts, r, segs) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), segs || Math.max(16, pts.length * 8), r, 7, false); }
  function wallVesselMat(kind, op) { var m = track(new THREE.MeshStandardMaterial({ color: wallCol(kind === 'a' ? 'art' : 'vein'), roughness: 0.55, transparent: op != null && op < 1, opacity: op == null ? 1 : op, side: THREE.DoubleSide })); m.userData.op = op == null ? 1 : op; return m; }
  /* siatka chirurgiczna: dzianina (oczka rombowe) — włókna jasne z ciemnoniebieskim obrysem, oczka przezroczyste (alphaTest); świeci (emissiveMap),
     więc odróżnia się od tkanek także w przyciemnionym widoku laparoskopowym; kolor siatki nie występuje w żadnej tkance */
  var WALL_MESH_TEX = null;
  function wallMeshTex() {
    if (WALL_MESH_TEX) return WALL_MESH_TEX;
    var N = 128, c = document.createElement('canvas'); c.width = c.height = N; var g = c.getContext('2d'), C = A.BODY.COL;
    g.clearRect(0, 0, N, N); g.lineCap = 'round';
    function knit(w, col) { g.strokeStyle = col; g.lineWidth = w; for (var o = -N; o <= N; o += N) { g.beginPath(); g.moveTo(o, 0); g.lineTo(o + N, N); g.moveTo(o + N, 0); g.lineTo(o, N); g.stroke(); } }
    knit(30, C.meshEdge); knit(22, C.mesh); knit(4, C.meshCore);   // włókno: ciemny obrys, nasycony niebieski, cienki połysk
    g.fillStyle = C.mesh; [[0, 0], [N, 0], [0, N], [N, N], [N / 2, N / 2]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 12, 0, Math.PI * 2); g.fill(); });   // węzły dzianiny
    WALL_MESH_TEX = new THREE.CanvasTexture(c); WALL_MESH_TEX.wrapS = WALL_MESH_TEX.wrapT = THREE.RepeatWrapping; WALL_MESH_TEX.anisotropy = 4; return WALL_MESH_TEX;
  }
  function wallMeshMat() {
    var t = wallMeshTex(), m = track(new THREE.MeshStandardMaterial({ color: '#ffffff', map: t, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.85, roughness: 0.45, metalness: 0,
      transparent: true, opacity: 0, alphaTest: 0.18, side: THREE.DoubleSide, depthWrite: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    return m;
  }
  // obramowanie siatki: rura wzdłuż brzegu (punkty V3); mesh.visible / opacity ustawia wywołujący
  function wallMeshEdgeMat() { return track(new THREE.MeshStandardMaterial({ color: wallCol('meshEdge'), emissive: wallCol('mesh'), emissiveIntensity: 0.35, roughness: 0.4, transparent: true, opacity: 0 })); }
  function wallMeshEdgeSet(mesh, pts, r, closed) {
    if (mesh.geometry) mesh.geometry.dispose();
    mesh.geometry = pts.length > 1 ? new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, !!closed, 'centripetal'), Math.max(24, pts.length * 3), r || 0.06, 6, !!closed) : new THREE.BufferGeometry();
  }
  // brzeg siatki wierzchołków (ns × nt, wiersze po ns + 1) z tablicy pozycji: obwód zamknięty
  function wallGridRim(P, ns, nt, row0, row1) {
    var out = [], r0 = row0 || 0, r1 = row1 == null ? nt : row1;
    function v(i, j) { var k = (j * (ns + 1) + i) * 3; return new V3(P[k], P[k + 1], P[k + 2]); }
    for (var i = 0; i <= ns; i++) out.push(v(i, r0));
    for (var j = r0 + 1; j <= r1; j++) out.push(v(ns, j));
    for (var i2 = ns - 1; i2 >= 0; i2--) out.push(v(i2, r1));
    for (var j2 = r1 - 1; j2 > r0; j2--) out.push(v(0, j2));
    return out;
  }
  /* ---------- GAM (general augment model) — WSPÓLNY MODEL POWŁOK, część rysunkowa. Dane: ANAT.GAM (= ANAT.BODY, 03z-powloki.js). Jedna funkcja rysująca
     gamWall dla wszystkich widoków: slajd „Dostęp” (12-dostep, odma — morph), herniologia (12-przepukliny, 12-pachwina), przeszczepienie nerki (12-nerka),
     znacznik powłok przy stomii (04, kind 'body': bodySkinGeo, bodyRectusGeo). Tułów jak na slajdzie „Dostęp”: skóra przezroczysta z zanikaniem przy
     brzegach, mięśnie proste ze smugami ścięgnistymi, naczynia nabrzuszne (poziom szczegółu 0), łuki żebrowe, grzebienie biodrowe, więzadła pachwinowe,
     wyrostek mieczykowaty, kolce biodrowe, spojenie, pępek (uwaga autora 2026-12-08: „punktem wyjścia powinien zawsze być ten model powłok — ewentualnie
     rozbudowany”). Każda siatka GAM ma znacznik userData.gam (część: 'skin', 'rect', 'ves', 'lm'; grupa — 'wall'): test ui_74 sprawdza, że zabiegi
     rysują powłoki tylko przez GAM.
     Opcje (o): clip(x, y, część) — miejsca pominięte (okno w ścianie, bryła zabiegu); część: 'skin', 'rect' (mięśnie proste i smugi), 'ves' (naczynia),
     'lm' (punkty orientacyjne, pępek); off(x, y) — przesunięcie skóry w głąb (ujemne — uwypuklenie przepukliny; ACCESS[…].skin); disp(y) — boczne
     odsunięcie mięśni prostych z naczyniami (ubytek w linii białej; ACCESS[…].rect); skinA(x, y) — mnożnik krycia skóry (0 — skórę w tym miejscu rysuje
     zabieg); holes — otwory [{ c: [x, y], rx, ry }] (wierzchołki w środku przesunięte na brzeg); op — mnożnik przezroczystości; k — stałe uniesienie
     powłok odmą (BODY.at; widok laparoskopowy pachwiny: 3); morph — odma zmienna (setK(0–1), slajd „Dostęp”); res — gęstość siatek (gładszy brzeg
     okna); behind — skóra cofnięta w buforze głębi (na styku wygrywa bryła zabiegu).
     Wynik: grp, mats, skin (siatka skóry), rectM ({ '1': lewy, '-1': prawy } — wyróżnienie strony dostępu), setK(k), refresh(off, disp) — nowe
     uwypuklenie i odsunięcie, setClip(fn), fade(f) — przygaszenie (część usunięta przekrojem). ---------- */
  function gamNo() { return false; }
  function gamZero() { return 0; }
  // otwór w siatce (stomia): punkt wewnątrz elipsy przesunięty na jej brzeg
  function holeSnap(x, y, holes) {
    for (var h = 0; h < (holes || []).length; h++) { var H = holes[h], dx = (x - H.c[0]) / H.rx, dy = (y - H.c[1]) / H.ry, d = Math.sqrt(dx * dx + dy * dy); if (d < 1) return { x: H.c[0] + dx / Math.max(d, 1e-4) * H.rx, y: H.c[1] + dy / Math.max(d, 1e-4) * H.ry, inside: true }; }
    return { x: x, y: y, inside: false };
  }
  /* powierzchnia GAM: siatka (v, u) → fXY(v, u) = [x, y] (fXY(v, u, true) — położenie przed odsunięciem), głębokość dep(x, y) pod skórą (BODY.at);
     czworokąty ze środkiem w miejscu pominiętym (clip) i trójkąty całkowicie w otworze (holes) — usunięte; alphaFn(v, u) — krycie (kolory RGBA, barwa skóry) */
  function gamSurf(NY, NX, fXY, dep, alphaFn, holes, part) {
    var nv = (NY + 1) * (NX + 1), UV = [], pos = new Float32Array(nv * 3), col = alphaFn ? new Float32Array(nv * 4) : null, c0 = new THREE.Color(wallCol('skin'));
    for (var i = 0; i <= NY; i++) for (var j = 0; j <= NX; j++) { UV.push([i / NY, j / NX]); if (col) col.set([c0.r, c0.g, c0.b, alphaFn(i / NY, j / NX)], (i * (NX + 1) + j) * 4); }
    var g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.userData.gam = part;
    function xy(k) { var q = fXY(UV[k][0], UV[k][1]); return holes ? holeSnap(q[0], q[1], holes) : { x: q[0], y: q[1], inside: false }; }
    return { g: g,
      reidx: function (clip) {
        var idx = [], ins = holes ? UV.map(function (q, k) { return xy(k).inside; }) : null;
        for (var i2 = 0; i2 < NY; i2++) for (var j2 = 0; j2 < NX; j2++) {
          var a = i2 * (NX + 1) + j2, b = a + NX + 1, qa = fXY(UV[a][0], UV[a][1], true), qb = fXY(UV[b + 1][0], UV[b + 1][1], true);
          if (clip((qa[0] + qb[0]) / 2, (qa[1] + qb[1]) / 2, part)) continue;
          if (!ins || !(ins[a] && ins[b] && ins[a + 1])) idx.push(a, b, a + 1);
          if (!ins || !(ins[b] && ins[b + 1] && ins[a + 1])) idx.push(b, b + 1, a + 1);
        }
        g.setIndex(idx);
      },
      // położenia wierzchołków przy uniesieniu odmą k
      at: function (k) { var P = new Float32Array(nv * 3); for (var q = 0; q < nv; q++) { var h = xy(q), p = A.BODY.at(h.x, h.y, dep(h.x, h.y), k); P[q * 3] = p.x; P[q * 3 + 1] = p.y; P[q * 3 + 2] = p.z; } return P; },
      set: function (P) { pos.set(P); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); } };
  }
  // skóra: siatka (y, u) od Y0 do Y1, do linii pachowej środkowej, z zanikaniem przy brzegach
  function gamSkinXY(v, u) { var B = A.BODY, y = B.Y0 + (B.Y1 - B.Y0) * v; return [(-1 + 2 * u) * B.W(y) * 0.985, y]; }
  function gamSkinA(v, u) { var B = A.BODY, y = B.Y0 + (B.Y1 - B.Y0) * v, uu = -1 + 2 * u; return sm((1 - Math.abs(uu)) / 0.14) * sm((y - B.Y0) / 1.6) * sm((B.Y1 - y) / 1.6); }
  // mięsień prosty (sd: 1 — lewy, −1 — prawy): od kresy białej do kresy półksiężycowatej, środek grubości ze wspólnego modelu warstw; disp(y) — odsunięcie boczne
  function gamRectXY(sd, disp) { return function (v, u, z) { var B = A.BODY, y = B.RY[0] + (B.RY[1] - B.RY[0]) * v; return [sd * (B.RECT_MED + (B.rectLat(y) - B.RECT_MED) * u + (z || !disp ? 0 : disp(y))), y]; }; }
  function gamRectDep(x, y) { return A.BODY.depth(['rect', 0.5], x, y); }
  // pojedyncze siatki GAM (znacznik powłok przy stomii, 04: kind 'body'): k — odma, holes — otwory, off — przesunięcie skóry (liczba albo funkcja), rd(y) — odsunięcie mięśnia
  function bodySkinGeo(k, holes, off) {
    var f = typeof off === 'function' ? off : function () { return off || 0; }, S = gamSurf(72, 52, gamSkinXY, f, gamSkinA, holes, 'skin');
    S.reidx(gamNo); S.set(S.at(k || 0)); return S.g;
  }
  function bodyRectusGeo(sd, k, holes, rd) { var S = gamSurf(48, 8, gamRectXY(sd, rd), gamRectDep, null, holes, 'rect'); S.reidx(gamNo); S.set(S.at(k || 0)); return S.g; }
  function gamWall(o) {
    o = o || {}; var B = A.BODY, LM = B.LM, grp = new THREE.Group(), clip = o.clip || gamNo, off = o.off || gamZero, disp = o.disp || gamZero;
    var K = o.op == null ? 1 : o.op, MORPH = !!o.morph, kNow = MORPH ? 0 : (o.k || 0), RES = o.res || 1, mats = [], surfs = [], dyn = [];
    grp.userData.gam = 'wall';
    function mat(col, op, extra) { var m = track(new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.7, transparent: true, opacity: op * K, depthWrite: false, side: THREE.DoubleSide }, extra || {}))); m.userData.op = op * K; mats.push(m); return m; }
    // odma zmienna (morph): położenia bez odmy (ma) i przy pełnej (mb), mieszane liniowo w setK
    function mix(g) { var a = g.userData.ma, b = g.userData.mb, P = g.attributes.position.array; for (var i = 0; i < P.length; i++) P[i] = a[i] + (b[i] - a[i]) * kNow; g.attributes.position.needsUpdate = true; }
    function fill(S) { if (MORPH) { S.g.userData.ma = S.at(0); S.g.userData.mb = S.at(1); mix(S.g); S.g.computeVertexNormals(); S.g.computeBoundingSphere(); } else S.set(S.at(kNow)); }
    function surf(NY, NX, fXY, dep, alphaFn, m, part) {
      var S = gamSurf(NY, NX, fXY, dep, alphaFn, o.holes, part); track(S.g); S.reidx(clip); fill(S);
      S.mesh = new THREE.Mesh(S.g, m); S.mesh.userData.gam = part; grp.add(S.mesh); surfs.push(S); return S;
    }
    var skinM = mat('#ffffff', 0.74, { vertexColors: true, roughness: 0.85 });
    if (o.behind) { skinM.polygonOffset = true; skinM.polygonOffsetFactor = 2; skinM.polygonOffsetUnits = 4; }
    var skin = surf(Math.round(72 * RES), Math.round(52 * RES), gamSkinXY, function (x, y) { return off(x, y); },
      function (v, u) { var a = gamSkinA(v, u); if (o.skinA) { var q = gamSkinXY(v, u); a *= o.skinA(q[0], q[1]); } return a; }, skinM, 'skin');
    // mięśnie proste: osobny materiał dla każdej strony (slajd „Dostęp”: wyróżniony mięsień, przez który się wchodzi)
    var rectM = { '1': mat(wallCol('rect'), 0.24), '-1': mat(wallCol('rect'), 0.24) };
    [1, -1].forEach(function (sd) { surf(Math.round(48 * RES), Math.round(8 * RES), gamRectXY(sd, function (y) { return disp(y); }), gamRectDep, null, rectM[String(sd)], 'rect'); });
    var vm = { a: mat(wallCol('art'), 0.85), v: mat(wallCol('vein'), 0.85), as: mat(wallCol('art'), 0.6), vs: mat(wallCol('vein'), 0.6) }, tendM = mat('#e7c9b8', 0.6), lmM = mat(wallCol('lm'), 0.85), umbM = mat('#8a5f50', 0.9);
    /* przewody (naczynia, smugi ścięgniste, linie orientacyjne): krzywa gładka przez punkty [x, y, głębokość] (x przed odsunięciem, ze znakiem strony),
       n + 1 próbek w równych odstępach; dx(y) — boczne odsunięcie; odcinki w miejscach pominiętych (clip) usunięte; rad — liczba ścian rury */
    function runs(pts, dx, r, rad, n, m, part) {
      var S = new THREE.CatmullRomCurve3(pts.map(function (p) { return new V3(p[0], p[1], p[2]); }), false, 'centripetal').getSpacedPoints(n), cur = [];
      function geo(c, k) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c.map(function (q) { return B.at(q.x + dx(q.y), q.y, q.z, k); }), false, 'centripetal'), Math.max(6, c.length - 1), r, rad, false); }
      function flush() {
        if (cur.length > 2) {
          var g = geo(cur, MORPH ? 0 : kNow);
          if (MORPH) { var g1 = geo(cur, 1); g.userData.ma = Float32Array.from(g.attributes.position.array); g.userData.mb = Float32Array.from(g1.attributes.position.array); g1.dispose(); mix(g); g.computeBoundingSphere(); }
          g.userData.gam = part; var mesh = new THREE.Mesh(g, m); mesh.userData.gam = part; grp.add(mesh); dyn.push(mesh);
        }
        cur = [];
      }
      S.forEach(function (q) { if (clip(q.x, q.y, part)) flush(); else cur.push(q); }); flush();
    }
    var dTend = B.depth(['rect', 0, 0.03], 2, 0), dot = track(new THREE.SphereGeometry(0.16, 12, 9)), umbG = track(new THREE.TorusGeometry(0.32, 0.07, 6, 20));
    var dots = ['xiph', 'asisL', 'asisR', 'pubis'].map(function (id) { var s = new THREE.Mesh(dot, lmM); s.userData.gam = 'lm'; grp.add(s); return { s: s, p: LM[id] }; }), umb = new THREE.Mesh(umbG, umbM); umb.userData.gam = 'lm'; grp.add(umb);
    function place() {
      dots.forEach(function (d) { d.s.visible = !clip(d.p[0], d.p[1], 'lm'); d.s.position.copy(B.at(d.p[0], d.p[1], off(d.p[0], d.p[1]) - 0.04, kNow)); });
      umb.visible = !clip(LM.umb[0], LM.umb[1], 'lm'); umb.position.copy(B.at(0, -5.5, off(0, -5.5) - 0.02, kNow)); umb.quaternion.setFromUnitVectors(new V3(0, 0, 1), B.nrm(0, -5.5, kNow));
    }
    function build() {
      dyn.forEach(function (x) { grp.remove(x); x.geometry.dispose(); }); dyn = [];
      [1, -1].forEach(function (sd) {
        var dx = function (y) { return sd * disp(y); };
        B.TEND.forEach(function (ty) { runs([[sd * (B.RECT_MED + 0.1), ty, dTend], [sd * (B.rectLat(ty) - 0.1), ty + 0.15, dTend]], dx, 0.05, 6, 12, tendM, 'rect'); });
        // naczynia nabrzuszne (poziom szczegółu 0): tętnica i żyła obok (żyła bocznie), za mięśniem prostym
        wallVesselsLod(0).forEach(function (v) { ['a', 'v'].forEach(function (kd) {
          var vx = kd === 'v' ? 0.16 : 0; runs(v.pts.map(function (p) { var x = p[0] + vx; return [sd * x, p[1], B.depth(p[2], x, p[1])]; }), dx, v.r, 7, 40, vm[kd + (v.id === 'epiSup' ? 's' : '')], 'ves');
        }); });
      });
      ['costalL', 'costalR', 'crestL', 'crestR', 'ingL', 'ingR'].forEach(function (id) { runs(LM[id].map(function (p) { return [p[0], p[1], off(p[0], p[1]) - 0.03]; }), gamZero, 0.05, 6, LM[id].length * 10, lmM, 'lm'); });
      place();
    }
    build();
    track({ dispose: function () { dyn.forEach(function (x) { x.geometry.dispose(); }); } });   // przewody przebudowywane — sprzątane z modelem
    return { grp: grp, mats: mats, skin: skin.mesh, rectM: rectM,
      setK: function (k) { if (!MORPH || Math.abs(k - kNow) < 1e-4) return; kNow = k; surfs.forEach(function (S) { mix(S.g); S.g.computeVertexNormals(); S.g.computeBoundingSphere(); }); dyn.forEach(function (x) { mix(x.geometry); x.geometry.computeBoundingSphere(); }); place(); },
      refresh: function (f, dp) { off = f || off; if (dp) disp = dp; surfs.forEach(fill); build(); },
      setClip: function (fn) { clip = fn; surfs.forEach(function (S) { S.reidx(clip); }); build(); },
      fade: function (f) { mats.forEach(function (m) { m.opacity = m.userData.op * f; }); } };
  }
  // dawna nazwa (herniologia, przeszczepienie nerki) — ten sam GAM
  function wallTorso(o) { return gamWall(o); }


