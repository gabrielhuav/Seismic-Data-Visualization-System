"use strict";

const porId = (id) => document.getElementById(id);
const entero = new Intl.NumberFormat("es-MX");
const decimal = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 3 });
const porcentaje = new Intl.NumberFormat("es-MX", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 2 });
const filasPagina = 25;
const nombres = {
  original_all: "Fecha del almacén · todas las redes",
  corrected_all: "UTC reconstruida · todas las redes",
  original_independent: "Fecha del almacén · sin UNM",
  corrected_independent: "UTC reconstruida · sin UNM"
};
const orden = ["original_all", "corrected_all", "original_independent", "corrected_independent"];
const controles = {
  anioResumen: porId("anio-cobertura"),
  magResumen: porId("mag-cobertura"),
  anioPar: porId("anio-par"),
  magPar: porId("mag-par"),
  escenario: porId("escenario"),
  busqueda: porId("busqueda"),
  deltaMag: porId("delta-mag"),
  deltaTiempo: porId("delta-tiempo"),
  deltaDistancia: porId("delta-distancia"),
  limpiarDiscrepancia: porId("limpiar-discrepancia"),
  exportar: porId("exportar"),
  anterior: porId("anterior"),
  siguiente: porId("siguiente"),
  tehuantepec: porId("buscar-tehuantepec")
};
const filtrosDiscrepancia = [controles.deltaMag, controles.deltaTiempo, controles.deltaDistancia];
let datos;
let resultado = [];
let pagina = 0;
let minimosAplicados = [];

function nodo(etiqueta, texto, clase) {
  const elemento = document.createElement(etiqueta);
  if (texto !== undefined) elemento.textContent = texto;
  if (clase) elemento.className = clase;
  return elemento;
}

function agregaAnios(selector, anios) {
  for (const anio of anios) {
    const opcion = nodo("option", anio);
    opcion.value = anio;
    selector.append(opcion);
  }
}

function resumen() {
  const anio = controles.anioResumen.value;
  const magnitud = controles.magResumen.value;
  const total = datos.denominadores[anio]?.[magnitud] ?? 0;
  const fragmento = document.createDocumentFragment();
  const periodo = anio === "todos" ? "Todo el periodo" : anio;
  fragmento.append(nodo("p", `${periodo} · ${entero.format(total)} registros SSN con M ≥ ${magnitud}`, "denominador"));
  for (const nombre of orden) {
    const numerador = datos.escenarios[nombre].numeradores[anio]?.[magnitud] ?? 0;
    const razon = total ? numerador / total : 0;
    const fila = nodo("div", undefined, "fila-grafico");
    const pista = nodo("div", undefined, "pista");
    pista.setAttribute("aria-hidden", "true");
    const barra = nodo("span", undefined, nombre.startsWith("corrected") ? "barra-utc" : "barra-original");
    barra.style.width = `${razon * 100}%`;
    pista.append(barra);
    const valor = total ? `${entero.format(numerador)} / ${entero.format(total)} · ${porcentaje.format(razon)}` : "Sin eventos SSN";
    fila.append(nodo("span", nombres[nombre]), pista, nodo("strong", valor));
    fragmento.append(fila);
  }
  porId("comparacion").replaceChildren(fragmento);
}

function normaliza(texto) {
  return String(texto).normalize("NFD").replace(/\p{Diacritic}/gu, "").toLocaleLowerCase("es-MX");
}

function mediana(valores) {
  valores.sort((a, b) => a - b);
  const medio = Math.floor(valores.length / 2);
  return valores.length % 2 ? valores[medio] : (valores[medio - 1] + valores[medio]) / 2;
}

function resumenPares(totalBase) {
  const usoMinimos = minimosAplicados.some((minimo) => minimo !== null);
  const titulo = usoMinimos ? `${entero.format(resultado.length)} de ${entero.format(totalBase)} pares cumplen los mínimos` : "Discrepancias de los pares seleccionados";
  const piezas = [nodo("p", resultado.length || usoMinimos ? titulo : "Sin pares para resumir")];
  if (resultado.length) {
    const medidores = nodo("dl");
    for (const [nombre, columna, unidad] of [["Mediana |ΔM|", 4, ""], ["Mediana |Δt|", 2, " s"], ["Mediana distancia", 3, " km"]]) {
      const grupo = nodo("div");
      grupo.append(nodo("dt", nombre), nodo("dd", `${decimal.format(mediana(resultado.map((par) => Math.abs(par[columna]))))}${unidad}`));
      medidores.append(grupo);
    }
    piezas.push(medidores);
  }
  porId("resumen-pares").replaceChildren(...piezas);
}

function limpiaMinimos() {
  for (const campo of filtrosDiscrepancia) campo.value = "";
}

function selecciona() {
  const estado = porId("estado-discrepancia");
  const invalido = filtrosDiscrepancia.some((campo) => !campo.validity.valid);
  controles.limpiarDiscrepancia.disabled = !invalido && filtrosDiscrepancia.every((campo) => campo.value === "");
  estado.hidden = !invalido;
  estado.textContent = invalido ? "Escribe valores mayores o iguales a cero para actualizar y exportar la selección." : "";
  if (invalido) {
    controles.exportar.disabled = true;
    controles.anterior.disabled = true;
    controles.siguiente.disabled = true;
    return;
  }
  minimosAplicados = filtrosDiscrepancia.map((campo) => campo.value === "" ? null : campo.valueAsNumber);
  const [minMag, minTiempo, minDistancia] = minimosAplicados;
  const anio = controles.anioPar.value;
  const magnitud = controles.magPar.value;
  const consulta = normaliza(controles.busqueda.value.trim());
  const base = datos.escenarios[controles.escenario.value].pares.filter((par) => {
    const ssn = datos.ssn[par[0]];
    if (anio !== "todos" && ssn[1].slice(0, 4) !== anio) return false;
    if (magnitud !== "todos" && ssn[2] < Number(magnitud)) return false;
    if (!consulta) return true;
    const usgs = datos.usgs[par[1]];
    return normaliza(`${par[0]} ${usgs[0]} ${ssn[5]} ${usgs[9]}`).includes(consulta);
  });
  resultado = base.filter(([, , segundos, distancia, magnitud]) => Math.abs(magnitud) >= (minMag ?? 0)
    && Math.abs(segundos) >= (minTiempo ?? 0) && distancia >= (minDistancia ?? 0));
  resultado.sort((uno, dos) => datos.ssn[dos[0]][1].localeCompare(datos.ssn[uno[0]][1]) || uno[0] - dos[0]);
  resumenPares(base.length);
  pagina = 0;
  muestraPagina();
}

function fechaVisible(iso) {
  return `${iso.slice(0, 10)} · ${iso.slice(11, -1)}`;
}

function muestraPagina() {
  const total = resultado.length;
  const paginas = Math.ceil(total / filasPagina);
  const comienzo = pagina * filasPagina;
  const corte = resultado.slice(comienzo, comienzo + filasPagina);
  const fragmento = document.createDocumentFragment();
  const usaUtc = controles.escenario.value.startsWith("corrected");
  for (const par of corte) {
    const [id, idPublico, segundos, kms, deltaMagnitud] = par;
    const ssn = datos.ssn[id];
    const usgs = datos.usgs[idPublico];
    const fila = nodo("tr");
    const enlace = nodo("a", usgs[0]);
    enlace.href = `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(usgs[0])}`;
    const comcat = nodo("td");
    comcat.append(enlace, nodo("small", `${usgs[6].toUpperCase()}${usgs[10] ? " · aporte UNM" : ""}`));
    fila.append(nodo("td", id), comcat, nodo("td", fechaVisible(ssn[usaUtc ? 1 : 0]), "fecha"),
      nodo("td", fechaVisible(usgs[1]), "fecha"), nodo("td", `${decimal.format(ssn[2])} / ${decimal.format(usgs[2])} ${usgs[5]}`),
      nodo("td", decimal.format(deltaMagnitud)), nodo("td", decimal.format(segundos)), nodo("td", decimal.format(kms)), nodo("td", ssn[5]));
    fragmento.append(fila);
  }
  if (!total) {
    const fila = nodo("tr");
    const mensaje = nodo("td", "No se encontraron pares con esos filtros.");
    mensaje.colSpan = 9;
    fila.append(mensaje);
    fragmento.append(fila);
  }
  porId("filas").replaceChildren(fragmento);
  porId("recuento").textContent = total ? `${entero.format(comienzo + 1)}–${entero.format(comienzo + corte.length)} de ${entero.format(total)} pares` : "0 pares";
  porId("pagina").textContent = total ? `Página ${entero.format(pagina + 1)} de ${entero.format(paginas)}` : "";
  controles.anterior.disabled = pagina === 0;
  controles.siguiente.disabled = pagina + 1 >= paginas;
  controles.exportar.disabled = total === 0;
}

function valorCsv(valor) {
  const cadena = String(valor ?? "");
  const segura = typeof valor === "string" && /^[=+@\-\t\r]/.test(cadena) ? `'${cadena}` : cadena;
  return `"${segura.replaceAll('"', '""')}"`;
}

function exportaCsv() {
  const encabezados = ["escenario", "ssn_id", "comcat_id", "ssn_fecha_dw", "ssn_fecha_utc_reconstruida", "comcat_fecha_utc",
    "ssn_magnitud", "comcat_magnitud", "comcat_escala", "comcat_red", "comcat_origen_localizacion", "comcat_origen_magnitud",
    "comcat_aporte_unm", "ssn_latitud", "ssn_longitud", "comcat_latitud", "comcat_longitud", "diferencia_tiempo_segundos",
    "distancia_km", "diferencia_magnitud", "puntuacion_emparejamiento", "ssn_referencia", "comcat_referencia",
    "diferencia_tiempo_abs_segundos", "diferencia_magnitud_abs", "minimo_abs_magnitud", "minimo_abs_tiempo_segundos", "minimo_distancia_km"];
  const escenario = controles.escenario.value;
  const contenido = [encabezados.map(valorCsv).join(",")];
  for (const [id, idPublico, segundos, distancia, deltaMagnitud, puntuacion] of resultado) {
    const ssn = datos.ssn[id];
    const usgs = datos.usgs[idPublico];
    const fila = [escenario, id, usgs[0], ssn[0], ssn[1], usgs[1], ssn[2], usgs[2], usgs[5], usgs[6], usgs[7], usgs[8],
      usgs[10], ssn[3], ssn[4], usgs[3], usgs[4], segundos, distancia, deltaMagnitud, puntuacion, ssn[5], usgs[9],
      Math.abs(segundos), Math.abs(deltaMagnitud), ...minimosAplicados];
    contenido.push(fila.map(valorCsv).join(","));
  }
  const archivo = new Blob(["\uFEFF", contenido.join("\r\n"), "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(archivo);
  const enlace = nodo("a");
  enlace.href = url;
  enlace.download = `usgs-pares-${escenario}-${controles.anioPar.value}.csv`;
  enlace.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function inicializa() {
  try {
    const respuesta = await fetch("./datos/usgs-contraste.json");
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    datos = await respuesta.json();
    if (datos.version !== 1) throw new Error("Versión de datos incompatible");
    const anios = Object.keys(datos.denominadores).filter((k) => k !== "todos").sort().reverse();
    agregaAnios(controles.anioResumen, anios);
    agregaAnios(controles.anioPar, anios);
    porId("fechas-movidas").textContent = `${entero.format(datos.lectura.ssn.fechas_movidas)} registros`;
    resumen();
    selecciona();
    controles.anioResumen.disabled = false;
    controles.magResumen.disabled = false;
    controles.tehuantepec.disabled = false;
    porId("filtros").disabled = false;
    porId("filtros-discrepancia").disabled = false;
    porId("estado-carga").hidden = true;
  } catch (error) {
    porId("estado-carga").textContent = "No se cargaron los datos. Si abriste el archivo directamente, usa el servidor local indicado en el método.";
  }
}

for (const control of [controles.anioResumen, controles.magResumen]) control.addEventListener("change", resumen);
for (const control of [controles.escenario, controles.anioPar, controles.magPar]) control.addEventListener("change", selecciona);
controles.busqueda.addEventListener("input", selecciona);
for (const control of filtrosDiscrepancia) control.addEventListener("input", selecciona);
controles.limpiarDiscrepancia.addEventListener("click", () => { limpiaMinimos(); selecciona(); });
controles.anterior.addEventListener("click", () => { pagina -= 1; muestraPagina(); });
controles.siguiente.addEventListener("click", () => { pagina += 1; muestraPagina(); });
controles.exportar.addEventListener("click", exportaCsv);
controles.tehuantepec.addEventListener("click", () => {
  controles.escenario.value = "corrected_independent";
  controles.anioPar.value = "2017";
  controles.magPar.value = "4.5";
  controles.busqueda.value = "us2000ahv0";
  limpiaMinimos();
  selecciona();
  controles.busqueda.focus();
});
inicializa();
