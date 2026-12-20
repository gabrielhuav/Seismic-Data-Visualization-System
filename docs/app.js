import {loadCatalog, resource} from "./catalog.js";
import {createMap} from "./map.js";
import {charts} from "./plots.js";

const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString("es-MX");
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
const local=day=>day.split("-").reverse().join("/");
const names={inicio:"Inicio",sismos:"Sismos",poblacion:"Población",economia:"Economía",riesgo:"Riesgo"};
const defaults={
  sismos:{year:"2024",min:"2"},poblacion:{year:"2017",min:"5"},
  economia:{year:"2024",min:"2"},riesgo:{year:"2017",min:"5",impact:"1"}
};
const form=$("consulta");
let page="inicio", mode="points", generation=0;
let states, map, data, overview, allTowns, impacts, catalogPromise;
const calStart="1900-01-20", calEnd="2025-04-03";

function el(tag,parent,label) {
  const item=document.createElement(tag);
  if(label!=null) item.textContent=label;
  parent.append(item);
  return item;
}

function status(text) {
  $("status").textContent=text;
}
function problem(message="") {
  $("error").textContent=message;
  $("error").hidden=!message;
}

function loadData() {
  if(!catalogPromise) {
    catalogPromise=Promise.all([
      loadCatalog(progress=>{
        if(page!=="inicio" && !data) status("Cargando sismos · "+Math.round(progress*100)+" %");
      }),
      resource("localities.json"),
      resource("utc-folds.json")
    ]).then(([catalog,towns,folds])=>{
      overview=towns;
      for(const [id,date] of Object.entries(folds)) {
        if(catalog.events[id]?.id!==Number(id)) throw Error("La revisión de fechas no corresponde al catálogo.");
        catalog.events[id].utc=date;
      }
      return catalog;
    }).catch(error=>{catalogPromise=undefined;throw error;});
  }
  return catalogPromise;
}

function range(f) {
  if(f.fecha) return [f.fecha,f.fecha];
  if(f.year==="all") return [calStart,calEnd];
  return [f.year==="1900"?calStart:f.year+"-01-01",f.year==="2025"?calEnd:f.year+"-12-31"];
}

function byDistance(cities,events,radius) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL("nearby.js",import.meta.url),{type:"module"});
    const coords=new Float64Array(events.length*2);
    const places=new Float64Array(cities.length*3);
    events.forEach((e,i)=>{coords[2*i]=e.lat;coords[2*i+1]=e.lon;});
    cities.forEach((c,i)=>{places[3*i]=c.lat;places[3*i+1]=c.lon;places[3*i+2]=c.pop;});
    worker.onmessage=e=>{worker.terminate();resolve(e.data);};
    worker.onerror=()=>{worker.terminate();reject(Error("No se pudo calcular la proximidad. Recarga la página."));};
    worker.postMessage({events:coords,cities:places,radius},[coords.buffer,places.buffer]);
  });
}


function settings() {
  const f=Object.fromEntries(new FormData(form));
  f.calendar="date";
  f.place=f.place.trim();
  f.impact=page==="riesgo" && $("impact").checked ? "1":"0";
  if(page!=="sismos") f.fecha="";
  if(f.min!=="" && f.max!=="" && +f.min>+f.max) throw Error("La magnitud máxima debe ser igual o mayor que la mínima.");
  if(f.shallow!=="" && f.deep!=="" && +f.shallow>+f.deep) throw Error("La profundidad máxima debe ser igual o mayor que la mínima.");
  return f;
}

async function compute(f,run) {
  const [from,to]=range(f);
  const [catalog,indicator,small]=await Promise.all([
    loadData(),
    f.impact==="1"&&!impacts ? resource("impact.bin",true).then(r=>r.json()):null,
    Number(f.pop)<2500&&!allTowns ? resource("localities.json.gz",true).then(r=>r.json()):null
  ]);
  if(run!==generation) return;
  if(indicator) {
    if(indicator.length!==catalog.events.length) throw Error("El indicador económico no corresponde al catálogo.");
    impacts=indicator;
  }
  if(small) allTowns=small;
  const stateIds=new Set(states.filter(s=>(!f.state||f.state===s.id) && s.production>=+f.pbt).map(s=>s.id));
  const text=normalize(f.place);
  const cities=(Number(f.pop)<2500?allTowns:overview).filter(c=>stateIds.has(c.state) && c.pop>=+f.pop &&
    (!text || normalize(c.name).includes(text)));
  const filtered=catalog.events.filter(e=>e.date>=from && e.date<=to &&
    ((!f.state && !f.pbt) || stateIds.has(e.state)) &&
    (f.impact!=="1" || Number.isFinite(impacts[e.id])) &&
    (f.min==="" || e.mag>=+f.min) && (f.max==="" || e.mag<=+f.max) &&
    (f.shallow==="" || e.depth>=+f.shallow) && (f.deep==="" || e.depth<=+f.deep));
  status("Calculando la población cercana…");
  const {hits,near}=await byDistance(cities,filtered,Number(f.radius));
  if(run!==generation) return;
  const events=[],perState=new Map();
  let strongest=null, peak=null, covered=0, population=0;
  filtered.forEach((e,i)=>{
    if(text && !near[i]) return;
    e.near=near[i];
    events.push(e);
    if(!strongest || e.mag>strongest.mag) strongest=e;
    if(f.impact==="1" && (!peak||impacts[e.id]>impacts[peak.id])) peak=e;
    perState.set(e.state,(perState.get(e.state)||0)+1);
  });
  cities.forEach((town,i)=>{if(hits[i]) {population+=town.pop;covered++;}});
  return {events,cities,filter:f,hits,from,to,strongest,peak,population,covered,perState,stateIds};
}

function showMetrics(d) {
  const f=d.filter;
  const active=Array.from(d.perState).filter(([id])=>id).sort((a,b)=>b[1]-a[1])[0];
  const leading=states.find(s=>s.id===active?.[0]);
  const cards=$("metrics");
  cards.replaceChildren();
  function card(label,value,detail) {
    const item=el("div",cards);
    item.className="metric";
    el("h3",item,label);
    el("strong",item,value);
    el("p",item,detail);
  }
  const highest=()=>{
    card("Sismo de Mayor Magnitud",d.strongest?d.strongest.mag.toFixed(1):"—",d.strongest?"Magnitud máxima registrada":"Sin registros");
  };
  card("Total de Sismos",fmt(d.events.length),"Sismos registrados en el período seleccionado");
  if(page==="sismos") {
    highest();
    card("Región más Activa",leading?.name || "—",leading?fmt(active[1])+" sismos con referencia en la entidad":"Sin entidad identificada");
  } else {
    card("Población Potencialmente Afectada",fmt(d.population),
      "Habitantes de "+fmt(d.covered)+" localidades a "+f.radius+" km o menos");
    if(f.impact==="1") {
      card("Sismo con Mayor Impacto",d.peak?d.peak.mag.toFixed(1):"—",
        d.peak?local(d.peak.date)+" · "+d.peak.ref:"Sin registros de impacto");
    } else highest();
  }
  const scope=[names[page],f.fecha?local(f.fecha):local(d.from)+" – "+local(d.to),f.min===""?"Todas las magnitudes":"M ≥ "+f.min];
  if(f.max!=="") scope.push("M ≤ "+f.max);
  if(f.state) scope.push(states.find(s=>s.id===f.state)?.name);
  if(f.place) scope.push("Localidad «"+f.place+"»");
  if(f.shallow!=="") scope.push("Profundidad ≥ "+f.shallow+" km");
  if(f.deep!=="") scope.push("Profundidad ≤ "+f.deep+" km");
  if(f.pbt!=="") scope.push("Producción ≥ "+fmt(+f.pbt));
  if(f.impact==="1") scope.push("Con registro de impacto");
  $("scope").textContent=scope.join(" · ");
  let method="El cálculo usa el Censo 2020 y localidades de al menos "+fmt(+f.pop)+" habitantes. Cuenta cada localidad una vez si queda a "+f.radius+" km o menos de algún epicentro. La cercanía por sí sola no mide daños ni riesgo.";
  if(f.impact==="1") method+=" El mayor impacto corresponde al máximo indicador económico imputado en el almacén. La cifra destacada es la magnitud de ese sismo. Desmarca «Con registro de impacto» para incluir los demás eventos.";
  if(page==="economia") method+=" La producción conserva las unidades del almacén. El año y la unidad del extracto económico requieren confirmación.";
  $("method").textContent="* En la gráfica, «afectada» indica proximidad geográfica. "+method;
  $("original").hidden=!(f.impact==="1"&&f.year==="2017"&&f.min==="5"&&d.events.length===47);
}

function territory(d) {
  const pop=page==="poblacion";
  const panel=$("territory");
  panel.hidden=!pop&&page!=="economia";
  const content=$("territoryData");
  content.replaceChildren();
  if(panel.hidden) return;
  $("territoryTitle").textContent=pop?"Población de las entidades · Censo 2020":"Indicadores económicos por entidad";
  el("p",content,pop?"Los totales estatales incluyen todas las localidades de la entidad.":"Cifras de la dimensión económica. Una fila por entidad.");
  const table=el("table",content);
  const header=el("tr",el("thead",table));
  const columns=pop?["Entidad","Habitantes","Mujeres","Hombres","Sismos"]:["Entidad","Producción bruta","Consumo intermedio","Valor agregado","Sismos"];
  columns.forEach(t=>el("th",header,t).scope="col");
  const tbody=el("tbody",table);
  for(const s of states) {
    if(!d.stateIds.has(s.id)) continue;
    const row=el("tr",tbody);
    const values=pop?[s.pop,s.female,s.male]:[s.production,s.intermediate,s.added];
    el("td",row,s.name);
    for(const n of [...values,d.perState.get(s.id)||0]) el("td",row,fmt(n));
  }
}

function query(f) {
  const q=new URLSearchParams({view:page,year:f.year,min:f.min});
  for(const key of ["fecha","state","shallow","deep","max","place","pbt"]) if(f[key]) q.set(key,f[key]);
  if(f.pop!=="50000") q.set("pop",f.pop);
  if(f.radius!=="50") q.set("radius",f.radius);
  if(page==="riesgo") q.set("impact",f.impact);
  if(page==="poblacion" && f.palette==="text") q.set("palette","text");
  if(page==="sismos" && $("townLayer").checked) q.set("towns","1");
  if(mode!=="points" && page!=="poblacion") q.set("mode",mode);
  return q;
}

function linkAdvanced(f) {
  const q=query(f);
  if(f.fecha) {
    q.set("year","custom");
    q.set("start",f.fecha);
    q.set("end",f.fecha);
    q.delete("fecha");
  }
  q.delete("impact");
  q.delete("palette");
  if(page==="poblacion") q.set("mode","circles");
  if(q.has("towns")) {q.delete("towns");q.set("cities","1");}
  if(page==="riesgo") q.set("view","cercania");
  $("advanced").textContent=f.impact==="1" ? "Consultar el período sin limitar a registros de impacto en el laboratorio" : "Abrir esta consulta en el laboratorio";
  $("advanced").href="./laboratorio/atlas/?"+q;
}

function lock(busy) {
  $("inputs").disabled=busy;
  $("extra").disabled=busy;
  $("palette").disabled=busy;
  for(const btn of document.querySelectorAll("#personalizar button")) btn.disabled=busy;
}

async function apply({report=false,write=false}={}) {
  if(!form.reportValidity()) return;
  const run=++generation;
  problem();
  try {
    const f=settings();
    lock(true);
    status("Consultando el catálogo de sismos…");
    const next=await compute(f,run);
    if(!next || run!==generation) return;
    data=next;
    $("informe").hidden=false;
    map.update(data,page==="riesgo"?"cercania":page,mode,true);
    showMetrics(data);
    territory(data);
    charts(data);
    linkAdvanced(f);
    if(write) history.pushState(null,"","?"+query(f)+(report?"#reporte":""));
    if(!data.events.length) problem("No se encontraron sismos con estos filtros. Amplía el período o reduce la magnitud mínima.");
    if(report && data.events.length) $("informe").scrollIntoView();
    else if(write) window.scrollTo(0,0);
  } catch(e) {
    if(run===generation) {
      problem(e.message+" Revisa los filtros o vuelve a intentarlo.");
      $("error").scrollIntoView({block:"center"});
    }
  } finally {
    if(run===generation) {lock(false);status("");}
  }
}

function startView() {
  const q=new URLSearchParams(location.search);
  // Keep links created by the previous atlas usable at their new location.
  if(location.hash==="#catalogo" || q.get("year")==="custom" || q.get("calendar")==="utc" ||
     q.has("cities") || q.get("mode")==="density") {
    location.replace("./laboratorio/atlas/"+location.search+location.hash);
    return;
  }
  if(location.hash==="#figuras") {
    location.replace("./figuras/");
    return;
  }
  const requested=q.get("view");
  const report=location.hash==="#reporte";
  page=Object.hasOwn(names,requested)?requested:
    requested==="cercania"?"riesgo":q.get("mode")==="circles"?"poblacion":q.size?"sismos":report?"riesgo":"inicio";
  mode=page==="poblacion"?"circles":page==="sismos"&&q.get("mode")==="heat"?"heat":"points";
  generation++;
  data=null;
  status("");
  problem();
  lock(false);
  form.reset();
  $("personalizar").open=false;
  $("territory").open=false;
  document.body.dataset.page=page;
  document.title=names[page]+" · Sistema de Visualización de Sismos";
  for(const a of document.querySelectorAll("nav [data-view]")) {
    if(a.dataset.view===page) a.setAttribute("aria-current","page");
    else a.removeAttribute("aria-current");
  }
  const home=page==="inicio", sismos=page==="sismos";
  $("welcome").hidden=!home;
  $("paletteBar").hidden=page!=="poblacion";
  $("townBox").hidden=!sismos;
  $("townLayer").checked=sismos && q.get("towns")==="1";
  $("consulta").hidden=home;
  $("informe").hidden=true;
  $("detail").textContent="";
  if(home) {map.welcome();return;}
  $("dateBox").hidden=!sismos;
  $("yearText").textContent=sismos?"Año":page==="riesgo"?"Año de Análisis":"Año de sismos:";
  $("magText").textContent=sismos||page==="riesgo"?"Magnitud Mínima":"Magnitud Mínima:";
  $("impactBox").hidden=page!=="riesgo";
  for(const [key,view] of [["econBox","economia"],["radiusBox","riesgo"]]) {
    if(page===view) $("inputs").insertBefore($(key),$("impactBox"));
    else $("extra").append($(key));
  }
  const preset=defaults[page];
  for(const control of form.elements) {
    const key=control.name;
    if(!key || control.type==="checkbox") continue;
    const value=q.get(key)??preset[key];
    if(value==null) continue;
    if(control.options && !Array.from(control.options).some(o=>o.value===value)) continue;
    control.value=value;
  }
  $("impact").checked=page==="riesgo" && (q.get("impact")??preset.impact)==="1";
  if(!sismos) $("fecha").value="";
  if($("fecha").value) $("year").value=$("fecha").value.slice(0,4);
  $("personalizar").open=Array.from($("extra").querySelectorAll("[name]")).some(c=>q.has(c.name));
  if(!form.checkValidity()) {
    $("informe").hidden=false;
    $("personalizar").open=true;
    problem("Esta consulta contiene filtros fuera de rango. Corrígelos y vuelve a filtrar.");
    return;
  }
  apply({report});
}

function navigate(url) {
  history.pushState(null,"",url);
  window.scrollTo(0,0);
  startView();
}

async function init() {
  const [geometry,entities]=await Promise.all([resource("mexico.json"),resource("states.json")]);
  states=entities;
  for(const s of states) $("state").add(new Option(s.name,s.id));
  for(let year=2025;year>=1900;year--) $("year").add(new Option(String(year),String(year)));
  map=createMap(geometry,states);
  for(const link of document.querySelectorAll("a[data-view]")) link.addEventListener("click",e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0) return;
    e.preventDefault();
    navigate(link.href);
  });
  $("townLayer").addEventListener("change",()=>{
    if(page!=="sismos" || !data) return;
    linkAdvanced(data.filter);
    history.replaceState(null,"","?"+query(data.filter)+location.hash);
  });
  $("fecha").onchange=()=>{if($("fecha").value) $("year").value=$("fecha").value.slice(0,4);};
  $("year").onchange=()=>{$("fecha").value="";};
  form.onsubmit=e=>{
    e.preventDefault();
    apply({write:true,report:!!e.submitter?.closest("#personalizar")});
  };
  $("palette").onchange=()=>{
    if(page!=="poblacion" || !data) return;
    data.filter.palette=$("palette").value;
    map.update(data,page,mode,false);
    history.replaceState(null,"","?"+query(data.filter)+location.hash);
  };
  $("clear").onclick=()=>navigate("?view="+page);
  $("print").onclick=()=>window.print();
  window.addEventListener("popstate",startView);
  let lastWidth=0;
  new ResizeObserver(entries=>{
    const width=entries[0].contentRect.width;
    if(data && width>0 && width!==lastWidth) charts(data);
    lastWidth=width;
  }).observe($("reporte"));
  startView();
}
init().catch(e=>{
  status("");
  problem("No se pudo iniciar el visor. "+e.message+". Recarga la página.");
});
