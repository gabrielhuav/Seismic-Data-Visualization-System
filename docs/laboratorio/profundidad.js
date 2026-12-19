import {loadCatalog} from "../catalog.js";

const diaMs = 86_400_000;
const rad = Math.PI / 180;
const radioTerrestreKm = 6371;
const maximoPuntos = 4000;
const porPagina = 25;
const colores = {ancla: "#112e3b", antes: "#b7492f", despues: "#007e74", simultaneo: "#655382"};
const numeros = new Intl.NumberFormat("es-MX", {maximumFractionDigits: 3});

export function instante(evento) {
  if (!evento.utc || !evento.time) return NaN;
  return Date.parse(`${evento.utc}T${evento.time}Z`);
}

export function distanciaEpicentral(a, b) {
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * radioTerrestreKm * Math.asin(Math.sqrt(Math.min(1, Math.max(0, h))));
}

function coordenadas(evento) {
  return Number.isFinite(evento.lat) && Number.isFinite(evento.lon)
    && Math.abs(evento.lat) <= 90 && Math.abs(evento.lon) <= 180;
}

function profundidadValida(evento) {
  return Number.isFinite(evento.depth) && evento.depth >= 0;
}

export function buscarVecinos(eventos, ancla, {radio, antes, despues, magnitud}) {
  const fechaAncla = instante(ancla);
  if (!Number.isFinite(fechaAncla) || !coordenadas(ancla)) return [];
  const vecinos = [];
  for (const evento of eventos) {
    if (evento.id === ancla.id || !coordenadas(evento) || !Number.isFinite(evento.mag) || evento.mag < magnitud) continue;
    const diferencia = instante(evento) - fechaAncla;
    if (!Number.isFinite(diferencia) || diferencia < -antes * diaMs || diferencia > despues * diaMs) continue;
    const distancia = distanciaEpicentral(ancla, evento);
    if (distancia > radio) continue;
    vecinos.push({evento, dias: diferencia / diaMs, distancia, grupo: diferencia < 0 ? "antes" : diferencia > 0 ? "despues" : "simultaneo"});
  }
  return vecinos.sort((a, b) => a.dias - b.dias || a.distancia - b.distancia || a.evento.id - b.evento.id);
}

export function normalizaDatos(ancla, evento, distancia) {
  const dLon = (evento.lon - ancla.lon) * rad;
  const lat1 = ancla.lat * rad;
  const lat2 = evento.lat * rad;
  const rumbo = Math.atan2(Math.sin(dLon) * Math.cos(lat2), Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon));
  return {este: Math.sin(rumbo) * distancia, norte: Math.cos(rumbo) * distancia, profundidad: evento.depth};
}

export function proyeccion(punto, giro, inclinacion, factor) {
  const x = punto.este * Math.cos(giro) - punto.norte * Math.sin(giro);
  const norte = punto.este * Math.sin(giro) + punto.norte * Math.cos(giro);
  const z = punto.profundidad * factor;
  return {x, y: z * Math.cos(inclinacion) - norte * Math.sin(inclinacion), orden: norte * Math.cos(inclinacion) + z * Math.sin(inclinacion)};
}

const id = (nombre) => document.getElementById(nombre);

function nodo(tipo, texto, clase) {
  const elemento = document.createElement(tipo);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
}

function fechaMostrada(evento) {
  return evento.utc && evento.time ? `${evento.utc} ${evento.time}` : "Sin fecha UTC";
}

function etiqueta(valor, vacio = "Sin dato") {
  return Number.isFinite(valor) ? numeros.format(valor) : vacio;
}

const vistaInicial = {giro: -.48, inclinacion: .63, zoom: 1, factor: 1};
const camara = {...vistaInicial};
let datos;
let anclaActual;
let parametros;
let filas = [];
let puntos = [];
let proyectados = [];
let dibujados = 0;
let pagina = 0;
let seleccionado;
let enArrastre;
let raf;

function estado(texto, error = false) {
  const mensaje = id("estado");
  mensaje.textContent = texto;
  mensaje.classList.toggle("error", error);
}

function preparaPuntos() {
  const disponibles = filas.filter(({evento}) => profundidadValida(evento));
  const n = Math.min(disponibles.length, maximoPuntos);
  const muestra = Array.from({length: n}, (_, i) => disponibles[Math.floor(i * disponibles.length / n)]);
  puntos = muestra.map((fila) => ({...normalizaDatos(anclaActual, fila.evento, fila.distancia), fila}));
  if (profundidadValida(anclaActual)) {
    puntos.push({este: 0, norte: 0, profundidad: anclaActual.depth, fila: {evento: anclaActual, dias: 0, distancia: 0, grupo: "ancla"}});
  }
  dibujados = muestra.length;
  const sinProfundidad = filas.length - disponibles.length;
  const muestraTexto = dibujados < disponibles.length ? ` Se distribuyen ${numeros.format(dibujados)} puntos a lo largo de la ventana para mantener fluida la vista.` : "";
  const faltaAncla = profundidadValida(anclaActual) ? "" : " El ancla carece de profundidad y se conserva como origen epicentral.";
  id("limite-vista").textContent = `Profundidad en km bajo la superficie. ${numeros.format(sinProfundidad)} vecinos sin profundidad quedan en la tabla y el CSV.${muestraTexto}${faltaAncla}`;
}

function solicitaDibujo() {
  if (raf === undefined) raf = requestAnimationFrame(() => { raf = undefined; dibuja(); });
}

function dibuja() {
  const canvas = id("vista");
  const {width, height} = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const dpi = window.devicePixelRatio || 1;
  const px = Math.round(width * dpi);
  const py = Math.round(height * dpi);
  if (canvas.width !== px || canvas.height !== py) { canvas.width = px; canvas.height = py; }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(dpi, 0, 0, dpi, 0, 0);
  ctx.clearRect(0, 0, width, height);
  if (!anclaActual) return;

  const span = parametros.radio;
  const haySeleccion = seleccionado && profundidadValida(seleccionado.evento);
  const extra = haySeleccion && !puntos.some((punto) => punto.fila.evento.id === seleccionado.evento.id)
    ? [{...normalizaDatos(anclaActual, seleccionado.evento, seleccionado.distancia), fila: seleccionado}]
    : [];
  const visibles = extra.length ? puntos.concat(extra) : puntos;
  const mayorProfundidad = visibles.reduce((mayor, punto) => Math.max(mayor, punto.profundidad), 0);
  const paso = Math.max(5, Math.ceil(mayorProfundidad / 20) * 5);
  const maxProfundidad = 4 * paso;
  const transforma = (este, norte, profundidad) => proyeccion({este, norte, profundidad}, camara.giro, camara.inclinacion, camara.factor);
  const esquinas = [];
  for (const este of [-span, span]) for (const norte of [-span, span]) {
    esquinas.push(transforma(este, norte, 0), transforma(este, norte, maxProfundidad));
  }
  const minX = Math.min(...esquinas.map((p) => p.x));
  const maxX = Math.max(...esquinas.map((p) => p.x));
  const minY = Math.min(...esquinas.map((p) => p.y));
  const maxY = Math.max(...esquinas.map((p) => p.y));
  const escala = Math.min((width - 56) / (maxX - minX), (height - 62) / (maxY - minY)) * camara.zoom;
  const centroX = width / 2 - (maxX + minX) / 2 * escala;
  const centroY = height / 2 - (maxY + minY) / 2 * escala;
  const coloca = (p) => ({x: centroX + p.x * escala, y: centroY + p.y * escala, orden: p.orden});
  const proyecta = (este, norte, depth) => coloca(transforma(este, norte, depth));

  function linea(a, b, color = "#c6d5da", dash = []) {
    ctx.beginPath();
    ctx.setLineDash(dash);
    ctx.strokeStyle = color;
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (let j = -4; j <= 4; j++) {
    const t = j * span / 4;
    linea(proyecta(-span, t, 0), proyecta(span, t, 0));
    linea(proyecta(t, -span, 0), proyecta(t, span, 0));
  }
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const angulo = i * 2 * Math.PI / 64;
    const borde = proyecta(span * Math.cos(angulo), span * Math.sin(angulo), 0);
    if (i === 0) ctx.moveTo(borde.x, borde.y);
    else ctx.lineTo(borde.x, borde.y);
  }
  ctx.strokeStyle = "#6d9090";
  ctx.stroke();
  const origen = proyecta(0, 0, 0);
  const este = proyecta(span, 0, 0);
  const norte = proyecta(0, span, 0);
  linea(origen, este, "#667d85");
  linea(origen, norte, "#667d85");
  ctx.fillStyle = "#344e59";
  ctx.font = "12px system-ui";
  ctx.fillText("E", este.x + 4, este.y + 2);
  ctx.fillText("N", norte.x + 4, norte.y - 4);
  const ejeX = -span;
  const ejeY = -span;
  linea(proyecta(ejeX, ejeY, 0), proyecta(ejeX, ejeY, maxProfundidad), "#82949a");
  for (let d = 0; d <= maxProfundidad; d += paso) {
    const marca = proyecta(ejeX, ejeY, d);
    linea(marca, {x: marca.x + 5, y: marca.y}, "#82949a");
    ctx.fillText(`${d} km`, marca.x + 8, marca.y + 4);
  }
  if (profundidadValida(anclaActual)) linea(origen, proyecta(0, 0, anclaActual.depth), "#667d85", [4, 3]);
  proyectados = visibles.map((p) => ({...proyecta(p.este, p.norte, p.profundidad), fila: p.fila})).sort((a, b) => a.orden - b.orden);
  const marcado = seleccionado?.evento.id;
  for (const punto of proyectados) {
    const {fila} = punto;
    const principal = fila.grupo === "ancla";
    const r = principal ? 6.5 : Math.min(5.6, 1.7 + (fila.evento.mag ?? 0) * .47);
    ctx.beginPath();
    ctx.arc(punto.x, punto.y, r, 0, 2 * Math.PI);
    ctx.globalAlpha = principal ? 1 : dibujados > 700 ? .54 : .74;
    ctx.fillStyle = colores[fila.grupo];
    ctx.fill();
    ctx.globalAlpha = 1;
    if (principal || fila.evento.id === marcado) {
      ctx.strokeStyle = "white";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }
}

function selecciona(fila) {
  seleccionado = fila;
  const evento = fila.evento;
  const prof = profundidadValida(evento) ? `${etiqueta(evento.depth)} km de profundidad` : "Profundidad no disponible";
  id("seleccion").textContent = `ID ${evento.id} · ${fechaMostrada(evento)} · M ${etiqueta(evento.mag)} · ${prof} · ${evento.ref || "Sin referencia SSN"}`;
  muestraTabla();
  solicitaDibujo();
}

function muestraTabla() {
  const inicio = pagina * porPagina;
  const trozo = filas.slice(inicio, inicio + porPagina);
  const fragmento = document.createDocumentFragment();
  for (const fila of trozo) {
    const evento = fila.evento;
    const tr = nodo("tr", undefined, seleccionado?.evento.id === evento.id ? "seleccionado" : undefined);
    const idCelda = nodo("td");
    const enlace = nodo("button", evento.id, "ver-evento");
    enlace.type = "button";
    enlace.setAttribute("aria-label", `Mostrar detalles del evento ${evento.id}`);
    enlace.addEventListener("click", () => {
      selecciona(fila);
      const filaActual = [...id("filas").querySelectorAll("button")].find((boton) => boton.textContent === String(evento.id));
      filaActual?.focus();
    });
    idCelda.append(enlace);
    tr.append(idCelda, nodo("td", fechaMostrada(evento)), nodo("td", etiqueta(fila.dias)), nodo("td", etiqueta(fila.distancia)),
      nodo("td", etiqueta(evento.mag)), nodo("td", profundidadValida(evento) ? etiqueta(evento.depth) : "Sin dato"), nodo("td", evento.ref || "—"));
    fragmento.append(tr);
  }
  if (!trozo.length) {
    const tr = nodo("tr");
    const td = nodo("td", "No se encontraron vecinos con estos criterios.");
    td.colSpan = 7;
    tr.append(td);
    fragmento.append(tr);
  }
  id("filas").replaceChildren(fragmento);
  const paginas = Math.ceil(filas.length / porPagina);
  id("pagina").textContent = paginas ? `Página ${pagina + 1} de ${paginas}` : "";
  id("anterior").disabled = pagina === 0;
  id("siguiente").disabled = pagina + 1 >= paginas;
  id("exportar").disabled = !filas.length;
  const anteriores = filas.filter(({grupo}) => grupo === "antes").length;
  const posteriores = filas.filter(({grupo}) => grupo === "despues").length;
  const simultaneos = filas.length - anteriores - posteriores;
  id("recuento").textContent = `${numeros.format(filas.length)} vecinos · ${numeros.format(anteriores)} antes · ${numeros.format(posteriores)} después · ${numeros.format(simultaneos)} al mismo instante`;
}

function recalcula() {
  if (!datos || !id("consulta").reportValidity()) return;
  const numId = id("ancla").valueAsNumber;
  const elegido = datos.events.find((evento) => Number(evento.id) === numId);
  if (!elegido || !Number.isFinite(instante(elegido)) || !coordenadas(elegido)) {
    const texto = `El ID ${numId} no está en el catálogo o requiere coordenadas y hora UTC. Corrige el ID para ejecutar una nueva consulta.`;
    estado(anclaActual ? `${texto} Se conserva el resultado del ID ${anclaActual.id}.` : texto, true);
    return;
  }
  anclaActual = elegido;
  parametros = {
    radio: id("radio").valueAsNumber, antes: id("antes").valueAsNumber,
    despues: id("despues").valueAsNumber, magnitud: id("magnitud").valueAsNumber,
  };
  filas = buscarVecinos(datos.events, elegido, parametros);
  pagina = 0;
  estado(`Radio ${parametros.radio} km · ventana −${parametros.antes} a +${parametros.despues} días · M ≥ ${parametros.magnitud}`);
  id("resumen-ancla").textContent = `Ancla ${elegido.id} · ${fechaMostrada(elegido)} UTC · M ${etiqueta(elegido.mag)} · ${elegido.ref || "Sin referencia SSN"}`;
  id("resumen-ancla").hidden = false;
  preparaPuntos();
  selecciona({evento: elegido, dias: 0, distancia: 0, grupo: "ancla"});
}

function valorCsv(valor) {
  const texto = String(valor ?? "");
  const seguro = typeof valor === "string" && /^[=+@\-\t\r]/.test(texto) ? `'${texto}` : texto;
  return `"${seguro.replaceAll('"', '""')}"`;
}

function exporta() {
  const lineas = [["ancla_id", "ancla_fecha_hora_utc", "ancla_magnitud", "ancla_latitud", "ancla_longitud", "ancla_profundidad_km",
    "radio_km", "dias_antes", "dias_despues", "magnitud_minima",
    "evento_id", "fecha_hora_utc", "distancia_epicentral_km", "diferencia_dias", "posicion_temporal", "magnitud", "latitud",
    "longitud", "profundidad_km", "estado_ssn", "referencia_ssn", "revision_catalogo"]];
  const criterios = [anclaActual.id, `${anclaActual.utc}T${anclaActual.time}Z`, anclaActual.mag,
    anclaActual.lat, anclaActual.lon, profundidadValida(anclaActual) ? anclaActual.depth : null,
    parametros.radio, parametros.antes, parametros.despues, parametros.magnitud];
  for (const {evento, distancia, dias, grupo} of filas) {
    lineas.push([...criterios, evento.id, `${evento.utc}T${evento.time}Z`, distancia, dias, grupo, evento.mag,
      evento.lat, evento.lon, profundidadValida(evento) ? evento.depth : null, evento.state, evento.ref, datos.meta.source]);
  }
  const enlace = nodo("a");
  const csv = lineas.map((fila) => fila.map(valorCsv).join(",")).join("\r\n");
  enlace.href = URL.createObjectURL(new Blob(["\uFEFF", csv, "\r\n"], {type: "text/csv;charset=utf-8"}));
  enlace.download = `ssn-vecinos-${anclaActual.id}-${parametros.radio}km.csv`;
  enlace.click();
  setTimeout(() => URL.revokeObjectURL(enlace.href), 1000);
}

function acerca(factor) {
  camara.zoom = Math.min(5, Math.max(.5, camara.zoom * factor));
  solicitaDibujo();
}

function rota(giro, inclinacion) {
  camara.giro = (camara.giro + giro) % (2 * Math.PI);
  camara.inclinacion = Math.min(1.42, Math.max(.12, camara.inclinacion + inclinacion));
  solicitaDibujo();
}

function reinicia() {
  Object.assign(camara, vistaInicial);
  id("exageracion").value = "1";
  id("factor").textContent = "1.0×";
  solicitaDibujo();
}

function enlaza() {
  const canvas = id("vista");
  const teclas = {ArrowLeft: () => rota(-.11, 0), ArrowRight: () => rota(.11, 0), ArrowUp: () => rota(0, .11), ArrowDown: () => rota(0, -.11),
    "+": () => acerca(1.16), "=": () => acerca(1.16), "-": () => acerca(1 / 1.16), "0": reinicia};
  canvas.addEventListener("keydown", (e) => { if (anclaActual && teclas[e.key]) { e.preventDefault(); teclas[e.key](); } });
  canvas.addEventListener("wheel", (e) => { if (anclaActual) { e.preventDefault(); acerca(e.deltaY < 0 ? 1.12 : 1 / 1.12); } }, {passive: false});
  canvas.addEventListener("pointerdown", (e) => {
    if (!anclaActual || !e.isPrimary || e.button !== 0) return;
    enArrastre = {id: e.pointerId, x: e.clientX, y: e.clientY, recorrido: 0};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    if (enArrastre?.id !== e.pointerId) return;
    const dx = e.clientX - enArrastre.x;
    const dy = e.clientY - enArrastre.y;
    enArrastre.x = e.clientX;
    enArrastre.y = e.clientY;
    enArrastre.recorrido += Math.abs(dx) + Math.abs(dy);
    if (enArrastre.recorrido > 4) rota(dx / 145, dy / 145);
  });
  canvas.addEventListener("pointerup", (e) => {
    if (enArrastre?.id !== e.pointerId) return;
    if (enArrastre.recorrido <= 4) {
      const rect = canvas.getBoundingClientRect();
      let cercano;
      let menor = 12;
      for (const punto of proyectados) {
        const distancia = Math.hypot(punto.x - e.clientX + rect.left, punto.y - e.clientY + rect.top);
        if (distancia <= menor) { menor = distancia; cercano = punto; }
      }
      if (cercano) selecciona(cercano.fila);
    }
    enArrastre = undefined;
  });
  canvas.addEventListener("pointercancel", () => { enArrastre = undefined; });
  new ResizeObserver(solicitaDibujo).observe(canvas);
  id("consulta").addEventListener("submit", (e) => { e.preventDefault(); recalcula(); });
  document.querySelectorAll("[data-ancla]").forEach((boton) => boton.addEventListener("click", () => {
    id("ancla").value = boton.dataset.ancla;
    recalcula();
  }));
  id("exageracion").addEventListener("input", (e) => {
    camara.factor = Number(e.target.value);
    id("factor").textContent = `${camara.factor.toFixed(1)}×`;
    solicitaDibujo();
  });
  id("reiniciar").addEventListener("click", reinicia);
  id("acercar").addEventListener("click", () => acerca(1.2));
  id("alejar").addEventListener("click", () => acerca(1 / 1.2));
  id("anterior").addEventListener("click", () => { pagina--; muestraTabla(); });
  id("siguiente").addEventListener("click", () => { pagina++; muestraTabla(); });
  id("exportar").addEventListener("click", exporta);
}

async function inicia() {
  enlaza();
  let notificado = 0;
  try {
    datos = await loadCatalog((fraccion) => {
      const progreso = Math.min(100, Math.floor(fraccion * 10) * 10);
      if (progreso > notificado) { notificado = progreso; estado(`Cargando el catálogo histórico · ${progreso}%`); }
    });
    for (const control of ["criterios", "exageracion", "reiniciar", "acercar", "alejar"]) id(control).disabled = false;
    recalcula();
  } catch (error) {
    estado("No se pudo cargar el catálogo. Abre de nuevo la página desde el sitio o el servidor local.", true);
  }
}

if (typeof document !== "undefined") inicia();
