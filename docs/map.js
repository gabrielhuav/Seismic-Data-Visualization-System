// Los puntos estatales usan las posiciones representativas de src/sismos.php.
// Los puntos censales, en cambio, conservan las coordenadas del ITER 2020.
const anchors = {
  "01":[21.8833,-102.2833],"02":[32.6519,-115.4683],"03":[24.1444,-110.3],
  "04":[19.8439,-90.525],"05":[25.426,-100.9958],"06":[19.2452,-103.7247],
  "07":[16.7597,-93.1131],"08":[28.6353,-106.0889],"09":[19.4326,-99.1332],
  "10":[24.0203,-104.6572],"11":[21.019,-101.2574],"12":[17.5506,-99.5005],
  "13":[20.0911,-98.7624],"14":[20.6667,-103.3333],"15":[19.36,-99.63],
  "16":[19.701,-101.1924],"17":[18.9186,-99.2308],"18":[21.5095,-104.8957],
  "19":[25.6751,-100.3185],"20":[17.0732,-96.7266],"21":[19.0434,-98.198],
  "22":[20.5888,-100.3899],"23":[21.1619,-86.8515],"24":[22.1498,-100.9751],
  "25":[24.8042,-107.4318],"26":[29.0892,-110.9613],"27":[17.9869,-92.9303],
  "28":[23.7369,-99.1411],"29":[19.3181,-98.2375],"30":[19.1809,-96.1429],
  "31":[20.9754,-89.6167],"32":[22.7709,-102.5832]
};
const fmt = number => number.toLocaleString("es-MX");
const green="#42b64b", yellow="#ffbf00", red="#ef392b", blue="#2028ec", cyan="#0082b4";
const tone = m => m>=6 ? red : m>=4 ? yellow : green;
// La figura 5 muestra discos verdes incluso con M mínima 5. La paleta de
// la captura y los umbrales del texto impreso se pueden comparar en pantalla.
// El radio aproxima la proporción de los discos de la imagen, sin uso analítico.
const figureTone = m => m>=6 ? "#c92521" : m>5 ? "#f6c400" : "#24ad36";
const haloKm = m => m<5 ? 108*2**(m-5) : 108*(m-4);
const colors = ["#e3efee","#addbd3","#6dbbb1","#278880","#075451"];
const $ = id => document.getElementById(id);
const safe = value => {
  const span=document.createElement("span");
  span.textContent=value;
  return span.innerHTML;
};
const swatch = (color,label) => '<span><i style="background:'+color+'"></i>'+label+'</span>';
const position = p => [p.lat,p.lon];
const rad = Math.PI/180;

// Coordenadas de mundo de Leaflet a zoom 0. Se proyecta una vez por consulta
// para poder reagrupar el catálogo completo al desplazar o acercar la vista.
function project(points) {
  const xy = new Float64Array(points.length*2);
  points.forEach(({lat,lon},i)=>{
    xy[i*2]=(lon+180)*256/360;
    xy[i*2+1]=128*(1-Math.asinh(Math.tan(lat*rad))/Math.PI);
  });
  return xy;
}

function within(city,epicenter,km) {
  const h=Math.sin((city.lat-epicenter.lat)*rad/2)**2 +
    Math.cos(city.lat*rad)*Math.cos(epicenter.lat*rad)*Math.sin((city.lon-epicenter.lon)*rad/2)**2;
  return h<=Math.sin(km/(2*6371.0088))**2;
}

export function createMap(geometry,states) {
  const byId=new Map(states.map(s=>[s.id,s]));
  const sorted=states.map(s=>s.production).sort((a,b)=>a-b);
  const thresholds=[.2,.4,.6,.8].map(q=>sorted[Math.floor(q*sorted.length)]);
  const shapes=new Map();
  const mexico=L.latLngBounds([[12.2,-117.9],[33.6,-86]]);
  const south=L.latLngBounds([[12.2,-107.75],[21.2,-89.9]]);
  const map=L.map("map",{
    minZoom:3,maxZoom:17,zoomSnap:.125,zoomDelta:1,preferCanvas:true,
    attributionControl:false,scrollWheelZoom:false,zoomAnimation:false
  });
  const root=map.getContainer();
  const osm=L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom:17,keepBuffer:1,updateWhenIdle:true
  });
  L.control.attribution({prefix:'<a href="https://leafletjs.com/">Leaflet</a>'})
    .addTo(map).addAttribution('<a href="https://www.inegi.org.mx/">INEGI</a>');
  let tab="inicio",mode="points",data,selection,eventsXY,citiesXY,hits=[];
  let tiled=false,loaded=false,failed=false;
  const offline = () => !loaded;
  const showNearby=()=>tab==="cercania" || (tab==="poblacion" && data?.filter.palette==="near");
  const clusters = () => tab==="sismos" && mode==="points";
  const include = {activity:true,events:true,states:true,towns:false};
  let qualifying = new Set();
  const badges=L.layerGroup().addTo(map);
  const canvas=L.DomUtil.create("canvas","az-ink",map.getPanes().overlayPane);
  const ctx=canvas.getContext("2d");
  const title=L.DomUtil.create("div","az-title",root);
  title.textContent="Sismos y Población en México";
  title.hidden=true;
  const hint=L.tooltip({direction:"top",offset:[0,-8],opacity:.97,className:"az-tip"});

  function control(position,cls) {
    const host=L.DomUtil.create("div",cls);
    L.DomEvent.disableClickPropagation(host);
    L.DomEvent.disableScrollPropagation(host);
    const c=L.control({position});
    c.onAdd=()=>host;
    c.addTo(map);
    host.hidden=true;
    return host;
  }
  const layers=control("topright","az-layers");
  layers.setAttribute("role","group");
  layers.setAttribute("aria-label","Capas del mapa");
  const key=control("bottomright","az-key");
  const back=control("topleft","az-back leaflet-bar");
  const country=L.DomUtil.create("button","",back);
  country.type="button";
  country.title="Ver México completo";
  country.setAttribute("aria-label",country.title);
  country.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6"/><circle cx="12" cy="12" r="3"/></svg>';
  country.onclick=()=>{map.closePopup();fit(true);};
  const fallback=control("bottomleft","az-local");
  const retry=L.DomUtil.create("button","",fallback);
  retry.type="button";
  retry.textContent="Mapa local · Reintentar";
  retry.title="Volver a cargar el fondo de OpenStreetMap";
  retry.onclick=()=>tiles(true);

  function style(feature) {
    const id=feature.properties.id;
    const chosen=data?.filter.state===id;
    const economic=tab==="economia";
    const enabled=data?.stateIds.has(id);
    const visible=offline() || economic || chosen;
    const fill=economic ? enabled ? colors[thresholds.filter(t=>byId.get(id).production>=t).length] : "#e5e8e9"
      : tab==="sismos" ? "#fcfbf9" : "#f5f1e9";
    return {weight:chosen?2.1:.95,color:chosen?"#254caf":economic?"#708788":"#bbb3b7",
      opacity:visible?1:0,fillColor:fill,fillOpacity:offline()?1:economic ? .76 : chosen ? .07 : 0};
  }
  const base=L.geoJSON(geometry,{
    style,
    onEachFeature(feature,layer) {
      const id=feature.properties.id;
      shapes.set(id,layer);
      layer.on("click",e=>{
        if(tab==="economia") statePopup(id,e.latlng);
      });
    }
  }).addTo(map);

  // La geometría local se muestra desde el primer cuadro. Se retira el relleno
  // únicamente cuando se ha cargado el fondo completo sin errores de mosaico.
  function tiles(want) {
    loaded=false;
    failed=want && !navigator.onLine;
    tiled=want && !failed;
    if(!tiled) osm.remove();
    fallback.hidden=!failed;
    base.setStyle(style);
    draw();
    if(tiled) osm.addTo(map);
  }
  osm.on("tileerror",()=>{
    if(!tiled) return;
    tiles(false);
    failed=true;
    fallback.hidden=false;
  });
  osm.on("load",()=>{
    if(!tiled || loaded) return;
    loaded=true;
    base.setStyle(style);
    draw();
  });
  window.addEventListener("offline",()=>{if(tiled) tiles(true);});
  window.addEventListener("online",()=>{if(failed) tiles(true);});

  function fit(countryOnly=false) {
    const f=data?.filter;
    const options={padding:[10,12],animate:false,maxZoom:9};
    if(!countryOnly && f?.place && data.cities.length) {
      const matches=showNearby() && data.covered ? data.cities.filter((c,i)=>data.hits[i]) : data.cities;
      const b=L.latLngBounds(matches.map(position));
      for(const e of data.events) b.extend(position(e));
      map.fitBounds(b,options);
    } else if(!countryOnly && f?.state && shapes.has(f.state)) {
      const area=L.latLngBounds([shapes.get(f.state).getBounds()]);
      for(const e of data.events) area.extend(position(e));
      if(showNearby()) data.cities.forEach((c,i)=>{if(data.hits[i]) area.extend(position(c));});
      map.fitBounds(area,{...options,padding:[24,30]});
    } else {
      const coast=!countryOnly && tab==="poblacion" && !showNearby() && String(f?.year)==="2017" && +f.min===5 &&
        data.events.some(e=>south.contains(position(e)));
      const narrow=map.getSize().x<650;
      const pad=narrow && !coast ? {paddingTopLeft:[38,10],paddingBottomRight:[10,tab==="economia"?132:42]} : {};
      const extent=L.latLngBounds([mexico.getSouthWest(),mexico.getNorthEast()]);
      if(!countryOnly && showNearby()) for(const e of data.events) extent.extend(position(e));
      map.fitBounds(coast?south:extent,{...options,...pad});
    }
  }

  function checkbox(key,label) {
    const line=L.DomUtil.create("label","",layers);
    const box=L.DomUtil.create("input","",line);
    box.type="checkbox";
    box.checked=include[key];
    box.onchange=()=>{
      include[key]=box.checked;
      map.closePopup();
      hint.remove();
      if(key==="states") stateMarkers();
      if(key==="towns" && $("townLayer")) $("townLayer").checked=box.checked;
      legend();
      draw();
    };
    line.append(label);
  }
  function controls() {
    root.dataset.view=tab;
    if(tab==="poblacion") {
      const printed=data.filter.palette!=="figure";
      const symbol=printed?tone:figureTone;
      $("paletteKey").innerHTML=swatch(symbol(3),printed?"M < 4":"M ≤ 5")+
        swatch(symbol(5.5),printed?"4 ≤ M < 6":"5 < M < 6")+swatch(symbol(6),"M ≥ 6")+
        (showNearby()?swatch(cyan,"Localidad cercana"):swatch("#0078da","Clave de entidad"));
    }
    back.hidden=tab==="inicio";
    title.hidden=layers.hidden=!clusters();
    layers.replaceChildren();
    if(clusters()) {
      const f=data.filter;
      checkbox("activity","Zonas de Actividad Sísmica");
      checkbox("events","Sismos"+(f.min!==""?" (≥ "+Number(f.min).toFixed(1)+")":""));
      checkbox("states","Estados Poblados");

    }
    if($("modes")) $("modes").hidden=["inicio","economia"].includes(tab);
    legend();
  }
  function legend() {
    key.hidden=tab==="inicio" || tab==="poblacion" && mode==="circles";
    if(key.hidden) return;
    let html="";
    if(tab==="economia") {
      html="<strong>Producción 2018</strong>Miles de pesos";
      html+=colors.map((c,i)=>swatch(c,i===0?"< "+fmt(thresholds[0]):
        i===thresholds.length?"≥ "+fmt(thresholds[i-1]):fmt(thresholds[i-1])+" – "+fmt(thresholds[i]-1))).join("");
      if(data.stateIds.size<states.length) html+=swatch("#e5e8e9","Fuera de la selección");
    } else {
      if(mode==="density") {
        html="<strong>Densidad relativa</strong>"+swatch(green,"Menor")+swatch(yellow,"Intermedia")+swatch(red,"Mayor");
      } else if(!clusters() || include.events) {
        const low="Menor de 4.0";
        html="<strong>Magnitud de Sismos</strong>"+swatch(red,"≥ 6.0")+swatch(yellow,"4.0 – 5.9")+swatch(green,low);
      }
      if(tab==="sismos" && include.states) html+="<strong>Estados</strong>"+swatch(blue,"Total estatal · Censo 2020");
      if(tab==="sismos" && include.towns) html+=swatch(cyan,"Localidades censales");
      if(tab==="cercania") html+=swatch(cyan,"Localidades cercanas");
      if(tab==="poblacion") html+=swatch("#007ce2","Clave de entidad");
    }
    key.innerHTML=html;
    key.hidden=!html;
  }

  function cardState(id) {
    const s=byId.get(id);
    if(!data.stateIds.has(id)) return "<strong>"+safe(s.name)+"</strong><br>Fuera de la selección.";
    const economic=tab==="economia";
    return "<strong>"+s.id+" · "+safe(s.name)+"</strong><br>"+fmt(s.pop)+" habitantes en 2020<br>"+
      (economic?"Producción bruta · "+fmt(s.production)+"<br>Consumo intermedio · "+fmt(s.intermediate)+
        "<br>Valor agregado censal bruto · "+fmt(s.added)+"<br>Miles de pesos de 2018 · <a href='"+s.source+"'>INEGI, cuadro 11.5</a>":
        "Mujeres · "+fmt(s.female)+"<br>Hombres · "+fmt(s.male))+
      "<br>"+fmt(data.perState.get(id)||0)+" sismos de referencia";
  }
  function statePopup(id,at) {
    L.popup().setLatLng(at).setContent(cardState(id)).openOn(map);
  }
  function stateMarkers() {
    badges.clearLayers();
    const codes=tab==="poblacion" && !showNearby();
    if(!codes && !(tab==="sismos" && include.states)) return;
    for(const s of states) {
      if(!data.stateIds.has(s.id) || (!codes && (s.pop<50000 || !qualifying.has(s.id)))) continue;
      const thin=map.getSize().x<650;
      const size=codes ? (thin?21:34) : Math.round((thin?2.6:4)*Math.log(s.pop/10000));
      const icon=L.divIcon({
        className:codes?"az-code":"az-state",html:codes?s.id:"",iconSize:[size,size]
      });
      const marker=L.marker(anchors[s.id],{icon,title:s.name,alt:s.name,riseOnHover:true});
      marker.bindTooltip(safe(s.name),{direction:"right",offset:[size/2,0]});
      marker.bindPopup(()=>cardState(s.id)).addTo(badges);
      marker.getElement().setAttribute("aria-label",s.name+" · "+fmt(s.pop)+" habitantes");
    }
  }

  function dot(x,y,r,fill,stroke,weight=1) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fillStyle=fill;
    ctx.fill();
    if(stroke) {
      ctx.lineWidth=weight;
      ctx.strokeStyle=stroke;
      ctx.stroke();
    }
  }
  function offlineLabels() {
    const occupied=[];
    const {x:w,y:h}=map.getSize();
    const names={"09":"CDMX","16":"Michoacán","30":"Veracruz","05":"Coahuila"};
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    ctx.font='500 12px Arial, sans-serif';
    for(const s of states) {
      const point=map.latLngToContainerPoint(anchors[s.id]);
      const x=point.x,y=point.y-(["sismos","poblacion"].includes(tab)?19:0);
      if(x<0 || y<0 || x>w || y>h) continue;
      const label=names[s.id] || s.name;
      const r=ctx.measureText(label).width/2+4;
      if(x<r || x+r>w || (x-r<45 && y<124)) continue;
      if(occupied.some(p=>Math.abs(x-p.x)<p.r+r && Math.abs(y-p.y)<17)) continue;
      occupied.push({x,y,r});
      ctx.lineWidth=3;
      ctx.strokeStyle="#ffffffeb";
      ctx.strokeText(label,x,y);
      ctx.fillStyle="#535667";
      ctx.fillText(label,x,y);
    }
    ctx.font="italic 14px Georgia, serif";
    ctx.fillStyle=tab==="sismos"?"#75858d":"#477b9b";
    for(const [lat,lon,name] of [[23,-91,"Golfo de México"],[17,-110,"Océano Pacífico"]]) {
      const {x,y}=map.latLngToContainerPoint([lat,lon]);
      if(x>65 && x<w-65) ctx.fillText(name,x,y);
    }
  }

  // Se acumula todo el conjunto en celdas de pantalla. Para las fichas de
  // grupos se retienen la cuenta, el centro medio y el evento de mayor M.
  function accumulate(bins,key,x,y,event) {
    const b=bins.get(key);
    if(!b) {
      bins.set(key,{x,y,n:1,event,weight:Math.max(0,(event.mag-2)/7)});
    } else {
      b.n++;
      b.x+=(x-b.x)/b.n;
      b.y+=(y-b.y)/b.n;
      b.weight+=Math.max(0,(event.mag-2)/7);
      if(event.mag>b.event.mag) b.event=event;
    }
  }
  function heat(bins,w,h) {
    if(!bins.size) return;
    const density=mode==="density";
    const activity=clusters();
    const raster=document.createElement("canvas");
    raster.width=Math.ceil(w/2);
    raster.height=Math.ceil(h/2);
    const c=raster.getContext("2d",{willReadFrequently:true});
    const radius=activity?10:16;
    let max=1;
    for(const b of bins.values()) max=Math.max(max,b.n);
    for(const {x,y,event,n,weight} of bins.values()) {
      const color=tone(event.mag);
      const gradient=c.createRadialGradient(x/2,y/2,0,x/2,y/2,radius);
      if(!activity && !density) {
        gradient.addColorStop(0,color+"f8");
        gradient.addColorStop(.46,color+"96");
        gradient.addColorStop(1,color+"00");
      } else {
        // El original limitaba la capa a 500 sismos. Al mostrar el
        // catálogo completo, reducir el suelo evita saturar la costa.
        const floor=.11+.29*Math.min(1,500/data.events.length);
        const alpha=density ? .24+.71*Math.log1p(n)/Math.log1p(max):
          Math.min(.85,Math.max(floor,weight/2**Math.max(0,12-map.getZoom())));
        gradient.addColorStop(0,"rgba(0,0,0,"+alpha+")");
        gradient.addColorStop(1,"rgba(0,0,0,0)");
      }
      c.fillStyle=gradient;
      c.fillRect(x/2-radius,y/2-radius,radius*2,radius*2);
    }
    if(activity || density) {
      const im=c.getImageData(0,0,raster.width,raster.height);
      const d=im.data;
      for(let i=0;i<d.length;i+=4) {
        const a=d[i+3]/255;
        if(!a) continue;
        if(activity) {
          // Rampa azul, verde, amarillo, naranja y rojo de src/sismos.php.
          d[i]=255*(a-.6)/.1;
          d[i+1]=a<=.7 ? 255*(a-.4)/.2 : 255*(1-a)/.3;
          d[i+2]=255*(.6-a)/.2;
        } else {
          d[i]=a<.5?25+438*a:244;
          d[i+1]=a<.5?149+126*a:212-337*(a-.5);
          d[i+2]=a<.5?112-142*a:41;
          d[i+3]=Math.min(228,Math.round(335*a));
        }
      }
      c.putImageData(im,0,0);
    }
    ctx.drawImage(raster,0,0,w,h);
  }
  // Unir grupos de celdas adyacentes cuando sus centroides se solapan.
  // Cada registro cuenta una sola vez, incluso junto a los bordes de celda.
  function mergeClusters(bins) {
    const result=[];
    for(const b of bins.sort((a,b)=>b.n-a.n)) {
      const group=result.find(g=>(g.x-b.x)**2+(g.y-b.y)**2<54**2);
      if(!group) result.push(b);
      else {
        group.n+=b.n;
        group.x+=(b.x-group.x)*b.n/group.n;
        group.y+=(b.y-group.y)*b.n/group.n;
        if(b.event.mag>group.event.mag) group.event=b.event;
      }
    }
    return result;
  }
  function drawEvents(origin,scale,w,h) {
    const groups=new Map(),activity=new Map();
    const counting=clusters();
    const markers=!counting || include.events;
    const thermal=counting && include.activity;
    const heatOnly=mode==="heat" || mode==="density";
    const circles=mode==="circles" && !showNearby();
    const symbol=circles && data.filter.palette!=="text" ? figureTone : tone;
    const aggregate=heatOnly || data.events.length>2000;
    const bucket=counting ? 64 : aggregate ? 9 : 0;
    const pxKm=256*scale/40075.017;

    for(let i=0;i<data.events.length;i++) {
      const e=data.events[i];
      const x=eventsXY[2*i]*scale-origin.x;
      const y=eventsXY[2*i+1]*scale-origin.y;
      const pad=circles ? Math.max(12,haloKm(e.mag)*pxKm/Math.cos(e.lat*rad)) : 32;
      if(x < -pad || x > w+pad || y < -pad || y > h+pad) continue;
      if(thermal && e.mag>=2) accumulate(activity,Math.floor(x/10)*65536+Math.floor(y/10),x,y,e);
      if(!markers) continue;
      const cell=bucket ? Math.floor(x/bucket)*65536+Math.floor(y/bucket) : i;
      accumulate(groups,cell,x,y,e);
    }
    if(thermal) heat(activity,w,h);
    if(heatOnly) heat(groups,w,h);
    const values=Array.from(groups.values());
    const bins=(counting?mergeClusters(values):values).sort((a,b)=>a.event.mag-b.event.mag);
    if(!counting && aggregate && !circles) {
      for(const b of bins) if(b.n>1) Object.assign(b,map.latLngToContainerPoint(position(b.event)));
    }
    if(circles) {
      // Los halos grandes quedan debajo de los pequeños.
      bins.reverse();
      for(const b of bins) {
        const e=b.event;
        if(b.n>1) Object.assign(b,map.latLngToContainerPoint(position(e)));
        const radius=haloKm(e.mag)*pxKm/Math.cos(e.lat*rad);
        const color=symbol(e.mag);
        dot(b.x,b.y,radius,color+"31",color+"c9",1.65);
      }
    }
    ctx.textAlign="center";
    ctx.textBaseline="middle";
    for(const b of bins) {
      const {x,y,event,n}=b;
      const color=symbol(event.mag);
      if(counting && n>1) {
        const fill=n<10?"#7bc64c":n<100?"#f4c321":"#ef773c";
        const r=(n<1000?15:n<10000?19:23)-(w<650?3:0);
        dot(x,y,r+5,fill+"65");
        dot(x,y,r,fill+"ed","#ffffff91");
        ctx.fillStyle="#282714";
        ctx.font=w<650?'500 10px Arial, sans-serif':'500 12px Arial, sans-serif';
        ctx.fillText(String(n),x,y+.5);
        hits.push({...b,r:r+5,cluster:true});
      } else {
        const r=circles?(w<650?5.5:9.5):Math.max(5,event.mag*1.5);
        if(!heatOnly) dot(x,y,r,color+(circles?"d9":"a3"),circles?"#35422b":color,circles?1.4:2);
        hits.push({...b,r:r+3});
      }
    }
  }

  function drawCities(origin,scale,w,h) {
    const nearby=showNearby();
    if(!nearby && !(tab==="sismos" && include.towns)) return;
    if(!citiesXY) citiesXY=project(data.cities);
    const used=new Set();
    const size=data.cities.length>3000 ? 9 : 2;
    data.cities.forEach((c,i)=>{
      if(nearby && !data.hits[i]) return;
      const x=citiesXY[2*i]*scale-origin.x;
      const y=citiesXY[2*i+1]*scale-origin.y;
      if(x < -5 || x > w+5 || y < -5 || y > h+5) return;
      const cell=Math.floor(x/size)*65536+Math.floor(y/size);
      if(used.has(cell)) return;
      used.add(cell);
      const match=nearby && selection && within(c,selection,Number(data.filter.radius));
      const r=match?5.8:c.pop>500000?4.7:c.pop>=50000?3.8:3;
      dot(x,y,r,match?"#004caa":cyan+"e3","#fff",match?2:1);
      hits.push({x,y,r:r+3,city:c,match});
    });
  }

  let ring;
  function risk() {
    ring?.remove();
    ring=null;
    if(!showNearby() || !selection) return;
    ring=L.circle(position(selection),{
      radius:Number(data.filter.radius)*1000,color:"#b62d1d",fillOpacity:.13,weight:2,interactive:false
    }).addTo(map);
  }

  function detail() {
    if(!$("detail")) return;
    $("detail").textContent=tab==="inicio"?"":tab==="economia"?"Selecciona una entidad para consultar sus indicadores.":
      showNearby()?selection?fmt(selection.near)+" habitantes en localidades seleccionadas a ≤ "+data.filter.radius+
        " km del sismo M "+selection.mag.toFixed(1)+" del "+selection.date+" · Censo 2020. El anillo muestra el radio de ese evento. Los puntos cercanos entre sí pueden superponerse.":"Sin sismos en la selección.":
      mode==="heat"?"Color por magnitud máxima de cada celda.":
      mode==="density"?"Concentración relativa en la ventana visible.":
      mode==="circles"?"Vista histórica con encuadre parcial. Los círculos representan la magnitud. El tamaño aproxima la figura 5 y no mide daños. Las claves azules identifican entidades."+
        (data.events.length>2000?" Se dibuja el sismo mayor por celda.":""):
      clusters()?"Los números cuentan sismos agrupados. Selecciona un grupo para acercarte.":
      "Selecciona un epicentro para consultar su ficha.";
  }
  function draw() {
    if(!map.getZoom()) return;
    const {x:w,y:h}=map.getSize();
    if(!w || !h) return;
    const origin=map.containerPointToLayerPoint([0,0]);
    L.DomUtil.setPosition(canvas,origin);
    const ratio=Math.min(window.devicePixelRatio||1,2);
    canvas.width=Math.round(w*ratio);
    canvas.height=Math.round(h*ratio);
    canvas.style.width=w+"px";
    canvas.style.height=h+"px";
    ctx.scale(ratio,ratio);
    hits=[];
    if(offline()) offlineLabels();
    if(!data || tab==="economia") return;
    const start=origin.add(map.getPixelOrigin());
    const scale=2**map.getZoom();
    drawEvents(start,scale,w,h);
    drawCities(start,scale,w,h);
    if(showNearby() && selection) {
      const {x,y}=map.latLngToContainerPoint(position(selection));
      dot(x,y,7.5,tone(selection.mag),"#162b49",2);
      hits.push({x,y,event:selection,n:1,r:9});
    }
  }

  function popup(e,n=1) {
    selection=e;
    const card=document.createElement("div");
    card.innerHTML="<strong>M "+e.mag.toFixed(1)+"</strong>"+
      (n>1?"<br>Máximo de "+fmt(n)+" sismos agrupados":"")+
      "<br>"+safe(e.ref)+"<br>"+e.date+" · Fecha local<br>"+e.utc+" "+e.time+" UTC"+
      "<br>Profundidad · "+fmt(e.depth)+" km<br>"+e.lat+", "+e.lon+
      "<br>"+fmt(e.near)+" habitantes en localidades seleccionadas a ≤ "+data.filter.radius+" km";
    const button=document.createElement("button");
    button.type="button";
    button.textContent="Acercar al epicentro";
    button.onclick=()=>map.setView(position(e),Math.min(17,map.getZoom()+2),{animate:false});
    card.append(button);
    risk();
    detail();
    draw();
    L.popup({maxWidth:255}).setLatLng(position(e)).setContent(card).openOn(map);
  }
  function target(point) {
    let nearest,dist=Infinity;
    for(const h of hits) {
      const d=(h.x-point.x)**2+(h.y-point.y)**2;
      if(d<=h.r*h.r && d<=dist) {nearest=h;dist=d;}
    }
    return nearest;
  }
  function hideTip() {
    hint.remove();
    root.classList.remove("az-over");
  }
  map.on("mousemove",({containerPoint,latlng})=>{
    const h=target(containerPoint);
    if(!h) return hideTip();
    root.classList.add("az-over");
    hint.setLatLng(latlng).setContent(h.city?safe(h.city.name)+" · "+fmt(h.city.pop)+" habitantes":
      (h.n>1?fmt(h.n)+" sismos · Máxima ":"")+"M "+h.event.mag.toFixed(1)+" · "+h.event.date);
    if(!map.hasLayer(hint)) hint.addTo(map);
  });
  map.on("mouseout movestart popupopen",hideTip);
  map.on("click",({containerPoint,latlng})=>{
    if(!data) return;
    const h=target(containerPoint);
    if(!h) return;
    if(h.cluster && map.getZoom()<map.getMaxZoom()) {
      const center=map.containerPointToLatLng([h.x,h.y]);
      map.setView(center,Math.min(17,map.getZoom()+2),{animate:false});
    } else if(h.event) popup(h.event,h.n);
    else if(h.city) {
      const c=h.city;
      L.popup().setLatLng(latlng).setContent("<strong>"+safe(c.name)+"</strong><br>"+safe(c.mun)+
        " · "+safe(byId.get(c.state).name)+"<br>"+fmt(c.pop)+" habitantes · 2020"+
        (h.match?"<br>Dentro del radio del sismo elegido.":"")).openOn(map);
    }
  });
  let frame;
  function redraw() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(draw);
  }
  map.on("moveend resize",redraw);
  let width=map.getSize().x;
  map.on("resize",()=>{
    const next=map.getSize().x;
    if((next<650)!==(width<650)) fit();
    width=next;
    if(data) stateMarkers();
  });
  new ResizeObserver(()=>map.invalidateSize({animate:false})).observe(root);
  if($("tiles")) $("tiles").onchange=()=>tiles($("tiles").checked);
  if($("townLayer")) $("townLayer").onchange=()=>{
    include.towns=$("townLayer").checked;
    controls();
    draw();
  };
  if($("fit")) $("fit").onclick=()=>fit();

  function update(next,view,display,recenter=false) {
    if(view==="inicio") return welcome();
    if(next!==data) {
      eventsXY=project(next.events);
      citiesXY=null;
      qualifying=new Set(next.cities.map(c=>c.state));
      selection=next.peak || next.strongest;
    }
    if($("townLayer")) include.towns=$("townLayer").checked;
    if(view!==tab) include.activity=include.events=include.states=true;
    data=next;
    tab=view==="riesgo" ? "cercania" : view;
    mode=display || (tab==="poblacion"?"circles":"points");
    map.closePopup();
    hideTip();
    controls();
    base.setStyle(style);
    if(recenter || !map.getZoom()) fit();
    stateMarkers();
    risk();
    detail();
    draw();
  }
  function welcome() {
    map.closePopup();
    hideTip();
    tab="inicio";
    data=selection=eventsXY=citiesXY=null;
    badges.clearLayers();
    risk();
    controls();
    base.setStyle(style);
    fit(true);
    detail();
    draw();
  }
  function select(e) {
    map.setView(position(e),Math.max(map.getZoom(),7),{animate:false});
    popup(e);
  }
  fit(true);
  tiles($("tiles")?.checked??true);
  return {update,welcome,select};
}
