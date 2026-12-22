import { useEffect, useRef, useState } from 'react'

// Fait apparaître son contenu en douceur quand il entre dans l'écran (une seule fois).
export default function Reveal({ children }) {
  const ref = useRef(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setShown(true); observer.disconnect() }
    }, { threshold: 0.15 })
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])

  return <div ref={ref} className={`reveal ${shown ? 'shown' : ''}`}>{children}</div>
}
