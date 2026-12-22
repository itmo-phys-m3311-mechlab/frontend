import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { labels, type Language } from './labels'
import { retry, scenario, useStations, type Station } from './demo'
import { useMeasurement } from './measurement'
import { Result } from './Result'
import logo from './assets/smartrail.svg'
import ru from './assets/ru.svg'
import uk from './assets/uk.svg'
import './style.css'

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])

  const seconds = Math.max(0, Math.floor((now - since) / 1000))
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
  return <span className="elapsed">{parts.map(n => String(n).padStart(2, '0')).join(':')}</span>
}

function Stations({ lang, stations, offline, conflict }: {
  lang: Language
  stations: Station[]
  offline: boolean
  conflict: boolean
}) {
  const t = labels[lang]
  return (
    <main className="stations">
      <h1>{t.stations}</h1>
      {conflict && <p className="notice" role="alert">{t.conflict}</p>}
      <table aria-label={t.stations}>
        <thead>
          <tr><th>{t.name}</th><th>{t.status}</th><th /></tr>
        </thead>
        <tbody>
          {stations.length === 0 && (
            <tr>
              <td colSpan={3}>
                <span role={offline ? 'alert' : 'status'}>{offline ? t.offline : t.empty}</span>
                {' '}<button onClick={retry}>{t.retry}</button>
              </td>
            </tr>
          )}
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

function Measurement({ station, lang }: { station?: Station, lang: Language }) {
  const t = labels[lang]
  const run = useMeasurement(station?.id)
  const status = useRef<HTMLSpanElement>(null)
  const failed = run.phase === 'disconnected' || run.phase === 'timeout'
  const running = run.phase === 'running'
  const empty = run.samples.length === 0
  const phase = run.pending ?? (empty && running ? 'waiting' : empty && run.phase === 'complete' ? 'noData' : run.phase)

  useEffect(() => {
    if (failed) status.current?.focus()
  }, [failed])

  return (
    <main className="measurement">
      <aside>
        {station ? (
          <>
            <a href="#">{t.back}</a>
            <div>
              <h2>{t.rail} {station.id}</h2>
              <p className="controller">{t.controller} {station.controller}</p>
            </div>
            <p>{t.description}</p>
          </>
        ) : (
          <>
            <h2>{t.setup}</h2>
            <p>{t.liveDescription}</p>
          </>
        )}
      </aside>
      <section>
        <h1>{t.measurement}</h1>
        <div className="controls">
          <span ref={status} role={failed ? 'alert' : 'status'} tabIndex={-1} className={run.phase}>
            {t[phase]}
          </span>
          {failed ? <button onClick={retry}>{t.retry}</button> : (
            <button disabled={Boolean(run.pending)} onClick={running ? run.stop : run.start}>
              {running ? t.stop : t.start}
            </button>
          )}
        </div>
        {run.error && (
          <div className="controls" role="alert">
            {t[run.error]}
            {run.error === 'readError' && <button disabled={Boolean(run.pending)} onClick={run.retryRead}>{t.retry}</button>}
          </div>
        )}
        {run.saveFailed && !empty && <p role="alert">{t.saveError}</p>}
        {!empty && (
          <Result key={run.startedAt} id={station?.id} lang={lang} samples={run.samples} running={running}
            expanded={Boolean(run.expanded)} onToggle={run.toggle} />
        )}
      </section>
    </main>
  )
}

function Demo({ lang }: { lang: Language }) {
  const { active, stations, conflict, offline } = useStations()
  return active
    ? <Measurement key={active.id} station={active} lang={lang} />
    : <Stations stations={stations} conflict={conflict} offline={offline} lang={lang} />
}

function App() {
  const [lang, setLang] = useState<Language>(() => sessionStorage.getItem('smartrail.lang') === 'en' ? 'en' : 'ru')

  useEffect(() => {
    document.documentElement.lang = lang
    sessionStorage.setItem('smartrail.lang', lang)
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
      {scenario === null ? <Measurement lang={lang} /> : <Demo lang={lang} />}
    </>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
