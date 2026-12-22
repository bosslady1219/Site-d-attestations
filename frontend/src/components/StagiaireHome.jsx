import { useEffect, useState } from 'react'
import call from '../api'
import Evaluation from './Evaluation'
import StagiaireReports from './StagiaireReports'
import Tabs from './Tabs'

export default function StagiaireHome() {
  const [tab, setTab] = useState('evals') // 'evals' ou 'rapports'
  const [competences, setCompetences] = useState([])
  const [evaluations, setEvaluations] = useState([])
  const [reports, setReports] = useState([])
  const [scores, setScores] = useState({}) // { id_competence: note }
  const [comment, setComment] = useState('')
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const load = () => call('/evaluations').then(setEvaluations)
  const loadReports = () => call('/reports').then(setReports)
  useEffect(() => { load(); loadReports(); call('/competences').then(setCompetences) }, [])

  const rated = Object.keys(scores).length

  const submit = async (e) => {
    e.preventDefault()
    try {
      await call('/evaluations', 'POST', { scores, comment })
      setScores({}); setComment(''); setError(''); setOpen(false)
      load()
    } catch (err) { setError(err.message) }
  }

  return (
    <>
      <Tabs
        tabs={[['evals', 'Auto-évaluations', evaluations.length], ['rapports', 'Rapports journaliers', reports.length]]}
        active={tab}
        onChange={setTab}
      />

      {tab === 'rapports' ? (
        <StagiaireReports reports={reports} reload={loadReports} />
      ) : (
        <>
          <div className="row">
            <h2>Mes auto-évaluations</h2>
            {!open && <button className="btn" onClick={() => setOpen(true)}>Nouvelle auto-évaluation</button>}
          </div>

          {open && (
            <form className="panel" onSubmit={submit}>
              <p className="meta">Note chaque compétence de 1 (à renforcer) à 5 (maîtrisé). {rated} / {competences.length} notées.</p>
              {competences.map((c) => (
                <div className="rate" key={c.id}>
                  <span>{c.name}</span>
                  <div className="scale">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button type="button" key={n} className={scores[c.id] === n ? 'on' : ''} onClick={() => setScores({ ...scores, [c.id]: n })}>{n}</button>
                    ))}
                  </div>
                </div>
              ))}
              <label>Commentaire (facultatif)</label>
              <textarea placeholder="Ce qui s'est bien passé, ce que tu veux améliorer…" value={comment} onChange={(e) => setComment(e.target.value)} />
              {error && <p className="error">{error}</p>}
              <div className="row actions">
                <button type="button" className="link" onClick={() => setOpen(false)}>Annuler</button>
                <button className="btn" disabled={rated < competences.length}>Envoyer mon auto-évaluation</button>
              </div>
            </form>
          )}

          {evaluations.length === 0 && !open && <p className="meta">Tu n'as pas encore fait d'auto-évaluation.</p>}
          {evaluations.map((e) => <Evaluation key={e.id} e={e} />)}
        </>
      )}
    </>
  )
}
