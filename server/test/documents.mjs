import PDFDocument from "pdfkit"
import { Document, Packer, Paragraph } from "docx"
import { resume } from "./sample.mjs"
export function pdf(text = resume, locked = false) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument(locked ? { userPassword: "sample" } : {})
    const chunks = []
    doc.on("data", (chunk) => chunks.push(chunk))
    doc.on("error", reject)
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    if (text) doc.fontSize(11).text(text)
    else doc.rect(10, 10, 300, 200).fill("black")
    doc.end()
  })
}
export function docx() {
  const paragraphs = resume
    .split("\n")
    .map(
      (s) => new Paragraph(s.startsWith("•") ? { text: s.slice(2), bullet: { level: 0 } } : { text: s }),
    )
  return Packer.toBuffer(new Document({ sections: [{ children: paragraphs }] }))
}
export function file(buffer, name = "test.pdf", type = "application/pdf") {
  const form = new FormData()
  form.append("file", new Blob([buffer], { type }), name)
  return form
}
