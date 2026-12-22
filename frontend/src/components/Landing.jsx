import { useEffect, useState } from 'react'
import call from '../api'
import Reveal from './Reveal'

const STEPS = [
  ['Active ton espace', "Inscris-toi : le responsable de stage valide ton compte et t'associe à ton tuteur."],
    ['Depose & Ajuste ton rapport', 'Envoie ton PDF, suis les commentaires et pousse la version finale.'],
    ['Récupère ton attestation', "Une fois le dossier bouclé, ton attestation officielle arrive au bon endroit."],
]

export default function Landing({ onStart }) {
  const [competences, setCompetences] = useState([])
  useEffect(() => { call('/competences').then(setCompetences).catch(() => {}) }, [])

  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <h1>Accompagner vos stagiaires jusqu'à la validation finale et l'attestation officielle.</h1>
          <p className="lead">
              Déposez votre rapport de stage, suivez les retours et recevez votre attestation en toute simplicité.
          </p>
          <div className="cta">
            <button className="btn" onClick={() => onStart('register')}>Créer un compte</button>
            <button className="btn ghost" onClick={() => onStart('login')}>Se connecter</button>
          </div>
        </div>
      </section>

      <Reveal>
        <section className="split" style={{ alignItems: 'start' }}>
          <div>
            <h2>Comment ça marche</h2>
            <ol className="steps">
              {STEPS.map(([title, text], i) => (
                <li key={title} style={{ '--i': i }}><b>{title}</b><p>{text}</p></li>
              ))}
            </ol>
          </div>
          <div>
            <h2>Les compétences évaluées</h2>
            <div className="chips">
              {competences.map((c, i) => <span key={c.id} className="chip" style={{ '--i': i }}>{c.name}</span>)}
            </div>
          </div>
        </section>
      </Reveal>

      <Reveal>
        <section>
          <h2>Pour qui ?</h2>
          <div className="two">
            <div className="panel">
              <h3>Stagiaires</h3>
                <p>Dépose ton rapport, intègre les retours sans stress et décroche ton attestation.</p>
            </div>
            <div className="panel">
              <h3>Tuteurs</h3>
                <p>Relis les versions, guide les ajustements et prépare le terrain pour la validation finale.</p>
            </div>
          </div>
        </section>
      </Reveal>
    </>
  )
}
