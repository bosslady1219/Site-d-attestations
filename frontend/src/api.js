const authHeader = () => {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options) {
  const res = await fetch('/api' + path, options)
  const data = await res.json()
  if (res.status === 401 && localStorage.getItem('token')) {
    if (data.deleted) sessionStorage.setItem('flash', data.error) // affiché sur la page d'accueil après le rechargement
    localStorage.clear()
    location.reload()
  }
  if (!res.ok) throw new Error(data.error || 'Une erreur est survenue')
  return data
}

// Appelle le backend Flask (JSON) en ajoutant automatiquement le jeton de connexion.
export default function call(path, method = 'GET', body) {
  return request(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...authHeader() },
    body: body && JSON.stringify(body),
  })
}

// Envoie un fichier (formulaire multipart : le navigateur règle lui-même le Content-Type).
export const upload = (path, formData) => request(path, { method: 'POST', headers: authHeader(), body: formData })

// Ouvre un PDF protégé dans un nouvel onglet (un simple lien ne peut pas envoyer le jeton de connexion).
export async function openFile(path) {
  const tab = window.open('', '_blank') // ouvert tout de suite pour ne pas être bloqué par le navigateur
  const res = await fetch('/api' + path, { headers: authHeader() })
  if (!res.ok) { tab.close(); throw new Error("Impossible d'ouvrir le rapport") }
  tab.location = URL.createObjectURL(await res.blob())
}

// "2026-12-09 14:03:11" (UTC, côté serveur) -> "9 décembre 2026"
export const formatDate = (s) =>
  new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })

// "2026-12-09" (date seule) -> "9 décembre 2026"
export const formatDay = (d) =>
  new Date(d + 'T12:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
