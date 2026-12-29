export function fail(status, message) {
  throw Object.assign(new Error(message), { status, safe: true })
}
export function field(value, label, max, required = false) {
  if (value == null) value = ""
  if (typeof value !== "string" || value.length > max || value.includes("\0"))
    fail(400, `${label} must be text up to ${max} characters.`)
  if (required && !value.trim()) fail(400, `Enter ${label.toLowerCase()}.`)
  return value.trim()
}
export function id(value) {
  if (typeof value !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(value))
    fail(400, "Invalid record ID.")
  return value
}
export function one(result) {
  if (!result.rowCount) fail(404, "Record unavailable. Refresh the list and try again.")
  return result.rows[0]
}
export function email(value) {
  const address = field(value, "Email address", 254, true).toLowerCase()
  if (!/^[^\s@]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(address)) fail(400, "Enter a valid email address.")
  return address
}
export function password(value) {
  if (
    typeof value !== "string" ||
    value.trim().length < 10 ||
    Buffer.byteLength(value) > 72 ||
    value.includes("\0")
  )
    fail(400, "Use at least 10 characters and no more than 72 bytes for your password.")
  return value
}
export function page(query) {
  const p = Number(query.page || 1)
  if (!Number.isInteger(p) || p < 1 || p > 100000) fail(400, "Invalid page.")
  return {
    offset: (p - 1) * 10,
    q: field(query.q, "Search", 100),
    filter: field(query.filter, "Filter", 40),
    sort: field(query.sort, "Sort", 30),
  }
}
export function date(value) {
  if (!value) return null
  const d = new Date(value)
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\d$/.test(value) ||
    !Number.isFinite(+d) ||
    d.toISOString().slice(0, 10) !== value
  )
    fail(400, "Enter a valid date.")
  return value
}
