// Los colores y el orden de los paneles siguen la figura 4 de AZCATL.
const number = new Intl.NumberFormat("es-MX", {maximumFractionDigits:2}).format;
const months = "Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic".split(" ");
const fullMonths = "Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre".split(" ");
const palette = {hist:"#3f51b5", scatter:"#e91e63", months:"#4caf50", exposure:"#9c27b0"};
const byId = id => document.getElementById(id);
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));

function stepFor(span, count, minimum) {
  const raw = Math.max(minimum,span/count);
  const scale = 10**Math.floor(Math.log10(raw));
  return [1,2,2.5,5,10].map(n=>n*scale).find(n=>n>=raw && Number.isInteger(n/minimum)) || 10*scale;
}

function linear(low, high, count, minimum) {
  const step = stepFor(high-low,count,minimum);
  const start = Math.floor(low/step);
  const end = Math.max(start+1,Math.ceil(high/step));
  return {
    ticks:Array.from({length:end-start+1},(_,i)=>Number(((start+i)*step).toFixed(5))),
    fraction:value=>(value/step-start)/(end-start)
  };
}

// En la captura del almacén la población tiene eje logarítmico. El atlas
// actual usa un eje lineal para conservar los eventos con cero habitantes.
function logarithmic(low,high) {
  const min = Math.log10(low)-.035, max = Math.log10(high)+.035;
  const ticks = [];
  for (let i=Math.floor(min);i<=Math.floor(max);i++) {
    for (const factor of [1,2,4,6,8]) {
      const n = factor*10**i;
      if (Math.log10(n)>=min && Math.log10(n)<=max) ticks.push(n);
    }
  }
  return {ticks,fraction:value=>(Math.log10(value)-min)/(max-min)};
}

function segment(ctx,x,y,x2,y2) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x2,y2);
  ctx.stroke();
}

function frame(ctx,width,height,spec) {
  const {bars,xAxis,yAxis,legend,xTitle,yTitle,color} = spec;
  const small = width<390;
  const textWidth = s=>ctx.measureText(s).width;
  const left = Math.ceil(Math.max(...yAxis.ticks.map(t=>textWidth(number(t)))))+(small?28:36);
  const right = width-(bars?5:14);
  const angled = spec.monthly && (right-left)/bars.length<28;
  const top = 30, bottom = height-(xTitle?46:angled?39:24);
  const w = right-left, h = bottom-top;
  const step = bars ? w/bars.length : 0;
  const x = value=>left+(bars?(value+.5)*step:xAxis.fraction(value)*w);
  const y = value=>bottom-yAxis.fraction(value)*h;

  ctx.fillStyle="#56565b";
  ctx.strokeStyle="#00000019";
  ctx.textBaseline="middle";
  ctx.textAlign="right";
  for (const n of yAxis.ticks) {
    segment(ctx,left,y(n),right,y(n));
    ctx.fillText(number(n),left-8,y(n));
  }
  ctx.save();
  ctx.translate(small?7:11,top+h/2);
  ctx.rotate(-Math.PI/2);
  ctx.textAlign="center";
  ctx.fillText(yTitle,0,0,h+10);
  ctx.restore();
  ctx.textAlign="center";
  if (bars) {
    const widest = Math.max(...bars.map(([name])=>textWidth(name)));
    const stride = angled ? 1 : Math.max(1,Math.ceil((widest+5)/step));
    for(let i=0;i<bars.length;i++) {
      if (i%stride) continue;
      segment(ctx,left+step*i,top,left+step*i,bottom);
      const label = bars[i][0];
      if (angled) {
        ctx.save();
        ctx.translate(x(i),bottom+16);
        ctx.rotate(-Math.PI/3);
        ctx.fillText(label,0,0);
        ctx.restore();
      } else {
        ctx.fillText(label,clamp(x(i),left-4,right-textWidth(label)/2+3),bottom+15);
      }
    }
    segment(ctx,right,top,right,bottom);
  } else {
    for(const value of xAxis.ticks) {
      segment(ctx,x(value),top,x(value),bottom);
      ctx.fillText(value.toFixed(1),x(value),bottom+15);
    }
  }
  ctx.strokeStyle="#00000030";
  segment(ctx,left,top,left,bottom);
  segment(ctx,left,bottom,right,bottom);
  if (xTitle) ctx.fillText(xTitle,left+w/2,height-8);
  const keyWidth = small?30:42;
  const keyX = Math.round((width-textWidth(legend)-keyWidth-6)/2);
  ctx.fillStyle=color+"99";
  ctx.fillRect(keyX,6,keyWidth,12);
  ctx.strokeStyle=color;
  ctx.strokeRect(keyX+.5,6.5,keyWidth-1,11);
  ctx.textAlign="left";
  ctx.fillStyle="#56565b";
  ctx.fillText(legend,keyX+keyWidth+6,12);
  return {x,y,top,bottom,left,right,step};
}

function paintBars(ctx, spec, box) {
  const {x,y,bottom,step} = box;
  const points = [];
  ctx.fillStyle=spec.color+"99";
  ctx.strokeStyle=spec.color;
  spec.bars.forEach(([,n],i)=>{
    const px=x(i), py=y(n), w=step*.72;
    if (n>0) {
      ctx.fillRect(px-w/2,py,w,bottom-py);
      if (w>3) ctx.strokeRect(px-w/2,py,w,bottom-py);
    }
    points.push({x:px,y:py,description:spec.describe(i)});
  });
  return points;
}

function paintScatter(ctx,spec,box) {
  const {rows,key,color} = spec;
  const pixels = new Map();
  // Una posición de pantalla puede contener muchos eventos. Se conserva un
  // ejemplo para la ficha y el recuento de registros que se superponen.
  for (const e of rows) {
    if (!Number.isFinite(e.mag) || !Number.isFinite(e[key])) continue;
    const px = box.x(e.mag), py = box.y(e[key]);
    const at = Math.round(px)*(Math.ceil(box.bottom)+1)+Math.round(py);
    const point = pixels.get(at);
    if (point) point.count++;
    else pixels.set(at,{x:px,y:py,event:e,count:1});
  }
  const dense = rows.length>4000;
  const radius = dense?1.65:3.1;
  ctx.fillStyle=color;
  for (const p of pixels.values()) {
    ctx.globalAlpha=1-Math.pow(dense ? .78 : .4,Math.min(10,p.count));
    ctx.beginPath();
    ctx.arc(p.x,p.y,radius,0,2*Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha=1;
  return [...pixels.values()].sort((a,b)=>a.x-b.x || b.y-a.y);
}

function interactivity(canvas,spec,points,box) {
  const card = canvas.parentElement;
  let tip = card.querySelector(".plot-tip");
  let mark = card.querySelector(".plot-mark");
  if (!tip) {
    tip=document.createElement("span");
    tip.className="plot-tip";
    tip.id=canvas.id+"-tooltip";
    tip.setAttribute("role","tooltip");
    mark=document.createElement("span");
    mark.className="plot-mark";
    mark.setAttribute("aria-hidden","true");
    card.append(tip,mark);
  }
  mark.style.borderColor=spec.color;
  canvas.setAttribute("aria-describedby",tip.id);
  canvas.tabIndex=points.length?0:-1;
  let index=-1;
  function close() {
    tip.hidden=mark.hidden=true;
    tip.textContent="";
    index=-1;
  }
  function show(i) {
    if (i===index) return;
    const point=points[i];
    if (!point) return close();
    index=i;
    const px=canvas.offsetLeft+point.x, py=canvas.offsetTop+point.y;
    tip.textContent=point.description || spec.describe(point.event,point.count);
    tip.hidden=mark.hidden=false;
    mark.style.left=px+"px";
    mark.style.top=py+"px";
    const w=tip.offsetWidth, h=tip.offsetHeight;
    const right=px+12+w<=card.clientWidth-7;
    tip.style.left=clamp(right?px+12:px-w-12,7,card.clientWidth-w-7)+"px";
    tip.style.top=clamp(py-h/2,7,card.clientHeight-h-7)+"px";
  }
  function pointer(event) {
    if (!points.length) return;
    const rect=canvas.getBoundingClientRect();
    const x=(event.clientX-rect.left)*canvas.clientWidth/rect.width;
    const y=(event.clientY-rect.top)*canvas.clientHeight/rect.height;
    if (spec.bars) {
      if(x<box.left || x>=box.right || y<box.top || y>box.bottom+10) return close();
      show(Math.floor((x-box.left)/box.step));
    } else {
      let best=-1, distance=event.pointerType==="touch"?576:196;
      for (let i=0;i<points.length;i++) {
        const p=points[i];
        if (p.x>x+24) break;
        if (p.x<x-24) continue;
        const d=(p.x-x)**2+(p.y-y)**2;
        if (d<distance) { distance=d; best=i; }
      }
      show(best);
    }
  }
  close();
  canvas.onpointermove=canvas.onpointerdown=pointer;
  canvas.onpointerleave=e=>{ if (e.pointerType!=="touch") close(); };
  canvas.onpointercancel=canvas.onblur=close;
  canvas.onfocus=()=>{ if (canvas.matches(":focus-visible")) show(0); };
  canvas.onkeydown=e=>{
    if (!points.length) return;
    const last=points.length-1;
    const target={ArrowRight:index+1,ArrowDown:index+1,ArrowLeft:index-1,ArrowUp:index-1,
      Home:0,End:last,Escape:-1}[e.key];
    if (typeof target!=="number") return;
    e.stopPropagation();
    e.preventDefault();
    if (e.key==="Escape") close();
    else show(clamp(target,0,last));
  };
}

function draw(id,spec) {
  const canvas=byId(id);
  canvas.parentElement.querySelector("h3").textContent=spec.title;
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",spec.title+". "+(spec.rows.length
    ? spec.label+" Usa las flechas para consultar los valores." : "Sin registros para estos filtros."));
  const width=canvas.clientWidth, height=canvas.clientHeight;
  if (!width || !height) return;
  const scale=Math.min(window.devicePixelRatio || 1,2);
  canvas.width=Math.round(width*scale);
  canvas.height=Math.round(height*scale);
  const ctx=canvas.getContext("2d");
  ctx.scale(scale,scale);
  ctx.font=(width<390?11:12)+'px "Helvetica Neue", Arial, sans-serif';
  spec.color=palette[id];
  if (!spec.rows.length) {
    ctx.fillStyle="#56565b";
    ctx.textAlign="center";
    ctx.fillText("Sin registros para estos filtros",width/2,height/2);
    interactivity(canvas,spec,[],null);
    return;
  }
  const box=frame(ctx,width,height,spec);
  const points=spec.bars?paintBars(ctx,spec,box):paintScatter(ctx,spec,box);
  interactivity(canvas,spec,points,box);
}

export function charts(data) {
  const rows=data.events;
  const field=data.filter.calendar;
  const yearCount=data.from.slice(0,4)!==data.to.slice(0,4);
  const times=new Map(), mags=new Map();
  const first=yearCount ? +data.from.slice(0,4) : +data.from.slice(5,7);
  const last=yearCount ? +data.to.slice(0,4) : +data.to.slice(5,7);
  for(let n=first;n<=last;n++) times.set(n,0);
  let depth=0, minDepth=0, pop=0, minPop=Infinity, min=Infinity, max=-Infinity;
  for (const e of rows) {
    const mark=Math.floor(e.mag*2)/2;
    mags.set(mark,(mags.get(mark)||0)+1);
    const key=yearCount ? +e[field].slice(0,4) : +e[field].slice(5,7);
    times.set(key,(times.get(key)||0)+1);
    if (Number.isFinite(e.depth)) {
      depth=Math.max(depth,e.depth);
      minDepth=Math.min(minDepth,e.depth);
    }
    if (Number.isFinite(e.near)) {
      pop=Math.max(pop,e.near);
      minPop=Math.min(minPop,e.near);
    }
    min=Math.min(min,e.mag); max=Math.max(max,e.mag);
  }
  const frequency=[];
  for(let n=Math.floor(min*2)/2;n<=max;n+=.5) frequency.push([n.toFixed(1),mags.get(n)||0]);
  const counts=Array.from(times,([key,n])=>[yearCount ? String(key) : months[key-1],n]);
  // El reporte original extiende el eje al siguiente entero. Las categorías
  // gráficas finales vacías no se agregan a la descarga del atlas.
  const histogram=frequency.slice();
  if (rows.length && (data.historical || data.filter.impact==="1")) {
    for(let n=Math.floor(max*2)/2+.5;n<=Math.ceil(max);n+=.5) histogram.push([n.toFixed(1),0]);
  }
  function bars(id,title,values,legend,xTitle) {
    const peak=Math.max(0,...values.map(v=>v[1]));
    draw(id,{
      title,rows,bars:values,legend,xTitle,yTitle:legend,monthly:id==="months" && !yearCount,
      yAxis:linear(0,peak,8,1),
      label:values.map(([t,n])=>t+" = "+n).join(", ")+".",
      describe(i) {
        const [key,n]=values[i];
        const category=id==="hist"
          ? "Magnitud de "+key+" a menos de "+(+key+.5).toFixed(1)
          : yearCount?key:fullMonths[first+i-1]+" de "+data.from.slice(0,4);
        return category+"\n"+number(n)+(n===1?" sismo":" sismos");
      }
    });
  }
  bars("hist","Distribución de Magnitudes",histogram,"Frecuencia","Magnitud");
  bars("months",yearCount?"Sismos por Año":"Sismos por Mes",counts,"Número de Sismos","");
  const xAxis=linear(rows.length?min:0,rows.length?max:1,7,.1);
  const log=data.historical && minPop>0 && pop>minPop;
  const common={rows,xAxis,legend:"Sismos",xTitle:"Magnitud"};
  function detail(e,count,metric) {
    const date=e[field]+(field==="utc"?" UTC":"");
    return date+" · M "+e.mag.toFixed(1)+" · ID "+e.id+"\n"+metric+
      (count>1?"\n"+number(count)+" registros superpuestos":"");
  }
  draw("scatter",{
    ...common,key:"depth",title:"Correlación Magnitud vs Profundidad",
    yTitle:"Profundidad (km)",yAxis:linear(minDepth,depth,7,.1),
    label:"Profundidad máxima de "+number(depth)+" km.",
    describe:(e,count)=>detail(e,count,"Profundidad de "+number(e.depth)+" km")
  });
  const population=data.historical?"Población estatal archivada":"Población cercana";
  const area=data.historical?"por entidad de referencia":"a "+data.filter.radius+" km o menos";
  draw("exposure",{
    ...common,key:"near",title:data.historical?population+" vs Magnitud":"Población Afectada vs Magnitud*",
    yTitle:population,yAxis:log?logarithmic(minPop,pop):linear(0,pop,6,1),
    label:population+" "+area+". Máximo de "+number(pop)+" habitantes."+(log?" Escala logarítmica.":""),
    describe:(e,count)=>detail(e,count,number(e.near)+" habitantes "+area+(log?"\nEscala logarítmica":""))
  });
  return {frequency,counts};
}
