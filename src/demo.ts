import { useEffect, useState } from 'react'
import type { Sample } from './measurement'

export function demoPoint(id: string, elapsed: number, previous: number): Sample {
  const length = id === '01' ? 0.3 : 0.525
  const travelTime = id === '01' ? 4 : 5
  const progress = 1 - Math.abs(1 - (elapsed / travelTime) % 2)
  return { object: 1, position: length * progress ** 2, delta: elapsed - previous }
}

export const scenario = new URLSearchParams(location.search).get('demo')
const occupiedSince = Date.now() - (12 * 60 + 34) * 1000
export const runKey = 'smartrail.run'
const railKey = (id: string) => 'smartrail.rail.' + id
const leaseMs = 120_000

function busySince(id: string) {
  const [since, , expires] = localStorage.getItem(railKey(id))?.split(':') ?? []
  return Number(expires) > Date.now() ? Number(since) : null
}

export function retry() {
  sessionStorage.removeItem(runKey)
  const url = new URL(location.href)
  url.searchParams.set('demo', '')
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
