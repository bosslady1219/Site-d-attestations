import { useState } from 'react'
import call, { upload } from '../api'
import Reports from './Reports'

const today = () => new Date().toLocaleDateString('fr-CA') // "2026-12-11" (date locale)

export default function StagiaireReports({ reports, reload }) {
  const [day, setDay] = useState(today)
  const [file, setFile] = useState(null)
  const [inputKey, setInputKey] = useState(0) // change pour vider le champ fichier après un envoi
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')

  const submit = async (e) => {
    e.preventDefault()
    const form = new FormData()
    form.append('date', day)
    form.append('file', file)
    setSending(true)
    try {
      await upload('/reports', form)
      setFile(null); setInputKey(inputKey + 1); setError('')
      reload()
    } catch (err) { setError(err.message) }
    setSending(false)
  }

  const remove = async (id) => {
    if (!window.confirm('Supprimer ce rapport ?')) return
    await call(`/reports/${id}`, 'DELETE')
    reload()
  }

  return (
    <>
      <h2>Mes rapports journaliers</h2>
      <form className="panel" onSubmit={submit}>
        <label>Date du rapport</label>
        <input type="date" value={day} max={today()} onChange={(e) => setDay(e.target.value)} required />
        <label>Fichier PDF</label>
        <input key={inputKey} type="file" accept="application/pdf,.pdf" onChange={(e) => setFile(e.target.files[0])} required />
        {error && <p className="error">{error}</p>}
        <div className="row actions">
          <span className="meta">PDF, 10 Mo maximum</span>
          <button className="btn" disabled={!file || sending}>{sending ? 'Envoi…' : 'Déposer le rapport'}</button>
        </div>
      </form>
      <Reports reports={reports} onDelete={remove} />
    </>
  )
}
