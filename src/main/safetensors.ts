import { constants } from 'node:fs'
import { open, type FileHandle } from 'node:fs/promises'

const maxHeaderBytes = 100_000_000n

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readHeaderBytes(file: FileHandle, size: number, position: number) {
  const buffer = Buffer.alloc(size)
  let received = 0
  while (received < size) {
    const { bytesRead } = await file.read(buffer, received, size - received, position + received)
    if (!bytesRead) throw new Error('Safetensors header is truncated. Check that the download finished.')
    received += bytesRead
  }
  return buffer
}

/** Checks the header and declared byte ranges, without loading tensor data. */
export async function inspectSafetensors(path: string) {
  if (!/\.safetensors$/i.test(path)) throw new Error('Choose a .safetensors file.')
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0))
  try {
    const info = await file.stat()
    if (!info.isFile()) throw new Error('Choose a regular .safetensors file.')
    const headerLength = (await readHeaderBytes(file, 8, 0)).readBigUInt64LE()
    if (headerLength < 2n || headerLength > maxHeaderBytes)
      throw new Error('Invalid safetensors header length (maximum 100 MB).')
    const headerBytes = Number(headerLength)
    const dataStart = 8 + headerBytes
    if (dataStart > info.size) throw new Error('Safetensors header is truncated. Check that the download finished.')
    const bytes = await readHeaderBytes(file, headerBytes, 8)
    if (bytes[0] !== 0x7b) throw new Error('Safetensors header must start with a JSON object.')
    let header: unknown
    try { header = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) }
    catch { throw new Error('Safetensors header is not valid UTF-8 JSON.') }
    if (!isObject(header)) throw new Error('Safetensors header must be a JSON object.')

    const dataBytes = info.size - dataStart
    const ranges: { start: number; end: number }[] = []
    for (const [name, entry] of Object.entries(header)) {
      if (name === '__metadata__') {
        if (!isObject(entry) || Object.values(entry).some(value => typeof value !== 'string'))
          throw new Error('Safetensors metadata must map strings to strings.')
        continue
      }
      if (!isObject(entry) || typeof entry.dtype !== 'string' || !entry.dtype || !Array.isArray(entry.shape) ||
          entry.shape.some((dimension: unknown) => typeof dimension !== 'number' || !Number.isSafeInteger(dimension) || dimension < 0))
        throw new Error('Invalid tensor descriptor in safetensors header.')
      const offsets: unknown = entry.data_offsets
      if (!Array.isArray(offsets) || offsets.length !== 2)
        throw new Error('Invalid tensor offsets in safetensors header.')
      const [start, end]: unknown[] = offsets
      if (typeof start !== 'number' || typeof end !== 'number' ||
          !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || end < start)
        throw new Error('Invalid tensor offsets in safetensors header.')
      if (end > dataBytes) throw new Error('Safetensors data is truncated. Check that the download finished.')
      ranges.push({ start, end })
    }

    let next = 0
    for (const { start, end } of ranges.sort((a, b) => a.start - b.start || a.end - b.end)) {
      if (start !== next) throw new Error('Safetensors tensor ranges overlap or leave gaps.')
      next = end
    }
    if (next !== dataBytes) throw new Error('Safetensors file has data not described by its header.')
    return { tensors: ranges.length, dataBytes }
  } finally { await file.close() }
}
