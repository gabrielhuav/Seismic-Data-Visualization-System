import {prepararMapa} from "./impresion.js";
import {loadCatalog, resource} from "./catalog.js";
import {createMap} from "./map.js";
import {withEconomy} from "./economy.js";
import {charts} from "./plots.js";

const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString("es-MX");
const normalize=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").trim().toLowerCase();
const local=day=>day.split("-").reverse().join("/");
const names={inicio:"Inicio",sismos:"Sismos",poblacion:"Población",economia:"Economía",riesgo:"Proximidad"};
const defaults={
  sismos:{year:"2024",min:"2"},poblacion:{year:"2017",min:"5"},
  economia:{year:"2024",min:"2"},riesgo:{year:"2017",min:"5",impact:"0"}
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
  const stateIds=new Set(states.filter(s=>(!f.state||f.state===s.id) && s.production>=+f.pbt2018).map(s=>s.id));
  const text=normalize(f.place);
  const cities=(Number(f.pop)<2500?allTowns:overview).filter(c=>c.pop>=+f.pop &&
    (!text || normalize(c.name).includes(text)));
  const eligible=catalog.events.filter(e=>e.date>=from && e.date<=to &&
    ((!f.state && !Number(f.pbt2018)) || stateIds.has(e.state)) &&
    (f.min==="" || e.mag>=+f.min) && (f.max==="" || e.mag<=+f.max) &&
    (f.shallow==="" || e.depth>=+f.shallow) && (f.deep==="" || e.depth<=+f.deep));
  let denominator=eligible.length;
  if(f.impact==="1" && text) {
    const candidates=await byDistance(cities,eligible,Number(f.radius));
    if(run!==generation) return;
    denominator=candidates.near.reduce((n,p)=>n+Number(p>0),0);
  }
  const filtered=f.impact==="1"?eligible.filter(e=>Number.isFinite(impacts[e.id])):eligible;
  status("Calculando la población cercana…");
  const {hits,near}=await byDistance(cities,filtered,Number(f.radius));
  if(run!==generation) return;
  const events=[],perState=new Map();
  let strongest=null, covered=0, population=0;
  filtered.forEach((e,i)=>{
    if(text && !near[i]) return;
    e.near=near[i];
    events.push(e);
    if(!strongest || e.mag>strongest.mag) strongest=e;
    perState.set(e.state,(perState.get(e.state)||0)+1);
  });
  cities.forEach((town,i)=>{if(hits[i]) {population+=town.pop;covered++;}});
  return {events,cities,filter:f,hits,from,to,strongest,population,covered,perState,stateIds,denominator};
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
    card("Más referencias del SSN",leading?.name || "—",leading?fmt(active[1])+" sismos con referencia en la entidad":"Sin entidad identificada");
  } else if(page==="economia") {
    const selected=states.filter(s=>d.stateIds.has(s.id));
    const group=selected.length===1?"1 entidad seleccionada":selected.length+" entidades seleccionadas";
    const total=key=>fmt(selected.reduce((sum,s)=>sum+s[key],0));
    card("Producción bruta total",selected.length?total("production"):"—",
      "Miles de pesos de 2018 · "+group);
    card("Valor agregado censal bruto",selected.length?total("added"):"—",
      "Miles de pesos de 2018 · sector privado y paraestatal");
  } else {
    card("Residentes en localidades cercanas",fmt(d.population),
      "Censo 2020 · "+fmt(d.covered)+(d.covered===1?" localidad única a ≤ ":" localidades únicas a ≤ ")+f.radius+" km");
    highest();
  }
  const scope=[f.fecha?local(f.fecha):local(d.from)+" – "+local(d.to),f.min===""?"Todas las magnitudes":"M ≥ "+f.min];
  if(f.max!=="") scope.push("M ≤ "+f.max);
  if(f.state) scope.push(states.find(s=>s.id===f.state)?.name);
  if(f.place) scope.push("Localidad «"+f.place+"»");
  if(f.shallow!=="") scope.push("Profundidad ≥ "+f.shallow+" km");
  if(f.deep!=="") scope.push("Profundidad ≤ "+f.deep+" km");
  if(f.pbt2018!=="") scope.push("Producción 2018 ≥ "+fmt(+f.pbt2018)+" miles de pesos");
  if(f.impact==="1") scope.push("Archivo histórico · "+fmt(d.events.length)+" de "+fmt(d.denominator));
  if(d.perState.get("")) scope.push(fmt(d.perState.get(""))+" sin entidad de referencia");
  $("tituloInforme").textContent="Cuando México tiembla · "+names[page];
  $("tituloInforme").hidden=false;
  $("scope").textContent="Fecha local · "+scope.join(" · ");
  $("comparar").hidden=page!=="riesgo";
  if(page==="riesgo") {
    const alt={...f,impact:f.impact==="1"?"0":"1"};
    $("otroCorte").href="?"+query(alt)+"#reporte";
    $("otroCorte").textContent=f.impact==="1"?"Incluir los "+fmt(d.denominator)+" sismos que cumplen los filtros":"Comparar con la selección del archivo histórico";
  }
  const note=$("contexto");
  note.hidden=false;
  const archive=f.impact==="1"?"Archivo histórico · "+fmt(d.events.length)+" de "+fmt(d.denominator)+" sismos. Desmarca la casilla para incluir todos los sismos que cumplen los demás filtros. ":"";
  const minimum=fmt(+f.pop)+(+f.pop===1?" habitante":" habitantes");
  const reference="La distancia usa el punto censal de cada localidad, incluso al otro lado de un límite estatal. Cero residentes indica que ninguna localidad cumple los filtros.";
  note.textContent=page==="economia"
    ?"INEGI · Censos Económicos 2019 · Actividad de 2018 en miles de pesos. El mapa y las cifras económicas cubren las entidades seleccionadas, incluso sin sismos. El año y la magnitud solo cambian el recuento sísmico y sus gráficas."
    :page==="sismos"?"La entidad corresponde a la referencia del SSN. Los grupos indican cantidad de sismos. El color del epicentro individual indica magnitud."
    :archive+"Censo 2020 · "+minimum+" como mínimo por localidad · Radio de "+f.radius+" km. La proximidad no mide daños ni intensidad.";
  $("method").textContent=archive+"La población corresponde al Censo 2020. Se suma una sola vez cada localidad de al menos "+minimum+" a ≤ "+f.radius+" km de algún epicentro. En la gráfica por evento puede repetirse. "+reference+" La cercanía no estima afectación."+
    (page==="economia"?" Las sumas económicas cuentan cada entidad una vez y no son pérdidas por sismo.":"")+
    (f.year==="2025" || f.year==="1900" ? " El año seleccionado tiene cobertura parcial.":"")+
    (f.year==="all"?" Los cambios en la red de registro y los años parciales limitan las comparaciones.":"");
  $("original").hidden=!(f.impact==="1"&&f.year==="2017"&&+f.min===5&&d.events.length===47);
}

function nearbyTable(d) {
  const panel=$("lugares"), box=$("censal");
  panel.hidden=page!=="poblacion" && page!=="riesgo";
  box.replaceChildren();
  $("csvLocal").onclick=null;
  if(panel.hidden) return;
  const cities=d.cities.filter((_,i)=>d.hits[i]);
  const names=new Map(states.map(s=>[s.id,s.name]));
  $("lugaresTitle").textContent="Localidades incluidas en la suma · "+fmt(cities.length);
  $("csvLocal").hidden=!cities.length;
  if(!cities.length) {
    el("p",box,"Sin localidades que cumplan el umbral y el radio. Prueba con un mínimo de 1 habitante.");
    return;
  }
  if(cities.length>100) el("p",box,"Se muestran las 100 más pobladas. El CSV incluye todas.");
  const table=el("table",box), head=el("tr",el("thead",table));
  const cols=["Localidad","Municipio","Entidad","Habitantes 2020"];
  cols.forEach(c=>el("th",head,c).scope="col");
  const body=el("tbody",table);
  for(const c of cities.slice(0,100)) {
    const row=el("tr",body);
    for(const v of [c.name,c.mun,names.get(c.state),fmt(c.pop)]) el("td",row,v);
  }
  $("csvLocal").onclick=()=>{
    const quote=v=>{
      let text=String(v);
      if(typeof v==="string" && /^[=+@\t\r-]/.test(text)) text="'"+text;
      return '"'+text.replaceAll('"','""')+'"';
    };
    const lines=[[...cols,"Latitud","Longitud","Radio km","Mínimo de habitantes","Consulta"].join(",")];
    const address=location.href;
    for(const c of cities) lines.push([c.name,c.mun,names.get(c.state),c.pop,c.lat,c.lon,d.filter.radius,d.filter.pop,address].map(quote).join(","));
    const url=URL.createObjectURL(new Blob(["\ufeff",lines.join("\r\n")],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");
    a.href=url;
    a.download="localidades-cercanas.csv";
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  };
}

function territory(d) {
  const pop=page==="poblacion";
  const panel=$("territory");
  panel.hidden=!pop&&page!=="economia";
  const content=$("territoryData");
  content.replaceChildren();
  if(panel.hidden) return;
  panel.open=true;
  if(!d.stateIds.size) {
    $("territoryTitle").textContent="Ninguna entidad cumple los criterios seleccionados";
    el("p",content,"Revisa la entidad y el umbral de producción de 2018.");
    return;
  }
  $("territoryTitle").textContent=pop?"Población de las entidades · Censo 2020":"Censos Económicos 2019 · Miles de pesos de 2018";
  el("p",content,pop?"Los totales estatales incluyen todas las localidades de la entidad.":"INEGI · Cuadros 11.5 del sector privado y paraestatal. El enlace de cada entidad abre el tabulado original. Puede haber diferencias de redondeo.");
  if(!pop) {
    const link=el("a",content,"Descargar las 32 entidades y sus fuentes · CSV");
    link.href="./data/economia_ce2019.csv";
    link.download="economia_ce2019.csv";
  }
  const table=el("table",content);
  const header=el("tr",el("thead",table));
  const columns=pop?["Entidad","Habitantes","Mujeres","Hombres","Sismos"]:["Entidad","Producción bruta total","Consumo intermedio","Valor agregado censal bruto","Sismos de referencia"];
  columns.forEach(t=>el("th",header,t).scope="col");
  const tbody=el("tbody",table);
  for(const s of states) {
    if(!d.stateIds.has(s.id)) continue;
    const row=el("tr",tbody);
    const values=pop?[s.pop,s.female,s.male]:[s.production,s.intermediate,s.added];
    const label=el("td",row);
    if(pop) label.textContent=s.name;
    else el("a",label,s.name).href=s.source;
    for(const n of [...values,d.perState.get(s.id)||0]) el("td",row,fmt(n));
  }
}

function query(f) {
  const q=new URLSearchParams({view:page,year:f.year,min:f.min});
  for(const key of ["fecha","state","shallow","deep","max","place","pbt2018"]) if(f[key]) q.set(key,f[key]);
  if(f.pop!=="50000") q.set("pop",f.pop);
  if(f.radius!=="50") q.set("radius",f.radius);
  if(page==="riesgo") q.set("impact",f.impact);
  if(page==="poblacion" && f.palette!=="near") q.set("palette",f.palette);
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
  if(page==="poblacion") q.set("view","cercania");
  if(q.has("towns")) {q.delete("towns");q.set("cities","1");}
  if(page==="riesgo") q.set("view","cercania");
  $("advanced").textContent=f.impact==="1" ? "Abrir en el laboratorio sin la restricción histórica" : "Abrir esta consulta en el laboratorio";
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
  $("print").disabled=$("csvLocal").disabled=true;
  problem();
  try {
    const f=settings();
    lock(true);
    status("Consultando el catálogo de sismos…");
    const next=await compute(f,run);
    if(!next || run!==generation) return;
    data=next;
    $("informe").hidden=false;
    for(const id of ["metrics","reporte","scope","detail","method","advanced","print"]) $(id).hidden=false;
    map.update(data,page==="riesgo"?"cercania":page,mode,true);
    showMetrics(data);
    territory(data);
    nearbyTable(data);
    charts(data);
    linkAdvanced(f);
    if(write) $("legado").hidden=true;
    if(write) history.pushState(null,"","?"+query(f)+(report?"#reporte":""));
    if(!data.events.length) problem("Sin sismos para esta consulta. Revisa el periodo, la magnitud, el área y los filtros adicionales."+(f.impact==="1"?" El archivo histórico solo cubre parte del catálogo.":""));
    if(report && data.events.length) $("informe").scrollIntoView();
    else if(write) window.scrollTo(0,0);
  } catch(e) {
    if(run===generation) {
      data=null;map.welcome();$("tituloInforme").hidden=$("comparar").hidden=$("contexto").hidden=true;$("informe").hidden=false;
      for(const id of ["metrics","reporte","territory","lugares","scope","detail","method","original","advanced","print"]) $(id).hidden=true;
      $("personalizar").open=true;
      problem(e.message+" Revisa los filtros o vuelve a intentarlo.");
      $("error").scrollIntoView({block:"center"});
    }
  } finally {
    if(run===generation) {lock(false);status("");$("print").disabled=$("csvLocal").disabled=false;}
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
  $("lugares").open=page==="poblacion";
  $("contexto").hidden=true;
  $("tituloInforme").hidden=$("comparar").hidden=true;
  $("legado").hidden=!q.has("pbt");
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
  map.welcome();
  if(home) return;
  $("print").disabled=$("csvLocal").disabled=false;
  $("dateBox").hidden=!sismos;
  $("yearText").textContent=sismos?"Año":page==="riesgo"?"Año de Análisis":"Año de sismos:";
  $("magText").textContent=sismos||page==="riesgo"?"Magnitud Mínima":"Magnitud Mínima:";
  $("impactBox").hidden=page!=="riesgo";
  for(const [key,view] of [["econBox","economia"],["radiusBox","riesgo"]]) {
    if(page===view || (page==="poblacion" && key==="radiusBox")) $("inputs").insertBefore($(key),$("impactBox"));
    else $("extra").append($(key));
  }
  if(page==="poblacion") $("inputs").insertBefore($("popBox"),$("impactBox"));
  else $("extra").append($("popBox"));
  const preset=defaults[page];
  for(const control of form.elements) {
    const key=control.name;
    if(!key || control.type==="checkbox") continue;
    const value=q.get(key)??preset[key];
    if(value==null) continue;
    if(control.options && !Array.from(control.options).some(o=>o.value===value)) {
      problem("El enlace contiene una opción desconocida. Selecciona los filtros y vuelve a consultar.");
      $("personalizar").open=true;
      $("informe").hidden=false;
      for(const id of ["metrics","reporte","territory","lugares","scope","detail","method","original","advanced","print"]) $(id).hidden=true;
      return;
    }
    control.value=value;
  }
  $("impact").checked=page==="riesgo" && (q.get("impact")??preset.impact)==="1";
  if(!sismos) $("fecha").value="";
  if($("fecha").value) $("year").value=$("fecha").value.slice(0,4);
  $("personalizar").open=Array.from($("extra").querySelectorAll("[name]")).some(c=>q.has(c.name));
  if(!form.checkValidity()) {
    $("informe").hidden=false;
    for(const id of ["metrics","reporte","territory","lugares","scope","detail","method","original","advanced","print"]) $(id).hidden=true;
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
  prepararMapa("#map");
  const [geometry,entities]=await Promise.all([resource("mexico.json"),resource("states.json")]);
  states=withEconomy(entities);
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
  // Varios controles pertenecen al formulario mediante el atributo form.
  document.addEventListener("invalid",e=>{
    if(e.target.form!==form) return;
    $("print").disabled=$("csvLocal").disabled=true;
    if($("extra").contains(e.target)) $("personalizar").open=true;
    problem("Revisa los filtros antes de imprimir o descargar."+(data?" El reporte visible corresponde a la consulta anterior.":""));
  },true);
  document.addEventListener("input",e=>{
    if(e.target.form!==form || ["palette","townLayer"].includes(e.target.id)) return;
    $("print").disabled=$("csvLocal").disabled=true;
  });
  form.onsubmit=e=>{
    e.preventDefault();
    apply({write:true,report:!!e.submitter?.closest("#personalizar")});
  };
  $("palette").onchange=()=>{
    if(page!=="poblacion" || !data) return;
    data.filter.palette=$("palette").value;
    map.update(data,page,mode,true);
    linkAdvanced(data.filter);
    history.replaceState(null,"","?"+query(data.filter)+location.hash);
  };
  $("clear").onclick=()=>navigate("?view="+page);
  const previous=new Map();
  window.addEventListener("beforeprint",()=>{
    for(const panel of [$("territory"),$("lugares")]) {
      if(panel.hidden || previous.has(panel)) continue;
      previous.set(panel,panel.open);
      panel.open=true;
    }
  });
  window.addEventListener("afterprint",()=>{
    for(const [panel,opened] of previous) panel.open=opened;
    previous.clear();
  });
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
