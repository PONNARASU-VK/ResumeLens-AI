import { fileURLToPath } from "node:url"
import { fork } from "node:child_process"
import multer from "multer"
import { config } from "./config.mjs"
import { fail, field } from "./validation.mjs"
const formats = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
const receive = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 1,
    fileSize: 5 * 1024 * 1024,
    fields: 10,
    parts: 12,
    fieldSize: 250000,
    fieldNameSize: 50,
  },
}).single("file")
let receiving = 0
export function upload(req, res, next) {
  if (!req.is("multipart/form-data")) return next()
  // Bound the number of uploads in memory even before a file reaches the parser.
  if (receiving >= 8)
    return res.status(503).json({ error: "Upload capacity reached. Please retry shortly." })
  receiving++
  let released = false
  const release = () => {
    if (!released) {
      released = true
      receiving--
    }
  }
  res.once("close", release)
  receive(req, res, (error) => {
    release()
    if (error && error.name !== "MulterError")
      return res.status(400).json({ error: "Couldn’t read the upload. Select the file again." })
    next(error)
  })
}
const pending = []
let active = 0
function runNext() {
  if (!pending.length || active >= config.workers) return
  const task = pending.shift()
  active++
  clearTimeout(task.timer)
  runChild(task.data)
    .then(task.resolve, task.reject)
    .finally(() => {
      active--
      runNext()
    })
}
function runChild(data) {
  return new Promise((resolve, reject) => {
    const child = fork(new URL("./parser.mjs", import.meta.url), [], {
      execArgv: [
        "--max-old-space-size=128",
        "--stack-size=1200",
        "--permission",
        ...["../../node_modules/", "../node_modules/", "./parser.mjs"].map(
          (path) => "--allow-fs-read=" + fileURLToPath(new URL(path, import.meta.url)),
        ),
        ...(data.kind === "pdf" ? ["--allow-addons"] : []),
      ],
      serialization: "advanced",
      stdio: ["ignore", "ignore", "ignore", "ipc"],
      windowsHide: true,
      env: {
        NODE_ENV: "production",
        ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}),
      },
    })
    let result
    const timer = setTimeout(() => {
      result = { error: "Reading this document took too long. Try pasting its text." }
      child.kill("SIGKILL")
    }, 10000)
    child.once("message", (message) => {
      result = message
      child.kill("SIGKILL")
    })
    child.on("error", () => {
      clearTimeout(timer)
      reject(new Error("Parser unavailable"))
    })
    child.once("exit", () => {
      clearTimeout(timer)
      resolve(result)
    })
    child.send(data, (err) => {
      if (err) child.kill("SIGKILL")
    })
  })
}
export function readable(raw) {
  const text = field(raw, "Resume text", 60000).replace(/\r\n?/g, "\n")
  if (
    (text.match(/\p{L}/gu) || []).length < 12 ||
    text.split(/\s+/).length < 3 ||
    (text.match(/\uFFFD/g) || []).length > text.length * 0.08
  )
    fail(
      422,
      "We couldn’t find enough readable text. For scanned or image-only files, paste your resume text instead.",
    )
  return text
}
export async function extract(file) {
  const kind = /\.(pdf|docx)$/i.exec(file.originalname)?.[1].toLowerCase()
  if (!kind || formats[kind] !== file.mimetype)
    fail(415, "Select a PDF or DOCX with the correct file type.")
  const buffer = file.buffer
  if (
    !buffer.length ||
    !(kind === "pdf"
      ? buffer.subarray(0, 5).toString() === "%PDF-"
      : buffer.subarray(0, 4).equals(Buffer.from([80, 75, 3, 4])))
  )
    fail(422, "The file is empty or its contents don’t match the format.")
  if (pending.length >= 5)
    fail(503, "Document processing is busy. Try again shortly or paste your text.")
  const result = await new Promise((resolve, reject) => {
    const task = { resolve, reject, data: { kind, buffer } }
    task.timer = setTimeout(() => {
      pending.splice(pending.indexOf(task), 1)
      resolve({ error: "Processing queue timed out. Try again." })
    }, 12000)
    pending.push(task)
    runNext()
  })
  if (typeof result?.text !== "string")
    fail(422, result?.error || "The document could not be read safely. Paste the text instead.")
  return { text: readable(result.text), source: { kind, ...result.meta } }
}
