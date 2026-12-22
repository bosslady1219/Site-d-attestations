import { formatDay, openFile } from '../api'

// Liste de rapports PDF. Le bouton « Supprimer » n'apparaît que si onDelete est fourni (espace stagiaire).
export default function Reports({ reports, onDelete }) {
  if (reports.length === 0) return <p className="meta">Aucun rapport déposé pour l'instant.</p>

  return (
    <ul className="reports">
      {reports.map((r) => (
        <li key={r.id}>
          <div>
            <b>{formatDay(r.report_date)}</b>
            <small>{r.filename}</small>
          </div>
          <div className="row-btns">
            <button className="btn small" onClick={() => openFile(`/reports/${r.id}/file`).catch((e) => alert(e.message))}>Ouvrir</button>
            {onDelete && <button className="link" onClick={() => onDelete(r.id)}>Supprimer</button>}
          </div>
        </li>
      ))}
    </ul>
  )
}
