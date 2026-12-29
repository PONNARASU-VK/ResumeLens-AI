export function errors(error, req, res, next) {
  if (res.headersSent) return next(error)
  if (error.safe) return res.status(error.status).json({ error: error.message })
  if (error.name === "MulterError")
    return res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({ error: "Choose one PDF or DOCX up to 5 MB. Check the length of your fields." })
  if (error.type === "entity.too.large") return res.status(413).json({ error: "Request too large." })
  if (error.type === "entity.parse.failed" || error.code === "22008")
    return res.status(400).json({ error: "Check your input." })
  if (error.code === "23503")
    return res.status(404).json({ error: "A linked record is unavailable. Refresh and try again." })
  req.app.locals.errors++
  console.error("Request failed", req.method, error.name)
  res.status(503).json({ error: "Service temporarily unavailable. Try again in a moment." })
}
