  /* ---------- WSPÓLNY MODEL ŚCIANY — część rysunkowa (ANAT.BODY: warstwy, kolory, naczynia, nerwy; 03z-powloki.js). Używają go slajd „Dostęp”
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
  /* TUŁÓW — ten sam model co na slajdzie „Dostęp” (12-dostep: skóra przezroczysta z zanikaniem przy brzegach, mięśnie proste ze smugami ścięgnistymi,
     naczynia nabrzuszne, łuki żebrowe, grzebienie biodrowe, więzadła pachwinowe, wyrostek mieczykowaty, kolce biodrowe, spojenie, pępek) — punkt wyjścia
     i otoczenie widoków herniologii (uwaga autora 2026-12-08: „punktem wyjścia powinien zawsze być ten model powłok — ewentualnie rozbudowany”).
     o.clip(x, y, część) — miejsca pominięte (okno w ścianie, bryła zabiegu); część: 'skin', 'rect' (mięśnie proste i smugi), 'ves' (naczynia), 'lm' (punkty
     orientacyjne, pępek); o.off(x, y) — przesunięcie skóry w głąb (ujemne — uwypuklenie przepukliny); o.disp(y) — boczne odsunięcie mięśni prostych
     z naczyniami (ubytek w linii białej); o.skinA(x, y) — mnożnik krycia skóry (0 — skórę w tym miejscu rysuje zabieg: rana z płynnym przejściem, bez schodków);
     o.op — mnożnik przezroczystości; o.k — uniesienie powłok odmą (BODY.at, k: 0 — bez odmy; widok laparoskopowy pachwiny: 3); o.res — gęstość siatki skóry (gładszy brzeg okna); o.behind — skóra cofnięta
     w buforze głębi (na styku wygrywa bryła zabiegu). refresh(off, disp) — nowe uwypuklenie i odsunięcie; fade(f) — przygaszenie (część usunięta przekrojem). */
  function wallTorso(o) {
    o = o || {}; var B = A.BODY, LM = B.LM, grp = new THREE.Group(), clip = o.clip || function () { return false; }, off = o.off || function () { return 0; }, disp = o.disp || function () { return 0; };
    var K = o.op == null ? 1 : o.op, KL = o.k || 0, mats = [], surfs = [], dyn = [];
    function mat(col, op, extra) { var m = track(new THREE.MeshStandardMaterial(Object.assign({ color: col, roughness: 0.7, transparent: true, opacity: op * K, depthWrite: false, side: THREE.DoubleSide }, extra || {}))); m.userData.op = op * K; mats.push(m); return m; }
    // powierzchnia (v, u) → (x, y), głębokość dep(x, y); trójkąty ze środkiem w miejscu pominiętym — usunięte (położenie przed odsunięciem: fXY(v, u, true))
    function surf(NY, NX, fXY, dep, alphaFn, m, part) {
      var nv = (NY + 1) * (NX + 1), UV = [], pos = new Float32Array(nv * 3), col = alphaFn ? new Float32Array(nv * 4) : null, c0 = new THREE.Color(wallCol('skin'));
      for (var i = 0; i <= NY; i++) for (var j = 0; j <= NX; j++) { UV.push([i / NY, j / NX]); if (col) col.set([c0.r, c0.g, c0.b, alphaFn(i / NY, j / NX)], (i * (NX + 1) + j) * 4); }
      var g = track(new THREE.BufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 4));
      var S = { g: g,
        reidx: function () { var idx = []; for (var i2 = 0; i2 < NY; i2++) for (var j2 = 0; j2 < NX; j2++) { var a = i2 * (NX + 1) + j2, b = a + NX + 1, qa = fXY(UV[a][0], UV[a][1], true), qb = fXY(UV[b + 1][0], UV[b + 1][1], true); if (!clip((qa[0] + qb[0]) / 2, (qa[1] + qb[1]) / 2, part)) idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setIndex(idx); },
        fill: function () { for (var k = 0; k < nv; k++) { var q = fXY(UV[k][0], UV[k][1]), p = B.at(q[0], q[1], dep(q[0], q[1]), KL); pos[k * 3] = p.x; pos[k * 3 + 1] = p.y; pos[k * 3 + 2] = p.z; } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); } };
      S.reidx(); S.fill(); surfs.push(S); grp.add(new THREE.Mesh(g, m)); return S;
    }
    var skinM = mat('#ffffff', 0.74, { vertexColors: true, roughness: 0.85 });
    if (o.behind) { skinM.polygonOffset = true; skinM.polygonOffsetFactor = 2; skinM.polygonOffsetUnits = 4; }
    var RES = o.res || 1;
    surf(Math.round(72 * RES), Math.round(52 * RES), function (v, u) { var y = B.Y0 + (B.Y1 - B.Y0) * v; return [(-1 + 2 * u) * B.W(y) * 0.985, y]; }, function (x, y) { return off(x, y); },
      function (v, u) { var y = B.Y0 + (B.Y1 - B.Y0) * v, uu = -1 + 2 * u; return sm((1 - Math.abs(uu)) / 0.14) * sm((y - B.Y0) / 1.6) * sm((B.Y1 - y) / 1.6) * (o.skinA ? o.skinA(uu * B.W(y) * 0.985, y) : 1); }, skinM, 'skin');
    // mięśnie proste: środek grubości ze wspólnego modelu warstw; przy ubytku w linii białej odsunięte bocznie (disp)
    var musM = mat(wallCol('rect'), 0.24);
    [1, -1].forEach(function (sd) { surf(Math.round(48 * RES), Math.round(8 * RES), function (v, u, z) { var y = B.RY[0] + (B.RY[1] - B.RY[0]) * v; return [sd * (B.RECT_MED + (B.rectLat(y) - B.RECT_MED) * u + (z ? 0 : disp(y))), y]; }, function (x, y) { return B.depth(['rect', 0.5], x, y); }, null, musM, 'rect'); });
    var vm = { a: mat(wallCol('art'), 0.85), v: mat(wallCol('vein'), 0.85), as: mat(wallCol('art'), 0.6), vs: mat(wallCol('vein'), 0.6) }, tendM = mat('#e7c9b8', 0.6), lmM = mat(wallCol('lm'), 0.85), umbM = mat('#8a5f50', 0.9);
    // przewody (naczynia, smugi ścięgniste, linie orientacyjne): odcinki poza miejscami pominiętymi; pts — [x, y, głębokość, x przed odsunięciem]
    function runs(pts, r, m, n, part) {
      var P = [], x0 = function (q) { return q[3] == null ? q[0] : q[3]; };
      for (var i = 0; i < pts.length - 1; i++) for (var t = 0; t < n; t++) { var u = t / n, a = pts[i], b = pts[i + 1]; P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, x0(a) + (x0(b) - x0(a)) * u]); }
      var e = pts[pts.length - 1], cur = []; P.push([e[0], e[1], e[2], x0(e)]);
      function flush() { if (cur.length > 2) { var mesh = new THREE.Mesh(wallTubeGeo(cur.map(function (q) { return B.at(q[0], q[1], q[2], KL); }), r), m); grp.add(mesh); dyn.push(mesh); } cur = []; }
      P.forEach(function (q) { if (clip(q[3], q[1], part)) flush(); else cur.push(q); }); flush();
    }
    var dTend = B.depth(['rect', 0, 0.03], 2, 0), dot = track(new THREE.SphereGeometry(0.16, 12, 9)), umbG = track(new THREE.TorusGeometry(0.32, 0.07, 6, 20));
    var dots = ['xiph', 'asisL', 'asisR', 'pubis'].map(function (id) { var s = new THREE.Mesh(dot, lmM); grp.add(s); return { s: s, p: LM[id] }; }), umb = new THREE.Mesh(umbG, umbM); grp.add(umb);
    function build() {
      dyn.forEach(function (x) { grp.remove(x); x.geometry.dispose(); }); dyn = [];
      [1, -1].forEach(function (sd) {
        B.TEND.forEach(function (ty) { runs([[sd * (B.RECT_MED + 0.1 + disp(ty)), ty, dTend, sd * (B.RECT_MED + 0.1)], [sd * (B.rectLat(ty) - 0.1 + disp(ty + 0.15)), ty + 0.15, dTend, sd * (B.rectLat(ty) - 0.1)]], 0.05, tendM, 4, 'rect'); });
        wallVesselsLod(0).forEach(function (v) { ['a', 'v'].forEach(function (kd) {
          var dx = kd === 'v' ? 0.16 : 0; runs(v.pts.map(function (p) { var x = p[0] + dx; return [sd * (x + disp(p[1])), p[1], B.depth(p[2], x, p[1]), sd * x]; }), v.r, vm[kd + (v.id === 'epiSup' ? 's' : '')], 6, 'ves');
        }); });
      });
      ['costalL', 'costalR', 'crestL', 'crestR', 'ingL', 'ingR'].forEach(function (id) { runs(LM[id].map(function (p) { return [p[0], p[1], off(p[0], p[1]) - 0.03]; }), 0.05, lmM, 4, 'lm'); });
      dots.forEach(function (d) { d.s.visible = !clip(d.p[0], d.p[1], 'lm'); d.s.position.copy(B.at(d.p[0], d.p[1], off(d.p[0], d.p[1]) - 0.04, KL)); });
      umb.visible = !clip(LM.umb[0], LM.umb[1], 'lm'); umb.position.copy(B.at(0, -5.5, off(0, -5.5) - 0.02, KL)); umb.quaternion.setFromUnitVectors(new V3(0, 0, 1), B.nrm(0, -5.5, KL));
    }
    build();
    track({ dispose: function () { dyn.forEach(function (x) { x.geometry.dispose(); }); } });   // przewody przebudowywane — sprzątane z modelem
    return { grp: grp, mats: mats, skin: grp.children[0],
      refresh: function (f, dp) { off = f || off; if (dp) disp = dp; surfs.forEach(function (S) { S.fill(); }); build(); },
      setClip: function (fn) { clip = fn; surfs.forEach(function (S) { S.reidx(); }); build(); },
      fade: function (f) { mats.forEach(function (m) { m.opacity = m.userData.op * f; }); } };
  }


