import { useState } from 'react'
import type { Sample } from './measurement'
import { downloadCsv, downloadXlsx, type Reading } from './download'
import { labels, type Language } from './labels'
import point from './assets/point.svg'

const divisions = 6

function formatters(lang: Language, minimumSecondsDigits: number) {
  const seconds = new Intl.NumberFormat(lang, {
    useGrouping: false,
    minimumFractionDigits: minimumSecondsDigits,
    maximumFractionDigits: 6,
  })
  const metres = new Intl.NumberFormat(lang, { useGrouping: false, maximumFractionDigits: 6 })
  return { seconds: seconds.format, metres: metres.format }
}

function axisLimit(max: number) {
  const step = Math.max(max / divisions, 0.000001)
  const unit = 10 ** Math.floor(Math.log10(step))
  return Math.ceil(step / unit) * unit * divisions
}

function marker(object: number) {
  if (object === 1) return <img src={point} alt="" />
  const background = object === 2 ? '#c00' : `hsl(${object * 137.5 + 80} 70% 35%)`
  return <span className="cart-marker" style={{ background }} />
}

function Chart({ lang, rows, running }: { lang: Language, rows: Reading[], running: boolean }) {
  const t = labels[lang]
  const latest = rows[rows.length - 1]
  const carts = [...new Set(rows.map(row => row.object))]
  const maxTime = axisLimit(latest.time)
  const maxPosition = axisLimit(rows.reduce((max, row) => Math.max(max, row.position), 0))
  const format = formatters(lang, 1)
  return (
    <figure>
      <h2>
        {t.chart}
        <span className="latest">
          {t.cart} {latest.object} · t = {latest.timeText} {t.seconds} · x = {latest.positionText} {t.m}
        </span>
      </h2>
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
                <text x={x} y="100%" dy="20">{format.seconds(fraction * maxTime)}</text>
                <text textAnchor="end" y={y} dx="-10" dy="5">{format.metres(fraction * maxPosition)}</text>
              </g>
            )
          })}
          <text className="unit" textAnchor="end" x="-10" y="-13">x, {t.m}</text>
          <text className="unit" x="48%" y="100%" dy="47">t, {t.seconds}</text>
        </svg>
        {rows.map(({ object, time, position, timeText, positionText }, i) => {
          const label = `${t.cart} ${object} · ${timeText} ${t.seconds} · ${positionText} ${t.m}`
          return (
            <span key={i} className="point" tabIndex={running ? -1 : 0} role="img" aria-label={label}
              data-left={time < maxTime / 2} data-low={position < maxPosition / 2}
              style={{ left: `${100 * time / maxTime}%`, bottom: `${100 * position / maxPosition}%` }}>
              {marker(object)}
            </span>
          )
        })}
      </div>
      <figcaption>
        {carts.map(object => <span className="cart" key={object}>{marker(object)} {t.cart} {object}</span>)}
        {t.note}
      </figcaption>
    </figure>
  )
}

type ResultProps = {
  id?: string
  lang: Language
  samples: readonly Sample[]
  running: boolean
  expanded: boolean
  onToggle: () => void
}

export function Result({ id, lang, samples, running, expanded, onToggle }: ResultProps) {
  const t = labels[lang]
  const [error, setError] = useState(false)
  const name = id ? `rail-${id}` : 'smartrail'
  const format = formatters(lang, 2)
  let time = 0
  const rows = samples.map(({ object, position, delta }, i) => {
    if (i > 0) time += delta
    return {
      object, time, delta, position,
      timeText: format.seconds(time),
      positionText: format.metres(position),
    }
  })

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
      <Chart lang={lang} rows={rows} running={running} />
      <div>
        <div className="data-bar">
          <button aria-expanded={expanded} aria-controls="readings" onClick={onToggle}>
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
            {expanded && rows.map(({ object, timeText, delta, positionText }, i) => (
              <tr key={i}>
                <td><span className="cart">{marker(object)} {object}</span></td>
                <td>{timeText}</td>
                <td>{format.seconds(delta)}</td>
                <td>{positionText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
