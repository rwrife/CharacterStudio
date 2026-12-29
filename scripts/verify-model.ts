import { inspectSafetensors } from '../src/main/safetensors'

const [path, ...extra] = process.argv.slice(2)
if (!path || extra.length) {
  console.error('Usage: npm run verify:model -- <path-to-safetensors>')
  process.exitCode = 1
} else {
  try {
    const { tensors, dataBytes } = await inspectSafetensors(path)
    console.log(`Header and byte ranges passed: ${tensors} tensors, ${dataBytes} data bytes. Payload not checked.`)
  } catch (error) {
    console.error(`Model check failed: ${error instanceof Error ? error.message : String(error)}`)
    process.exitCode = 1
  }
}
