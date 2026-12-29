// This file runs only in the disposable parser process. stdout is never a data channel.
async function pdf(buffer) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs")
  const task = getDocument({
    data: new Uint8Array(buffer),
    verbosity: 0,
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    maxImageSize: 0,
    stopAtErrors: true,
  })
  const doc = await task.promise
  if (doc.numPages > 20) throw Error("large")
  let text = "",
    gaps = 0
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p)
    const { items } = await page.getTextContent()
    let last
    for (const item of items) {
      if (typeof item.str !== "string") continue
      const x = item.transform[4],
        y = item.transform[5]
      if (last) {
        const gap = x - last.end
        if (Math.abs(last.y - y) > Math.max(2, item.height * 0.55)) text += "\n"
        else if (gap > item.height * 3) {
          text += "\t"
          gaps++
        } else if (gap > item.height * 0.12 && !text.endsWith(" ")) text += " "
      }
      text += item.str.replace(/\x00/g, "")
      if (item.hasEOL) text += "\n"
      last = item.hasEOL ? null : { end: x + item.width, y }
      if (text.length > 60000) throw Error("large")
    }
    page.cleanup()
    text += "\n"
  }
  return { text, meta: { pages: doc.numPages, gaps } }
}

async function inspectArchive(buffer) {
  const { default: zip } = await import("yauzl")
  return new Promise((resolve, reject) => {
    zip.fromBuffer(buffer, { lazyEntries: true, strictFileNames: true }, (err, file) => {
      if (err) return reject(err)
      const names = new Set()
      let declared = 0,
        actual = 0
      const stop = (e) => {
        file.close()
        reject(e)
      }
      file.on("error", stop)
      file.on("end", () =>
        names.has("word/document.xml") && names.has("[Content_Types].xml")
          ? resolve()
          : reject(Error("docx")),
      )
      file.on("entry", (entry) => {
        declared += entry.uncompressedSize
        if (declared > 24 * 1024 * 1024 || entry.uncompressedSize > 8 * 1024 * 1024 || names.size >= 500)
          return stop(Error("large"))
        if (
          entry.isEncrypted() ||
          names.has(entry.fileName) ||
          /vbaProject\.bin|^\/|(^|\/)\.\.(\/|$)/i.test(entry.fileName)
        )
          return stop(Error("docx"))
        names.add(entry.fileName)
        file.openReadStream(entry, (err, stream) => {
          if (err) return stop(err)
          stream.on("error", stop)
          stream.on("data", (chunk) => {
            actual += chunk.length
            if (actual > 24 * 1024 * 1024) stream.destroy(Error("large"))
          })
          stream.on("end", () => file.readEntry())
        })
      })
      file.readEntry()
    })
  })
}
async function docx(buffer) {
  await inspectArchive(buffer)
  const { default: mammoth } = await import("mammoth")
  let text = "",
    tables = 0
  function visit(node) {
    if (node.type === "table") tables++
    if (node.type === "paragraph" && node.numbering) text += "• "
    if (node.type === "text") text += node.value
    if (node.type === "tab") text += "\t"
    if (node.type === "break") text += "\n"
    for (const child of node.children || []) visit(child)
    if (node.type === "paragraph") text += "\n"
    if (text.length > 60000) throw Error("large")
  }
  // Traverse Mammoth's document model, including list information. Do not render uploaded HTML.
  await mammoth.convertToHtml(
    { buffer },
    {
      externalFileAccess: false,
      includeEmbeddedStyleMap: false,
      transformDocument: (doc) => {
        visit(doc)
        return { ...doc, children: [] }
      },
    },
  )
  return { text, meta: { tables } }
}
process.once("message", async ({ kind, buffer }) => {
  try {
    process.send(await (kind === "pdf" ? pdf(buffer) : docx(buffer)))
  } catch (e) {
    const error =
      e.name === "PasswordException"
        ? "Remove the PDF password or paste your resume text."
        : e.message === "large"
          ? "This document is too complex or long. Try a shorter file or paste the text."
          : "The document is damaged or unsupported. Export it again or paste the text."
    process.send({ error })
  }
})
