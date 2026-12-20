import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { labels, type Language } from './labels'
import { Result } from './Result'
import logo from './assets/smartrail.svg'
import ru from './assets/ru.svg'
import uk from './assets/uk.svg'
import './style.css'

const stations = [
  { id: '01', busySince: null },
  { id: '02', busySince: Date.now() - (12 * 60 + 34) * 1000 },
  { id: '03', busySince: null },
]

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const seconds = Math.floor((now - since) / 1000)
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return <span className="elapsed">{parts.map(n => String(n).padStart(2, '0')).join(':')}</span>
}

function Stations({ lang }: { lang: Language }) {
  const t = labels[lang]
  return (
    <main className="stations">
      <h1>{t.stations}</h1>
      <table aria-label={t.stations}>
        <thead>
          <tr><th>{t.name}</th><th>{t.status}</th><th /></tr>
        </thead>
        <tbody>
          {stations.map(({ id, busySince }) => (
            <tr key={id}>
              <td>{t.rail} {id}</td>
              <td className={busySince ? 'busy' : 'available'}>{busySince ? t.busy : t.available}</td>
              <td>
                {busySince ? (
                  <>{t.elapsed} <Elapsed since={busySince} /></>
                ) : (
                  <a className="reserve" href={`#rail-${id}`} aria-label={`${t.reserve} ${t.rail} ${id}`}>
                    {t.reserve}
                  </a>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </main>
  )
}

type Phase = 'ready' | 'running' | 'waiting' | 'complete'

function Measurement({ id, lang }: { id: string, lang: Language }) {
  const t = labels[lang]
  const [phase, setPhase] = useState<Phase>('ready')
  const running = phase === 'running'

  useEffect(() => {
    if (phase !== 'waiting') return
    const timer = setTimeout(() => setPhase('complete'), 1600)
    return () => clearTimeout(timer)
  }, [phase])

  return (
    <main className="measurement">
      <aside>
        <a href="#">{t.back}</a>
        <div>
          <h2>{t.rail} {id}</h2>
          <p className="controller">{t.controller} LAB-{id}</p>
        </div>
        <p>{t.description}</p>
      </aside>
      <section>
        <h1>{t.measurement}</h1>
        <div className="controls">
          <span role="status" className={phase}>{t[phase]}</span>
          {phase !== 'waiting' && (
            <button onClick={() => setPhase(running ? 'waiting' : 'running')}>
              {running ? t.stop : t.start}
            </button>
          )}
        </div>
        {phase === 'complete' && <Result id={id} lang={lang} />}
      </section>
    </main>
  )
}

function selectedRail() {
  return stations.find(s => !s.busySince && location.hash === `#rail-${s.id}`)?.id
}

function App() {
  const [lang, setLang] = useState<Language>('ru')
  const [id, setId] = useState(selectedRail)

  useEffect(() => {
    const update = () => setId(selectedRail())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <>
      <header>
        <a href="#"><img src={logo} alt="SmartRail" /></a>
        <div className="languages">
          <button lang="en" disabled={lang === 'en'} onClick={() => setLang('en')}>
            <img src={uk} alt="" />EN
          </button>
          <span aria-hidden="true">|</span>
          <button lang="ru" disabled={lang === 'ru'} onClick={() => setLang('ru')}>
            <img src={ru} alt="" />RUS
          </button>
        </div>
      </header>
      {id ? <Measurement key={id} id={id} lang={lang} /> : <Stations lang={lang} />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
