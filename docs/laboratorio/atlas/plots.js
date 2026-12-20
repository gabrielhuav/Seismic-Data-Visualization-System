const compact = new Intl.NumberFormat("es-MX",{notation:"compact",maximumFractionDigits:1});
const number = n => compact.format(n);
const months = "Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic".split(" ");

function draw(id, series, label) {
  const canvas = document.getElementById(id);
  const ctx = canvas.getContext("2d");
  const scale = Math.min(devicePixelRatio || 1, 2);
  const width = canvas.clientWidth, height = canvas.clientHeight;
  canvas.width = width*scale;
  canvas.height = height*scale;
  ctx.scale(scale, scale);
  ctx.font = '12px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = "#526b76";
  ctx.textAlign = "center";
  canvas.setAttribute("role","img");
  canvas.setAttribute("aria-label",label);
  if (!series) {
    ctx.fillText("Sin registros para estos filtros",width/2,height/2);
    return;
  }
  const x = 58, y = 16, w = width-x-20, h = height-y-44;
  const top = Math.max(1,series.maxY);
  ctx.textAlign = "right";
  for (let i=0; i<=4; i++) {
    const yy = y+h-h*i/4;
    ctx.strokeStyle = "#e4ecec";
    ctx.beginPath(); ctx.moveTo(x,yy);ctx.lineTo(x+w,yy);ctx.stroke();
    ctx.fillText(number(top*i/4),x-8,yy+4);
  }
  ctx.textAlign = "center";
  if (series.bars) {
    const step = w/series.bars.length;
    const skip = Math.max(1,Math.ceil(29/step));
    series.bars.forEach(([name,n],i)=>{
      const size=h*n/top;
      ctx.fillStyle = series.color || "#138479";
      ctx.fillRect(x+i*step+step*.1,y+h-size,step*.8,size);
      ctx.fillStyle = "#425c67";
      if (i%skip===0) ctx.fillText(name,x+(i+.5)*step,y+h+17);
      if (step>=35 && n) ctx.fillText(number(n),x+(i+.5)*step,y+h-size-5);
    });
  } else {
    const min = series.minX, span = Math.max(.1,series.maxX-min);
    const steps = w>420 ? 6 : 4;
    for (let i=0;i<=steps;i++) ctx.fillText((min+span*i/steps).toFixed(1),x+w*i/steps,y+h+17);
    ctx.fillStyle = series.color;
    ctx.globalAlpha = series.rows.length>10000 ? .12 : .55;
    for (const e of series.rows) {
      const px=x+w*(e.mag-min)/span;
      const py=y+h-h*e[series.key]/top;
      ctx.fillRect(px-1.6,py-1.6,3.2,3.2);
    }
    ctx.globalAlpha=1;
  }
  ctx.fillStyle="#526b76";
  ctx.fillText(series.caption,x+w/2,height-3);
}

export function charts(data) {
  const rows=data.events;
  const field=data.filter.calendar;
  const yearCount=data.from.slice(0,4)!==data.to.slice(0,4);
  const times = new Map(), mags = new Map();
  const first=yearCount ? +data.from.slice(0,4) : +data.from.slice(5,7);
  const last=yearCount ? +data.to.slice(0,4) : +data.to.slice(5,7);
  for(let n=first;n<=last;n++) times.set(n,0);
  let depth=0, pop=0, min=Infinity, max=-Infinity;
  for (const e of rows) {
    const mark=Math.floor(e.mag*2)/2;
    mags.set(mark,(mags.get(mark)||0)+1);
    const key=yearCount ? +e[field].slice(0,4) : +e[field].slice(5,7);
    times.set(key,(times.get(key)||0)+1);
    depth=Math.max(depth,e.depth);
    pop=Math.max(pop,e.near);
    min=Math.min(min,e.mag); max=Math.max(max,e.mag);
  }
  const frequency=[];
  for(let n=Math.floor(min*2)/2;n<=max;n+=.5) frequency.push([n.toFixed(1),mags.get(n)||0]);
  const counts=Array.from(times,([key,n])=>[yearCount ? String(key) : months[key-1],n]);
  document.getElementById("periodTitle").textContent=yearCount ? "Sismos por año" : "Sismos por mes";
  function bars(id, values, caption) {
    const maxY=4*Math.ceil(Math.max(...values.map(v=>v[1]))/4);
    const color=data.historical ? (id==="hist"?"#6472c1":"#579f67") : null;
    draw(id,rows.length ? {bars:values,caption,maxY,color}:null,caption+" · "+values.map(v=>v.join(" = ")).join(", "));
  }
  bars("hist", frequency, "Magnitud inicial de cada intervalo de 0.5");
  bars("months", counts, yearCount ? "Año" : "Mes");
  const base={rows,minX:Math.floor(min),maxX:Math.max(Math.floor(min)+1,Math.ceil(max))};
  draw("scatter",rows.length ? {...base, key:"depth",maxY:depth,color:data.historical?"#dd3367":"#007c76",caption:"Magnitud · eje vertical en km"}:null,
    "Profundidad frente a magnitud. Máximo de "+depth+" km.");
  const measure=data.historical?"Población estatal archivada.":"Población censal a "+data.filter.radius+" km o menos.";
  draw("exposure",rows.length ? {...base, key:"near",maxY:pop,color:data.historical?"#943dac":"#ab4934",caption:"Magnitud · eje vertical en habitantes"}:null,
    measure+" Máximo de "+pop+" habitantes.");
  return {frequency,counts};
}
