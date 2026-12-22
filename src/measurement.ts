import { useEffect, useRef, useState } from 'react'
import { demoPoint, runKey, scenario } from './demo'

export type Sample = { object: number, position: number, delta: number }

function isSample(point: Sample) {
  return Number.isInteger(point?.object) && point.object >= 0 && point.object <= 255
    && Number.isFinite(point.position) && point.position >= 0
    && Number.isFinite(point.delta) && point.delta >= 0
}

const phases = ['ready', 'running', 'complete', 'disconnected', 'timeout'] as const

type Run = {
  id?: string
  phase: typeof phases[number]
  startedAt: number
  samples: Sample[]
  expanded?: boolean
}

function restoreRun(key: string, id?: string): Run {
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    if (saved && saved.id === id && phases.includes(saved.phase) && Number.isFinite(saved.startedAt)
      && Array.isArray(saved.samples) && saved.samples.every(isSample)) return saved
  } catch {
    sessionStorage.removeItem(key)
  }
  return { id, phase: 'ready', startedAt: 0, samples: [] }
}

async function request(path: 'start' | 'stop' | 'data') {
  const response = await fetch('/api/' + path, {
    method: path === 'data' ? 'GET' : 'POST',
    cache: 'no-store',
    signal: AbortSignal.timeout(5000),
  })
  if (!response.ok) throw new Error(`/api/${path}: ${response.status}`)
  return response
}

const now = () => performance.timeOrigin + performance.now()

export function useMeasurement(id?: string) {
  const key = id ? runKey : 'smartrail.live'
  const [run, setRun] = useState(() => restoreRun(key, id))
  const [saveFailed, setSaveFailed] = useState(false)
  const [pending, setPending] = useState<'starting' | 'stopping' | 'reading'>()
  const [error, setError] = useState<'startError' | 'stopError' | 'readError'>()
  const reading = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (saveFailed) return
    try {
      sessionStorage.setItem(key, JSON.stringify(run))
    } catch {
      sessionStorage.removeItem(key)
      setSaveFailed(true)
    }
  }, [key, run, saveFailed])

  async function collect() {
    try {
      const response = await request('data')
      const points = await response.json()
      if (!Array.isArray(points) || !points.every(isSample)) throw new Error('Invalid readings')
      if (points.length) setRun(current => ({ ...current, samples: current.samples.concat(points) }))
    } catch {
      setError('readError')
    }
  }

  useEffect(() => {
    if (run.phase !== 'running' || pending || error === 'readError') return

    if (!id) {
      // Each GET drains the server buffer. Let an in-flight read finish before stopping.
      function poll() {
        reading.current ??= collect().finally(() => { reading.current = null })
      }
      poll()
      const timer = setInterval(poll, 250)
      return () => clearInterval(timer)
    }

    let previous = run.samples.reduce((sum, point) => sum + point.delta, 0)
    const timer = setInterval(() => {
      const elapsed = (now() - run.startedAt) / 1000
      if (scenario === 'timeout') {
        if (elapsed >= 5) setRun(current => ({ ...current, phase: 'timeout' }))
      } else if (scenario === 'disconnect' && elapsed >= 1.6) {
        setRun(current => ({ ...current, phase: 'disconnected' }))
      } else {
        const point = demoPoint(id, elapsed, previous)
        previous = elapsed
        setRun(current => ({ ...current, samples: [...current.samples, point] }))
      }
    }, 250)
    return () => clearInterval(timer)
  }, [id, run.phase, run.startedAt, pending, error])

  async function start() {
    setPending('starting')
    setError(undefined)
    try {
      if (!id) await request('start')
      setSaveFailed(false)
      const samples = id && scenario !== 'timeout' ? [demoPoint(id, 0, 0)] : []
      setRun({ id, phase: 'running', startedAt: now(), samples })
    } catch {
      setError('startError')
    } finally {
      setPending(undefined)
    }
  }

  async function stop() {
    setPending('stopping')
    try {
      if (!id) {
        await reading.current
        await request('stop')
      }
      setError(undefined)
      setRun(current => ({ ...current, phase: 'complete' }))
      if (!id) await collect()
    } catch {
      setError('stopError')
    } finally {
      setPending(undefined)
    }
  }

  async function retryRead() {
    setPending('reading')
    setError(undefined)
    await collect()
    setPending(undefined)
  }

  return {
    ...run, start, stop, saveFailed, pending, error, retryRead,
    toggle: () => setRun(current => ({ ...current, expanded: !current.expanded })),
  }
}
