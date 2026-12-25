import {prepararMapa} from "../../impresion.js";
import {loadCatalog, resource} from "../../catalog.js";
import {withEconomy} from "../../economy.js";
import {createMap} from "./map.js";
import {charts} from "./plots.js";

const $ = id => document.getElementById(id);
const format = n => n.toLocaleString("es-MX");
const normalize = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const form = $("consulta");
const params = new URLSearchParams(location.search);
const bounds = {first:"1900-01-20", last:"2025-04-03"};
const themes = {sismos:"Sismos",poblacion:"Población",economia:"Economía",cercania:"Proximidad"};
const batch = 15;
let catalog, overview, detailCities, map, data, currentPage = 0, summary, sorted, byState;
let view = Object.hasOwn(themes,params.get("view")) ? params.get("view") : "sismos";
let mode = ["heat","density","circles"].includes(params.get("mode")) ? params.get("mode") : "points";

function el(tag, value, container) {
  const node=document.createElement(tag);
  if (value!==null) node.textContent=value;
  container.append(node);
  return node;
}

function download(filename, rows) {
  const escape = v => {
    let value=String(v??"");
    if (typeof v==="string" && /^[=+@\-\t\r]/.test(value)) value="'"+value;
    return '"'+value.replaceAll('"','""')+'"';
  };
  const parts=["\ufeff"];
  let block=[];
  for(const row of rows) {
    block.push(row.map(escape).join(","));
    if(block.length===10000) {
      parts.push(block.join("\r\n")+"\r\n");
      block=[];
    }
  }
  parts.push(block.join("\r\n"));
  const link=document.createElement("a");
  link.href=URL.createObjectURL(new Blob(parts,{type:"text/csv;charset=utf-8"}));
  link.download=filename;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

function range(filter) {
  const last=filter.calendar==="date" ? bounds.last : bounds.utcLast;
  if(filter.year==="custom") {
    if(!filter.start || !filter.end || filter.start>filter.end) throw Error("Revisa el orden de las fechas.");
    if(filter.start<bounds.first || filter.end>last) throw Error("El catálogo en este calendario abarca del "+bounds.first+" al "+last+".");
    return [filter.start,filter.end];
  }
  if (filter.year==="all") return [bounds.first,last];
  const start=filter.year+"-01-01", end=filter.year+"-12-31";
  return [start<bounds.first ? bounds.first : start,end>last ? last : end];
}

function byDistance(cities,events,radius) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("../../nearby.js",import.meta.url),{type:"module"});
    const coords=new Float64Array(events.length*2);
    const places=new Float64Array(cities.length*3);
    events.forEach((e,i)=>{coords[2*i]=e.lat;coords[2*i+1]=e.lon;});
    cities.forEach((c,i)=>{places[3*i]=c.lat;places[3*i+1]=c.lon;places[3*i+2]=c.pop;});
    worker.onmessage=e=>{worker.terminate();resolve(e.data);};
    worker.onerror=()=>{worker.terminate();reject(Error("No se pudo calcular la proximidad. Recarga la página."));};
    worker.postMessage({events:coords,cities:places,radius},[coords.buffer,places.buffer]);
  });
}

function isValid(e, f, from, to, ids) {
  const day=e[f.calendar];
  return day>=from && day<=to && (!f.state && !Number(f.pbt2018) || ids.has(e.state))
    && (f.min==="" || e.mag>=+f.min) && (f.max==="" || e.mag<=+f.max)
    && (f.shallow==="" || e.depth>=+f.shallow) && (f.deep==="" || e.depth<=+f.deep);
}

async function compute(f) {
  const [from,to]=range(f);
  if(f.min!=="" && f.max!=="" && +f.min>+f.max) throw Error("La magnitud mínima debe ser menor o igual a la máxima.");
  if(f.shallow!=="" && f.deep!=="" && +f.shallow>+f.deep) throw Error("Revisa el intervalo de profundidades.");
  const stateIds=new Set(catalog.states.filter(s=>(!f.state||f.state===s.id)&&s.production>=+f.pbt2018).map(s=>s.id));
  const query=normalize(f.place);
  const minPop=Number(f.pop);
  if(minPop<2500 && !detailCities) {
    $("status").textContent="Consultando las localidades pequeñas del Censo 2020…";
    detailCities=await (await resource("localities.json.gz",true)).json();
  }
  const source=minPop<2500 ? detailCities : overview;
  // El estado de referencia del SSN restringe los sismos. El radio puede cruzar límites estatales.
  const cities=source.filter(c=>c.pop>=minPop && (!query || normalize(c.name).includes(query)));
  const filtered=catalog.events.filter(e=>isValid(e,f,from,to,stateIds));
  $("status").textContent="Calculando distancias a las localidades censales…";
  const {hits,near}=await byDistance(cities,filtered,Number(f.radius));
  const events=[],perState=new Map();
  let strongest=null, covered=0, population=0;
  filtered.forEach((e,i)=>{
    if(query && !near[i]) return;
    e.near=near[i];
    events.push(e);
    if(!strongest || e.mag>strongest.mag) strongest=e;
    perState.set(e.state,(perState.get(e.state)||0)+1);
  });
  cities.forEach((city,i)=>{if(hits[i]) {population+=city.pop;covered++;}});
  return {events,cities,filter:f,hits,from,to,strongest,population,covered,perState,stateIds};
}

function updateUrl() {
  const query=new URLSearchParams();
  for (const [name,value] of Object.entries(data.filter)) {
    if (["start","end"].includes(name) && data.filter.year!=="custom") continue;
    if (value!=="") query.set(name,value);
  }
  if (data.filter.min==="") query.set("min","");
  if (data.filter.pop==="") query.set("pop","0");
  query.set("view",view);
  query.set("mode",mode);
  query.set("cities",$("townLayer").checked ? "1":"0");
  history.replaceState(null,"","?"+query+location.hash);
}

function showMetrics() {
  const {events,perState,filter:f,strongest}=data;
  const active=Array.from(perState).filter(([id])=>id).sort((a,b)=>b[1]-a[1])[0];
  $("metrics").replaceChildren();
  function metric(label, value, detail) {
    const item=el("div",null,$("metrics"));
    el("span",label,item);el("strong",value,item);el("small",detail,item);
  }
  metric("Sismos",format(events.length),data.from+" a "+data.to);
  metric("Magnitud máxima",strongest ? "M "+strongest.mag.toFixed(1) : "—",strongest ? strongest[f.calendar]+" · "+strongest.ref : "Sin coincidencias");
  metric("Mayor frecuencia",active ? byState.get(active[0]).name : "—",active ? format(active[1])+" referencias" : "Sin entidad identificada");
  metric("Población cercana · 2020",format(data.population),format(data.covered)+(data.covered===1?" localidad única a ≤ ":" localidades únicas a ≤ ")+f.radius+" km");
  const criteria=[f.calendar==="utc"?"Fecha UTC revisada":"Fecha local",f.min!==""?"M ≥ "+f.min:"Todas las magnitudes"];
  if(f.max!=="") criteria.push("M ≤ "+f.max);
  if(f.shallow!=="") criteria.push("Profundidad ≥ "+f.shallow+" km");
  if(f.deep!=="") criteria.push("Profundidad ≤ "+f.deep+" km");
  if(f.state) criteria.push("Referencia del SSN en "+byState.get(f.state).name);
  if(+f.pbt2018>0) criteria.push("Producción bruta estatal de 2018 ≥ "+format(+f.pbt2018)+" miles de pesos");
  if(f.place) criteria.push("Cerca de «"+f.place+"»");
  criteria.push("Localidades de ≥ "+format(+f.pop)+(+f.pop===1?" habitante":" habitantes"), "Radio de "+f.radius+" km");
  if(perState.has("")) criteria.push(format(perState.get(""))+" sismos sin entidad de referencia");
  $("scope").textContent=criteria.join(" · ");
  $("method").textContent="Se suma una sola vez la población de cada localidad seleccionada dentro de "+f.radius+
    " km de algún epicentro, aunque esté en otra entidad. La entidad y la producción filtran los sismos por su referencia del SSN. La gráfica por evento puede incluir la misma localidad varias veces. Se usan distancias de círculo máximo al punto censal y población de 2020, incluso para sismos de otros años. La cercanía no demuestra daños.";
}

function themeReport() {
  const panel=$("territory");
  panel.hidden=view==="sismos";
  if(panel.hidden) return;
  panel.replaceChildren();
  const proximity=view==="cercania", pop=view==="poblacion";
  el("h3",proximity?"Localidades dentro del radio":pop?"Censo de Población y Vivienda 2020":"Actividad económica de 2018 · INEGI",panel);
  const note=proximity ? "El círculo destaca el evento seleccionado, inicialmente el de mayor magnitud. La tabla cubre toda la selección y muestra las 100 localidades más pobladas dentro del radio. El CSV incluye la lista completa y marca cada coincidencia." :
    pop?"Totales estatales del INEGI. La población de la entidad y la población cercana a los epicentros son medidas distintas.":
    "Censos Económicos 2019, cuadro 11.5. Totales del sector privado y paraestatal en miles de pesos de 2018. El año seleccionado se aplica a los sismos. Las cifras económicas no miden pérdidas por sismo. Cada entidad enlaza con su fuente.";
  el("p",note,panel);
  const cols=proximity?["Localidad","Municipio","Entidad","Habitantes 2020"]:pop?["Entidad","Habitantes","Mujeres","Hombres","Sismos de referencia"]:["Entidad","Producción bruta total","Consumo intermedio","Valor agregado censal bruto","Sismos de referencia"];
  const table=el("table",null,panel), head=el("tr",null,el("thead",null,table));
  cols.forEach(c=>el("th",c,head).scope="col");
  const body=el("tbody",null,table);
  const rows=proximity ? data.cities.filter((c,i)=>data.hits[i]).sort((a,b)=>b.pop-a.pop).slice(0,100)
    .map(c=>[c.name,c.mun,byState.get(c.state).name,c.pop])
    : catalog.states.filter(s=>data.stateIds.has(s.id)).sort((a,b)=>pop?b.pop-a.pop:b.production-a.production)
    .map(s=>[pop?s.name:s,...(pop?[s.pop,s.female,s.male]:[s.production,s.intermediate,s.added]),data.perState.get(s.id)||0]);
  for (const row of rows) {
    const tr=el("tr",null,body);
    row.forEach(c=>{
      if(typeof c==="object") {
        const link=el("a",c.name,el("td",null,tr));
        link.href=c.source;
      } else el("td",typeof c==="number"?format(c):c,tr);
    });
  }
  if(!rows.length) el("p","Sin resultados para estos criterios.",panel);
}

function renderMap(recenter=false) {
  const state=byState.get(data.filter.state);
  $("view-title").textContent=themes[view]+(state?" · Referencia del SSN en "+state.name:" en México")+
    (view==="economia"?" · 2018":view==="poblacion"?" · 2020":"");
  $("townCount").textContent=view==="cercania" ? format(data.covered)+" localidades cercanas" :
    format(data.cities.length)+" localidades de México ≥ "+format(+data.filter.pop)+" hab.";
  for(const button of document.querySelectorAll("[data-view]")) button.setAttribute("aria-pressed",button.dataset.view===view);
  for(const button of document.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed",button.dataset.mode===mode);
  map.update(data,view,mode,recenter);
  themeReport();
  updateUrl();
}

function tablePage() {
  $("results").replaceChildren();
  const start=currentPage*batch, end=Math.min(start+batch,sorted.length);
  $("range").textContent=sorted.length?format(start+1)+"–"+format(end)+" de "+format(sorted.length):"Sin coincidencias";
  $("prev").disabled=start===0;
  $("next").disabled=end===sorted.length;
  for (const e of sorted.slice(start,end)) {
    const tr=el("tr",null,$("results"));
    for(const value of [e.date,e.utc+" "+e.time,e.mag.toFixed(1),format(e.depth),e.ref,format(e.near)]) el("td",value,tr);
    const btn=el("button","Ver",el("td",null,tr));
    btn.setAttribute("aria-label","Ver sismo "+e.id+" en el mapa");
    btn.onclick=()=>{
      view="cercania";mode="points";
      renderMap();map.select(e);
      $("map").scrollIntoView({block:"center"});
    };
  }
}

function sortTable() {
  const cmp={mag:(a,b)=>b.mag-a.mag,depth:(a,b)=>b.depth-a.depth,
    old:(a,b)=>a.utc.localeCompare(b.utc)||a.time.localeCompare(b.time),
    recent:(a,b)=>b.utc.localeCompare(a.utc)||b.time.localeCompare(a.time)};
  sorted=data.events.slice().sort(cmp[$("sort").value]);
  currentPage=0;
  tablePage();
}

let validReport=false;
function allowResults(enabled) {
  for(const id of ["share","print","exportReport","exportCities","exportEvents","sort"]) $(id).disabled=!enabled;
}
function setBusy(busy) {
  $("inputs").disabled=busy;
  $("example").disabled=busy;
  allowResults(!busy && validReport);
}

async function apply() {
  if($("inputs").disabled) return;
  validReport=false;
  allowResults(false);
  if(!form.reportValidity()) return;
  const filters=Object.fromEntries(new FormData(form));
  setBusy(true);
  $("error").textContent="";
  try {
    data=await compute(filters);
    showMetrics();renderMap(true);sortTable();summary=charts(data);
    validReport=true;
    if(!data.events.length) $("error").textContent="Sin sismos para esta selección. Prueba otro periodo o amplía los filtros.";
  } catch(err) {
    $("error").textContent=err.message+(data?" Se conservan los resultados anteriores. Corrige los filtros para imprimir o exportar.":"");
  } finally {
    $("status").textContent="";
    setBusy(false);
  }
}

function bind() {
  function dates() {
    $("dates").hidden=$("year").value!=="custom";
    for(const id of ["start","end"]) {
      $(id).disabled=$("dates").hidden;
      $(id).max=$("calendar").value==="date" ? bounds.last : bounds.utcLast;
    }
  }
  $("year").onchange=$("calendar").onchange=dates;
  dates();
  form.addEventListener("invalid",e=>{
    validReport=false;
    allowResults(false);
    if($("more").contains(e.target)) $("more").open=true;
    $("error").textContent=(e.target.type==="date"?"Revisa el intervalo. Última fecha disponible en este calendario "+$("end").max+".":"Revisa los filtros.")+(data?" Los resultados visibles corresponden a la consulta anterior.":"");
  },true);
  form.addEventListener("input",()=>{validReport=false;allowResults(false);});
  form.onsubmit=e=>{e.preventDefault();apply();};
  function reset(example) {
    form.reset();
    $("more").open=false;
    $("dates").hidden=true;
    $("townLayer").checked=true;
    $("tiles").checked=false;
    $("tiles").onchange();
    $("year").value=example?"2017":"2024";
    dates();
    $("legacyPbt").hidden=true;
    $("state").value=example?"14":"";
    $("min").value=example?"":"4";
    view="sismos";mode="points";
    apply();
  }
  form.querySelector("[type=reset]").onclick=e=>{e.preventDefault();reset(false);};
  $("example").onclick=()=>reset(true);
  $("share").onclick=async()=>{
    try {
      await navigator.clipboard.writeText(location.href);
      $("share").textContent="Enlace copiado";
      setTimeout(()=>{$("share").textContent="Copiar enlace";},2400);
    } catch {window.prompt("Enlace a esta consulta",location.href);}
  };
  $("print").onclick=()=>window.print();
  $("townLayer").addEventListener("change",()=>{if(data) updateUrl();});
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{
    if(!data) return;
    view=b.dataset.view;
    if(view==="cercania") mode="points";
    renderMap(view==="cercania");
  });
  document.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{
    if (!data) return;
    mode=b.dataset.mode;renderMap();
  });
  $("sort").onchange=sortTable;
  $("prev").onclick=()=>{currentPage--;tablePage();};
  $("next").onclick=()=>{currentPage++;tablePage();};
  $("exportEvents").onclick=()=>download("sismos.csv",(function*(){
    yield ["id","fecha_local","fecha_utc_reconstruida","fecha_utc_revisada","ambiguedad_resuelta_ssn","hora_utc","magnitud","latitud","longitud","profundidad_km","referencia","entidad_referencia_ssn","poblacion_cercana_2020","radio_km","min_habitantes"];
    for(const e of sorted) yield [e.id,e.date,e.estimatedUtc??e.utc,e.utc,e.estimatedUtc?"sí":"",e.time,e.mag,e.lat,e.lon,e.depth,e.ref,byState.get(e.state)?.name,e.near,+data.filter.radius,+data.filter.pop];
  })());
  $("exportCities").onclick=()=>download("localidades.csv",(function*(){
    yield ["localidad","municipio","entidad","latitud","longitud","poblacion_2020","dentro_del_radio","radio_km"];
    for(const [i,c] of data.cities.entries()) yield [c.name,c.mun,byState.get(c.state).name,c.lat,c.lon,c.pop,data.hits[i],+data.filter.radius];
  })());
  $("exportReport").onclick=()=>download("reporte.csv",[
    ["Consulta",location.href],["Desde",data.from],["Hasta",data.to],["Total",data.events.length],
    ["Población cercana única de 2020",data.population],["Localidades cercanas",data.covered],
    ["Filtros",$("scope").textContent],["Criterio de proximidad",$("method").textContent],
    ["Intervalo de magnitud de 0.5","Sismos"],...summary.frequency,
    [$("periodTitle").textContent,"Sismos"],...summary.counts,
    ["Economía","INEGI · Censos Económicos 2019 · Cuadro 11.5 · Sector privado y paraestatal · 2018 · Miles de pesos"],
    ["Entidad de referencia del SSN","Sismos","Habitantes 2020","Producción bruta total (miles de pesos de 2018)","Consumo intermedio (miles de pesos de 2018)","Valor agregado censal bruto (miles de pesos de 2018)","CVE_ENT","Fuente INEGI"],
    ...catalog.states.filter(s=>data.stateIds.has(s.id)).map(s=>[s.name,data.perState.get(s.id)||0,s.pop,s.production,s.intermediate,s.added,s.id,s.source]),
    ["Referencia sin resolver",data.perState.get("")||0]
  ]);
  new ResizeObserver(()=>{if(data) charts(data);}).observe($("hist").parentElement);
}

async function init() {
  prepararMapa(".mapwrap");
  setBusy(true);
  const [geo,places,folds,loaded]=await Promise.all([resource("mexico.json"),resource("localities.json"),resource("utc-folds.json"),
    loadCatalog(r=>{$("status").textContent="Leyendo catálogo · "+Math.round(r*100)+" %";})]);
  catalog=loaded;
  catalog.states=withEconomy(catalog.states);
  overview=places;
  // Apply the dated SSN reference only in the atlas. The laboratory measures
  // the original reconstruction method without leaking the reference into it.
  for (const e of catalog.events) {
    if (!Object.hasOwn(folds,e.id)) continue;
    e.estimatedUtc=e.utc;
    e.utc=folds[e.id];
  }
  byState=new Map(catalog.states.map(s=>[s.id,s]));
  bounds.utcLast=catalog.events.reduce((v,e)=>e.utc>v?e.utc:v,bounds.last);
  map=createMap(geo,catalog.states);
  for (const state of catalog.states) $("state").add(new Option(state.name,state.id));
  for(let year=2025;year>=1900;year--) $("year").add(new Option(year===2025?"2025 · hasta abril":String(year),String(year)));
  $("year").value="2024";
  $("townLayer").checked=params.get("cities")!=="0";
  for (const input of form.querySelectorAll("[name]")) {
    if(!params.has(input.name)) continue;
    const v=params.get(input.name);
    if(input.options && ![...input.options].some(o=>o.value===v)) continue;
    input.value=v;
  }
  $("dates").hidden=$("year").value!=="custom";
  $("legacyPbt").hidden=!params.has("pbt");
  $("more").open=!!(params.has("pbt")||$("pbt2018").value||$("place").value||$("pop").value!=="50000"||$("radius").value!=="50");
  for(const c of overview.slice(0,550)) $("towns").append(new Option(c.mun+" · "+byState.get(c.state).name,c.name));
  bind();
  setBusy(false);
  await apply();
  if(location.hash && ["#atlas","#reporte","#catalogo","#figuras"].includes(location.hash)) $(location.hash.slice(1)).scrollIntoView();
}

init().catch(err=>{
  $("status").textContent="No se pudo cargar el atlas. "+err.message+" · Recarga la página en un navegador actualizado.";
});
