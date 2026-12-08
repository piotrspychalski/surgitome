// SURGITOME — (c) 2026 Piotr Spychalski, MD, PhD, Medical University of Gdańsk · piotr.spychalski@gumed.edu.pl · ORCID 0000-0001-7111-4660 · MIT License
// Pierś (2026-11-25): leczenie oszczędzające (WLE, round block, Wise), mastektomia (prosta, SSM, NSM, zmodyfikowana radykalna), natychmiastowa
// rekonstrukcja (implant przed- i podmięśniowy, ekspander, płat LD, DIEP), E-NSM, biopsja węzła wartowniczego, TAD, limfadenektomia pachowa.
// Kategoria „Pierś” po „Endokrynologii”, podgrupy Pierś / Rekonstrukcja / Pacha; każdy wariant: pierwszy kadr „Dostęp”, ostatni „Po operacji”,
// wszystkie kadry bez błędów i z etykietami; anatomia (żyła pachowa nad węzłami I, nerw piersiowy długi na ścianie, pęczek piersiowo-grzbietowy
// bocznie od niego, poziomy węzłów względem mięśnia piersiowego mniejszego, naczynia piersiowe wewnętrzne przymostkowo w III przestrzeni);
// kluczowe etapy (klipsy w lożu, margines zabrodawkowy, reguła 10%, klips w RTG preparatu, ≥ 10 węzłów w bloku, zespolenia DIEP); EN bez polskich znaków.
const {JSDOM}=require('jsdom'); const fs=require('fs'), path=require('path');
const html=fs.readFileSync(path.join(__dirname,'../dist/surgitome.html'),'utf8').replace(/<script src[^>]*><\/script>/g,'');
const T=Object.assign({},require('three'));
T.WebGLRenderer=function(){return {clearDepth(){},setPixelRatio(){},setSize(){},capabilities:{getMaxAnisotropy:()=>8},setScissorTest(){},setViewport(){},setClearColor(){},clear(){},render(){},setScissor(){},getPixelRatio:()=>1}};
const orbit=fs.readFileSync(path.join(path.dirname(require.resolve('three')),'../examples/js/controls/OrbitControls.js'),'utf8');
const sc=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]); const errs=[], fails=[], sleep=ms=>new Promise(r=>setTimeout(r,ms));
function ok(c,m){ if(!c) fails.push(m); }
function boot(lang){ const dom=new JSDOM(html,{runScripts:'outside-only',pretendToBeVisual:true,url:'https://x.test/'}); Object.defineProperty(dom.window.navigator,'languages',{value:['pl-PL']}); Object.defineProperty(dom.window.navigator,'language',{value:'pl-PL'}); const w=dom.window;
  w.localStorage.setItem('surgitome-intro','1'); w.localStorage.setItem('surgitome-tour','1'); if(lang) w.localStorage.setItem('surgitome-lang',lang);
  w.matchMedia=()=>({matches:false,addEventListener(){}});
  w.HTMLCanvasElement.prototype.getContext=function(){return new Proxy({},{get(_,k){ if(k==='createImageData') return (a,b)=>({data:new Uint8ClampedArray(a*b*4)}); if(k==='measureText') return ()=>({width:10}); return ()=>null; }, set(){return true}})};
  w.THREE=T; w.eval(orbit); w.addEventListener('error',e=>errs.push(e.message||String(e.error))); w.eval(sc[0]); w.eval(sc[1]); return w; }
const lblOn=w=>[...w.document.querySelectorAll('#labels .lbl')].filter(e=>e.style.display!=='none'&&e.style.opacity!=='0');
const NEW={ bcs:3, mast:4, ibr:5, ensm:1, slnb:1, tad:1, alnd:1 };
async function at(w,an,vi,fi,m){ const S=w.__sgTest.state(); w.__sgTest.open(an,vi,fi); S.playing=false; w.__sgTest.at(m); await sleep(20); }
(async()=>{
  let w=boot(); await sleep(300); const A=w.ANAT, D=w.document;
  // kategoria i podgrupy
  const ci=A.CATS.findIndex(c=>c.id==='breast'), ei=A.CATS.findIndex(c=>c.id==='endo'), ti=A.CATS.findIndex(c=>c.id==='tx');
  ok(ci>=0 && A.CATS[ci].name==='Pierś','brak kategorii Pierś'); ok(ci===ei+1,'Pierś nie bezpośrednio po Endokrynologii'); ok(ti<0||ci<ti,'Pierś po Transplantologii');
  ok(A.SUBS.breast && A.SUBS.breast.map(g=>g.name+':'+g.ids.join()).join('|')==='Pierś:bcs,mast|Rekonstrukcja:ibr,ensm|Pacha:slnb,tad,alnd','podgrupy piersi: '+JSON.stringify(A.SUBS.breast));
  [...D.querySelectorAll('#cats .cat')].find(b=>/Pierś/.test(b.textContent)).click(); await sleep(400);
  const subs=[...D.querySelectorAll('#subs .sub')].map(b=>b.textContent).join(','); ok(subs==='Pierś,Rekonstrukcja,Pacha','pasek podgrup: '+subs);
  for(const id in NEW){ const an=A.PROCS.findIndex(p=>p.id===id); ok(an>=0,'brak zabiegu: '+id); if(an<0) continue;
    const P=A.PROCS[an]; ok(P.cat==='breast',id+': kategoria '+P.cat); ok(P.variants.length===NEW[id],id+': liczba wariantów '+P.variants.length);
    for(let vi=0;vi<P.variants.length;vi++){ const v=P.variants[vi]; w.__sgTest.open(an,vi,0); const F=w.__sgTest.frames();
      ok(F[0].k==='acc' && F[0].short==='Dostęp',v.id+': pierwszy kadr to nie „Dostęp”'); ok(F[F.length-1].k==='post',v.id+': ostatni kadr to nie stan po operacji');
      for(let fi=0;fi<F.length;fi++){ const m=F[fi].m1==null?F[fi].m0:F[fi].m1; await at(w,an,vi,fi,(F[fi].m0+m)/2); await at(w,an,vi,fi,m);
        const n=lblOn(w).length; ok(n>0,v.id+' kadr '+fi+' ('+F[fi].k+'): brak etykiet'); if(process.env.V) console.log(v.id,fi,F[fi].k,lblOn(w).map(e=>e.querySelector('b').textContent).join(' | ')); }
    }
  }
  // anatomia
  const B=A.BREAST, N=B.NODES;
  const axvY=s=>{ const P=B.PATH.axv; let best=1e9,y=0; P.forEach(p=>{ const q=B.toSYH(p); if(Math.abs(q[0]-s)<best){best=Math.abs(q[0]-s); y=q[1];} }); return y; };
  N.forEach((n,i)=>{ if(n[4]==='I') ok(n[1]<axvY(n[0]),'węzeł '+i+' (poziom I) powyżej żyły pachowej'); });
  const ltnS=B.toSYH(B.PATH.ltn[2]), tdS=B.toSYH(B.PATH.tdN[2]); ok(ltnS[2]<0.9,'nerw piersiowy długi nie leży na ścianie klatki'); ok(tdS[0]<ltnS[0] && tdS[2]>ltnS[2],'pęczek piersiowo-grzbietowy nie leży bocznie od nerwu piersiowego długiego');
  // poziomy węzłów: I bocznie od brzegu bocznego mięśnia piersiowego mniejszego, III przyśrodkowo od brzegu przyśrodkowego
  const pc=B.toSYH(B.PATH.coracoid), o3=B.PMIN.o[0], o5=B.PMIN.o[2];
  const sideOf=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  N.forEach((n,i)=>{ if(n[4]==='I') ok(sideOf(o5,pc,n)*sideOf(o5,pc,[-25,5])>0,'węzeł '+i+' poziomu I nie bocznie od mięśnia piersiowego mniejszego'); if(n[4]==='III') ok(sideOf(o3,pc,n)*sideOf(o3,pc,[-2,12])>0,'węzeł '+i+' poziomu III nie przyśrodkowo'); });
  const imaS=B.toSYH(B.PATH.ima[2]); ok(imaS[0]<-2.5 && imaS[0]>-4.5 && imaS[2]<-0.8,'naczynia piersiowe wewnętrzne nie przymostkowo pod żebrami');
  ok(B.ribY(3,-3.4)>imaS[1] && B.ribY(4,-3.4)<imaS[1],'III przestrzeń międzyżebrowa: tętnica piersiowa wewnętrzna nie między żebrami III i IV');
  ok(B.glandH(B.BR.c[0],B.BR.c[1])>B.glandH(-14,4) && B.ribY(4,B.BR.c[0])>B.BR.c[1] && B.ribY(5,B.BR.c[0])<B.BR.c[1],'brodawka nie w IV przestrzeni międzyżebrowej');
  // etykiety kluczowe
  async function frameBy(id,vi,k,q){ const an=A.PROCS.findIndex(p=>p.id===id); w.__sgTest.open(an,vi,0); const F=w.__sgTest.frames(), fi=F.findIndex(f=>f.k===k); const m=F[fi].m0+((F[fi].m1==null?F[fi].m0:F[fi].m1)-F[fi].m0)*(q==null?1:q); await at(w,an,vi,fi,m); return lblOn(w).map(e=>{ const b=e.querySelector('b'), sm=e.querySelector('small'); return (b?b.textContent:'')+(sm?' / '+sm.textContent:''); }).join(' | '); }
  let t=await frameBy('bcs',0,'clip',0.8); ok(/Klipsy tytanowe/.test(t),'WLE: brak klipsów w lożu');
  t=await frameBy('bcs',0,'clip',0.5); ok(/Długa nić/.test(t)&&/Krótka nić/.test(t),'WLE: brak nici orientacyjnych');
  t=await frameBy('bcs',1,'close',0.8); ok(/Szew okrężny/.test(t),'round block: brak szwu okrężnego');
  t=await frameBy('bcs',2,'acc',0.7); ok(/Szypuła górno-przyśrodkowa/.test(t),'Wise: brak szypuły');
  t=await frameBy('mast',2,'nac',0.8); ok(/Margines zabrodawkowy/.test(t),'NSM: brak marginesu zabrodawkowego');
  t=await frameBy('mast',3,'alnd',0.3); ok(/Żyła pachowa/.test(t),'MRM: brak żyły pachowej w kadrze pachy');
  t=await frameBy('ibr',1,'adm',1); ok(/temblak/.test(t),'dual-plane: brak macierzy');
  t=await frameBy('ibr',2,'fill',0.6); ok(/Wypełnianie/.test(t),'ekspander: brak wypełniania');
  t=await frameBy('ibr',3,'tun',0.5); ok(/Szypuła piersiowo-grzbietowa/.test(t),'LD: brak szypuły');
  t=await frameBy('ibr',4,'anast',0.9); ok(/Zespolenie tętnicze/.test(t)&&/Zespolenie żylne/.test(t),'DIEP: brak zespoleń');
  t=await frameBy('ibr',4,'rec',0.8); ok(/piersiowa wewnętrzna/.test(t),'DIEP: brak naczyń piersiowych wewnętrznych');
  t=await frameBy('ensm',0,'sc',0.5); ok(/Port jednodostępowy/.test(t),'E-NSM: brak portu');
  t=await frameBy('slnb',0,'count',0.5); ok(/Drugi węzeł/.test(t)&&/Najgorętszy węzeł/.test(t),'SLNB: brak reguły 10%');
  t=await frameBy('tad',0,'xray',1); ok(/RTG preparatu/.test(t),'TAD: brak RTG preparatu');
  t=await frameBy('tad',0,'exc',1); ok(/3 węzły/.test(t),'TAD: brak ≥ 3 węzłów');
  t=await frameBy('alnd',0,'anat'); ok(/Węzły poziomu I\b/.test(t)&&/Węzły poziomu II\b/.test(t)&&/Węzły poziomu III/.test(t)&&/Nerw piersiowy długi/.test(t),'ALND: granice / poziomy');
  t=await frameBy('alnd',0,'post'); ok(/Nerw piersiowy długi/.test(t)&&/Pęczek piersiowo-grzbietowy/.test(t),'ALND: po operacji brak nerwów');
  ok(N.filter(n=>n[4]!=='III').length>=10,'blok I–II: mniej niż 10 węzłów');
  // EN
  w=boot('en'); await sleep(300); const A2=w.ANAT, PL=/[ąćęłńóśźżĄĆĘŁŃÓŚŹŻ]/, bad=[];
  for(const id in NEW){ const an=A2.PROCS.findIndex(p=>p.id===id);
    for(let vi=0;vi<A2.PROCS[an].variants.length;vi++){ w.__sgTest.open(an,vi,0); const F=w.__sgTest.frames();
      for(let fi=0;fi<F.length;fi++){ for(const q of [0.5,1]){ const m1=F[fi].m1==null?F[fi].m0:F[fi].m1; await at(w,an,vi,fi,F[fi].m0+(m1-F[fi].m0)*q);
        ['capTitle','capText'].forEach(k=>{ const t=w.document.getElementById(k).textContent; if(PL.test(t)) bad.push(id+' '+vi+'/'+fi+':'+t.slice(0,50)); });
        [...w.document.querySelectorAll('#labels .lbl b, #labels .lbl small')].forEach(e=>{ if(PL.test(e.textContent)) bad.push(id+' '+vi+'/'+fi+':'+e.textContent); }); } } } }
  ok(!bad.length,'EN: polskie teksty ('+bad.length+'): '+[...new Set(bad.map(x=>x.replace(/^[^:]*:/,'')))].slice(0,12).join(' | '));
  console.log('pierś:',Object.keys(NEW).join(','));
  console.log('errors',JSON.stringify(errs.concat(fails))); process.exit(0);
})();
