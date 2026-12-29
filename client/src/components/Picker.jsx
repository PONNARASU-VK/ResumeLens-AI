import { useState } from "react"
import { useData, useDelay } from "../api"
import { Modal, Data, Pager, stamp } from "./ui"
export default function Picker({ type, onSelect, onClose }) {
  const [q, set] = useState(""),
    [page, go] = useState(1),
    [resume, view] = useState(null)
  const reports = type === "analyses"
  const search = useDelay(q)
  const data = useData(
    resume
      ? "/resumes/" + resume.id
      : "/" +
          (type === "group" ? "resumes" : type) +
          "?page=" +
          page +
          "&q=" +
          encodeURIComponent(search),
  )
  return (
    <Modal
      title={reports ? "Choose a report" : resume ? "Choose a version" : "Choose a resume"}
      onClose={onClose}
    >
      {!resume && (
        <input
          type="search"
          aria-label="Search records"
          value={q}
          placeholder="Search by name or title"
          onChange={(e) => {
            set(e.target.value)
            go(1)
          }}
        />
      )}
      <Data state={data}>
        {(d) =>
          resume ? (
            <>
              {d.versions.map((v) => (
                <button className="record" key={v.id} onClick={() => onSelect({ ...v, name: d.name })}>
                  Version {v.version} · {stamp(v.created_at)}
                </button>
              ))}
            </>
          ) : (
            <>
              {!d.items.length && <p className="pad">No matching records.</p>}
              {d.items.map((item) => (
                <button
                  className="record"
                  key={item.id}
                  onClick={() => (reports || type === "group" ? onSelect(item) : view(item))}
                >
                  <span>
                    {reports ? item.title + " · " + item.score + "/100" : item.name}
                    <small>{stamp(item.created_at)}</small>
                  </span>
                </button>
              ))}
              <Pager {...{ page, go, total: d.total }} />
            </>
          )
        }
      </Data>
    </Modal>
  )
}
