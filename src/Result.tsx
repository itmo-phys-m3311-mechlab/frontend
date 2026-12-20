import { useState } from 'react'
import { downloadCsv, downloadXlsx } from './download'
import { labels, type Language } from './labels'
import point from './assets/point.svg'

const demoSamples = [
  { time: 0, position: 0 },
  { time: 0.50, position: 10 },
  { time: 0.81, position: 20 },
  { time: 1.06, position: 30 },
]

function seconds(time: number, lang: Language, digits = 2) {
  return time.toFixed(digits).replace('.', lang === 'ru' ? ',' : '.')
}

function Chart({ lang }: { lang: Language }) {
  const t = labels[lang]
  const maxTime = 1.2
  const maxPosition = 30
  const divisions = 6
  return (
    <figure>
      <h2>{t.chart}</h2>
      <div className="plot">
        <svg aria-hidden="true">
          {Array.from({ length: divisions + 1 }, (_, i) => {
            const fraction = i / divisions
            const x = `${100 * fraction}%`
            const y = `${100 * (1 - fraction)}%`
            return (
              <g key={i} className={i === 0 ? 'axis' : undefined}>
                <line x1={x} x2={x} y2="100%" />
                <line y1={y} y2={y} x2="100%" />
                <text x={x} y="100%" dy="20">{seconds(fraction * maxTime, lang, 1)}</text>
                <text textAnchor="end" y={y} dx="-10" dy="5">{fraction * maxPosition}</text>
              </g>
            )
          })}
          <text className="unit" x="-48" y="43%" dy="5">x, {t.cm}</text>
          <text className="unit" x="48%" y="100%" dy="47">t, {t.seconds}</text>
        </svg>
        {demoSamples.map(({ time, position }, i) => {
          const label = `${t.sensor}${i + 1} · ${seconds(time, lang)} ${t.seconds} · ${position} ${t.cm}`
          return (
            <span key={i} className="point" tabIndex={0} role="img" aria-label={label}
              style={{ left: `${100 * time / maxTime}%`, bottom: `${100 * position / maxPosition}%` }}>
              <img src={point} alt="" />
            </span>
          )
        })}
      </div>
      <figcaption>{t.note}</figcaption>
    </figure>
  )
}

export function Result({ id, lang }: { id: string, lang: Language }) {
  const t = labels[lang]
  const [expanded, setExpanded] = useState(false)
  const [error, setError] = useState(false)
  const name = `rail-${id}`
  const rows = demoSamples.map(({ time, position }, i) => [t.sensor + (i + 1), time, position] as const)

  async function saveXlsx() {
    setError(false)
    try {
      await downloadXlsx(name, t.columns, rows)
    } catch {
      setError(true)
    }
  }

  return (
    <>
      <Chart lang={lang} />
      <div>
        <div className="data-bar">
          <button aria-expanded={expanded} aria-controls="readings" onClick={() => setExpanded(!expanded)}>
            {expanded ? '▾ ' + t.hide : '▸ ' + t.show}
          </button>
          <div className="downloads">
            {t.download}
            <button onClick={() => downloadCsv(name, t.columns, rows, lang === 'ru')}>CSV</button>
            <button onClick={saveXlsx}>XLSX</button>
          </div>
        </div>
        {error && <p role="alert">{t.downloadError}</p>}
        <table id="readings" hidden={!expanded} aria-label={t.measurement}>
          <thead>
            <tr>{t.columns.map(column => <th key={column}>{column}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map(([sensor, time, position]) => (
              <tr key={sensor}>
                <td>{sensor}</td>
                <td>{seconds(time, lang)}</td>
                <td>{position}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
