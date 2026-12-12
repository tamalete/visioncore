// «Lo que GBIF sabe de cada especie» y el Darwin Core Archive para el IPT, sin red.
//   node pruebas/especies.js [ruta_al_html]
// 1. Especies: se simula la respuesta de GBIF (facetas de departamento y altitud) y se comprueba el resumen, las dos alertas
//    (al_gbif_depto, al_gbif_altitud) y que no salgan donde no deben. La consulta de verdad (fetch) no se prueba aquí.
// 2. DwC-A: se arma el .zip del ejemplo y se vuelve a leer con el lector de .zip del propio visor: meta.xml, occurrence.txt y que los
//    términos declarados sean los de las columnas.
// Cada parte se omite sola contra un visor que no la tiene.
const fs=require('fs'),path=require('path');
const {cargarVisor,ev,RAIZ}=require('./cargar.js');
const S=require('./sintetico.js');
const html=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(RAIZ,'index.html'));
const ctx=cargarVisor(html);
let ok=0,mal=0,partes=0;
const prueba=(txt,cond,det)=>{if(cond)ok++;else{mal++;console.log('FALLA: '+txt+(det?' ('+det+')':''));}};
const X=S.enlazar(ctx),ETQ=S.etiquetasDe(ctx);
const tipos=r=>(r.alerta||[]).map(x=>x.t);

(async()=>{
if(ev(ctx,'typeof resumirEspecie')==='function'){
  partes++;
  // respuesta inventada de GBIF para Pristimantis bogotensis: 120 registros con departamento (Boyacá y Cundinamarca) y altitudes de 2.500 a 3.500 m
  const resp={count:150,facets:[
    {field:'STATE_PROVINCE',counts:[{name:'Cundinamarca',count:80},{name:'Boyaca',count:38},{name:'Departamento Inventado',count:5},{name:'Bogotá D.C.',count:2}]},
    {field:'ELEVATION',counts:Array.from({length:11},(_,i)=>({name:String(2500+i*100)+'.0',count:10}))}]};
  ctx.__resp=resp;
  const e=ev(ctx,'resumirEspecie(__resp)');
  prueba('resumen: departamentos con el nombre del visor (Boyaca -> Boyacá)',e.deptos['Boyacá']===38&&e.deptos['Cundinamarca']===80,JSON.stringify(e.deptos));
  prueba('resumen: lo que no es un departamento no cuenta',e.nDep===120,String(e.nDep));
  prueba('resumen: rango de altitud del 95 %',e.nAlt===110&&e.p025===2500&&e.p975===3500,e.p025+'-'+e.p975);
  // registros: base en Boyacá a 2.820 m (sin alerta), uno en Antioquia, uno a 4.200 m y uno a 3.700 (dentro del margen de 300 m)
  const filas=[S.fila(0),S.fila(1,{stateProvince:'Antioquia',county:'Medellín',decimalLatitude:6.25,decimalLongitude:-75.56}),S.fila(2,{verbatimElevation:'4200 msnm'}),S.fila(3,{verbatimElevation:'3700 msnm'})];
  const recs=S.cargarLibro(ctx,X,S.libro(ctx.XLSX,filas,ETQ),'especies.xlsx');
  ev(ctx,`(()=>{NOMBRES['Pristimantis bogotensis']={q:'Pristimantis bogotensis',tipo:'EXACT',nombre:'Pristimantis bogotensis',rango:'SPECIES',estado:'ACCEPTED',clave:'TEST1',claveAcep:''};
    nombresInfo={fecha:new Date(),total:1,fallos:0};ESPECIES['TEST1']=resumirEspecie(__resp);calcularAlertas();})()`);
  prueba('clave de la especie sale de la verificación de nombres',ev(ctx,'claveEspecie(DATA[0])')==='TEST1');
  prueba('Boyacá a 2.820 m: sin alertas de GBIF',!tipos(recs[0]).some(t=>/^al_gbif/.test(t)),tipos(recs[0]).join(','));
  prueba('Antioquia: al_gbif_depto',tipos(recs[1]).includes('al_gbif_depto'),tipos(recs[1]).join(','));
  prueba('4.200 m: al_gbif_altitud',tipos(recs[2]).includes('al_gbif_altitud'),tipos(recs[2]).join(','));
  prueba('3.700 m (dentro del margen): sin al_gbif_altitud',!tipos(recs[3]).includes('al_gbif_altitud'),tipos(recs[3]).join(','));
  // con pocos registros en GBIF no se juzga
  ev(ctx,`(()=>{ESPECIES['TEST1']=resumirEspecie({count:8,facets:[{field:'STATE_PROVINCE',counts:[{name:'Boyacá',count:8}]},{field:'ELEVATION',counts:[{name:'2800',count:8}]}]});calcularAlertas();})()`);
  prueba('menos de 20 registros en GBIF: no se juzga',!X.DATA.some(r=>tipos(r).some(t=>/^al_gbif/.test(t))));
  // la clave no se toma de un género
  ev(ctx,`(()=>{NOMBRES['Pristimantis bogotensis'].rango='GENUS';})()`);
  prueba('un nombre que el catálogo solo reconoce como género no se consulta',ev(ctx,'claveEspecie(DATA[0])')==='');
  // el texto del bloque no se rompe sin verificación de nombres
  ev(ctx,'nombresInfo=null');
  prueba('sin verificación de nombres, el bloque pide verificar primero',/Primero verifica los nombres/.test(ev(ctx,'bloqueEspecies()')));
}
if(ev(ctx,'typeof consultarEspecieConEspera')==='function'){
  // GBIF corta con 429: dos respuestas 429 y luego la buena; un 404 no se reintenta
  let n=0;
  ctx.fetch=async()=>{n++;return n<3?{ok:false,status:429,headers:{get:()=>null}}:{ok:true,status:200,json:async()=>({count:5,facets:[]})};};
  const t0=Date.now();
  const e=await ev(ctx,'consultarEspecieConEspera')('X',undefined);
  prueba('429: se reintenta con espera y al final responde',n===3&&e.n===5&&Date.now()-t0>=2500,'consultas '+n+', '+(Date.now()-t0)+' ms');
  n=0;ctx.fetch=async()=>{n++;return {ok:false,status:404,headers:{get:()=>null}};};
  let err='';try{await ev(ctx,'consultarEspecieConEspera')('X',undefined);}catch(x){err=x.message;}
  prueba('404: no se reintenta',n===1&&/404/.test(err),n+' '+err);
}
if(ev(ctx,'typeof armarDwCA')==='function'){
  partes++;
  const wb=ctx.XLSX.read(fs.readFileSync(path.join(RAIZ,'ejemplo','ejemplo_visioncore.xlsx')),{type:'buffer',cellDates:true});
  const r=X.parseWorkbook(wb);
  X.setSources([{name:'ejemplo.xlsx',archivo:'ejemplo.xlsx',recs:r.recs,hoja:r.hoja,terminos:r.terminos,etiquetas:r.etiquetas}]);
  X.unirFuentes();
  const A=ev(ctx,'armarDwCA(DATA)');
  prueba('DwC-A: un registro por fila',A.registros===X.DATA.length,String(A.registros));
  const ents=ev(ctx,'zipEntradas')(A.bytes);
  const nombres=ents.map(e=>e.nombre||e.name);
  prueba('DwC-A: trae meta.xml y occurrence.txt',nombres.includes('meta.xml')&&nombres.includes('occurrence.txt'),nombres.join(','));
  const leer=async n=>new TextDecoder().decode(await ev(ctx,'zipLeer')(A.bytes,ents.find(e=>(e.nombre||e.name)===n)));
  const meta=await leer('meta.xml'),occ=await leer('occurrence.txt');
  const lineas=occ.trim().split('\n'),enc=lineas[0].split('\t');
  prueba('occurrence.txt: encabezado + una línea por registro',lineas.length===X.DATA.length+1,String(lineas.length));
  prueba('occurrence.txt: todas las líneas con el mismo número de columnas',lineas.every(l=>l.split('\t').length===enc.length));
  const campos=[...meta.matchAll(/<field index="(\d+)" term="([^"]+)"\/>/g)].map(m=>[+m[1],m[2]]);
  prueba('meta.xml: declara los términos de Darwin Core',campos.length===A.terminos&&campos.length>10,String(campos.length));
  prueba('meta.xml: cada término coincide con el encabezado de su columna',campos.every(([i,u])=>u.split('/').pop().toLowerCase()===enc[i].toLowerCase()),JSON.stringify(campos.filter(([i,u])=>u.split('/').pop().toLowerCase()!==enc[i].toLowerCase())));
  prueba('meta.xml: scientificName con el URI de Darwin Core',campos.some(([,u])=>u==='http://rs.tdwg.org/dwc/terms/scientificName'));
  prueba('meta.xml: XML con la raíz archive y el núcleo Occurrence',/^<\?xml[\s\S]*<archive xmlns="http:\/\/rs\.tdwg\.org\/dwc\/text\/">[\s\S]*rowType="http:\/\/rs\.tdwg\.org\/dwc\/terms\/Occurrence"[\s\S]*<\/archive>\s*$/.test(meta));
}
if(!partes){console.log('Omitida: este visor no tiene la consulta de especies ni el DwC-A.');process.exit(0);}
console.log(`${ok} bien, ${mal} fallan`);
process.exit(mal?1:0);
})().catch(e=>{console.log('FALLA: '+(e&&e.stack||e));process.exit(1);});
