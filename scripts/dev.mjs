import { spawn } from "node:child_process"
import { fileURLToPath, pathToFileURL } from "node:url"
import { createRequire } from "node:module"
const cwd = (name) => fileURLToPath(new URL("../" + name + "/", import.meta.url))
const require = createRequire(new URL("../client/package.json", import.meta.url))
const vite = fileURLToPath(new URL("./bin/vite.js", pathToFileURL(require.resolve("vite/package.json"))))
const start = (dir, path) =>
  spawn(process.execPath, [path], { cwd: cwd(dir), stdio: "inherit", shell: false })
const children = [start("server", "src/index.mjs"), start("client", vite)]
let stopping = false
function stop(code = 0) {
  if (stopping) return
  stopping = true
  process.exitCode = code
  for (const child of children) if (child.exitCode === null) child.kill()
}
for (const child of children) {
  child.on("exit", (code) => stop(code ?? 0))
  child.on("error", () => stop(1))
}
process.on("SIGINT", () => stop())
process.on("SIGTERM", () => stop())
