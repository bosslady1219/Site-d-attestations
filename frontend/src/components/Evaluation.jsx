import { formatDate } from '../api'

// Une auto-évaluation : date, moyenne, une barre par compétence et le commentaire.
// Utilisée par le stagiaire (son historique) et par le tuteur (consultation).
export default function Evaluation({ e }) {
  return (
    <article className="panel">
      <div className="row">
        <h3>{formatDate(e.created_at)}</h3>
        <span className="avg">{e.average} / 5</span>
      </div>
      <ul className="bars">
        {e.scores.map((s) => (
          <li key={s.name}>
            <span>{s.name}</span>
            <div className="bar"><i style={{ width: `${s.score * 20}%` }} /></div>
            <b>{s.score}</b>
          </li>
        ))}
      </ul>
      {e.comment && <p className="note">{e.comment}</p>}
    </article>
  )
}
