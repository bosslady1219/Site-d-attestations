import { useEffect, useState } from 'react'
import call, { formatDate } from '../api'
import Evaluation from './Evaluation'
import Reports from './Reports'
import Tabs from './Tabs'

export default function TuteurHome() {
  const [interns, setInterns] = useState([])
  const [selected, setSelected] = useState(null) // { intern, evaluations, reports } du stagiaire ouvert
  const [tab, setTab] = useState('evals') // 'evals' ou 'rapports'

  useEffect(() => { call('/interns').then(setInterns) }, [])

  const open = async (id) => {
    const [{ intern, evaluations }, reports] = await Promise.all([
      call(`/interns/${id}/evaluations`),
      call(`/interns/${id}/reports`),
    ])
    setTab('evals')
    setSelected({ intern, evaluations, reports })
  }

  if (selected) {
    const [last, previous] = selected.evaluations // les plus récentes d'abord
    const diff = previous ? (last.average - previous.average).toFixed(1) : null
    return (
      <>
        <button className="link" onClick={() => setSelected(null)}>← Mes stagiaires</button>
        <h2>{selected.intern.name}</h2>
        <Tabs
          tabs={[['evals', 'Auto-évaluations', selected.evaluations.length], ['rapports', 'Rapports journaliers', selected.reports.length]]}
          active={tab}
          onChange={setTab}
        />

        {tab === 'rapports' ? (
          <>
            <h2>Rapports journaliers</h2>
            <Reports reports={selected.reports} />
          </>
        ) : (
          <>
            {diff !== null && (
              <p className="meta">Moyenne depuis la précédente auto-évaluation : {diff > 0 ? '+' : ''}{diff} ({previous.average} → {last.average})</p>
            )}
            {selected.evaluations.length === 0 && <p className="meta">Pas encore d'auto-évaluation.</p>}
            {selected.evaluations.map((e) => <Evaluation key={e.id} e={e} />)}
          </>
        )}
      </>
    )
  }

  return (
    <>
      <h2>Mes stagiaires</h2>
      {interns.length === 0 && <p className="meta">Aucun stagiaire ne t'a encore choisi comme tuteur.</p>}
      <div className="list">
        {interns.map((i) => (
          <button key={i.id} className="intern" onClick={() => open(i.id)}>
            <span><b>{i.name}</b><small>{i.email}</small></span>
            <span>{i.last ? `${i.last.average} / 5 · ${formatDate(i.last.created_at)}` : 'Aucune évaluation'}</span>
          </button>
        ))}
      </div>
    </>
  )
}
