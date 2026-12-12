// «Así lo verá GBIF»: las banderas que el visor prevé para un archivo propio (banderasPrevistas), sin red.
//   node pruebas/banderas.js [ruta_al_html]
// Cada caso arma una fila sintética (sintetico.js), la pasa por el visor y mira qué códigos de GBIF prevé: los que deben salir y los que no.
// La fila de base trae país, datum y continente vacío: GBIF le pondría CONTINENT_DERIVED_FROM_COORDINATES y GEODETIC_DATUM_ASSUMED_WGS84.
// Se omite sola contra un visor que no tiene banderasPrevistas.
const path=require('path');
const {cargarVisor,ev,RAIZ}=require('./cargar.js');
const S=require('./sintetico.js');
const html=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(RAIZ,'index.html'));
const ctx=cargarVisor(html);
if(ev(ctx,'typeof banderasPrevistas')!=='function'){console.log('Omitida: este visor no tiene la vista «Así lo verá GBIF».');process.exit(0);}
const X=S.enlazar(ctx),ETQ=S.etiquetasDe(ctx);
const prevista=ev(ctx,'(r=>[...banderasPrevistas(r).keys()])');
const vista=ev(ctx,'vistaGbif');
const AN=new Date().getFullYear()+1;
let ok=0,mal=0;
function caso(id,over,si,no){
  const recs=S.cargarLibro(ctx,X,S.libro(ctx.XLSX,[S.fila(0,over)],ETQ),'banderas.xlsx');
  const b=new Set(prevista(recs[0]));
  const f=[];
  (si||[]).forEach(c=>{if(!b.has(c))f.push('debía prever '+c);});
  (no||[]).forEach(c=>{if(b.has(c))f.push('NO debía prever '+c);});
  if(f.length){mal++;console.log('FALLA '+id+': '+f.join('; ')+' (previó: '+([...b].join(', ')||'nada')+')');}else ok++;
}
const DATUM={geodeticDatum:'WGS84'};
caso('fila de base: solo las informativas de lo que GBIF deduce',{},['CONTINENT_DERIVED_FROM_COORDINATES','GEODETIC_DATUM_ASSUMED_WGS84'],['COUNTRY_DERIVED_FROM_COORDINATES','RECORDED_DATE_INVALID','COUNTRY_COORDINATE_MISMATCH']);
caso('con datum, no se asume WGS84',DATUM,[],['GEODETIC_DATUM_ASSUMED_WGS84']);
caso('sin país: GBIF lo deduce de la coordenada',{country:undefined},['COUNTRY_DERIVED_FROM_COORDINATES']);
caso('coordenada en 0, 0',{decimalLatitude:0,decimalLongitude:0},['ZERO_COORDINATE']);
caso('más de 6 decimales',{decimalLatitude:5.54123456,decimalLongitude:-73.36},['COORDINATE_ROUNDED']);
caso('longitud sin signo, con país: PRESUMED_NEGATED_LONGITUDE',{decimalLongitude:73.36},['PRESUMED_NEGATED_LONGITUDE']);
caso('longitud sin signo, sin país: GBIF no la marca',{decimalLongitude:73.36,country:undefined},[],['PRESUMED_NEGATED_LONGITUDE','COUNTRY_COORDINATE_MISMATCH']);
caso('latitud con el signo cambiado: PRESUMED_NEGATED_LATITUDE',{decimalLatitude:-5.54},['PRESUMED_NEGATED_LATITUDE'],['COUNTRY_COORDINATE_MISMATCH']);
caso('fecha imposible',{eventDate:'31/02/2024'},['RECORDED_DATE_INVALID']);
caso('fecha posterior a hoy',{eventDate:AN+'-01-15'},['RECORDED_DATE_UNLIKELY'],['RECORDED_DATE_INVALID']);
caso('eventDate contra year/month/day',{eventDate:'2025-03-14',year:2024,month:3,day:14},['RECORDED_DATE_MISMATCH']);
caso('fecha de identificación ilegible',{dateIdentified:'31/06/2024'},['IDENTIFIED_DATE_INVALID']);
caso('fecha de identificación futura',{dateIdentified:AN+'-02-01'},['IDENTIFIED_DATE_UNLIKELY']);
caso('elevación mínima mayor que la máxima',{minimumElevationInMeters:3000,maximumElevationInMeters:2800},['ELEVATION_MIN_MAX_SWAPPED']);
caso('basisOfRecord fuera del vocabulario',{basisOfRecord:'Ejemplar'},['BASIS_OF_RECORD_INVALID']);
caso('basisOfRecord válido no se marca',{basisOfRecord:'HumanObservation'},[],['BASIS_OF_RECORD_INVALID']);
caso('individualCount no entero',{individualCount:'varios'},['INDIVIDUAL_COUNT_INVALID']);
// resumen: una descarga de GBIF no entra en la vista; un archivo propio sí
{const recs=S.cargarLibro(ctx,X,S.libro(ctx.XLSX,[S.fila(0,{decimalLatitude:0,decimalLongitude:0}),S.fila(1)],ETQ),'resumen.xlsx');
 const v=vista();
 const z=v&&v.grupos.find(g=>g.cod==='ZERO_COORDINATE');
 if(v&&v.total===2&&v.fuertes===1&&z&&z.n===1&&z.nivel==='alta')ok++;else{mal++;console.log('FALLA resumen: '+JSON.stringify(v&&{total:v.total,fuertes:v.fuertes,z}));}
 void recs;}
console.log(`${ok} bien, ${mal} fallan`);
process.exit(mal?1:0);
