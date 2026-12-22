import { useEffect, useState } from 'react'
import call from './api'
import AdminHome from './components/AdminHome'
import AuthPage from './components/AuthPage'
import Landing from './components/Landing'
import PendingHome from './components/PendingHome'
import RessourcesTab from './components/RessourcesTab'
import RapportsTab from './RapportsTab'

const SCREENS = { attente: PendingHome }
const LABELS = { admin: 'Responsable de stage', tuteur: 'Tuteur', stagiaire: 'Stagiaire', attente: 'En attente de validation' }
const STATUS_LABELS = {
  en_attente: { text: 'En attente', cls: 'wait' },
  a_ameliorer: { text: 'À améliorer', cls: 'corr' },
  valide: { text: 'Validé', cls: 'ok' },
}
const initials = (name) => name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()

const RESSOURCES_ICON = 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z M8 11a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z M21 15l-5-5L5 19'

const STAGIAIRE_NAV = [
  ['rapports', 'Rapports', 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8'],
  ['commentaires', 'Commentaires', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  ['attestation', 'Attestation', 'M12 15l-3.5 2 1-4L6 10l4.2-.3L12 6l1.8 3.7L18 10l-3.5 3 1 4z M8 21h8'],
  ['ressources', 'Ressources', RESSOURCES_ICON],
]

const TUTEUR_NAV = [
  ['dashboard', 'Tableau de bord', 'M3 3h7v7H3z M14 3h7v7h-7z M14 14h7v7h-7z M3 14h7v7H3z'],
  ['rapports', 'Rapports', 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M16 13H8 M16 17H8 M10 9H8'],
  ['ressources', 'Ressources', RESSOURCES_ICON],
]

function StagiaireAttestations({ token }) {
  const [attestations, setAttestations] = useState([])
  const [error, setError] = useState('')
  const authHeaders = { Authorization: `Bearer ${token}` }

  useEffect(() => {
    fetch('/api/attestations', { headers: authHeaders })
      .then((res) => res.json().then((data) => ({ ok: res.ok, data })))
      .then(({ ok, data }) => {
        if (!ok) return setError(data.error || 'Impossible de charger les attestations')
        setAttestations(Array.isArray(data) ? data : [])
      })
      .catch(() => setError('Erreur réseau'))
  }, [token])

  const openPdf = async (id) => {
    setError('')
    const res = await fetch(`/api/attestations/${id}/file`, { headers: authHeaders })
    if (!res.ok) return setError("Impossible d'ouvrir l'attestation PDF")
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  const downloadPdf = async (id, filename = 'attestation.pdf') => {
    setError('')
    const res = await fetch(`/api/attestations/${id}/file`, { headers: authHeaders })
    if (!res.ok) return setError("Impossible de télécharger l'attestation PDF")
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <h1>Mon attestation de fin de stage</h1>
      {error && <p className="error">{error}</p>}
      {attestations.length === 0 ? (
        <p className="sub">Aucune attestation délivrée pour le moment.</p>
      ) : (
        <ul className="reports">
          {attestations.map((a) => (
            <li key={a.id} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
              <div className="row">
                <div>
                  <b>{a.filename}</b>
                  <small>
                    Entreprise : {a.company_name || '—'} • Du {a.start_date || '—'} au {a.end_date || '—'} • Délivrée le {a.created_at}
                  </small>
                </div>
                <div className="row-btns">
                  <span className="status ok">Délivrée</span>
                  <button type="button" className="link" onClick={() => openPdf(a.id)}>
                    Ouvrir PDF
                  </button>
                  <button type="button" className="link" onClick={() => downloadPdf(a.id, a.filename)}>
                    Télécharger PDF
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
    </>
  )
}

function TutorDashboard({ token, onOpenRapports }) {
  const [interns, setInterns] = useState([])
  const [rapports, setRapports] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const headers = { Authorization: `Bearer ${token}` }
    Promise.all([
      call('/interns'),
      fetch('/api/rapports', { headers }).then((r) => (r.ok ? r.json() : [])),
    ])
      .then(([internList, reportList]) => {
        setInterns(Array.isArray(internList) ? internList : [])
        setRapports(Array.isArray(reportList) ? reportList : [])
        setError('')
      })
      .catch((err) => setError(err.message))
  }, [token])

  const pendingCount = rapports.filter((r) => r.status === 'en_attente').length
  const validatedCount = rapports.filter((r) => r.status === 'valide').length

  return (
    <>
      <h1>Tableau de bord des stagiaires</h1>
      {error && <p className="error">{error}</p>}

      <div className="stats">
        <div className="stat"><span>Stagiaires suivis</span><b>{interns.length}</b></div>
        <div className="stat"><span>Rapports reçus</span><b>{rapports.length}</b></div>
        <div className="stat"><span>En attente</span><b>{pendingCount}</b></div>
        <div className="stat"><span>Validés</span><b>{validatedCount}</b></div>
      </div>

      <section className="panel table-card">
        <div className="row">
          <h3>Mes stagiaires</h3>
          <button type="button" className="link" onClick={onOpenRapports}>Voir les rapports</button>
        </div>
        {interns.length === 0 ? (
          <p className="meta">Aucun stagiaire assigné pour le moment.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Stagiaire</th>
                  <th>Email</th>
                  <th>Dernier rapport</th>
                  <th>Statut</th>
                </tr>
              </thead>
              <tbody>
                {interns.map((intern) => {
                  const lastReport = rapports.find((r) => r.user_id === intern.id)
                  const st = lastReport ? (STATUS_LABELS[lastReport.status] || STATUS_LABELS.en_attente) : null
                  return (
                    <tr key={intern.id}>
                      <td>
                        <div className="person">
                          <span className="avatar sm">{initials(intern.name)}</span>
                          {intern.name}
                        </div>
                      </td>
                      <td>{intern.email}</td>
                      <td>{lastReport ? `v${lastReport.version_num} — ${lastReport.filename}` : 'Aucun rapport'}</td>
                      <td>
                        {st
                          ? <span className={`status ${st.cls}`}>{st.text}</span>
                          : <span className="meta">—</span>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.getItem('user') || 'null'))
  const [view, setView] = useState('accueil')
  const [mode, setMode] = useState('login')
  const [stagiaireTab, setStagiaireTab] = useState('rapports')
  const [tuteurTab, setTuteurTab] = useState('dashboard')
  const [flash, setFlash] = useState(() => {
    const message = sessionStorage.getItem('flash')
    sessionStorage.removeItem('flash')
    return message
  })
  const [confirming, setConfirming] = useState(false)

  const token = localStorage.getItem('token')
  const refresh = (u) => { localStorage.setItem('user', JSON.stringify(u)); setUser(u) }

  useEffect(() => { if (user) call('/me').then(refresh).catch(() => {}) }, [])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && setConfirming(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const login = ({ token, user }) => {
    localStorage.setItem('token', token)
    refresh(user)
  }
  const logout = () => {
    localStorage.clear()
    setUser(null)
    setView('accueil')
    setStagiaireTab('rapports')
    setTuteurTab('dashboard')
    setConfirming(false)
  }
  const start = (m) => { setMode(m); setView('connexion') }

  if (!user) {
    return (
      <>
        {flash && (
          <div className="flash" role="alert">
            <span>{flash}</span>
            <button className="link" onClick={() => setFlash(null)}>Fermer</button>
          </div>
        )}
        <nav className="nav">
          <span className="brand">Portail Rapports & Attestations</span>
          <div className="navtabs">
            <button className={view === 'accueil' ? 'on' : ''} onClick={() => setView('accueil')}>Accueil</button>
            <button className={view === 'connexion' ? 'on' : ''} onClick={() => start('login')}>Connexion</button>
          </div>
        </nav>
        {view === 'accueil'
          ? <div className="public"><Landing onStart={start} /></div>
          : <AuthPage key={mode} initialMode={mode} onLogin={login} />}
      </>
    )
  }

  const Screen = SCREENS[user.role] || PendingHome
  const activeTitle = user.role === 'stagiaire'
    ? (STAGIAIRE_NAV.find(([id]) => id === stagiaireTab)?.[1] || 'Rapports')
    : user.role === 'tuteur'
      ? (TUTEUR_NAV.find(([id]) => id === tuteurTab)?.[1] || 'Tableau de bord')
      : 'Rapports'

  return (
    <>
      {user.role === 'admin' ? (
        <AdminHome user={user} token={token} onLogout={() => setConfirming(true)} />
      ) : user.role === 'stagiaire' || user.role === 'tuteur' ? (
        <div className="admin">
          <aside className="side">
            <div className="brand-box">
              <b>{user.role === 'tuteur' ? 'Espace tuteur' : 'Espace stagiaire'}</b>
              <small>Suivi des rapports</small>
            </div>
            <nav>
              {user.role === 'stagiaire' ? (
                STAGIAIRE_NAV.map(([id, label, icon]) => (
                  <button
                    key={id}
                    className={stagiaireTab === id ? 'on' : ''}
                    onClick={() => setStagiaireTab(id)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
                    {label}
                  </button>
                ))
              ) : (
                TUTEUR_NAV.map(([id, label, icon]) => (
                  <button
                    key={id}
                    className={tuteurTab === id ? 'on' : ''}
                    onClick={() => setTuteurTab(id)}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
                    {label}
                  </button>
                ))
              )}
            </nav>
          </aside>
          <div className="admin-main">
            <header className="admin-top">
              <span className="crumbs">
                {user.role === 'tuteur' ? 'Espace tuteur' : 'Espace stagiaire'} <i>›</i> <b>{activeTitle}</b>
              </span>
              <div className="me">
                <span className="avatar">{initials(user.name)}</span>
                <span><b>{user.name}</b><small>{LABELS[user.role]}</small></span>
                <button className="link" onClick={() => setConfirming(true)}>Déconnexion</button>
              </div>
            </header>
            <div className="admin-body">
              {user.role === 'tuteur' && tuteurTab === 'dashboard' ? (
                <TutorDashboard token={token} onOpenRapports={() => setTuteurTab('rapports')} />
              ) : user.role === 'stagiaire' && stagiaireTab === 'attestation' ? (
                <StagiaireAttestations token={token} />
              ) : (user.role === 'stagiaire' && stagiaireTab === 'ressources') ||
                (user.role === 'tuteur' && tuteurTab === 'ressources') ? (
                <RessourcesTab />
              ) : (
                <RapportsTab
                  token={token}
                  user={user}
                  viewMode={user.role === 'stagiaire' ? stagiaireTab : 'rapports'}
                  onResubmit={() => setStagiaireTab('rapports')}
                />
              )}
            </div>
          </div>
        </div>
      ) : (
        <main className="page">
          <header className="top">
            <h1>Auto-évaluation des stagiaires</h1>
            <span className="meta">{user.name} · {LABELS[user.role]}</span>
            <button className="link" onClick={() => setConfirming(true)}>Déconnexion</button>
          </header>
          <Screen onRole={refresh} />
        </main>
      )}

      {confirming && (
        <div className="overlay" onClick={() => setConfirming(false)}>
          <div className="panel modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <h3>Se déconnecter ?</h3>
            <p>Veux-tu vraiment te déconnecter ?</p>
            <div className="row actions">
              <button className="link" onClick={() => setConfirming(false)}>Annuler</button>
              <button className="btn" onClick={logout}>Me déconnecter</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
