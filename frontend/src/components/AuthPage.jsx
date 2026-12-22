import { useState } from 'react'
import call from '../api'

export default function AuthPage({ initialMode = 'login', onLogin }) {
  const [mode, setMode] = useState(initialMode) // 'login' ou 'register'
  const [f, setF] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    try { onLogin(await call(`/${mode}`, 'POST', f)) } catch (err) { setError(err.message) }
  }

  return (
    <form className="auth" onSubmit={submit}>
      <h1>Accéder à mon espace</h1>
      <p className="sub">Connecte-toi ou crée ton compte pour faire ton auto-évaluation.</p>

      <div className="tabs">
        <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => setMode('login')}>Se connecter</button>
        <button type="button" className={mode === 'register' ? 'on' : ''} onClick={() => setMode('register')}>Créer un compte</button>
      </div>

      {mode === 'register' && (
        <>
          <label>Nom complet</label>
          <input value={f.name} onChange={set('name')} required />
        </>
      )}

      <label>Email</label>
      <input type="email" value={f.email} onChange={set('email')} required />
      <label>Mot de passe</label>
      <input type="password" value={f.password} onChange={set('password')} required />

      {mode === 'register' && (
        <p className="meta">Après l'inscription, le responsable de stage valide ton compte et te donne ton rôle.</p>
      )}
      {error && <p className="error">{error}</p>}
      <button className="btn full">{mode === 'login' ? 'Me connecter' : 'Créer mon compte'}</button>
    </form>
  )
}
