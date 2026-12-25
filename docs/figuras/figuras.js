import {charts} from "../plots.js";

const $ = id => document.getElementById(id);
const pictures = {
  2: {
    title:"Bienvenida al sistema",
    alt:"Mapa de México con los botones Inicio, Sismos, Población, Economía y Riesgo",
    text:"La pantalla de inicio muestra el mapa de México y los cinco accesos del prototipo de AZCATL.",
    note:"La portada abre con el mapa de México. Elige Sismos, Población, Economía o Proximidad. Esta última conserva el acceso a la selección histórica.",
    link:"../", action:"Abrir el atlas actual"
  },
  3: {
    title:"Sismos y localidades",
    alt:"Mapa de 2024 con magnitud mínima 2, marcadores de sismos y puntos azules de población",
    text:"La imagen combina sismos de 2024 desde magnitud 2, agrupaciones de epicentros y totales estatales de población en azul. La consulta original mostraba los 500 sismos de mayor magnitud.",
    note:"Con esos filtros, el catálogo completo contiene 28,320 eventos. El máximo sigue siendo M 6.3. En Personalizar reporte puedes activar las localidades censales.",
    link:"../?view=sismos&year=2024&min=2", action:"Explorar el mapa de 2024"
  },
  4: {
    title:"Reporte de 2017",
    alt:"Tres indicadores y cuatro gráficas de magnitud, profundidad, frecuencia mensual y población. El reporte impreso muestra 47 sismos.",
    text:"El pie de la figura menciona Jalisco. La captura destaca el M 5.6 de Cihuatlán por la cifra estatal archivada. Esa cifra se repite para los sismos de Jalisco y no acredita daños.",
    note:"La consulta histórica reúne 47 sismos de siete entidades. El máximo es M 7.1 en estas 47 filas y M 8.2 en los 83 registros del catálogo. El recálculo corrige el orden de las barras. Puedes consultar el desglose y descargar los registros.",
    link:"../?view=riesgo&year=2017&min=5&impact=1#reporte", action:"Abrir el reporte interactivo"
  },
  5: {
    title:"Mapa de calor sísmico",
    alt:"Círculos verdes, amarillos y rojos en el centro y sur de México con marcadores azules",
    text:"El mapa publicado muestra círculos superpuestos sobre los epicentros y marcadores azules en el centro y sur de México. Los filtros visibles corresponden a 2017 y magnitud mínima 5.",
    note:"El mapa actual incluye 83 sismos con estos filtros. Los círculos aproximan el tamaño y el color de la imagen. Puedes elegir los umbrales descritos en la página 31 debajo del mapa. El tamaño de un círculo no permite determinar daños ni riesgo.",
    link:"../?view=poblacion&year=2017&min=5&palette=figure", action:"Ver los círculos en el mapa"
  },
  6: {
    title:"Ejecución en Docker",
    alt:"Docker Desktop con una sesión de PostgreSQL 17 y las cinco tablas del almacén",
    text:"La terminal muestra las cuatro dimensiones y la tabla de hechos del almacén original dentro de PostgreSQL.",
    note:"GitHub Pages permite consultar el atlas directamente. Para ejecutar la base de datos y probar las consultas SQL en tu equipo, sigue las instrucciones de Docker Compose.",
    link:"https://github.com/gabrielhuav/Seismic-Data-Visualization-System#ejecución-local", action:"Ver instrucciones de instalación"
  }
};

let current=2, report, loading=false;
function change(step) {
  location.hash="figura-"+(2+(current-2+5+step)%5);
}
function display() {
  const match=/^#figura-([2-6])$/.exec(location.hash);
  current=location.hash==="#recalculo" ? 4 : match?Number(match[1]):2;
  const p=pictures[current];
  const file="./figura-"+current+".png";
  $("captura").src=file;
  $("captura").alt=p.alt;
  $("etiqueta").textContent="Figura "+current+" · Captura original";
  $("pie").textContent="Figura "+current+" de AZCATL · p. "+(current<4?"31":"32");
  $("titulo").textContent=p.title;
  $("descripcion").textContent=p.text;
  $("nota").textContent=p.note;
  $("ver").href=p.link;
  $("ver").textContent=p.action+" →";
  $("archivo").href=file;
  document.title=p.title+" · Figura "+current+" · AZCATL";
  document.querySelectorAll(".strip a").forEach(a=>{
    if(a.hash==="#figura-"+current) a.setAttribute("aria-current","true");
    else a.removeAttribute("aria-current");
  });
  $("datos4").hidden=current!==4;
  $("recalculo").hidden=current!==4;
  if(current===4) {
    loadReport();
    if(location.hash==="#recalculo") $("recalculo").scrollIntoView();
  }
}
function card(name,value,detail) {
  const item=document.createElement("div");
  for (const [tag,text] of [["span",name],["strong",value],["small",detail]]) {
    const node=document.createElement(tag);
    node.textContent=text;
    item.append(node);
  }
  $("tarjetas").append(item);
}
async function loadReport() {
  if(report || loading) return;
  loading=true;
  try {
    const r=await fetch("./figura-4.csv");
    if(!r.ok) throw Error("CSV");
    // The first eight columns are numeric or ISO dates. The final reference can contain commas.
    const events=(await r.text()).trimEnd().split(/\r?\n/).slice(1).map(line=>{
      const [id,date,mag,lat,lon,depth,pop,impact]=line.split(",",8);
      return {id:+id,date,mag:+mag,lat:+lat,lon:+lon,depth:+depth,near:+pop,impact:+impact};
    });
    if(events.length!==47 || events.some(e=>!e.date?.startsWith("2017-") ||
      ![e.mag,e.depth,e.near,e.impact].every(Number.isFinite))) throw Error("Filas");
    const peak=events.reduce((a,b)=>a.impact>b.impact?a:b);
    const strongest=events.reduce((a,b)=>a.mag>b.mag?a:b);
    card("Total de sismos",events.length,"2017 · M ≥ 5 · Con fila de impacto");
    card("Magnitud máxima","M "+strongest.mag.toFixed(1),strongest.date+" · Puebla");
    card("Evento destacado en la captura","M "+peak.mag.toFixed(1),peak.date+" · Cihuatlán, Jalisco");
    report={events,filter:{calendar:"date"},from:"2017-01-01",to:"2017-12-31",historical:true};
    $("estado").hidden=true;
    $("graficas").hidden=false;
    new ResizeObserver(()=>{if(!$("recalculo").hidden) charts(report);}).observe($("graficas"));
  } catch {
    $("estado").textContent="No se pudo leer el archivo de 47 registros. Vuelve a cargar la página o descarga el CSV.";
  } finally {loading=false;}
}

$("anterior").onclick=()=>change(-1);
$("siguiente").onclick=()=>change(1);
$("expandir").onclick=()=>{
  $("grande").src=$("captura").src;
  $("grande").alt=$("captura").alt;
  $("ampliacion").showModal();
};
document.addEventListener("keydown",event=>{
  if(event.altKey || event.ctrlKey || event.metaKey || $("ampliacion").open) return;
  if(event.key==="ArrowLeft" || event.key==="ArrowRight") {
    event.preventDefault();
    change(event.key==="ArrowLeft"?-1:1);
  }
});
window.addEventListener("hashchange",event=>{
  display();
  if(new URL(event.oldURL).hash==="#recalculo") window.scrollTo(0,0);
});
display();
