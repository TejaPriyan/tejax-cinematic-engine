import fs from "node:fs";
import path from "node:path";
import { deflateRawSync } from "node:zlib";

export const dynamic = "force-dynamic";

const EXCLUDED_DIRS = new Set(["node_modules", "__pycache__", ".git", "out", ".next", ".pytest_cache"]);
const EXCLUDED_EXTS = new Set([".pyc", ".pyo"]);

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function dosDateTime(mtime: Date): { time: number; date: number } {
  const year = Math.max(1980, mtime.getUTCFullYear());
  const month = mtime.getUTCMonth() + 1;
  const day = mtime.getUTCDate();
  const hours = mtime.getUTCHours();
  const minutes = mtime.getUTCMinutes();
  const seconds = Math.floor(mtime.getUTCSeconds() / 2);
  return {
    time: ((hours & 0x1f) << 11) | ((minutes & 0x3f) << 5) | (seconds & 0x1f),
    date: (((year - 1980) & 0x7f) << 9) | ((month & 0x0f) << 5) | (day & 0x1f),
  };
}

function collectFiles(rootDir: string, prefix: string): { archivePath: string; fullPath: string }[] {
  const entries: { archivePath: string; fullPath: string }[] = [];
  const stack: { dir: string; rel: string }[] = [{ dir: rootDir, rel: prefix }];
  while (stack.length) {
    const current = stack.pop()!;
    const items = fs.readdirSync(current.dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const item of items) {
      if (item.isDirectory()) {
        if (!EXCLUDED_DIRS.has(item.name)) {
          stack.push({ dir: path.join(current.dir, item.name), rel: `${current.rel}/${item.name}` });
        }
      } else if (item.isFile()) {
        if (!EXCLUDED_EXTS.has(path.extname(item.name).toLowerCase())) {
          entries.push({ archivePath: `${current.rel}/${item.name}`, fullPath: path.join(current.dir, item.name) });
        }
      }
    }
  }
  return entries.sort((a, b) => a.archivePath.localeCompare(b.archivePath));
}

function buildZip(files: { archivePath: string; fullPath: string }[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const raw = fs.readFileSync(file.fullPath);
    const stat = fs.statSync(file.fullPath);
    const deflated = deflateRawSync(raw);
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const checksum = crc32(raw);
    const { time, date } = dosDateTime(stat.mtime);
    const nameBuf = Buffer.from(file.archivePath, "utf-8");

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, payload);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(0x0314, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + payload.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDir, eocd]);
}

export async function GET() {
  const skillRoot = path.join(process.cwd(), "tejax-cinematic-engine");
  if (!fs.existsSync(skillRoot)) {
    return new Response("Skill directory not found", { status: 404 });
  }
  const files = collectFiles(skillRoot, "tejax-cinematic-engine");
  const zipBuffer = buildZip(files);
  return new Response(new Uint8Array(zipBuffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="tejax-cinematic-engine.zip"',
      "Cache-Control": "no-store",
    },
  });
}
