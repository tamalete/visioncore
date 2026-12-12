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
caso('basisOfRecord fuera del vocabulario',{basisOfRecord:'Tarjeta 7'},['BASIS_OF_RECORD_INVALID']);
caso('basisOfRecord válido no se marca',{basisOfRecord:'HumanObservation'},[],['BASIS_OF_RECORD_INVALID']);
caso('basisOfRecord en español o con espacios no se marca (GBIF lo entiende)',{basisOfRecord:'Espécimen preservado'},[],['BASIS_OF_RECORD_INVALID']);
caso('6 decimales o ceros de relleno: GBIF no redondea nada',{decimalLatitude:'5.540000000',decimalLongitude:'-73.123456'},[],['COORDINATE_ROUNDED']);
caso('fecha ambigua (03/04/2024): GBIF no la lee',{eventDate:'03/04/2024'},['RECORDED_DATE_INVALID']);
caso('eventDate de un mes contra year de otro año',{eventDate:'2025-03',year:2024},['RECORDED_DATE_MISMATCH']);
caso('eventDate de un mes con year y month iguales no se marca',{eventDate:'2025-03',year:2025,month:3},[],['RECORDED_DATE_MISMATCH']);
caso('el punto del visor sale de verbatimCoordinates y no de las decimales: no se prevé bandera de país',{decimalLatitude:5.54,decimalLongitude:-73.36,verbatimCoordinates:'-5.54, -73.36'},[],['PRESUMED_NEGATED_LATITUDE','COUNTRY_COORDINATE_MISMATCH']);
caso('dice Colombia y cae en Kazajistán (50.54, 72.88): COUNTRY_COORDINATE_MISMATCH, no longitud sin signo',{decimalLatitude:50.54,decimalLongitude:72.88},['COUNTRY_COORDINATE_MISMATCH'],['PRESUMED_NEGATED_LONGITUDE','PRESUMED_NEGATED_LATITUDE']);
caso('dice Colombia con los dos signos cambiados: las dos banderas de signo',{decimalLatitude:-5.54,decimalLongitude:73.36},['PRESUMED_NEGATED_LATITUDE','PRESUMED_NEGATED_LONGITUDE'],['COUNTRY_COORDINATE_MISMATCH']);
caso('dice Colombia con los ejes cruzados',{decimalLatitude:-73.36,decimalLongitude:5.54},['PRESUMED_SWAPPED_COORDINATE'],['COUNTRY_COORDINATE_MISMATCH']);
caso('rango de meses con year y month del inicio (1943-06/1944-07, 1943, 6): GBIF lo ve contradictorio',{eventDate:'1943-06/1944-07',year:1943,month:6},['RECORDED_DATE_MISMATCH']);
caso('rango de un año con month (1923-01-01/1923-12-31, 1923, 1): contradictorio',{eventDate:'1923-01-01/1923-12-31',year:1923,month:1},['RECORDED_DATE_MISMATCH']);
caso('rango dentro del año, solo con year: no se marca',{eventDate:'1923-01-01/1923-12-31',year:1923},[],['RECORDED_DATE_MISMATCH']);
caso('basisOfRecord «voucher»: GBIF lo entiende',{basisOfRecord:'voucher'},[],['BASIS_OF_RECORD_INVALID']);
caso('coordenada que el visor deja sin valor pero GBIF lee de las decimales: datum y continente igual',{decimalLatitude:5.54,decimalLongitude:-73.36,verbatimLatitude:'5°75\'00" N',verbatimLongitude:'73°21\'36" W'},['GEODETIC_DATUM_ASSUMED_WGS84','CONTINENT_DERIVED_FROM_COORDINATES']);
caso('rango de días que empieza en year/month/day (2018-04-11/2018-04-23; 2018, «04», 11): no se marca',{eventDate:'2018-04-11/2018-04-23',year:2018,month:'04',day:11},[],['RECORDED_DATE_MISMATCH']);
caso('day fuera del rango: se marca',{eventDate:'2018-04-11/2018-04-23',year:2018,month:4,day:25},['RECORDED_DATE_MISMATCH']);
caso('rango que cruza de año con year/month/day del inicio (2019-09-18/2020-07-14; 2019, 9, 18): no se marca',{eventDate:'2019-09-18/2020-07-14',year:2019,month:9,day:18},[],['RECORDED_DATE_MISMATCH']);
caso('startDayOfYear que no es el día de eventDate (1975-05-31 con 31): se marca',{eventDate:'1975-05-31',year:1975,month:5,day:31,startDayOfYear:31},['RECORDED_DATE_MISMATCH']);
caso('startDayOfYear y endDayOfYear correctos (1975-05-31 = 151): no se marca',{eventDate:'1975-05-31',year:1975,month:5,day:31,startDayOfYear:151,endDayOfYear:151},[],['RECORDED_DATE_MISMATCH']);
caso('elevación «2000 M»: GBIF no la lee',{minimumElevationInMeters:'2000 M'},['ELEVATION_NON_NUMERIC']);
caso('elevación «2000» o «2000 m»: se lee',{minimumElevationInMeters:'2000 m',maximumElevationInMeters:'2100'},[],['ELEVATION_NON_NUMERIC']);
caso('longitud -7278851 en las decimales: fuera de rango e inválida',{decimalLatitude:5.71515,decimalLongitude:-7278851},['COORDINATE_OUT_OF_RANGE','COORDINATE_INVALID']);
caso('geodeticDatum «not recorded»: GBIF supone WGS84',{geodeticDatum:'not recorded'},['GEODETIC_DATUM_ASSUMED_WGS84']);
caso('continent que GBIF no reconoce: lo deduce de la coordenada',{continent:'not_in_Specify_tree',geodeticDatum:'WGS84'},['CONTINENT_DERIVED_FROM_COORDINATES']);
caso('continent «América del Sur»: GBIF lo entiende',{continent:'América del Sur'},[],['CONTINENT_DERIVED_FROM_COORDINATES']);
caso('continent «Sur América»: GBIF lo entiende',{continent:'Sur América'},[],['CONTINENT_DERIVED_FROM_COORDINATES']);
caso('continent «South America»: no se deduce',{continent:'South America'},[],['CONTINENT_DERIVED_FROM_COORDINATES']);
caso('individualCount no entero',{individualCount:'varios'},['INDIVIDUAL_COUNT_INVALID']);
// resumen: una descarga de GBIF no entra en la vista; un archivo propio sí
{const recs=S.cargarLibro(ctx,X,S.libro(ctx.XLSX,[S.fila(0,{decimalLatitude:0,decimalLongitude:0}),S.fila(1)],ETQ),'resumen.xlsx');
 const v=vista();
 const z=v&&v.grupos.find(g=>g.cod==='ZERO_COORDINATE');
 if(v&&v.total===2&&v.fuertes===1&&z&&z.n===1&&z.nivel==='alta')ok++;else{mal++;console.log('FALLA resumen: '+JSON.stringify(v&&{total:v.total,fuertes:v.fuertes,z}));}
 void recs;}
console.log(`${ok} bien, ${mal} fallan`);
process.exit(mal?1:0);
