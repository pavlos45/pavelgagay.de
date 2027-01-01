// Packt Modelle für das Web: node tools/pack.mjs <Ordner mit frischen .glb> [teil …]
// Schreibt nach public/models. Braucht cwebp und „npm install“.
//
// Geometrie: Meshopt (EXT_meshopt_compression). Lage und UV bleiben Gleitkommazahlen im selben
// Koordinatensystem, nur unsichtbar feine Nachkommastellen fallen weg. Namen und Aufbau bleiben gleich.
// Texturen: WebP. Nur auf frisch erzeugte Modelle anwenden, jeder Lauf kostet Bildqualität.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MeshoptEncoder } from "meshoptimizer";

const OUT = new URL("../public/models/", import.meta.url);
const EXT = "EXT_meshopt_compression";
const QUALITY = { color: 70, data: 65 }; // data: Normalen, Rauheit, Verdeckung
const POSITION_BITS = 16; // Mantisse je Achse: unter 0,02 mm am Tisch, 5 mm in 300 m Entfernung
const UV_BITS = 15;
const NORMAL_BITS = 12; // glänzender Lack zeigt gröbere Stufen

const FLOAT = 5126;
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const BYTES = { 5121: 1, 5123: 2, 5125: 4, [FLOAT]: 4 };

const webp = (data, quality) => {
  const folder = mkdtempSync(join(tmpdir(), "pack-"));
  try {
    writeFileSync(join(folder, "in"), data);
    const args = ["-quiet", "-m", "6", "-sharp_yuv", "-q", quality, join(folder, "in"), "-o", join(folder, "out")];
    execFileSync("cwebp", args.map(String));
    return readFileSync(join(folder, "out"));
  } finally {
    rmSync(folder, { recursive: true });
  }
};

const pack = (file, name) => {
  const raw = readFileSync(file);
  const jsonLength = raw.readUInt32LE(12);
  const gltf = JSON.parse(raw.toString("utf8", 20, 20 + jsonLength));
  const binary = raw.subarray(28 + jsonLength);
  const viewData = ({ byteOffset = 0, byteLength }) => binary.subarray(byteOffset, byteOffset + byteLength);

  const views = [];
  const parts = [];
  let size = 0;
  let unpackedSize = 0;
  const store = (data) => {
    const byteOffset = size;
    parts.push(data, Buffer.alloc(-data.length & 3));
    size += data.length + (-data.length & 3);
    return { buffer: 0, byteOffset, byteLength: data.length };
  };
  const addPlain = (data) => views.push(store(data)) - 1;
  const addPacked = (data, count, byteStride, mode, filter, target) => {
    const encoded = MeshoptEncoder.encodeGltfBuffer(new Uint8Array(data.buffer, data.byteOffset, data.byteLength), count, byteStride, mode);
    const view = { buffer: 1, byteOffset: unpackedSize, byteLength: count * byteStride, target };
    if (mode === "ATTRIBUTES") view.byteStride = byteStride;
    view.extensions = { [EXT]: { ...store(Buffer.from(encoded)), byteStride, count, mode, ...(filter && { filter }) } };
    unpackedSize += (view.byteLength + 3) & ~3;
    return views.push(view) - 1;
  };

  /** Werte eines Accessors dicht gepackt, unabhängig von Ausrichtung und Abstand in der Datei. */
  const read = (accessor) => {
    const view = gltf.bufferViews[accessor.bufferView];
    const item = BYTES[accessor.componentType] * WIDTH[accessor.type];
    const stride = view.byteStride ?? item;
    const source = viewData(view).subarray(accessor.byteOffset ?? 0);
    const data = new Uint8Array(accessor.count * item);
    for (let i = 0; i < accessor.count; i++) data.set(source.subarray(i * stride, i * stride + item), i * item);
    return { data, item };
  };

  const packAttribute = (semantic, accessor, order, count) => {
    const { data, item } = read(accessor);
    const sorted = new Uint8Array(count * item);
    order.forEach((to, from) => {
      if (to !== 0xffffffff) sorted.set(data.subarray(from * item, from * item + item), to * item);
    });
    accessor.count = count;
    delete accessor.byteOffset;
    const floats = accessor.componentType === FLOAT ? new Float32Array(sorted.buffer) : null;
    const width = WIDTH[accessor.type];
    if (semantic === "NORMAL") {
      const wide = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) wide.set(floats.subarray(i * 3, i * 3 + 3), i * 4);
      accessor.componentType = 5122;
      accessor.normalized = true;
      delete accessor.min;
      delete accessor.max;
      const encoded = MeshoptEncoder.encodeFilterOct(wide, count, 8, NORMAL_BITS);
      accessor.bufferView = addPacked(encoded, count, 8, "ATTRIBUTES", "OCTAHEDRAL", 34962);
    } else if (semantic === "POSITION" || semantic.startsWith("TEXCOORD")) {
      const bits = semantic === "POSITION" ? POSITION_BITS : UV_BITS;
      const encoded = MeshoptEncoder.encodeFilterExp(floats, count, item, bits, "Separate");
      accessor.bufferView = addPacked(encoded, count, item, "ATTRIBUTES", "EXPONENTIAL", 34962);
    } else {
      if (item % 4) throw new Error(`${semantic}: ${width} × ${accessor.componentType} ist nicht auf 4 Byte ausgerichtet`);
      accessor.bufferView = addPacked(sorted, count, item, "ATTRIBUTES", null, 34962); // verlustfrei
    }
  };

  // Netze dürfen sich Accessoren teilen: Jedes bekommt seine eigene, umsortierte Fassung.
  const originals = structuredClone(gltf.accessors);
  const done = new Set();
  const packed = new Map(); // gleiche Netze nur einmal
  const claim = (index) => {
    if (!done.has(index)) return done.add(index), index;
    const copy = gltf.accessors.push(structuredClone(originals[index])) - 1;
    done.add(copy);
    return copy;
  };
  for (const mesh of gltf.meshes) {
    for (const primitive of mesh.primitives) {
      if (primitive.targets || (primitive.mode ?? 4) !== 4) throw new Error(`${name}: nur Dreiecke ohne Morph-Ziele`);
      const key = JSON.stringify([primitive.indices, primitive.attributes]);
      if (!packed.has(key)) {
        const indexAccessor = claim(primitive.indices);
        const faces = gltf.accessors[indexAccessor];
        const { data } = read(faces);
        const indices = Uint32Array.from(faces.componentType === 5125 ? new Uint32Array(data.buffer) : new Uint16Array(data.buffer));
        const [order, count] = MeshoptEncoder.reorderMesh(indices, true, true); // sortiert indices mit um
        const attributes = {};
        for (const [semantic, index] of Object.entries(primitive.attributes)) {
          attributes[semantic] = claim(index);
          packAttribute(semantic, gltf.accessors[attributes[semantic]], order, count);
        }
        const wide = count > 65535;
        faces.componentType = wide ? 5125 : 5123;
        delete faces.byteOffset;
        faces.bufferView = addPacked(wide ? indices : Uint16Array.from(indices), faces.count, wide ? 4 : 2, "TRIANGLES", null, 34963);
        packed.set(key, { indices: indexAccessor, attributes });
      }
      Object.assign(primitive, packed.get(key));
    }
  }
  gltf.accessors.forEach((accessor, index) => {
    if (done.has(index) || accessor.bufferView === undefined) return;
    accessor.bufferView = addPlain(viewData(gltf.bufferViews[accessor.bufferView])); // Skelett
  });

  for (const image of gltf.images ?? []) {
    const data = viewData(gltf.bufferViews[image.bufferView]);
    const quality = /diff|color/.test(image.name) ? QUALITY.color : QUALITY.data;
    const small = data.length > 30000 ? webp(data, quality) : data;
    if (small.length < data.length) image.mimeType = "image/webp";
    image.bufferView = addPlain(small.length < data.length ? small : data);
  }
  const extensions = new Set([EXT, "KHR_mesh_quantization"]);
  for (const texture of gltf.textures ?? []) {
    if (gltf.images[texture.source]?.mimeType !== "image/webp") continue;
    texture.extensions = { EXT_texture_webp: { source: texture.source } };
    delete texture.source;
    extensions.add("EXT_texture_webp");
  }
  gltf.extensionsUsed = [...new Set([...(gltf.extensionsUsed ?? []), ...extensions])];
  gltf.extensionsRequired = [...new Set([...(gltf.extensionsRequired ?? []), ...extensions])];
  gltf.bufferViews = views;
  gltf.buffers = [{ byteLength: size }, { byteLength: unpackedSize, extensions: { [EXT]: { fallback: true } } }];

  const text = Buffer.from(JSON.stringify(gltf));
  const json = Buffer.concat([text, Buffer.alloc(-text.length & 3, " ")]);
  const chunk = (data, type) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(data.length, 0);
    head.write(type, 4, "latin1");
    return Buffer.concat([head, data]);
  };
  const body = Buffer.concat([chunk(json, "JSON"), chunk(Buffer.concat(parts), "BIN\0")]);
  const head = Buffer.alloc(12);
  head.write("glTF", 0, "latin1");
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + body.length, 8);
  writeFileSync(new URL(`${name}.glb`, OUT), Buffer.concat([head, body]));
  console.log(`${name}.glb: ${raw.length >> 10} KB -> ${(12 + body.length) >> 10} KB`);
};

const [source, ...only] = process.argv.slice(2);
if (!source) throw new Error("Aufruf: node tools/pack.mjs <Ordner> [teil …]");
await MeshoptEncoder.ready;
const names = only.length ? only : readdirSync(source).filter((f) => f.endsWith(".glb")).map((f) => f.slice(0, -4));
for (const name of names) pack(join(source, `${name}.glb`), name);
