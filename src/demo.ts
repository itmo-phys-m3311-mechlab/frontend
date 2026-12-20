import { useEffect, useState } from 'react'

export type Sample = { time_us: number, position_mm: number }

function sampleAt(id: string, time_us: number): Sample {
  const length = id === '01' ? 300 : 525
  const travelTime = id === '01' ? 4_000_000 : 5_000_000
  // The demo cart accelerates down the rail and rebounds at the lower end.
  const progress = 1 - Math.abs(1 - (time_us / travelTime) % 2)
  return { time_us, position_mm: Math.round(length * progress ** 2) }
}

const scenario = new URLSearchParams(location.search).get('demo')
const occupiedSince = Date.now() - (12 * 60 + 34) * 1000
const runKey = 'smartrail.run'
const railKey = (id: string) => 'smartrail.rail.' + id
const leaseMs = 120_000

function busySince(id: string) {
  const [since, , expires] = localStorage.getItem(railKey(id))?.split(':') ?? []
  return Number(expires) > Date.now() ? Number(since) : null
}

export function retry() {
  sessionStorage.removeItem(runKey)
  const url = new URL(location.href)
  url.searchParams.delete('demo')
  location.replace(url)
}

export type Station = { id: string, controller: string, busySince: number | null }

function listStations(): Station[] {
  if (scenario === 'empty' || scenario === 'offline') return []
  return ['01', '02', '03'].map(id => ({
    id,
    controller: 'LAB-' + id,
    busySince: id === '02' ? occupiedSince : busySince(id),
  }))
}

export function useStations() {
  const [stations, setStations] = useState(listStations)
  const [active, setActive] = useState<Station>()
  const [conflictId, setConflictId] = useState<string>()

  useEffect(() => {
    let claim: { key: string, token: string } | undefined

    function ownsRail() {
      return claim && localStorage.getItem(claim.key)?.startsWith(claim.token)
    }

    function renew() {
      if (claim) localStorage.setItem(claim.key, claim.token + (Date.now() + leaseMs))
    }

    function release() {
      if (claim && ownsRail()) localStorage.removeItem(claim.key)
      claim = undefined
    }

    function navigate() {
      release()
      const list = listStations()
      const target = list.find(s => location.hash === '#rail-' + s.id)
      setStations(list)
      setConflictId(target?.busySince ? target.id : undefined)
      if (target && !target.busySince) {
        claim = { key: railKey(target.id), token: `${Date.now()}:${Math.random()}:` }
        renew()
        setActive(target)
      } else {
        if (location.hash) history.replaceState(null, '', location.pathname + location.search)
        sessionStorage.removeItem(runKey)
        setActive(undefined)
      }
    }

    function refresh() {
      if (claim) {
        if (!ownsRail()) navigate()
        return
      }
      const list = listStations()
      setStations(list)
      setConflictId(id => list.some(s => s.id === id && s.busySince) ? id : undefined)
    }

    function restore(event: PageTransitionEvent) {
      if (event.persisted) navigate()
    }

    navigate()
    const timer = setInterval(() => ownsRail() ? renew() : refresh(), leaseMs / 4)
    window.addEventListener('hashchange', navigate)
    window.addEventListener('storage', refresh)
    window.addEventListener('pagehide', release)
    window.addEventListener('pageshow', restore)
    return () => {
      clearInterval(timer)
      release()
      window.removeEventListener('hashchange', navigate)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pagehide', release)
      window.removeEventListener('pageshow', restore)
    }
  }, [])

  return { stations, active, conflict: Boolean(conflictId), offline: scenario === 'offline' }
}

const phases = ['ready', 'running', 'complete', 'disconnected', 'timeout'] as const

type Run = {
  id: string
  phase: typeof phases[number]
  startedAt: number
  samples: Sample[]
  expanded?: boolean
}

function restoreRun(id: string): Run {
  try {
    const saved = JSON.parse(sessionStorage.getItem(runKey) ?? 'null')
    if (saved?.id === id && phases.includes(saved.phase) && Number.isFinite(saved.startedAt)
      && Array.isArray(saved.samples) && saved.samples.every((point: Sample) =>
        Number.isSafeInteger(point?.time_us) && Number.isSafeInteger(point?.position_mm)
      )) return saved
  } catch {
    sessionStorage.removeItem(runKey)
  }
  return { id, phase: 'ready', startedAt: 0, samples: [] }
}

const now = () => performance.timeOrigin + performance.now()

export function useMeasurement(id: string) {
  const [run, setRun] = useState(() => restoreRun(id))
  const [saveFailed, setSaveFailed] = useState(false)

  useEffect(() => {
    if (saveFailed) return
    try {
      sessionStorage.setItem(runKey, JSON.stringify(run))
    } catch {
      sessionStorage.removeItem(runKey)
      setSaveFailed(true)
    }
  }, [run, saveFailed])

  useEffect(() => {
    if (run.phase !== 'running') return

    const timer = setInterval(() => {
      const elapsed = now() - run.startedAt
      setRun(current => {
        if (current.phase !== 'running' || current.startedAt !== run.startedAt) return current
        if (scenario === 'timeout') {
          return elapsed >= 5000 ? { ...current, phase: 'timeout' } : current
        }
        if (scenario === 'disconnect' && elapsed >= 1600) {
          return { ...current, phase: 'disconnected' }
        }
        const point = sampleAt(id, Math.round(elapsed * 1000))
        return { ...current, samples: [...current.samples, point] }
      })
    }, 250)
    return () => clearInterval(timer)
  }, [id, run.phase, run.startedAt])

  function start() {
    setSaveFailed(false)
    setRun({ id, phase: 'running', startedAt: now(), samples: scenario === 'timeout' ? [] : [sampleAt(id, 0)] })
  }

  function stop() {
    setRun(current => ({ ...current, phase: 'complete' }))
  }

  return {
    ...run, start, stop, saveFailed,
    toggle: () => setRun(current => ({ ...current, expanded: !current.expanded })),
  }
}
