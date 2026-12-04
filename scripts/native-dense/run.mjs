import { WASI } from 'node:wasi';
import { readFileSync, openSync, closeSync } from 'node:fs';
const [name, seed, remaining, input, output, diagnostic] = process.argv.slice(2);
if (!['slots', 'paths'].includes(name)) throw Error('Unknown layout kernel');
const fds = [openSync(input, 'r'), openSync(output, 'w'), openSync(diagnostic, 'w')];
try {
  const runtime = new WASI({
    version: 'preview1',
    args: [name, seed, '28', remaining],
    env: {},
    preopens: {},
    stdin: fds[0],
    stdout: fds[1],
    stderr: fds[2],
    returnOnExit: true,
  });
  const module = new WebAssembly.Module(readFileSync(new URL(name + '.wasm', import.meta.url)));
  const instance = new WebAssembly.Instance(module, runtime.getImportObject());
  process.exitCode = runtime.start(instance);
} finally {
  fds.forEach(closeSync);
}
