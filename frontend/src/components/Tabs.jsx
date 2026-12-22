// Onglets : tabs = [[identifiant, texte, nombre (facultatif)], ...]
export default function Tabs({ tabs, active, onChange }) {
  return (
    <nav className="subtabs">
      {tabs.map(([id, label, count]) => (
        <button key={id} className={active === id ? 'on' : ''} onClick={() => onChange(id)}>
          {label}{count !== undefined && <span className="count">{count}</span>}
        </button>
      ))}
    </nav>
  )
}
