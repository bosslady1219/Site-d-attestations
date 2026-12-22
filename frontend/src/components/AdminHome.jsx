import { useEffect, useState } from 'react'
import call, { formatDate } from '../api'
import RapportsTab from '../RapportsTab'

const NAV = [
  ['dashboard', 'Tableau de bord', 'M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z'],
  ['comptes', 'Comptes', 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2 M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M23 21v-2a4 4 0 0 0-3-3.87 M16 3.13a4 4 0 0 1 0 7.75'],
  ['rapports', 'Rapports', 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8'],
  ['commentaires', 'Commentaires', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  ['attestations', 'Attestations', 'M12 15l-3.5 2 1-4L6 10l4.2-.3L12 6l1.8 3.7L18 10l-3.5 3 1 4z M8 21h8'],
]
const ROLE_LABELS = { stagiaire: 'Stagiaire', tuteur: 'Tuteur' }
const EMPTY = { users: [], tutors: [], stats: { reports: 0, attestations: 0 } }
const STATUS_LABELS = {
  en_attente: { text: 'En attente', cls: 'wait' },
  a_ameliorer: { text: 'À améliorer', cls: 'corr' },
  valide: { text: 'Validé', cls: 'ok' },
}
const EMPTY_FORM = {
  company_name: '',
  company_address: '',
  role_title: 'Stagiaire',
  start_date: '',
  end_date: '',
  missions: '',
  gratification: '',
}

const initials = (name) => name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
const date = (d) => (d ? formatDate(d) : '—')
const Stat = ({ label, value }) => <div className="stat"><span>{label}</span><b>{value}</b></div>

function AccountRow({ u, tutors, open, onToggle, onSaved, onDelete }) {
  const [role, setRole] = useState(u.role === 'attente' ? 'stagiaire' : u.role)
  const [tutorId, setTutorId] = useState(u.tutor_id ?? '')
  const [error, setError] = useState('')
  const pending = u.role === 'attente'

  const save = async () => {
    try {
      await call(`/admin/users/${u.id}`, 'PATCH', { role, tutor_id: role === 'stagiaire' ? tutorId : null })
      setError('')
      onSaved()
    } catch (err) { setError(err.message) }
  }

  return (
    <>
      <tr>
        <td><div className="person"><span className="avatar sm">{initials(u.name)}</span>{u.name}</div></td>
        <td>{u.email}</td>
        <td>{ROLE_LABELS[u.role] || '—'}{u.tutor_name && <small>Tuteur : {u.tutor_name}</small>}</td>
        <td><span className={`status ${pending ? 'wait' : 'ok'}`}>{pending ? 'En attente' : 'Actif'}</span></td>
        <td>{date(u.created_at)}</td>
        <td>{date(u.last_login)}</td>
        <td className="act">
          {pending
            ? <button className="btn small" onClick={onToggle}>Valider</button>
            : <button className="dots" aria-label="Modifier ce compte" onClick={onToggle}>⋯</button>}
        </td>
      </tr>
      {open && (
        <tr className="edit">
          <td colSpan="7">
            <div className="row-btns">
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="stagiaire">Stagiaire</option>
                <option value="tuteur">Tuteur</option>
              </select>
              {role === 'stagiaire' && (
                <select value={tutorId} onChange={(e) => setTutorId(e.target.value)}>
                  <option value="">Choisir le tuteur…</option>
                  {tutors.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              )}
              <button className="btn small" onClick={save} disabled={role === 'stagiaire' && !tutorId}>
                {pending ? 'Valider le compte' : 'Enregistrer'}
              </button>
              <button className="link" onClick={onToggle}>Annuler</button>
              <button className="link danger" onClick={onDelete}>Supprimer le compte</button>
            </div>
            {error && <p className="error">{error}</p>}
          </td>
        </tr>
      )}
    </>
  )
}

function Dashboard({ data, count, waiting, onOpenAccounts }) {
  return (
    <>
      <h1>Tableau de bord</h1>
      <div className="stats">
        <Stat label="Stagiaires" value={count('stagiaire')} />
        <Stat label="Tuteurs" value={count('tuteur')} />
          <Stat label="Rapports déposés" value={data.stats.reports} />
          <Stat label="Attestations délivrées" value={data.stats.attestations ?? 0} />
      </div>
      <section className="panel">
        <div className="row">
          <h3>Comptes en attente</h3>
          <button className="link" onClick={onOpenAccounts}>Voir tous les comptes</button>
        </div>
        {waiting.length === 0 ? <p className="meta">Aucun compte en attente.</p> : (
          <ul className="accounts">
            {waiting.slice(0, 5).map((u) => (
              <li key={u.id}>
                <div><b>{u.name}</b><small>{u.email}</small></div>
                <button className="btn small" onClick={onOpenAccounts}>Valider</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function Accounts({ data, count, waiting, reload }) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [openId, setOpenId] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [delError, setDelError] = useState('')

  const remove = async () => {
    try {
      await call(`/admin/users/${toDelete.id}`, 'DELETE')
      setToDelete(null); setOpenId(null)
      reload()
    } catch (err) { setDelError(err.message) }
  }

  const q = query.trim().toLowerCase()
  const rows = data.users.filter((u) =>
    (!role || u.role === role) && (!q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)))

  return (
    <>
      <h1>Gestion des comptes</h1>
      <div className="filters">
        <input type="search" placeholder="Rechercher un compte, un email…" value={query} onChange={(e) => setQuery(e.target.value)} />
        <select value={role} onChange={(e) => setRole(e.target.value)}>
          <option value="">Tous les rôles</option>
          <option value="stagiaire">Stagiaires</option>
          <option value="tuteur">Tuteurs</option>
          <option value="attente">En attente</option>
        </select>
      </div>

      <div className="stats">
        <Stat label="Total comptes" value={data.users.length} />
        <Stat label="Stagiaires" value={count('stagiaire')} />
        <Stat label="Tuteurs" value={count('tuteur')} />
        <Stat label="En attente" value={waiting.length} />
      </div>

      <section className="panel table-card">
        <h3>Liste des comptes</h3>
        <div className="scroll">
          <table>
            <thead>
              <tr><th>Utilisateur</th><th>Email</th><th>Rôle</th><th>Statut</th><th>Date de création</th><th>Dernière connexion</th><th /></tr>
            </thead>
            <tbody>
              {rows.map((u) => (
                <AccountRow
                  key={u.id} u={u} tutors={data.tutors} open={openId === u.id}
                  onToggle={() => setOpenId(openId === u.id ? null : u.id)}
                  onSaved={() => { setOpenId(null); reload() }}
                  onDelete={() => { setDelError(''); setToDelete(u) }}
                />
              ))}
              {rows.length === 0 && <tr><td colSpan="7" className="meta">Aucun compte ne correspond.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      {toDelete && (
        <div className="overlay" onClick={() => setToDelete(null)}>
          <div className="panel modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>Supprimer ce compte ?</h3>
            <p><b>{toDelete.name}</b> ({toDelete.email}) ne pourra plus se connecter et verra que son compte a été supprimé. Ses auto-évaluations et ses rapports seront effacés définitivement.</p>
            {delError && <p className="error">{delError}</p>}
            <div className="row actions">
              <button className="link" onClick={() => setToDelete(null)}>Annuler</button>
              <button className="btn danger" onClick={remove}>Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

function TutorComments({ token }) {
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  const authHeaders = { Authorization: `Bearer ${token}` }

  useEffect(() => {
    fetch('/api/rapports', { headers: authHeaders })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) return setError(data.error || 'Impossible de charger les commentaires')
        setItems(data.filter((r) => r.feedback && r.feedback.trim() !== ''))
      })
      .catch(() => setError('Erreur réseau'))
  }, [])

  const openPdf = async (id) => {
    const res = await fetch(`/api/rapports/${id}/file`, { headers: authHeaders })
    if (!res.ok) return setError("Impossible d'ouvrir le PDF")
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  return (
    <>
      <h1>Commentaires d'améliorations des tuteurs</h1>
      {error && <p className="error">{error}</p>}
      {items.length === 0 ? (
        <p className="sub">Aucun commentaire de tuteur pour le moment.</p>
      ) : (
        <ul className="reports">
          {items.map((r) => {
            const st = STATUS_LABELS[r.status] || STATUS_LABELS.en_attente
            return (
              <li key={r.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div className="row">
                  <div>
                    <b>Version v{r.version_num} — {r.filename}</b>
                    <small>
                      Stagiaire : {r.intern_name} • Tuteur : {r.reviewer_name || r.tutor_name || '—'}
                      {r.reviewed_at && ` • Commenté le ${r.reviewed_at}`}
                    </small>
                  </div>
                  <div className="row-btns">
                    <span className={`status ${st.cls}`}>{st.text}</span>
                    <button type="button" className="link" onClick={() => openPdf(r.id)}>
                      Ouvrir PDF
                    </button>
                  </div>
                </div>
                <div className="feedback-box">
                  <b>Commentaire du tuteur :</b> {r.feedback}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}

function AttestationsTab({ token }) {
  const [attestations, setAttestations] = useState([])
  const [validatedReports, setValidatedReports] = useState([])
  const [selectedReportId, setSelectedReportId] = useState('')
  const [form, setForm] = useState(EMPTY_FORM)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [toDeleteAttestation, setToDeleteAttestation] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const authHeaders = { Authorization: `Bearer ${token}` }

  const loadAll = async () => {
    try {
      const [attRes, repRes] = await Promise.all([
        fetch('/api/attestations', { headers: authHeaders }),
        fetch('/api/rapports', { headers: authHeaders }),
      ])
      const attData = await attRes.json()
      const repData = await repRes.json()
      if (attRes.ok) setAttestations(attData)
      if (repRes.ok) {
        const valid = repData.filter((r) => r.status === 'valide')
        setValidatedReports(valid)
        if (valid.length > 0 && !selectedReportId) {
          setSelectedReportId(String(valid[0].id))
        }
      }
    } catch {
      setError('Impossible de charger les attestations')
    }
  }

  useEffect(() => {
    loadAll()
  }, [])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setToDeleteAttestation(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const openAttestation = async (id) => {
    const res = await fetch(`/api/attestations/${id}/file`, { headers: authHeaders })
    if (!res.ok) return setError("Impossible d'ouvrir l'attestation PDF")
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const confirmDeleteAttestation = async () => {
    if (!toDeleteAttestation) return
    setDeleteError('')
    try {
      const res = await fetch(`/api/attestations/${toDeleteAttestation.id}`, {
        method: 'DELETE',
        headers: authHeaders,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return setDeleteError(data.error || "Impossible de supprimer l'attestation PDF")
      setToDeleteAttestation(null)
      await loadAll()
    } catch {
      setDeleteError('Erreur réseau lors de la suppression')
    }
  }

  const handleCreate = async (e) => {
    e.preventDefault()
    if (!selectedReportId) return setError('Sélectionne un stagiaire dont le rapport est validé')
    setError('')
    setSubmitting(true)
    const res = await fetch(`/api/attestations/generate/${selectedReportId}`, {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const data = await res.json()
    setSubmitting(false)
    if (!res.ok) return setError(data.error || 'Erreur lors de la génération')
    setForm(EMPTY_FORM)
    await loadAll()
    if (data.id) openAttestation(data.id)
  }

  return (
    <>
      <h1>Attestations de fin de stage</h1>
      {error && <p className="error">{error}</p>}

      <form className="panel" onSubmit={handleCreate} style={{ marginBottom: 24 }}>
        <h3>Renseigner et générer un certificat de fin de stage</h3>

        {validatedReports.length === 0 ? (
          <p className="sub">Valide d'abord le rapport de stage d'un stagiaire dans l'onglet Rapports.</p>
        ) : (
          <>
            <label>Stagiaire (rapport validé)</label>
            <select
              value={selectedReportId}
              onChange={(e) => setSelectedReportId(e.target.value)}
            >
              {validatedReports.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.intern_name} — Rapport v{r.version_num} ({r.filename})
                </option>
              ))}
            </select>

            <label>Nom de l'entreprise</label>
            <input
              type="text"
              placeholder="Ex. SARL PINSON / BIIC Bénin"
              value={form.company_name}
              onChange={(e) => setForm({ ...form, company_name: e.target.value })}
            />

            <label>Adresse et ville de l'entreprise</label>
            <input
              type="text"
              placeholder="Ex. 8 rue Houvenagle, 22290 LANVOLLON"
              value={form.company_address}
              onChange={(e) => setForm({ ...form, company_address: e.target.value })}
            />

            <label>Poste / Qualité du stagiaire</label>
            <input
              type="text"
              placeholder="Ex. Développeur stagiaire / Réceptionniste"
              value={form.role_title}
              onChange={(e) => setForm({ ...form, role_title: e.target.value })}
            />

            <div className="row" style={{ gap: 12 }}>
              <div style={{ flex: 1 }}>
                <label>Début du stage</label>
                <input
                  type="date"
                  value={form.start_date}
                  onChange={(e) => setForm({ ...form, start_date: e.target.value })}
                />
              </div>
              <div style={{ flex: 1 }}>
                <label>Fin du stage</label>
                <input
                  type="date"
                  value={form.end_date}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                />
              </div>
            </div>

            <label>Missions réalisées</label>
            <textarea
              placeholder="Décris les missions principales effectuées par le stagiaire..."
              value={form.missions}
              onChange={(e) => setForm({ ...form, missions: e.target.value })}
            />

            <label>Gratification de stage (optionnel)</label>
            <input
              type="text"
              placeholder="Ex. Montant total ou Néant"
              value={form.gratification}
              onChange={(e) => setForm({ ...form, gratification: e.target.value })}
            />

            <div className="actions">
              <button className="btn" type="submit" disabled={submitting}>
                {submitting ? 'Génération...' : 'Générer l’attestation PDF'}
              </button>
            </div>
          </>
        )}
      </form>

      <h2>Attestations conservées par stagiaire</h2>
      {attestations.length === 0 ? (
        <p className="sub">Aucune attestation générée pour le moment.</p>
      ) : (
        <ul className="reports">
          {attestations.map((a) => (
            <li key={a.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="row">
                <div>
                  <b>{a.intern_name} — {a.filename}</b>
                  <small>
                    Entreprise : {a.company_name || '—'} • Du {a.start_date || '—'} au {a.end_date || '—'} • Délivrée le {a.created_at}
                  </small>
                </div>
                <div className="row-btns">
                  <span className="status ok">Délivrée</span>
                  <button type="button" className="link" onClick={() => openAttestation(a.id)}>
                    Ouvrir PDF
                  </button>
                  <button
                    type="button"
                    className="link danger"
                    onClick={() => {
                      setDeleteError('')
                      setToDeleteAttestation(a)
                    }}
                  >
                    Supprimer PDF
                  </button>
                </div>
              </div>
              {a.missions && (
                <div className="feedback-box">
                  <b>Missions :</b> {a.missions}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {toDeleteAttestation && (
        <div className="overlay" onClick={() => setToDeleteAttestation(null)}>
          <div className="panel modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>Supprimer ce PDF ?</h3>
            <p>
              Veux-tu vraiment supprimer l'attestation <b>{toDeleteAttestation.filename}</b> de <b>{toDeleteAttestation.intern_name}</b> ?
            </p>
            {deleteError && <p className="error">{deleteError}</p>}
            <div className="row actions">
              <button className="link" onClick={() => setToDeleteAttestation(null)}>Annuler</button>
              <button className="btn danger" onClick={confirmDeleteAttestation}>Supprimer</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default function AdminHome({ user, token, onLogout }) {
  const [tab, setTab] = useState('dashboard')
  const [data, setData] = useState(EMPTY)
  const [error, setError] = useState('')

  const load = () =>
    call('/admin/users')
      .then((res) => { setData({ ...EMPTY, ...res }); setError('') })
      .catch((err) => setError(err.message))

  useEffect(() => {
    load()
    const timer = setInterval(load, 10000)
    return () => clearInterval(timer)
  }, [])

  const waiting = data.users.filter((u) => u.role === 'attente')
  const count = (role) => data.users.filter((u) => u.role === role).length
  const title = NAV.find(([id]) => id === tab)[1]

  return (
    <div className="admin">
      <aside className="side">
        <div className="brand-box"><b>Auto-évaluation</b><small>Console administration</small></div>
        <nav>
          {NAV.map(([id, label, icon]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
              {label}
              {id === 'comptes' && waiting.length > 0 && <span className="count">{waiting.length}</span>}
            </button>
          ))}
        </nav>
      </aside>

      <div className="admin-main">
        <header className="admin-top">
          <span className="crumbs">Administration <i>›</i> <b>{title}</b></span>
          <div className="me">
            <span className="avatar">{initials(user.name)}</span>
            <span><b>{user.name}</b><small>Responsable de stage</small></span>
            <button className="link" onClick={onLogout}>Déconnexion</button>
          </div>
        </header>
        <div className="admin-body">
          {error && <p className="error">Impossible de charger les comptes : {error}</p>}
          {tab === 'dashboard' && <Dashboard data={data} count={count} waiting={waiting} onOpenAccounts={() => setTab('comptes')} />}
          {tab === 'comptes' && <Accounts data={data} count={count} waiting={waiting} reload={load} />}
          {tab === 'rapports' && <RapportsTab token={token} user={user} onOpenAttestations={() => setTab('attestations')} />}
          {tab === 'commentaires' && <TutorComments token={token} />}
          {tab === 'attestations' && <AttestationsTab token={token} />}
        </div>
      </div>
    </div>
  )
}
