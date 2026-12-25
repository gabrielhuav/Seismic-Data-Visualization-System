const fmt = value => value.toLocaleString("es-MX");
const green = "#129766", yellow = "#efb620", red = "#df4237", blue = "#255cc4";
const colors = ["#e3efee","#addbd3","#6dbbb1","#278880","#075451"];
const tone = m => m >= 6 ? red : m >= 4 ? yellow : green;
const safe = s => {
  const span = document.createElement("span");
  span.textContent = s;
  return span.innerHTML;
};
const swatch = (color, title) => '<span><i style="background:' + color + '"></i>' + title + '</span>';
const text = id => document.getElementById(id);
const stateLabels = {
  "02":[30.6,-115.3],"03":[25.65,-111.5],"08":[28.5,-106.3],"23":[19.6,-88.3],
  "26":[29.6,-110.3],"30":[19.1,-96.4],"20":[17,-96.4],"14":[20.7,-103.6]
};

export function createMap(geometry, states) {
  const stateById = new Map(states.map(s => [s.id,s]));
  const map = L.map("map",{minZoom:3,maxZoom:17,zoomSnap:.25,zoomDelta:1,preferCanvas:true,
    scrollWheelZoom:false,attributionControl:false,worldCopyJump:false});
  L.control.attribution({prefix:false}).addTo(map).addAttribution('INEGI · <a href="https://leafletjs.com/">Leaflet</a>');
  const osm = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
    attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    maxZoom:17,keepBuffer:1
  });
  const shapes = new Map();
  const labels = [];
  let data, tab = "sismos", mode = "points", selection, hits = [], thresholds = [];
  const canvas = L.DomUtil.create("canvas","ink",map.getPanes().overlayPane);
  const ctx = canvas.getContext("2d");
  const tiles = text("tiles");
  const towns = text("townLayer");
  const isTheme = () => tab === "poblacion" || tab === "economia";
  const metric = () => tab === "poblacion" ? "pop" : "production";
  const region = L.latLngBounds([[14.25,-117.45],[32.85,-86.5]]);
  const base = L.geoJSON(geometry,{
    onEachFeature(feature,layer) {
      const state = stateById.get(feature.properties.id);
      shapes.set(state.id,layer);
      const label = state.name.split(" de ")[0].replace("Ciudad", "CDMX");
      labels.push({name:label,center:stateLabels[state.id] ?? layer.getBounds().getCenter(),id:state.id});
    }
  }).addTo(map);

  function style(feature) {
    const id = feature.properties.id;
    const state = stateById.get(id);
    const chosen = data?.filter.state;
    const enabled = data?.stateIds.has(id) ?? true;
    const shaded = isTheme() && enabled;
    const shade = thresholds.filter(t => state[metric()] >= t).length;
    return {weight:chosen===id ? 2.3 : .9,color:chosen===id ? "#194858" : "#90a8a8",
      fillColor:shaded ? colors[shade] : enabled ? "#f9f7ea" : "#e6edeb",
      fillOpacity:tiles.checked ? (shaded ? .66 : .1) : 1};
  }
  function legend() {
    let html;
    if (isTheme()) {
      html = "<strong>" + (tab === "poblacion" ? "Habitantes · 2020" : "Producción bruta · 2018<br>Miles de pesos") + "</strong>";
      // Los extremos son enteros en las dos fuentes. Se mantienen los quintiles nacionales.
      html += colors.map((c,i) => {
        const lo = thresholds[i-1], hi = thresholds[i];
        const label = i===0 ? "< "+fmt(hi) : hi===undefined ? "≥ "+fmt(lo) : fmt(lo)+" – "+fmt(hi-1);
        return swatch(c,label);
      }).join("");
      if(data.stateIds.size<states.length) html+=swatch("#e6edeb","Fuera de la selección");
    } else if (mode === "density") {
      html = "<strong>Densidad de epicentros</strong>" + swatch(green,"Menor") + swatch(yellow,"Intermedia") + swatch(red,"Mayor");
    } else {
      html = "<strong>Magnitud</strong>" + swatch(green,"Menor que 4") + swatch(yellow,"4 a menos de 6") + swatch(red,"6 o más");
    }
    if (towns.checked) html += swatch(blue,tab==="cercania" ? "Localidades cercanas":"Localidades de 2020");
    text("legend").innerHTML = html;
  }
  function fit() {
    const f = data?.filter;
    if (f?.place && data.cities.length) {
      const points=tab==="cercania" && data.covered ? data.cities.filter((c,i)=>data.hits[i]) : data.cities;
      const bounds=L.latLngBounds(points.map(c=>[c.lat,c.lon]));
      for(const e of data.events) bounds.extend([e.lat,e.lon]);
      map.fitBounds(bounds,{padding:[50,50],maxZoom:8,animate:false});
    } else if (f?.state && shapes.has(f.state)) {
      const bounds = L.latLngBounds(shapes.get(f.state).getBounds().getSouthWest(),shapes.get(f.state).getBounds().getNorthEast());
      for (const e of data.events) bounds.extend([e.lat,e.lon]);
      if(tab==="cercania") data.cities.forEach((c,i)=>{if(data.hits[i]) bounds.extend([c.lat,c.lon]);});
      map.fitBounds(bounds,{padding:[24,24],maxZoom:8,animate:false});
    } else {
      map.fitBounds(region,{padding:[8,15],animate:false});
    }
  }
  function dot(x,y,r,fill,stroke,opacity) {
    ctx.globalAlpha=opacity;
    ctx.fillStyle=fill;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
    if (stroke) {
      ctx.lineWidth=.9;
      ctx.strokeStyle=stroke;
      ctx.stroke();
    }
    ctx.globalAlpha=1;
  }
  function drawHeat(bins,w,h) {
    if (mode==="heat") {
      for (const {x,y,event} of bins) {
        const color=tone(event.mag);
        const size=event.mag>=6?32:event.mag>=4?21:14;
        const g=ctx.createRadialGradient(x,y,0,x,y,size);
        g.addColorStop(0,color+"ee");
        g.addColorStop(.5,color+"77");
        g.addColorStop(1,color+"00");
        ctx.fillStyle=g;ctx.fillRect(x-size,y-size,size*2,size*2);
      }
      return;
    }
    const raster=document.createElement("canvas");
    raster.width=Math.ceil(w/2); raster.height=Math.ceil(h/2);
    const c=raster.getContext("2d",{willReadFrequently:true});
    let max=1;
    for(const b of bins) max=Math.max(max,b.n);
    for(const {x,y,n} of bins) {
      const g=c.createRadialGradient(x/2,y/2,0,x/2,y/2,16);
      g.addColorStop(0,"rgba(0,0,0,"+(.24+.7*Math.log1p(n)/Math.log1p(max))+")");
      g.addColorStop(1,"rgba(0,0,0,0)");
      c.fillStyle=g; c.fillRect(x/2-16,y/2-16,32,32);
    }
    const im=c.getImageData(0,0,raster.width,raster.height);
    for(let i=0;i<im.data.length;i+=4) {
      const a=im.data[i+3]/255;
      im.data[i]=a<.5?25+438*a:244;
      im.data[i+1]=a<.5?149+126*a:212-337*(a-.5);
      im.data[i+2]=a<.5?112-142*a:41;
      im.data[i+3]=Math.min(228,Math.round(335*a));
    }
    c.putImageData(im,0,0);
    ctx.drawImage(raster,0,0,w,h);
  }
  function draw() {
    if (!data) return;
    const {x:w,y:h}=map.getSize();
    if (!w || !h) return;
    L.DomUtil.setPosition(canvas,map.containerPointToLayerPoint([0,0]));
    const scale=Math.min(devicePixelRatio||1,2);
    canvas.width=w*scale;canvas.height=h*scale;
    canvas.style.width=w+"px";canvas.style.height=h+"px";
    ctx.scale(scale,scale);
    hits=[];
    const viewport=map.getBounds().pad(mode==="circles" ? .2 : .04);
    const visible=p=>p.lat>=viewport.getSouth() && p.lat<=viewport.getNorth() && p.lon>=viewport.getWest() && p.lon<=viewport.getEast();
    const locate=p=>map.latLngToContainerPoint([p.lat,p.lon]);
    if (!tiles.checked) {
      const occupied=[];
      ctx.font='600 11px "Segoe UI",sans-serif';
      ctx.textAlign="center";ctx.textBaseline="middle";
      for(const l of labels) {
        const {x,y}=map.latLngToContainerPoint(l.center);
        if(x<0||y<0||x>w||y>h) continue;
        const length=ctx.measureText(l.name).width/2+6;
        if(occupied.some(o=>Math.abs(x-o.x)<o.length+length&&Math.abs(y-o.y)<17)) continue;
        occupied.push({x,y,length});
        ctx.lineWidth=3;
        ctx.strokeStyle="#fffffff0";ctx.strokeText(l.name,x,y);
        ctx.fillStyle="#45606a";ctx.fillText(l.name,x,y);
      }
    }
    const groups = new Map();
    const bucket = mode!=="points" ? 7 : data.events.length>2000 ? 13 : 0;
    if (!isTheme()) {
      for(const e of data.events) {
        if(!visible(e)) continue;
        const p=locate(e);
        const key=bucket ? Math.floor(p.x/bucket)+"/"+Math.floor(p.y/bucket) : e.id;
        const b=groups.get(key);
        if (!b) groups.set(key,{x:p.x,y:p.y,n:1,event:e});
        else {
          b.n++;
          if (e.mag>b.event.mag) Object.assign(b,{event:e,x:p.x,y:p.y});
        }
      }
      const bins=Array.from(groups.values()).sort((a,b)=>a.event.mag-b.event.mag);
      if (mode==="heat" || mode==="density") drawHeat(bins,w,h);
      if (mode==="circles") {
        // Symbol size from src/std.php (2^M km). This is not a model of ground motion.
        const metresPerPixel=40075016.686/map.options.crs.scale(map.getZoom());
        for(const {x,y,event} of bins) {
          const size=(2**event.mag)*1000/(metresPerPixel*Math.cos(event.lat*Math.PI/180));
          const color=tone(event.mag);
          dot(x,y,Math.max(4,size),color+"36",color+"bf",1);
        }
      }
      for (const b of bins) {
        const {x,y,event,n}=b;
        const radius=Math.max(3,Math.min(11,1+event.mag*.75+Math.log2(n)*.68));
        if (mode==="points") dot(x,y,radius,tone(event.mag),"#68462b77",.84);
        if (mode==="circles") dot(x,y,4.2,tone(event.mag),"#233945",.96);
        hits.push({...b,r:radius+3});
      }
      if (tab==="cercania" && selection) {
        const pt=locate(selection);
        const edge=locate({lat:selection.lat+data.filter.radius/111.195,lon:selection.lon});
        const radius=Math.max(1,Math.abs(pt.y-edge.y));
        dot(pt.x,pt.y,radius,"#bd41392b","#bf3c29",1);
        dot(pt.x,pt.y,6,"#af3022","#fff",1);
      }
    }
    if (towns.checked) {
      const cells = new Set();
      const size=data.cities.length>3000 ? 8 : 2;
      data.cities.forEach((c,i)=>{
        if (!visible(c) || (tab==="cercania" && !data.hits[i])) return;
        const {x,y}=locate(c);
        const key=Math.floor(x/size)+"/"+Math.floor(y/size);
        if(cells.has(key)) return;
        cells.add(key);
        const r=c.pop>500000?4.2:c.pop>=50000?3.1:2.4;
        dot(x,y,r,blue,"#fff",.84);
        hits.push({x,y,r:r+2,city:c});
      });
    }
    text("detail").textContent=isTheme()?"Quintiles nacionales · Selecciona una entidad para ver sus datos":
      tab==="cercania"?(selection?"Radio de "+data.filter.radius+" km del sismo elegido":"Sin sismos seleccionados"):
      mode==="heat"?"Color por magnitud máxima · halo ilustrativo":
      mode==="circles"?"Radio gráfico de 2ᴹ km · sin estimación de daños":
      mode==="density"?"Concentración relativa en la ventana visible":
      bucket?"Puntos agrupados por celda · color del máximo":"Selecciona un punto para ver su ficha";
  }
  function popup(e, n=1) {
    selection=e;
    const extra=n>1?"<br>"+fmt(n)+" registros agrupados · máximo": "";
    const card=document.createElement("div");
    card.innerHTML="<strong>M "+e.mag.toFixed(1)+"</strong>"+extra+"<br>"+safe(e.ref)+
      "<br>"+e.date+" · fecha local<br>"+e.utc+" "+e.time+" UTC*<br>"+
      e.depth+" km de profundidad<br>"+e.lat+", "+e.lon+"<br>"+fmt(e.near)+" habitantes en el radio";
    const btn=document.createElement("button");
    btn.textContent="Acercar al epicentro";
    btn.onclick=()=>map.setView([e.lat,e.lon],Math.min(15,map.getZoom()+2),{animate:false});
    card.append(btn);
    L.popup({maxWidth:255}).setLatLng([e.lat,e.lon]).setContent(card).openOn(map);
    draw();
  }
  map.on("click",({containerPoint,latlng})=>{
    if (!data) return;
    const target=hits.filter(h=>Math.hypot(h.x-containerPoint.x,h.y-containerPoint.y)<=h.r)
      .sort((a,b)=>Math.hypot(a.x-containerPoint.x,a.y-containerPoint.y)-Math.hypot(b.x-containerPoint.x,b.y-containerPoint.y))[0];
    if (target?.event) popup(target.event,target.n);
    else if(target?.city) {
      const c=target.city;
      L.popup().setLatLng(latlng).setContent("<strong>"+safe(c.name)+"</strong><br>"+safe(c.mun)+" · "+safe(stateById.get(c.state).name)+"<br>"+fmt(c.pop)+" habitantes · 2020").openOn(map);
    }
  });
  for(const [id,layer] of shapes) layer.on("click",e=>{
    if(!isTheme()) return;
    const s=stateById.get(id);
    const card=document.createElement("div");
    const included=data.stateIds.has(id);
    card.innerHTML="<strong>"+safe(s.name)+"</strong><br>"+
      (included?fmt(data.perState.get(id)||0)+" sismos de referencia":"Fuera de la selección de sismos")+
      (tab==="poblacion"?"<br>Censo 2020 · "+fmt(s.pop)+" habitantes<br>Mujeres · "+fmt(s.female)+"<br>Hombres · "+fmt(s.male):
        "<br>2018 · Miles de pesos<br>Producción bruta total · "+fmt(s.production)+
        "<br>Consumo intermedio · "+fmt(s.intermediate)+"<br>Valor agregado censal bruto · "+fmt(s.added));
    if(tab==="economia") {
      const link=document.createElement("a");
      link.href=s.source;
      link.textContent="INEGI · Censos Económicos 2019";
      card.append(document.createElement("br"),link);
    }
    L.popup({maxWidth:290}).setLatLng(e.latlng).setContent(card).openOn(map);
  });
  let frame;
  map.on("move zoom resize",()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw);});
  new ResizeObserver(()=>map.invalidateSize({animate:false})).observe(map.getContainer());
  tiles.onchange=()=>{if(tiles.checked) osm.addTo(map);else osm.remove();base.setStyle(style);draw();};
  towns.onchange=()=>{if(data){legend();draw();}};
  text("fit").onclick=fit;
  fit();
  return {
    update(next, view, display, recenter=false) {
      if (next!==data || !selection) selection=next.strongest;
      data=next;tab=view;mode=display;
      const sorted=states.map(s=>s[metric()]).sort((a,b)=>a-b);
      thresholds=[.2,.4,.6,.8].map(q=>sorted[Math.floor(q*sorted.length)]);
      map.closePopup();
      base.setStyle(style);
      text("modes").hidden=isTheme();
      if(recenter) fit();
      legend();
      draw();
    },
    select(e) {
      map.setView([e.lat,e.lon],Math.max(map.getZoom(),7),{animate:false});
      popup(e);
    }
  };
}
