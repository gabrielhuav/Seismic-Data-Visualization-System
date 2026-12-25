// INEGI, CE 2019, cuadro estatal 11.5. Actividad de 2018, sector privado y paraestatal.
// Clave de entidad, PBT, CI, VACB (miles de pesos) y sigla del tabulado oficial.
// Se conserva el redondeo de la fuente. Estos datos no estiman pérdidas por evento.
const totals = [
  ["01", 421977139, 267148102, 154829037, "Ags"],
  ["02", 615636270, 318480858, 297155412, "BC"],
  ["03", 104995821, 51828290, 53167531, "BCS"],
  ["04", 592383250, 46559671, 545823579, "Camp"],
  ["05", 1241790592, 808211963, 433578629, "Coah"],
  ["06", 80519129, 39268543, 41250586, "Col"],
  ["07", 191044293, 105949474, 85094819, "Chis"],
  ["08", 542572824, 254204539, 288368285, "Chih"],
  ["09", 4280286808, 1987650317, 2292636491, "CDMX"],
  ["10", 203320944, 110469400, 92851544, "Dgo"],
  ["11", 1364944423, 914316676, 450627748, "Gto"],
  ["12", 115003573, 48005188, 66998385, "Gro"],
  ["13", 401036694, 296548423, 104488271, "Hgo"],
  ["14", 1390382820, 795220954, 595161866, "Jal"],
  ["15", 1831551338, 1062045518, 769505820, "Mex"],
  ["16", 325855326, 173867374, 151987952, "Mich"],
  ["17", 232809819, 136759763, 96050056, "Mor"],
  ["18", 74815461, 37956664, 36858797, "Nay"],
  ["19", 2195663395, 1322881181, 872782214, "NL"],
  ["20", 334615730, 242632118, 91983612, "Oax"],
  ["21", 775086005, 484561820, 290524185, "Pue"],
  ["22", 670968411, 418903768, 252064643, "Qro"],
  ["23", 248330244, 123624881, 124705363, "QRoo"],
  ["24", 614215644, 348513701, 265701943, "SLP"],
  ["25", 269789101, 135802806, 133986295, "Sin"],
  ["26", 679332351, 354092267, 325240084, "Son"],
  ["27", 436317544, 191019008, 245298536, "Tab"],
  ["28", 609593763, 333817107, 275776656, "Tamps"],
  ["29", 126912343, 76259219, 50653124, "Tlax"],
  ["30", 885308837, 563498999, 321809838, "Ver"],
  ["31", 219909607, 117461522, 102448085, "Yuc"],
  ["32", 135280474, 60889604, 74390870, "Zac"],
];

export function withEconomy(states) {
  const data=new Map();
  for(const [id,production,intermediate,added,code] of totals) {
    if(data.has(id) || ![production,intermediate,added].every(Number.isSafeInteger) ||
       Math.abs(production-intermediate-added)>1) throw Error("Revisar el cuadro 11.5 de "+id);
    const source="https://www.inegi.org.mx/app/cuadroentidad/"+code+"/2020/11/11_5";
    data.set(id,{production,intermediate,added,source});
  }
  if(data.size!==32 || states.length!==32 || new Set(states.map(s=>s.id)).size!==32)
    throw Error("Cobertura económica incompleta");
  return states.map(s=>{
    if(!data.has(s.id)) throw Error("Entidad sin datos económicos");
    return {...s,...data.get(s.id)};
  });
}
