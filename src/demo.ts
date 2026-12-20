import { useEffect, useState } from 'react'

export type Sample = { sensor_id: number, time_us: number, position_mm: number }

const samples: Record<string, Sample[]> = {
  '01': [
    { sensor_id: 1, time_us: 0, position_mm: 0 },
    { sensor_id: 2, time_us: 500000, position_mm: 100 },
    { sensor_id: 3, time_us: 810000, position_mm: 200 },
    { sensor_id: 4, time_us: 1060000, position_mm: 300 },
  ],
  '03': [
    { sensor_id: 1, time_us: 0, position_mm: 0 },
    { sensor_id: 2, time_us: 730251, position_mm: 105 },
    { sensor_id: 4, time_us: 1271230, position_mm: 315 },
    { sensor_id: 5, time_us: 1451250, position_mm: 420 },
    { sensor_id: 6, time_us: 1641154, position_mm: 525 },
  ],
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

const phases = ['ready', 'running', 'waiting', 'complete', 'disconnected', 'timeout'] as const

type Run = {
  id: string
  phase: typeof phases[number]
  deadline?: number
  expanded?: boolean
}

function restoreRun(id: string): Run {
  try {
    const saved = JSON.parse(sessionStorage.getItem(runKey) ?? 'null')
    if (saved?.id === id && phases.includes(saved.phase)) {
      const timed = saved.phase === 'waiting' || (saved.phase === 'running' && scenario === 'disconnect')
      if (timed ? Number.isFinite(saved.deadline) : saved.deadline === undefined) return saved
    }
  } catch {
    sessionStorage.removeItem(runKey)
  }
  return { id, phase: 'ready' }
}

export function useMeasurement(id: string) {
  const [run, setRun] = useState(() => restoreRun(id))

  useEffect(() => {
    sessionStorage.setItem(runKey, JSON.stringify(run))
    if (!run.deadline) return
    const timer = setTimeout(() => {
      if (scenario === 'disconnect') setRun({ id, phase: 'disconnected' })
      else if (scenario === 'timeout') setRun({ id, phase: 'timeout' })
      else setRun({ id, phase: 'complete' })
    }, run.deadline - Date.now())
    return () => clearTimeout(timer)
  }, [run, id])

  function start() {
    setRun({ id, phase: 'running', deadline: scenario === 'disconnect' ? Date.now() + 1600 : undefined })
  }

  function stop() {
    setRun({ id, phase: 'waiting', deadline: Date.now() + (scenario === 'timeout' ? 5000 : 1600) })
  }

  return {
    ...run, start, stop,
    samples: samples[id],
    toggle: () => setRun({ ...run, expanded: !run.expanded }),
  }
}
