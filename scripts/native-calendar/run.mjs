import { WASI } from "node:wasi";
import { readFileSync, openSync, closeSync } from "node:fs";

const [input, output, diagnostics] = process.argv.slice(2);
const files = [
  openSync(input, "r"),
  openSync(output, "w"),
  openSync(diagnostics, "w"),
];
try {
  const runtime = new WASI({
    version: "preview1",
    args: ["calendar", "137", "29"],
    env: {},
    preopens: {},
    stdin: files[0],
    stdout: files[1],
    stderr: files[2],
    returnOnExit: true,
  });
  const compiled = new WebAssembly.Module(
    readFileSync(new URL("calendar.wasm", import.meta.url)),
  );
  const instance = new WebAssembly.Instance(
    compiled,
    runtime.getImportObject(),
  );
  process.exitCode = runtime.start(instance);
} finally {
  files.forEach(closeSync);
}
