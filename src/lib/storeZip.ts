/** Minimal ZIP builder (store only, no compression) — no extra dependencies. */

export type ZipEntry = {
  name: string;
  data: Uint8Array;
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16le(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff];
}

function u32le(n: number): number[] {
  return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff];
}

export function buildStoreZip(entries: ZipEntry[]): Blob {
  const nameEncoder = new TextEncoder();
  const parts: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = nameEncoder.encode(entry.name);
    const size = entry.data.byteLength;
    const checksum = crc32(entry.data);

    const local = new Uint8Array([
      0x50,
      0x4b,
      0x03,
      0x04, // local file header
      20,
      0, // version
      0,
      0, // flags, method store
      ...u16le(0),
      ...u16le(0), // time, date
      ...u32le(checksum),
      ...u32le(size),
      ...u32le(size),
      ...u16le(nameBytes.length),
      0,
      0, // extra len
      ...nameBytes,
    ]);
    parts.push(local, entry.data);

    const cent = new Uint8Array([
      0x50,
      0x4b,
      0x01,
      0x02, // central dir
      20,
      0, // version made by
      20,
      0, // version needed
      0,
      0, // flags, method
      ...u16le(0),
      ...u16le(0),
      ...u32le(checksum),
      ...u32le(size),
      ...u32le(size),
      ...u16le(nameBytes.length),
      0,
      0, // extra, comment
      0,
      0, // disk, int attrs
      ...u32le(0), // ext attrs
      ...u32le(offset),
      ...nameBytes,
    ]);
    central.push(cent);
    offset += local.length + entry.data.length;
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array([
    0x50,
    0x4b,
    0x05,
    0x06,
    0,
    0,
    0,
    0,
    ...u16le(entries.length),
    ...u16le(entries.length),
    ...u32le(centralSize),
    ...u32le(offset),
    0,
    0,
  ]);

  const blobParts = [...parts, ...central, eocd].map(
    (p) => new Uint8Array(p)
  ) as BlobPart[];
  return new Blob(blobParts, { type: "application/zip" });
}