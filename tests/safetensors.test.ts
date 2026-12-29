import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { inspectSafetensors } from '../src/main/safetensors'

function headerPrefix(size: bigint) {
  const bytes = Buffer.alloc(8)
  bytes.writeBigUInt64LE(size)
  return bytes
}

function fileBytes(header: string, dataBytes = 0) {
  const json = Buffer.from(header)
  return Buffer.concat([headerPrefix(BigInt(json.length)), json, Buffer.alloc(dataBytes)])
}

async function fixture(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), 'studio-safetensors-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const path = join(root, 'model.safetensors')
  return async (bytes: Buffer) => {
    await writeFile(path, bytes)
    return inspectSafetensors(path)
  }
}

test('reads padded headers with unsorted, scalar and empty tensor entries', async t => {
  const inspect = await fixture(t)
  assert.deepEqual(await inspect(fileBytes(JSON.stringify({
    scalar: { dtype: 'F32', shape: [], data_offsets: [4, 8] },
    __metadata__: { title: 'Test fixture' },
    empty: { dtype: 'F32', shape: [0], data_offsets: [4, 4] },
    first: { dtype: 'U8', shape: [4], data_offsets: [0, 4] }
  }) + '   ', 8)), { tensors: 3, dataBytes: 8 })
})

test('rejects oversized, truncated and malformed headers', async t => {
  const inspect = await fixture(t)
  await assert.rejects(inspect(Buffer.alloc(5)), /header is truncated/)
  await assert.rejects(inspect(headerPrefix(2n ** 40n)), /Invalid safetensors header length/)
  await assert.rejects(inspect(Buffer.concat([headerPrefix(20n), Buffer.from('{}')])), /header is truncated/)
  await assert.rejects(inspect(fileBytes('{broken')), /not valid UTF-8 JSON/)
  const invalidUtf8 = fileBytes('{"__metadata__":{"name":"x"}}')
  invalidUtf8[invalidUtf8.indexOf(0x78)] = 0xff
  await assert.rejects(inspect(invalidUtf8), /not valid UTF-8 JSON/)
  await assert.rejects(inspect(fileBytes('{"__metadata__":{"invalid":1}}')), /metadata must map strings/)
  await assert.rejects(inspect(fileBytes('{"x":{"dtype":"U8","shape":[-1],"data_offsets":[0,0]}}')), /Invalid tensor descriptor/)
})

test('rejects malformed, truncated, overlapping, gapped and trailing data ranges', async t => {
  const inspect = await fixture(t)
  const tensor = (start: number, end: number) => ({ dtype: 'U8', shape: [end - start], data_offsets: [start, end] })
  await assert.rejects(inspect(fileBytes(JSON.stringify({ a: tensor(-1, 3) }), 4)), /Invalid tensor offsets/)
  await assert.rejects(inspect(fileBytes(JSON.stringify({ a: tensor(0, 4) }), 3)), /data is truncated/)
  await assert.rejects(inspect(fileBytes(JSON.stringify({ a: tensor(0, 3), b: tensor(2, 4) }), 4)), /overlap or leave gaps/)
  await assert.rejects(inspect(fileBytes(JSON.stringify({ a: tensor(0, 2), b: tensor(3, 4) }), 4)), /overlap or leave gaps/)
  await assert.rejects(inspect(fileBytes(JSON.stringify({ a: tensor(0, 3) }), 4)), /data not described/)
})
