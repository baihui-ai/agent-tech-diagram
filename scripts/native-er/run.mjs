import { WASI } from "node:wasi";
import { readFileSync } from "node:fs";
const runtime = new WASI({
  version: "preview1",
  args: ["er-ports", ...process.argv.slice(2)],
  env: {},
  preopens: {},
  returnOnExit: true,
});
const kernel = new WebAssembly.Module(
  readFileSync(new URL("./ports.wasm", import.meta.url)),
);
process.exitCode = runtime.start(
  new WebAssembly.Instance(kernel, runtime.getImportObject()),
);
