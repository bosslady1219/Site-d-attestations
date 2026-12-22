import { Component } from 'react'

// Affiche un message au lieu d'une page noire quand une erreur survient dans l'application.
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  reset = () => { localStorage.clear(); location.reload() }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flash" role="alert">
        <span>Une erreur est survenue : {String(this.state.error.message || this.state.error)}</span>
        <button className="link" onClick={this.reset}>Me déconnecter et recharger</button>
      </div>
    )
  }
}
