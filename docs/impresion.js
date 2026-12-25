// El lienzo y las teselas de Leaflet se ubican en las coordenadas de pantalla.
// Mantener esa geometría al escalar la vista completa al ancho imprimible.
export function prepararMapa(selector) {
  const box=document.querySelector(selector);
  window.addEventListener("beforeprint",()=>{
    const w=box.offsetWidth, h=box.offsetHeight;
    if(!w || !h) return;
    box.style.setProperty("--paper-w",w+"px");
    box.style.setProperty("--paper-h",h+"px");
    box.style.setProperty("--paper-z",String(Math.min(1,650/w,360/h)));
  });
}
