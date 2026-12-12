// Mide «Así lo verá GBIF» contra las banderas reales de una descarga de GBIF (Darwin Core Archive descomprimido).
//   node pruebas/medir_banderas.js <carpeta_de_la_descarga> [ruta_al_html] [--csv salida.csv]
// La descarga trae verbatim.txt (el texto tal como lo publicó cada institución) y occurrence.txt (lo que GBIF interpretó, con la
// columna issue). Se pasa verbatim.txt por el visor como si fuera un archivo propio, se calculan las banderas previstas y se comparan,
// registro por registro (por gbifID), con las que GBIF puso de verdad. Solo se comparan los códigos que el visor sabe prever sin red
// (los TAXON_MATCH_* necesitan la verificación de nombres).
// No va en todo.js: necesita una descarga real, que no está en el repositorio. Por código: cuántos marcó GBIF, cuántos previó el visor,
// cuántos coinciden, precisión (de lo que previó el visor, cuánto marcó GBIF) y exhaustividad (de lo que marcó GBIF, cuánto previó).
const fs=require('fs'),path=require('path');
const {cargarVisor,ev,RAIZ}=require('./cargar.js');
const args=process.argv.slice(2),iCsv=args.indexOf('--csv'),csv=iCsv>=0?args.splice(iCsv,2)[1]:null;
const dir=args[0];
if(!dir||!fs.existsSync(path.join(dir,'verbatim.txt'))||!fs.existsSync(path.join(dir,'occurrence.txt'))){
  console.error('Uso: node pruebas/medir_banderas.js <carpeta con verbatim.txt y occurrence.txt> [visor.html] [--csv salida.csv]');process.exit(2);
}
const html=path.resolve(args[1]||path.join(RAIZ,'index.html'));
const ctx=cargarVisor(html);
if(ev(ctx,'typeof banderasPrevistas')!=='function'){console.error('Este visor no tiene la vista «Así lo verá GBIF».');process.exit(2);}
const X=ev(ctx,'({abrirLibro,parseWorkbook,unirFuentes,setSources(v){sources=v},get DATA(){return DATA}})');
const prevista=ev(ctx,'(r=>[...banderasPrevistas(r).keys()])');
const PREVISIBLES=new Set(['ZERO_COORDINATE','COORDINATE_INVALID','COORDINATE_OUT_OF_RANGE','COORDINATE_ROUNDED','PRESUMED_SWAPPED_COORDINATE',
  'PRESUMED_NEGATED_LONGITUDE','PRESUMED_NEGATED_LATITUDE','COUNTRY_COORDINATE_MISMATCH','GEODETIC_DATUM_ASSUMED_WGS84','COUNTRY_DERIVED_FROM_COORDINATES',
  'CONTINENT_DERIVED_FROM_COORDINATES','RECORDED_DATE_INVALID','RECORDED_DATE_UNLIKELY','RECORDED_DATE_MISMATCH','IDENTIFIED_DATE_INVALID',
  'IDENTIFIED_DATE_UNLIKELY','ELEVATION_MIN_MAX_SWAPPED','ELEVATION_NON_NUMERIC','BASIS_OF_RECORD_INVALID','INDIVIDUAL_COUNT_INVALID']);

// TSV de GBIF: tabulador, sin comillas; primera línea = encabezados
const tsv=t=>{const L=t.replace(/^﻿/,'').split(/\r?\n/).filter(Boolean).map(l=>l.split('\t'));return {h:L[0],filas:L.slice(1)};};
// verbatim.txt sin las columnas que harían pensar al visor que ya es una descarga interpretada
const v=tsv(fs.readFileSync(path.join(dir,'verbatim.txt'),'utf8'));
const fuera=new Set(['datasetkey','taxonkey','lastinterpreted','acceptedscientificname','hasgeospatialissues','issue']);
const keep=v.h.map((c,i)=>fuera.has(c.toLowerCase())?-1:i).filter(i=>i>=0);
const texto=[keep.map(i=>v.h[i])].concat(v.filas.map(f=>keep.map(i=>f[i]||''))).map(f=>f.join('\t')).join('\n');
const o=tsv(fs.readFileSync(path.join(dir,'occurrence.txt'),'utf8'));
const iId=o.h.indexOf('gbifID'),iIss=o.h.indexOf('issue');
if(iId<0||iIss<0){console.error('occurrence.txt no trae gbifID o issue');process.exit(2);}
const real=new Map(o.filas.map(f=>[f[iId],new Set((f[iIss]||'').split(';').map(s=>s.trim()).filter(c=>PREVISIBLES.has(c)))]));

(async()=>{
  const a=await X.abrirLibro(new ctx.Uint8Array(Buffer.from(texto,'utf8')),'verbatim.txt');
  const r=X.parseWorkbook(a.wb);
  X.setSources([{name:'verbatim.txt',archivo:'verbatim.txt',recs:r.recs,hoja:r.hoja,terminos:r.terminos,etiquetas:r.etiquetas}]);
  X.unirFuentes();
  const t={};const fila=c=>t[c]||(t[c]={gbif:0,vc:0,ambas:0});
  let n=0,sinPar=0,regIguales=0;const desacuerdos=[];
  X.DATA.forEach(rec=>{
    const R=real.get(String(rec.gbifId||''));
    if(!R){sinPar++;return;}
    n++;
    const P=new Set(prevista(rec).filter(c=>PREVISIBLES.has(c)));
    R.forEach(c=>fila(c).gbif++);P.forEach(c=>{fila(c).vc++;if(R.has(c))fila(c).ambas++;});
    const igual=R.size===P.size&&[...R].every(c=>P.has(c));
    if(igual)regIguales++;
    else desacuerdos.push([rec.gbifId,[...R].filter(c=>!P.has(c)).join(';'),[...P].filter(c=>!R.has(c)).join(';')]);
  });
  const pct=(a,b)=>b?(100*a/b).toFixed(1)+' %':'—';
  console.log(`Registros comparados: ${n} (sin par en occurrence.txt: ${sinPar})`);
  console.log(`Registros con exactamente las mismas banderas previsibles: ${regIguales} (${pct(regIguales,n)})\n`);
  console.log('Código'.padEnd(36)+'GBIF'.padStart(7)+'Visor'.padStart(7)+'Ambos'.padStart(7)+'  Precisión  Exhaustividad');
  Object.entries(t).sort((x,y)=>y[1].gbif-x[1].gbif).forEach(([c,z])=>console.log(c.padEnd(36)+String(z.gbif).padStart(7)+String(z.vc).padStart(7)+String(z.ambas).padStart(7)+'  '+pct(z.ambas,z.vc).padStart(9)+'  '+pct(z.ambas,z.gbif).padStart(13)));
  const tot=Object.values(t).reduce((s,z)=>({gbif:s.gbif+z.gbif,vc:s.vc+z.vc,ambas:s.ambas+z.ambas}),{gbif:0,vc:0,ambas:0});
  console.log('TOTAL'.padEnd(36)+String(tot.gbif).padStart(7)+String(tot.vc).padStart(7)+String(tot.ambas).padStart(7)+'  '+pct(tot.ambas,tot.vc).padStart(9)+'  '+pct(tot.ambas,tot.gbif).padStart(13));
  if(csv){fs.writeFileSync(csv,'gbifID,solo_gbif,solo_visor\n'+desacuerdos.map(d=>d.join(',')).join('\n')+'\n');console.log('\nDesacuerdos, registro por registro: '+csv);}
})().catch(e=>{console.error(e);process.exit(1);});
