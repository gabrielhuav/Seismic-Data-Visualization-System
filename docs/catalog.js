const data = new URL("./data/", import.meta.url);

export async function resource(path, compressed = false) {
  const response = await fetch(new URL(path, data));
  if (!response.ok) throw new Error("Falta el recurso " + path + " (" + response.status + ")");
  if (!compressed) return response.json();
  const buffer = await response.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const stream = new Blob([buffer]).stream();
  const plain = bytes[0] === 31 && bytes[1] === 139
    ? stream.pipeThrough(new DecompressionStream("gzip")) : stream;
  return new Response(plain);
}

let catalog;
export function loadCatalog(onProgress = () => {}) {
  if (!catalog) catalog = readCatalog(onProgress).catch(error => {
    catalog = undefined;
    throw error;
  });
  return catalog;
}

async function readCatalog(onProgress) {
  const [states, meta, packed] = await Promise.all([
    resource("states.json"), resource("manifest.json"), resource("events.bin", true)
  ]);
  const reader = packed.body.pipeThrough(new TextDecoderStream()).getReader();
  const events = [];
  let carry = "";
  for (;;) {
    const {value, done} = await reader.read();
    if (done) break;
    const lines = (carry + value).split("\n");
    carry = lines.pop();
    for (const line of lines) {
      const [id, date, utc, time, mag, lat, lon, depth, ref, state] = JSON.parse(line);
      events.push({id, date, utc, time, mag, lat, lon, depth, ref, state});
    }
    onProgress(events.length / meta.events);
  }
  if (carry.trim() || events.length !== meta.events) throw new Error("El catálogo se recibió incompleto");
  return {events, states, meta};
}
