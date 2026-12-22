export default function RessourcesTab({ logoUrl = '/dws-logo.png', filename = 'logo-digital-winner-solutions.png' }) {
  const handleDownload = async () => {
    const res = await fetch(logoUrl)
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
      <h1>Ressources</h1>
      <section className="panel">
        <h3>Identité visuelle de l'entreprise</h3>
        <p className="sub">Digital Winner Solutions — Logo officiel à utiliser sur les documents de stage.</p>

        <div className="row" style={{ gap: 24, alignItems: 'center', flexWrap: 'wrap', marginTop: 16 }}>
          <img
            src={logoUrl}
            alt="Logo Digital Winner Solutions"
            style={{
              maxWidth: 260,
              width: '100%',
              height: 'auto',
              borderRadius: 12,
              background: '#fff',
              padding: 12,
              border: '1px solid rgba(107, 33, 168, 0.18)',
            }}
          />

          <div style={{ flex: 1, minWidth: 220 }}>
            <b>Digital Winner Solutions (DWS)</b>
            <p className="sub" style={{ marginTop: 6 }}>
              Format : PNG • Usage : rapports, présentations et supports officiels.
            </p>
            <div className="row-btns" style={{ marginTop: 12 }}>
              <a className="btn small" href={logoUrl} target="_blank" rel="noopener noreferrer">
                Ouvrir l'image
              </a>
              <button type="button" className="link" onClick={handleDownload}>
                Télécharger le logo
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
