import { useState, useEffect } from "react"
let csrf = "",
  epoch = 0
const requests = new Set()
export function clearRequests() {
  epoch++
  csrf = ""
  for (const controller of requests) controller.abort()
  requests.clear()
}
export async function api(path, method = "GET", body, signal) {
  const version = epoch,
    controller = new AbortController()
  requests.add(controller)
  const multipart = body instanceof FormData
  try {
    const response = await fetch("/api" + path, {
      method,
      body: multipart ? body : JSON.stringify(body),
      headers: {
        ...(body && !multipart ? { "Content-Type": "application/json" } : {}),
        "X-CSRF-Token": csrf,
      },
      signal: AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(48000),
        ...(signal ? [signal] : []),
      ]),
    })
    const data = await response.json().catch(() => null)
    if (version !== epoch) throw new DOMException("Cancelled", "AbortError")
    if (response.status === 401 || (response.status === 403 && data?.error?.includes("Session check")))
      window.dispatchEvent(new Event("expired"))
    if (!response.ok || !data)
      throw Object.assign(Error(data?.error || "The service is starting or unavailable. Try again."), {
        status: response.status,
      })
    if (data.csrf) csrf = data.csrf
    return data
  } catch (e) {
    if (e.name === "TypeError" || e.name === "TimeoutError")
      throw Error("Couldn’t reach the server. Check your connection and try again.")
    throw e
  } finally {
    requests.delete(controller)
  }
}
export function useData(path, refresh = 0) {
  const [state, set] = useState({}),
    [tick, bump] = useState(0)
  const key = path + "|" + refresh + "|" + tick
  useEffect(() => {
    if (!path) {
      set({})
      return
    }
    const controller = new AbortController()
    api(path, "GET", undefined, controller.signal)
      .then((data) => set({ key, data }))
      .catch((e) => {
        if (e.name !== "AbortError") set({ key, error: e.message })
      })
    return () => controller.abort()
  }, [path, key])
  return { ...(state.key === key ? state : {}), reload: () => bump((n) => n + 1) }
}
export function useDelay(value, delay = 300) {
  const [current, set] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => set(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return current
}
