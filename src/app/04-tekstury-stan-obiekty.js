  /* ---------- tekstury ---------- */
  var texCache = {};
  function baseTex(kind) {
    if (texCache[kind]) return texCache[kind];
    var S = 256, c = document.createElement('canvas'); c.width = c.height = S;
    var g = c.getContext('2d'), img = g.createImageData(S, S), d = img.data;
    for (var y = 0; y < S; y++) for (var x = 0; x < S; x++) {
      var u = x / S, v = y / S, f, w;
      if (kind === 'circular') { w = Math.sin(2 * Math.PI * (4 * u + 0.06 * Math.sin(2 * Math.PI * v) + 0.03 * Math.sin(6 * Math.PI * v))); f = Math.pow(0.5 + 0.5 * w, 3); }
      else if (kind === 'haustra') { w = Math.sin(2 * Math.PI * (2.5 * u + 0.08 * Math.sin(6 * Math.PI * v))); f = Math.pow(0.5 + 0.5 * w, 6) * (0.75 + 0.25 * Math.cos(6 * Math.PI * v)); }
      else if (kind === 'rugae') { w = Math.sin(2 * Math.PI * (7 * v + 0.18 * Math.sin(4 * Math.PI * u))); f = 0.9 * Math.pow(0.5 + 0.5 * w, 2.5); }
      else { f = 0.3 + 0.15 * Math.sin(2 * Math.PI * (3 * u + v)) * Math.sin(4 * Math.PI * v); }
      var val = Math.max(0, Math.min(1, 0.7 + 0.3 * f + (Math.random() - 0.5) * 0.07));
      var k = (y * S + x) * 4; d[k] = d[k + 1] = d[k + 2] = Math.round(val * 255); d[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return (texCache[kind] = t);
  }
  var dashTex = (function () {
    var c = document.createElement('canvas'); c.width = 64; c.height = 4; var g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 64, 4); g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 4);
    var t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  })();

  /* ---------- stan ---------- */
  var S = { cat: 'fav', an: 0, frame: 0, m: 0, playing: true, labels: true, captions: true, drift: true, highlight: null, meso: true };
  S.tumour = true;
  try { if (localStorage.getItem('surgitome-meso') === '0') S.meso = false; if (localStorage.getItem('surgitome-guz') === '0') S.tumour = false; } catch (e) {}
  S.nodes = false; try { S.nodes = localStorage.getItem('surgitome-wezly') === '1'; } catch (e) {} // grupy węzłów chłonnych: domyślnie wyłączone
  var M = null, FR = [];
  var endo = { active: false, playing: false, s: 0, rate: 1, base: 3.2, route: null };
  var trash = [];
  function track(o) { trash.push(o); return o; }

  /* ---------- obiekty ---------- */
  function makeObj(def) {
    var pre = def.pre, post = def.post || def.pre;
    var a = A.curveOf(pre.path).getSpacedPoints(K - 1), b = A.curveOf(post.path).getSpacedPoints(K - 1), rA = [], rB = [];
    for (var i = 0; i < K; i++) { var t = i / (K - 1); rA.push(pre.r(t)); rB.push(post.r(t)); }
    var cols = (def.colors || [[0, def.color]]).map(function (c) { return [c[0], new THREE.Color(c[1])]; });
    var len = A.curveOf(pre.path).getLength();
    var tex = track(baseTex(def.mucosa).clone()); tex.needsUpdate = true;
    tex.repeat.set(Math.max(1, Math.round(len / (def.mucosa === 'circular' ? 3.4 : def.mucosa === 'haustra' ? 3.2 : def.mucosa === 'rugae' ? 5 : 6))), 1);
    var outerMat = track(new THREE.MeshStandardMaterial({ color: cols[0][1], roughness: def.solid ? 0.32 : def.organ ? 0.62 : 0.42, metalness: def.solid ? 0.55 : 0.02 }));
    var innerMat = track(new THREE.MeshStandardMaterial({ color: def.tint || '#e7a097', map: tex, bumpMap: tex, bumpScale: 0.05, roughness: 0.3, metalness: 0, side: THREE.BackSide }));
    var grp = new THREE.Group(), outer = new THREE.Mesh(new THREE.BufferGeometry(), outerMat), inner = new THREE.Mesh(outer.geometry, innerMat);
    grp.add(outer, inner);
    var o = { def: def, A: a, B: b, rA: rA, rB: rB, cols: cols, f: -1, grp: grp, outer: outer, inner: inner, cache: {}, op: 1, isT: false };
    // trzeci stan (def.mid, np. koniec okrężnicy wydobyty na zewnątrz brzucha): f 0 → 0,5 przed → mid, 0,5 → 1 mid → po (morphF)
    if (def.mid) { o.Mid = A.curveOf(def.mid.path).getSpacedPoints(K - 1); o.rMid = []; for (var j = 0; j < K; j++) o.rMid.push(def.mid.r(j / (K - 1))); }
    o.labels = (def.labels || []).map(function (L) { return { L: L, el: mkLabel(L.text, L.sub, cols[cols.length - 1][1].getStyle(), 'seg') }; });
    return o;
  }
  function stateAt(o, f) {
    var key = f.toFixed(4);
    if (o.cache[key]) return o.cache[key];
    var lf = o.def.lift, s = lf ? Math.sin(Math.PI * f) : 0;
    var P0 = o.A, P1 = o.B, R0 = o.rA, R1 = o.rB, g = f;
    if (o.Mid) { if (f <= 0.5) { P1 = o.Mid; R1 = o.rMid; g = f * 2; } else { P0 = o.Mid; R0 = o.rMid; g = f * 2 - 1; } s = 0; }
    var pts = P0.map(function (p, i) {
      var q = p.clone().lerp(P1[i], g);
      if (s) { var h = Math.min(lf.max, lf.k * p.distanceTo(P1[i])) * s; q.x += lf.dir[0] * h; q.y += lf.dir[1] * h; q.z += lf.dir[2] * h; }
      return q;
    });
    var rs = R0.map(function (r, i) { return r + (R1[i] - r) * g; });
    var c = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    var rFn = function (t) { var x = t * (K - 1), i = Math.floor(x); return i >= K - 1 ? rs[K - 1] : rs[i] + (rs[i + 1] - rs[i]) * (x - i); };
    var st = { curve: c, r: rFn, len: c.getLength() };
    if (f === 0 || f === 1 || (o.Mid && f === 0.5)) o.cache[key] = st;
    return st;
  }
  // przebudowa rury w trakcie przemiany: stała liczba wierzchołków na obiekt, bufory GPU aktualizowane w miejscu
  function setF(o, f) {
    var step = MOBILE ? 0.012 : 0.004;
    if (o.f >= 0 && Math.abs(f - o.f) < step && !(f === 1 && o.f !== 1) && !(f === 0 && o.f !== 0) && !(f === 0.5 && o.f !== 0.5)) return;
    o.f = f;
    var st = stateAt(o, f);
    if (!o.T) o.T = o.def.morph ? Math.max(40, Math.round(Math.max(stateAt(o, 0).len, stateAt(o, 1).len, o.Mid ? stateAt(o, 0.5).len : 0) * 5)) : Math.max(40, Math.round(st.len * 5));
    var g = A.buildTube(st.curve, st.r, o.T, 26), cur = o.geo;
    if (cur && cur.attributes.position.count === g.attributes.position.count) {
      ['position', 'normal', 'uv'].forEach(function (k) { if (cur.attributes[k] && g.attributes[k]) { cur.attributes[k].array.set(g.attributes[k].array); cur.attributes[k].needsUpdate = true; } });
      cur.computeBoundingSphere(); g.dispose();
    } else {
      if (cur) cur.dispose();
      o.geo = g; o.outer.geometry = g; o.inner.geometry = g;
    }
    o.st = st;
    (o.caps || []).forEach(function (c) { c.m.position.copy(st.curve.getPointAt(c.e)); c.m.scale.setScalar(Math.max(0.02, st.r(c.e) * 0.985)); });
  }
  // styki odcinków (koniec jednej rury przy końcu drugiej, przed lub po operacji): kula w kolorze ściany zasłania szczelinę na załamaniu;
  // tylko materiał zewnętrzny (od środka, w endoskopii, niewidoczna); wolne końce (stomie, wejście endoskopu) bez zmian
  var CAP_GEO = new THREE.SphereGeometry(1, 20, 14);
  function capJunctions(objs) {
    var ends = [];
    objs.forEach(function (o) { if (o.def.solid) return; [0, 1].forEach(function (e) { ends.push({ o: o, e: e, a: o.A[e ? o.A.length - 1 : 0], b: o.B[e ? o.B.length - 1 : 0] }); }); });
    ends.forEach(function (E) {
      var hit = ends.some(function (F) { return F.o !== E.o && (F.a.distanceTo(E.a) < 0.3 || F.b.distanceTo(E.b) < 0.3); }) || (E.o.def.capEnds || []).indexOf(E.e) >= 0;   // capEnds: wolny koniec zaokrąglony
      if (!hit) return;
      var cap = new THREE.Mesh(CAP_GEO, E.o.outer.material); E.o.grp.add(cap); (E.o.caps = E.o.caps || []).push({ m: cap, e: E.e });
    });
  }
  function morphF(o, m) {
    var w = o.def.morph, w2 = o.def.morph2; if (!w) return 0;
    var a = sm((m - w[0]) / (w[1] - w[0]));
    return w2 ? 0.5 * a + 0.5 * sm((m - w2[0]) / (w2[1] - w2[0])) : a;   // trzy stany (def.mid): 0,5 — stan pośredni
  }

  function dashMat(color, len, dash, endoLook) {
    var at = track(dashTex.clone()); at.needsUpdate = true; at.repeat.set(Math.max(2, Math.round(len / (dash || 0.5))), 1);
    return endoLook ? track(new THREE.MeshStandardMaterial({ color: color, metalness: 0.6, roughness: 0.3, alphaMap: at, alphaTest: 0.5, side: THREE.DoubleSide }))
      : at;
  }
  function makeMark(d, byId) {
    // endoOn: punkty śladu w endoskopii kładzione na ścianie światła wskazanego narządu (po wszystkich przesunięciach)
    function onWall(ln, k) {
      var o = d.endoOn && byId && byId[d.endoOn]; if (!o) return ln.map(function (p) { return new V3().fromArray(p); });
      var st = stateAt(o, 1);
      return ln.map(function (p) { var v = new V3().fromArray(p), t = A.nearestT(st.curve, v, 1000), c = st.curve.getPointAt(t), tg = st.curve.getTangentAt(t); v.sub(c); v.sub(tg.multiplyScalar(v.dot(tg))).normalize(); return c.addScaledVector(v, st.r(t) - k); });
    }
    var defCol = d.color || (d.kind === 'stoma' ? '#d0555a' : '#ffffff'); // 'body' — barwa skóry w kolorach wierzchołków
    var mk = { def: d, kind: d.kind, baseOp: 1, cols: (d.colors || [[0, defCol]]).map(function (c) { return [c[0], new THREE.Color(c[1])]; }) };
    if (d.kind === 'ring') {
      var mat = track(new THREE.MeshStandardMaterial({ color: mk.cols[0][1], emissive: mk.cols[0][1].clone().multiplyScalar(0.35), roughness: 0.4, transparent: true }));
      var mesh = new THREE.Mesh(track(new THREE.TorusGeometry(d.r, 0.11, 10, 56)), mat);
      mesh.position.fromArray(d.pos);
      mesh.quaternion.setFromUnitVectors(new V3(0, 0, 1), new V3().fromArray(d.tan).normalize());
      mk.mesh = mesh; mk.mat = mat; mk.anchor = mesh.position.clone(); mk.cut = d.color === A.COL.cut;
      if (d.endo && d.endoDuct && byId && byId[d.endoDuct]) {   // ujście przewodu w ścianie jelita (HJ): szew wokół otworu tam, gdzie przewód przechodzi przez ścianę
        var dS = stateAt(byId[d.endoDuct], 1), wS = stateAt(byId[d.endoOn], 1), ut = 1, pc, wt;
        do { pc = dS.curve.getPointAt(ut); wt = A.nearestT(wS.curve, pc, 1000); ut -= 0.01; } while (ut > 0 && pc.distanceTo(wS.curve.getPointAt(wt)) < wS.r(wt));
        var ax = dS.curve.getTangentAt(ut), e1 = new V3(1, 0, 0).cross(ax).normalize(), e2 = ax.clone().cross(e1), rr = dS.r(ut) + 0.07, lp = [];
        for (var li = 0; li < 40; li++) { var la = li / 40 * Math.PI * 2; lp.push(pc.clone().addScaledVector(e1, rr * Math.cos(la)).addScaledVector(e2, rr * Math.sin(la)).toArray()); }
        var lc = new THREE.CatmullRomCurve3(onWall(lp, 0.04), true, 'centripetal');
        mk.endoMesh = new THREE.Mesh(track(new THREE.TubeGeometry(lc, 144, 0.045, 6, true)), dashMat(d.endoCol || '#8f7fc0', lc.getLength(), 0.16, true));
      } else if (d.endo) {
        var ri = d.r - 0.27;
        mk.endoMesh = new THREE.Mesh(track(new THREE.TorusGeometry(ri, 0.06, 8, 96)), dashMat(d.color, 2 * Math.PI * ri, d.dash || 0.2, true));
        mk.endoMesh.position.copy(mesh.position); mk.endoMesh.quaternion.copy(mesh.quaternion);
      }
    } else if (d.kind === 'line' || d.kind === 'loop') {
      var closed = d.kind === 'loop', curve = new THREE.CatmullRomCurve3(d.pts.map(function (p) { return new V3().fromArray(p); }), closed, 'centripetal'), len = curve.getLength();
      var solidLook = d.kind === 'loop' || (d.endo && !d.over);   // over: linia widoczna przez narządy, solid: bez kresek, w: grubość
      var lm = solidLook ? dashMat(mk.cols[0][1], len, d.dash || 0.3, true) : track(new THREE.MeshBasicMaterial({ color: mk.cols[0][1], alphaMap: d.solid ? null : dashMat(null, len, d.over ? 0.35 : 0.55), transparent: true, depthTest: false, depthWrite: false }));
      if (solidLook) { lm.transparent = true; }
      mk.mesh = new THREE.Mesh(track(new THREE.TubeGeometry(curve, closed ? 144 : 120, d.w || (solidLook ? 0.075 : 0.1), 6, closed)), lm);
      mk.mesh.renderOrder = d.solid ? 5 : 6; mk.mat = lm;
      var sum = new V3(); d.pts.forEach(function (p) { sum.add(new V3().fromArray(p)); }); mk.anchor = closed ? sum.multiplyScalar(1 / d.pts.length) : curve.getPointAt(0.5);
      if (d.endoStrip) {   // otwarta szczelina na ścianie światła: ciemny środek, czerwone brzegi
        var sP = [], sC = [], sI = [], sN = 160, sCol = [d.edge || '#a5463d', d.color, d.edge || '#a5463d'].map(function (h) { return new THREE.Color(h); });
        d.endoStrip.forEach(function (ln, a) {
          var q = new THREE.CatmullRomCurve3(onWall(ln, 0.05), false, 'centripetal').getPoints(sN);
          q.forEach(function (v, i) { sP.push(v.x, v.y, v.z); sC.push(sCol[a].r, sCol[a].g, sCol[a].b); if (a < 2 && i < sN) { var u = a * (sN + 1) + i, w = u + sN + 1; sI.push(u, w, u + 1, u + 1, w, w + 1); } });
        });
        var sg = track(new THREE.BufferGeometry()); sg.setAttribute('position', new THREE.Float32BufferAttribute(sP, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sC, 3)); sg.setIndex(sI);
        mk.endoMesh = new THREE.Mesh(sg, track(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));
      } else if (d.endo && d.endoPts) {
        var ec = new THREE.CatmullRomCurve3(onWall(d.endoPts, 0.05), closed, 'centripetal');
        mk.endoMesh = new THREE.Mesh(track(new THREE.TubeGeometry(ec, closed ? 144 : 120, 0.05, 6, closed)), dashMat(d.color || '#8f99a3', ec.getLength(), d.dash || 0.14, true));
      }
    } else if (d.kind === 'body') { // powłoki brzucha (wspólny model ANAT.BODY, 12-dostep): skóra i mięśnie proste z otworami stomii
      var bg = track(bodySkinGeo(0, d.holes)), bmat = track(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.85, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }));
      mk.mesh = new THREE.Mesh(bg, bmat); mk.mat = bmat; mk.baseOp = 0.4;
      var rmat = track(new THREE.MeshStandardMaterial({ color: wallCol('rect'), roughness: 0.7, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
      [1, -1].forEach(function (sd) { mk.mesh.add(new THREE.Mesh(track(bodyRectusGeo(sd, 0, d.holes)), rmat)); });
      mk.subMats = [[rmat, 0.22]];
      mk.endoMesh = new THREE.Mesh(bg, track(new THREE.MeshStandardMaterial({ color: '#ffffff', vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })));
      var h0 = d.holes[0].c; mk.anchor = A.BODY.at(h0[0] + 2.2 * (h0[0] < 0 ? -1 : 1), h0[1] + 2.0, -0.1, 0);
    } else if (d.kind === 'stoma') {
      var sgm = track(new THREE.TorusGeometry(1, 0.3, 16, 64)), smat = track(new THREE.MeshStandardMaterial({ color: mk.cols[0][1], roughness: 0.35, transparent: true }));
      mk.mesh = new THREE.Mesh(sgm, smat); mk.mesh.position.fromArray(d.center); mk.mesh.scale.set(d.rx, d.ry, 1); mk.mat = smat;
      mk.endoMesh = new THREE.Mesh(sgm, track(new THREE.MeshStandardMaterial({ color: mk.cols[0][1], roughness: 0.3 })));
      mk.endoMesh.position.copy(mk.mesh.position); mk.endoMesh.scale.copy(mk.mesh.scale);
      mk.anchor = new V3(d.center[0] + d.rx + 0.4, d.center[1], d.center[2]);
    }
    var lk = d.kind === 'ring' && !mk.cut ? 'anast' : d.kind === 'body' ? 'ghost' : d.kind === 'stoma' ? 'seg' : 'cut';
    mk.el = d.name ? mkLabel(d.name, '', mk.cols[0][1].getStyle(), lk) : null;
    if (d.postName) mk.el2 = mkLabel(d.postName, '', A.COL.staple, 'cut');
    return mk;
  }

  function mkLabel(text, sub, color, kind) {
    var el = document.createElement('div'); el.className = 'lbl lbl-' + kind;
    el.innerHTML = '<i></i><span><b></b>' + (sub ? '<small></small>' : '') + '</span>';
    el.querySelector('i').style.background = color;
    setT(el.querySelector('b'), text); if (sub) setT(el.querySelector('small'), sub);
    labelsEl.appendChild(el); return el;
  }


