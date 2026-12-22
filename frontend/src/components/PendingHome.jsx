import { useEffect } from 'react'
import call from '../api'

// Écran d'un compte tout juste créé : il attend que le responsable de stage lui donne un rôle.
export default function PendingHome({ onRole }) {
  // Toutes les 5 secondes, relit le rôle : l'écran change tout seul dès que le compte est validé.
  useEffect(() => {
    const timer = setInterval(() => call('/me').then(onRole).catch(() => {}), 5000)
    return () => clearInterval(timer)
  }, [])

  return (
    <div className="panel wait">
      <h2>Compte créé</h2>
      <p>Ton compte est bien enregistré. Le responsable de stage doit maintenant te donner ton rôle. Cette page se met à jour toute seule dès que c'est fait.</p>
    </div>
  )
}
