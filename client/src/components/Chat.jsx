import { useEffect, useRef, useState } from "react"
import { MessageCircle, Minus, X, Send, Trash2, Bot, ChevronDown } from "lucide-react"
import { useApp, stamp, Confirm, Spin } from "./ui"
import Picker from "./Picker"
export default function Chat() {
  const { chat, showChat, selected, choose, messages, ask, sending } = useApp()
  const [q, set] = useState(""),
    [pick, picking] = useState(false),
    [clear, clearing] = useState(false)
  const scroll = useRef(),
    input = useRef(),
    launcher = useRef()
  useEffect(() => {
    if (scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [messages, chat, sending])
  useEffect(() => {
    if (chat) input.current?.focus()
  }, [chat])
  useEffect(() => set(""), [selected?.id])
  function hide(close) {
    showChat(false)
    if (close) set("")
    requestAnimationFrame(() => launcher.current?.focus())
  }
  if (!chat)
    return (
      <button
        ref={launcher}
        className="launcher"
        aria-label="Open ResumeLens Assistant"
        onClick={() => showChat(true)}
      >
        <MessageCircle />
      </button>
    )
  return (
    <section
      className="chat"
      aria-label="ResumeLens Assistant"
      onKeyDown={(e) => {
        if (e.key === "Escape" && !pick && !clear) hide(false)
      }}
    >
      <div className="chat-top">
        <Bot />
        <strong className="grow">ResumeLens Assistant</strong>
        <button className="icon" aria-label="Minimize assistant" onClick={() => hide(false)}>
          <Minus />
        </button>
        <button className="icon" aria-label="Close assistant" onClick={() => hide(true)}>
          <X />
        </button>
      </div>
      <div className="between context">
        <button className="choose" onClick={() => picking(true)}>
          <span className="grow">
            {selected ? selected.title + " · " + selected.score + "/100" : "Select report"}
            <small>{selected ? stamp(selected.created_at) : "No analysis selected"}</small>
          </span>
          <ChevronDown />
        </button>
        <button
          className="icon"
          disabled={!messages.length}
          aria-label="Clear conversation"
          onClick={() => clearing(true)}
        >
          <Trash2 />
        </button>
      </div>
      <div ref={scroll} className="messages" role="log" aria-live="polite">
        <div className="bubble">
          I’m a rule-based assistant.{" "}
          {selected
            ? "Ask me about this report, your skills, or how to improve your score."
            : "Analyze your resume first so I can give feedback based on your report."}
        </div>
        {messages.map((m, i) => (
          <div key={i} className={"bubble " + (m.mine ? "mine" : "")}>
            {m.text}
          </div>
        ))}
        {sending && (
          <div className="bubble">
            <Spin /> Reviewing…
          </div>
        )}
        {!messages.length &&
          selected &&
          ["Why did I lose points?", "What skills are missing?", "Explain my score breakdown"].map(
            (t) => (
              <button className="question" key={t} onClick={() => ask(t)}>
                {t}
              </button>
            ),
          )}
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          if (q.trim() && !sending) {
            ask(q)
            set("")
          }
        }}
      >
        <input
          value={q}
          ref={input}
          onChange={(e) => set(e.target.value)}
          aria-label="Ask a question"
          placeholder="Ask about your resume…"
          maxLength={500}
        />
        <button className="primary" aria-label="Send message" disabled={!q.trim() || sending}>
          <Send />
        </button>
      </form>
      {pick && (
        <Picker
          type="analyses"
          onClose={() => picking(false)}
          onSelect={(item) => {
            choose(item)
            picking(false)
          }}
        />
      )}
      {clear && (
        <Confirm
          label="Clear"
          title="Clear conversation?"
          action={() => choose(selected, true)}
          onClose={() => clearing(false)}
        >
          <p>This removes messages from this session.</p>
        </Confirm>
      )}
    </section>
  )
}
