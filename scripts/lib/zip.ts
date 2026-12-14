/**
 * Minimal reader for ZIP archives (such as Python wheels).
 *
 * It reads the central directory, finds one entry by name and inflates it.
 * Only the two compression methods that wheels use are supported:
 * 0 (stored) and 8 (deflate). ZIP64 archives are not supported.
 */
import { inflateRawSync } from 'node:zlib';

const END_OF_CENTRAL_DIRECTORY = 0x06054b50;
const CENTRAL_DIRECTORY_ENTRY = 0x02014b50;
const LOCAL_FILE_HEADER = 0x04034b50;

function findEndOfCentralDirectory(buffer: Buffer): number {
  // The record is at least 22 bytes long and can be followed by a comment
  // of up to 65535 bytes, so search backwards within that window.
  const stop = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= stop; offset--) {
    if (buffer.readUInt32LE(offset) === END_OF_CENTRAL_DIRECTORY) return offset;
  }
  throw new Error('Not a ZIP archive: end of central directory not found');
}

/** Lists the names of all entries in the archive. */
export function listZipEntries(buffer: Buffer): string[] {
  return [...walkCentralDirectory(buffer)].map((entry) => entry.name);
}

interface CentralEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function* walkCentralDirectory(buffer: Buffer): Generator<CentralEntry> {
  const end = findEndOfCentralDirectory(buffer);
  const count = buffer.readUInt16LE(end + 10);
  let offset = buffer.readUInt32LE(end + 16);
  for (let index = 0; index < count; index++) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_DIRECTORY_ENTRY) {
      throw new Error(`Corrupt ZIP archive: bad central directory entry at ${offset}`);
    }
    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);
    yield { name, method, compressedSize, uncompressedSize, localHeaderOffset };
    offset += 46 + nameLength + extraLength + commentLength;
  }
}

/** Returns the uncompressed bytes of one entry, or throws if it is missing. */
export function readZipEntry(buffer: Buffer, entryName: string): Buffer {
  for (const entry of walkCentralDirectory(buffer)) {
    if (entry.name !== entryName) continue;
    const header = entry.localHeaderOffset;
    if (buffer.readUInt32LE(header) !== LOCAL_FILE_HEADER) {
      throw new Error(`Corrupt ZIP archive: bad local header for ${entryName}`);
    }
    // The local header has its own name and extra lengths, which can differ
    // from the central directory, so the data offset must be read from here.
    const nameLength = buffer.readUInt16LE(header + 26);
    const extraLength = buffer.readUInt16LE(header + 28);
    const start = header + 30 + nameLength + extraLength;
    const raw = buffer.subarray(start, start + entry.compressedSize);
    let data: Buffer;
    if (entry.method === 0) data = Buffer.from(raw);
    else if (entry.method === 8) data = inflateRawSync(raw);
    else throw new Error(`Unsupported compression method ${entry.method} for ${entryName}`);
    if (data.length !== entry.uncompressedSize) {
      throw new Error(`Size mismatch for ${entryName}: ${data.length} != ${entry.uncompressedSize}`);
    }
    return data;
  }
  throw new Error(`Entry not found in ZIP archive: ${entryName}`);
}
