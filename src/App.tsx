import { useEffect, useMemo, useRef, useState } from 'react'
import indiaMap from '@svg-maps/india'
import sourceRegistry from './data/sourceRegistry.json'
import {
  AlertTriangle,
  ArrowUpRight,
  BadgeCheck,
  Clock3,
  Command,
  DatabaseZap,
  Eye,
  FileSearch,
  HeartHandshake,
  Layers3,
  LockKeyhole,
  Newspaper,
  Play,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import './App.css'

type Risk = 'critical' | 'high' | 'watch'

type StateIncident = {
  id: string
  state: string
  cases: number
  verified: number
  minors: number
  avgReportLag: number
  risk: Risk
  liveSignals?: number
  liveMinorSignals?: number
}

type StateLabelPosition = {
  x: number
  y: number
  fontSize: number
}

type IndiaLocation = {
  id: string
  name: string
  path: string
}

type LiveIncidentPayload = {
  generatedAt?: string
  status?: string
  notice?: string
  refreshIntervalMs?: number
  sourceCount?: number
  articleFetchLimit?: number
  fetchedArticles?: number
  matchedArticleCount?: number
  states?: StateIncident[]
}

type FreshnessLevel = 'fresh' | 'aging' | 'stale' | 'missing'
type AccuracyLevel = 'verified' | 'reviewed' | 'discovery' | 'missing'

type SourceLink = {
  name: string
  publisher: string
  url: string
  feedUrl?: string
  purpose: string
}

type SourceRegistry = {
  lastReviewed: string
  notice: string
  officialReferences: SourceLink[]
  courtAndLegalReferences: SourceLink[]
  searchStrategy: SourceLink[]
  newsFeeds: SourceLink[]
}

const indiaLocations = indiaMap.locations as IndiaLocation[]
const references = sourceRegistry as SourceRegistry
const liveDataUrl = import.meta.env.VITE_LIVE_DATA_URL || '/data/live-incidents.json'

function withCacheBust(url: string) {
  return `${url}${url.includes('?') ? '&' : '?'}ts=${Date.now()}`
}

const knownIncidents: StateIncident[] = [
  { id: 'up', state: 'Uttar Pradesh', cases: 128, verified: 91, minors: 38, avgReportLag: 4.6, risk: 'critical' },
  { id: 'mp', state: 'Madhya Pradesh', cases: 94, verified: 72, minors: 30, avgReportLag: 3.8, risk: 'critical' },
  { id: 'rj', state: 'Rajasthan', cases: 88, verified: 66, minors: 24, avgReportLag: 5.1, risk: 'high' },
  { id: 'mh', state: 'Maharashtra', cases: 81, verified: 58, minors: 18, avgReportLag: 3.2, risk: 'high' },
  { id: 'wb', state: 'West Bengal', cases: 76, verified: 54, minors: 21, avgReportLag: 4.4, risk: 'high' },
  { id: 'br', state: 'Bihar', cases: 67, verified: 49, minors: 19, avgReportLag: 5.8, risk: 'high' },
  { id: 'or', state: 'Odisha', cases: 54, verified: 39, minors: 14, avgReportLag: 4.2, risk: 'watch' },
  { id: 'tn', state: 'Tamil Nadu', cases: 49, verified: 35, minors: 9, avgReportLag: 2.9, risk: 'watch' },
  { id: 'ka', state: 'Karnataka', cases: 46, verified: 32, minors: 12, avgReportLag: 3.1, risk: 'watch' },
  { id: 'tg', state: 'Telangana', cases: 41, verified: 29, minors: 10, avgReportLag: 3.7, risk: 'watch' },
  { id: 'as', state: 'Assam', cases: 38, verified: 26, minors: 11, avgReportLag: 6.3, risk: 'watch' },
  { id: 'dl', state: 'Delhi', cases: 36, verified: 27, minors: 8, avgReportLag: 2.6, risk: 'watch' },
]

const ageDistribution = [
  { name: 'Under 12', value: 76, fill: '#ba372f' },
  { name: '13-17', value: 138, fill: '#cf8d3d' },
  { name: '18-25', value: 222, fill: '#706f5f' },
  { name: '26-40', value: 168, fill: '#8a8575' },
  { name: '40+', value: 64, fill: '#4f4b42' },
]

const monthlyTrend = [
  { month: 'Jan', reports: 96, verified: 61, flagged: 22 },
  { month: 'Feb', reports: 104, verified: 69, flagged: 27 },
  { month: 'Mar', reports: 118, verified: 77, flagged: 25 },
  { month: 'Apr', reports: 109, verified: 73, flagged: 31 },
  { month: 'May', reports: 132, verified: 88, flagged: 36 },
  { month: 'Jun', reports: 146, verified: 96, flagged: 41 },
]

const sourceQuality = [
  { source: 'Police', count: 188, confidence: 94 },
  { source: 'Courts', count: 76, confidence: 91 },
  { source: 'Local press', count: 342, confidence: 72 },
  { source: 'National press', count: 119, confidence: 81 },
  { source: 'NGO', count: 68, confidence: 69 },
]

const responseSignals = [
  { name: 'FIR registered', value: 72 },
  { name: 'Arrest reported', value: 49 },
  { name: 'Medical exam cited', value: 34 },
  { name: 'Charge sheet cited', value: 18 },
  { name: 'Court update found', value: 9 },
]

const reviewQueue = [
  {
    state: 'Maharashtra',
    incident: 'College student report with conflicting age details across outlets',
    status: 'Needs verification',
    sourceCount: 4,
    priority: 'High',
  },
  {
    state: 'Assam',
    incident: 'Remote district report with police quote but no case number',
    status: 'Awaiting primary source',
    sourceCount: 2,
    priority: 'Medium',
  },
  {
    state: 'Uttar Pradesh',
    incident: 'Minor survivor case reported by local and national press',
    status: 'Ready for analyst review',
    sourceCount: 6,
    priority: 'Critical',
  },
]

const agentSteps = [
  'Collect from RSS, search APIs, police portals, court records, e-papers, and NGO alerts.',
  'Extract state, district, age band, report date, FIR status, and case progress.',
  'Deduplicate coverage, score evidence quality, and quarantine uncertain records.',
  'Publish anonymized aggregates with source trails and correction history.',
]

const knownById = new Map(knownIncidents.map((item) => [item.id, item]))

function classifyRisk(cases: number): Risk {
  if (cases >= 80) return 'critical'
  if (cases >= 40) return 'high'
  return 'watch'
}

function safePercent(value: number, total: number) {
  if (!total) return 0
  return Math.round((value / total) * 100)
}

function formatDateTime(value?: string) {
  if (!value) return 'Not available'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Invalid timestamp'

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

function formatAge(value?: string) {
  if (!value) return 'No live file loaded'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Timestamp unreadable'

  const minutes = Math.max(0, Math.round((Date.now() - date.getTime()) / 60000))
  if (minutes < 2) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`

  const hours = Math.round(minutes / 60)
  if (hours < 48) return `${hours} hr ago`

  const days = Math.round(hours / 24)
  return `${days} days ago`
}

function getFreshness(liveData: LiveIncidentPayload | null) {
  const intervalMs = liveData?.refreshIntervalMs ?? 5 * 60 * 1000
  const generatedAt = liveData?.generatedAt ? new Date(liveData.generatedAt).getTime() : Number.NaN

  if (!liveData || Number.isNaN(generatedAt)) {
    return {
      level: 'missing' as FreshnessLevel,
      label: 'No live data',
      detail: 'The dashboard is showing prototype baseline data until a live JSON payload loads.',
    }
  }

  const ageMs = Date.now() - generatedAt
  const level: FreshnessLevel = ageMs <= intervalMs * 2 ? 'fresh' : ageMs <= intervalMs * 12 ? 'aging' : 'stale'

  return {
    level,
    label: level === 'fresh' ? 'Fresh' : level === 'aging' ? 'Aging' : 'Stale',
    detail:
      level === 'fresh'
        ? 'Generated within the expected polling window.'
        : level === 'aging'
          ? 'Generated recently, but outside the ideal polling window.'
          : 'Generated well outside the polling window; check the production poller.',
  }
}

function getAccuracy(liveData: LiveIncidentPayload | null) {
  const status = (liveData?.status ?? '').toLowerCase()

  if (!liveData) {
    return {
      level: 'missing' as AccuracyLevel,
      label: 'Not assessed',
      detail: 'No live discovery payload has loaded.',
    }
  }

  if (status.startsWith('unverified')) {
    return {
      level: 'discovery' as AccuracyLevel,
      label: 'Discovery only',
      detail: 'Counts are source matches, not official statistics or verified victim totals.',
    }
  }

  if (status.includes('reviewed')) {
    return {
      level: 'reviewed' as AccuracyLevel,
      label: 'Reviewed',
      detail: 'Payload says records have passed analyst review.',
    }
  }

  if (status.includes('verified')) {
    return {
      level: 'verified' as AccuracyLevel,
      label: 'Verified',
      detail: 'Payload says records have passed source verification.',
    }
  }

  return {
    level: 'discovery' as AccuracyLevel,
    label: 'Discovery only',
    detail: 'Counts are source matches, not official statistics or verified victim totals.',
  }
}

function createPrototypeStats() {
  return indiaLocations.map((location, index) => {
    const known = knownById.get(location.id)

    if (known) {
      return known
    }

    const seed = location.name.length * 9 + index * 13
    const cases = 8 + (seed % 46)
    const verified = Math.round(cases * (0.58 + (seed % 16) / 100))
    const minors = Math.max(1, Math.round(cases * (0.17 + (seed % 9) / 100)))
    const avgReportLag = Number((2.1 + (seed % 42) / 10).toFixed(1))
    const risk: Risk = cases > 70 ? 'critical' : cases > 42 ? 'high' : 'watch'

    return {
      id: location.id,
      state: location.name,
      cases,
      verified,
      minors,
      avgReportLag,
      risk,
    }
  })
}

function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash.replace('#', ''))

  useEffect(() => {
    const handleHashChange = () => setHash(window.location.hash.replace('#', ''))
    window.addEventListener('hashchange', handleHashChange)
    return () => window.removeEventListener('hashchange', handleHashChange)
  }, [])

  return hash
}

function DashboardPage() {
  const [activeStateId, setActiveStateId] = useState('up')
  const [hoveredStateId, setHoveredStateId] = useState<string | null>(null)
  const [liveData, setLiveData] = useState<LiveIncidentPayload | null>(null)
  const [stateLabelPositions, setStateLabelPositions] = useState<Record<string, StateLabelPosition>>({})
  const chapterRefs = useRef<Record<string, HTMLElement | null>>({})

  const mapStats = useMemo<StateIncident[]>(() => {
    const liveById = new Map((liveData?.states ?? []).map((item) => [item.id, item]))
    return createPrototypeStats().map((baseline) => {
      const live = liveById.get(baseline.id)
      const cases = baseline.cases

      return {
        ...baseline,
        risk: classifyRisk(cases),
        liveSignals: live?.cases ?? 0,
        liveMinorSignals: live?.minors ?? 0,
      }
    })
  }, [liveData])
  const liveStats = useMemo<StateIncident[]>(() => {
    const liveById = new Map((liveData?.states ?? []).map((item) => [item.id, item]))
    return indiaLocations.map((location) => {
      const live = liveById.get(location.id)
      const cases = live?.cases ?? 0

      return {
        id: location.id,
        state: location.name,
        cases,
        verified: live?.verified ?? 0,
        minors: live?.minors ?? 0,
        avgReportLag: live?.avgReportLag ?? 0,
        risk: live?.risk ?? classifyRisk(cases),
      }
    })
  }, [liveData])
  const statsById = useMemo<Map<string, StateIncident>>(
    () => new Map(mapStats.map((item) => [item.id, item])),
    [mapStats],
  )
  const scrollStats = useMemo(() => [...mapStats].sort((a, b) => b.cases - a.cases), [mapStats])
  const hasLiveScan = liveData?.status === 'unverified-feed-scan' || liveData?.status === 'unverified-multi-source-scan'
  const dataKind = 'baseline reports'

  useEffect(() => {
    let ignore = false

    const loadLiveData = async () => {
      try {
        const response = await fetch(withCacheBust(liveDataUrl))
        if (!response.ok) return
        const payload = (await response.json()) as LiveIncidentPayload

        if (!ignore) {
          setLiveData(payload)
        }
      } catch {
        if (!ignore) {
          setLiveData(null)
        }
      }
    }

    loadLiveData()
    const interval = window.setInterval(loadLiveData, 5 * 60 * 1000)

    return () => {
      ignore = true
      window.clearInterval(interval)
    }
  }, [])

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]

        const stateId = visible?.target.getAttribute('data-state-id')

        if (stateId) {
          setActiveStateId(stateId)
        }
      },
      {
        rootMargin: '-35% 0px -35% 0px',
        threshold: [0.25, 0.45, 0.65],
      },
    )

    const nodes = Object.values(chapterRefs.current).filter(Boolean) as HTMLElement[]
    nodes.forEach((node) => observer.observe(node))

    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const nextPositions: Record<string, StateLabelPosition> = {}

    document.querySelectorAll<SVGPathElement>('.india-state').forEach((path) => {
      const id = path.dataset.stateId
      if (!id) return

      const box = path.getBBox()
      const shortestSide = Math.max(6, Math.min(box.width, box.height))
      nextPositions[id] = {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2,
        fontSize: Math.max(6, Math.min(16, shortestSide / 2.8)),
      }
    })

    setStateLabelPositions(nextPositions)
  }, [mapStats])

  const displayedState = statsById.get(hoveredStateId ?? activeStateId) ?? scrollStats[0]
  const totals = mapStats.reduce<{ cases: number; verified: number; minors: number }>(
    (acc, item) => ({
      cases: acc.cases + item.cases,
      verified: acc.verified + item.verified,
      minors: acc.minors + item.minors,
    }),
    { cases: 0, verified: 0, minors: 0 },
  )
  const liveTotals = liveStats.reduce<{ cases: number; minors: number }>(
    (acc, item) => ({
      cases: acc.cases + item.cases,
      minors: acc.minors + item.minors,
    }),
    { cases: 0, minors: 0 },
  )
  const verificationRate = safePercent(totals.verified, totals.cases)
  const freshness = getFreshness(liveData)
  const accuracy = getAccuracy(liveData)
  const coverageRate = safePercent(liveData?.fetchedArticles ?? 0, liveData?.articleFetchLimit ?? 0)

  const selectState = (stateId: string, shouldScroll = false) => {
    setActiveStateId(stateId)
    setHoveredStateId(null)

    if (shouldScroll && window.matchMedia('(min-width: 761px)').matches) {
      chapterRefs.current[stateId]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  return (
    <main className="app-shell">
      <section className="cartographic-home" id="map">
        <a className="main-cta" href="#map" aria-label="Go to top">
          <span>TOP</span>
        </a>

        <a className="map-cta" href="#bottom" aria-label="Go to bottom">
          <span>BOTTOM</span>
          <i aria-hidden="true" />
        </a>

        <div className="map-interface">
          <div className="map-sticky">
            <div className="atlas-brand">
              <strong>Nirbhaya Watch</strong>
            </div>

            <div className="map-title">
              <h1 aria-label="STATE WATCH">
                <span className="title-word">STATE</span>
                <span className="title-word">WATCH</span>
              </h1>
            </div>

            <div className="india-map-frame">
              <svg
                className="india-map"
                viewBox={indiaMap.viewBox}
                role="img"
                aria-labelledby="india-map-title india-map-desc"
              >
                <title id="india-map-title">Interactive map of India</title>
                <desc id="india-map-desc">
                  Scroll the state rail or hover a state to review state-level reporting counts.
                </desc>
                {indiaLocations.map((location) => {
                  const stats = statsById.get(location.id)
                  const isActive = location.id === activeStateId
                  const isHovered = location.id === hoveredStateId

                  return (
                    <path
                      aria-label={`${stats?.state ?? location.name}: ${stats?.cases ?? 0} baseline reports, ${
                        stats?.liveSignals ?? 0
                      } live discovery signals`}
                      className={[
                        'india-state',
                        stats?.risk ?? 'watch',
                        isActive ? 'is-active' : '',
                        isHovered ? 'is-hovered' : '',
                      ].join(' ')}
                      data-state-id={location.id}
                      data-state-name={stats?.state ?? location.name}
                      d={location.path}
                      key={location.id}
                      onBlur={() => setHoveredStateId(null)}
                      onClick={() => selectState(location.id, true)}
                      onFocus={() => setHoveredStateId(location.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          selectState(location.id, true)
                        }
                      }}
                      onMouseEnter={() => setHoveredStateId(location.id)}
                      onMouseLeave={() => setHoveredStateId(null)}
                      tabIndex={0}
                    />
                  )
                })}
                {indiaLocations.map((location) => {
                  const stats = statsById.get(location.id)
                  const position = stateLabelPositions[location.id]

                  if (!position) return null

                  return (
                    <text
                      className="state-count-label"
                      dominantBaseline="middle"
                      fontSize={position.fontSize}
                      key={`label-${location.id}`}
                      textAnchor="middle"
                      x={position.x}
                      y={position.y}
                    >
                      {stats?.cases ?? 0}
                    </text>
                  )
                })}
              </svg>
            </div>

            <aside className="state-readout" aria-live="polite">
              <span className={`risk-label ${displayedState.risk}`}>{displayedState.risk}</span>
              <h2>{displayedState.state}</h2>
              <dl>
                <div>
                  <dt>Baseline reports</dt>
                  <dd>{displayedState.cases}</dd>
                </div>
                <div>
                  <dt>Live signals</dt>
                  <dd>{displayedState.liveSignals ?? 0}</dd>
                </div>
                <div>
                  <dt>Verified</dt>
                  <dd>{displayedState.verified}</dd>
                </div>
                <div>
                  <dt>Minor survivors</dt>
                  <dd>{displayedState.minors}</dd>
                </div>
                <div>
                  <dt>Avg report lag</dt>
                  <dd>{displayedState.avgReportLag}d</dd>
                </div>
              </dl>
              <p>
                {hasLiveScan
                  ? 'Multi-source discovery scan is layered on top of the baseline. Live signals are not official statistics or verified victim totals.'
                  : 'Prototype aggregate baseline. Run the 5-minute poller to refresh live discovery signals.'}{' '}
                A live release should publish only after deduplication, primary-source checks, and survivor-identifying
                detail removal.
              </p>
            </aside>

            <div className="map-index" aria-label="State quick navigation">
              {scrollStats.slice(0, 14).map((item) => (
                <button
                  className={item.id === activeStateId ? 'active' : ''}
                  key={item.id}
                  type="button"
                  onClick={() => selectState(item.id, true)}
                >
                  {item.state}
                </button>
              ))}
            </div>
          </div>

          <div className="map-scroll-story" aria-label="Scroll through states">
            {scrollStats.map((item, index) => (
              <article
                className={`state-chapter ${item.id === activeStateId ? 'active' : ''}`}
                data-state-id={item.id}
                key={item.id}
                ref={(node) => {
                  chapterRefs.current[item.id] = node
                }}
              >
                <span className="chapter-number">{String(index + 1).padStart(2, '0')}</span>
                <h2>
                  {item.state.split(' ').map((word) => (
                    <span className="state-name-word" key={`${item.id}-${word}`}>
                      {word}
                    </span>
                  ))}
                </h2>
                <p>
                  {item.cases} {dataKind}, {item.liveSignals ?? 0} live discovery signals, {item.minors} involving minor
                  survivors in the baseline.
                </p>
                <dl>
                  <div>
                    <dt>Confidence</dt>
                    <dd>{safePercent(item.verified, item.cases)}%</dd>
                  </div>
                  <div>
                    <dt>Report lag</dt>
                    <dd>{item.avgReportLag}d</dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="prototype-ribbon">
        <AlertTriangle size={18} />
        <p>
          This is prototype data for UX and product design. The live site must verify sources before publishing any
          statistic. The page checks `/data/live-incidents.json` every 5 minutes.
        </p>
      </section>

      <section className="data-trust-grid" aria-label="Data freshness and accuracy">
        <article className={`trust-card ${freshness.level}`}>
          <div className="trust-card-heading">
            <Clock3 size={20} />
            <span>Freshness</span>
          </div>
          <strong>{freshness.label}</strong>
          <dl>
            <div>
              <dt>Last generated</dt>
              <dd>{formatDateTime(liveData?.generatedAt)}</dd>
            </div>
            <div>
              <dt>Age</dt>
              <dd>{formatAge(liveData?.generatedAt)}</dd>
            </div>
          </dl>
          <p>{freshness.detail}</p>
        </article>

        <article className={`trust-card ${accuracy.level}`}>
          <div className="trust-card-heading">
            <BadgeCheck size={20} />
            <span>Accuracy</span>
          </div>
          <strong>{accuracy.label}</strong>
          <dl>
            <div>
              <dt>Status</dt>
              <dd>{liveData?.status ?? 'No payload'}</dd>
            </div>
            <div>
              <dt>Matched signals</dt>
              <dd>{liveData?.matchedArticleCount ?? 0}</dd>
            </div>
          </dl>
          <p>{accuracy.detail}</p>
        </article>

        <article className="trust-card coverage">
          <div className="trust-card-heading">
            <FileSearch size={20} />
            <span>Source Coverage</span>
          </div>
          <strong>{liveData?.sourceCount ?? 0} sources</strong>
          <dl>
            <div>
              <dt>Articles fetched</dt>
              <dd>{liveData?.fetchedArticles ?? 0}</dd>
            </div>
            <div>
              <dt>Fetch coverage</dt>
              <dd>{coverageRate}%</dd>
            </div>
          </dl>
          <p>{liveData?.notice ?? 'Load live data to inspect source coverage and payload warnings.'}</p>
        </article>
      </section>

      <section className="metrics-grid" id="evidence" aria-label="Current monitoring overview">
        <article className="metric-card primary">
          <span>Baseline reports</span>
          <strong>{totals.cases}</strong>
          <p>Across all mapped states and territories</p>
        </article>
        <article className="metric-card">
          <span>Live discovery signals</span>
          <strong>{liveTotals.cases}</strong>
          <p>News, search, and article-page matches from the last poll</p>
        </article>
        <article className="metric-card">
          <span>Cross-source verified</span>
          <strong>{totals.verified}</strong>
          <p>{verificationRate}% sample confidence rate</p>
        </article>
        <article className="metric-card">
          <span>Minor survivors</span>
          <strong>{totals.minors}</strong>
          <p>Aggregated age bands only</p>
        </article>
      </section>

      <section className="analytics-grid">
        <article className="surface chart-surface wide">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">Momentum</span>
              <h2>Reporting and verification trend</h2>
            </div>
            <Newspaper size={20} />
          </div>
          <ResponsiveContainer width="100%" height={290}>
            <AreaChart data={monthlyTrend}>
              <defs>
                <linearGradient id="reportsFill" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="5%" stopColor="#ba372f" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="#ba372f" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid stroke="#ddd6c2" strokeDasharray="4 6" vertical={false} />
              <XAxis dataKey="month" tickLine={false} axisLine={false} />
              <YAxis tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend />
              <Area type="monotone" dataKey="reports" stroke="#ba372f" fill="url(#reportsFill)" strokeWidth={3} />
              <Line type="monotone" dataKey="verified" stroke="#4f4b42" strokeWidth={3} dot={false} />
              <Line type="monotone" dataKey="flagged" stroke="#cf8d3d" strokeWidth={2} dot={false} />
            </AreaChart>
          </ResponsiveContainer>
        </article>

        <article className="surface chart-surface">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">Age bands</span>
              <h2>Survivor age distribution</h2>
            </div>
            <HeartHandshake size={20} />
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={ageDistribution} innerRadius={64} outerRadius={96} paddingAngle={3} dataKey="value">
                {ageDistribution.map((entry) => (
                  <Cell key={entry.name} fill={entry.fill} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </article>

        <article className="surface chart-surface">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">Justice trail</span>
              <h2>Response signals found</h2>
            </div>
            <Clock3 size={20} />
          </div>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={responseSignals} layout="vertical" margin={{ left: 18 }}>
              <CartesianGrid stroke="#ddd6c2" strokeDasharray="4 6" horizontal={false} />
              <XAxis type="number" hide />
              <YAxis dataKey="name" type="category" width={122} tickLine={false} axisLine={false} />
              <Tooltip />
              <Bar dataKey="value" radius={[0, 6, 6, 0]} fill="#706f5f" />
            </BarChart>
          </ResponsiveContainer>
        </article>
      </section>

      <section className="sources-section" id="sources">
        <article className="surface source-quality">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">Source registry</span>
              <h2>Volume versus confidence</h2>
            </div>
            <FileSearch size={20} />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <ComposedChart data={sourceQuality}>
              <CartesianGrid stroke="#ddd6c2" strokeDasharray="4 6" vertical={false} />
              <XAxis
                dataKey="source"
                interval={0}
                angle={-18}
                textAnchor="end"
                height={54}
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <YAxis yAxisId="left" tickLine={false} axisLine={false} />
              <YAxis yAxisId="right" orientation="right" tickLine={false} axisLine={false} />
              <Tooltip />
              <Legend />
              <Bar yAxisId="left" dataKey="count" fill="#706f5f" radius={[6, 6, 0, 0]} />
              <Line yAxisId="right" type="monotone" dataKey="confidence" stroke="#ba372f" strokeWidth={3} />
            </ComposedChart>
          </ResponsiveContainer>
        </article>

        <article className="surface review-surface">
          <div className="surface-heading">
            <div>
              <span className="section-kicker">Analyst queue</span>
              <h2>Records blocked from publication</h2>
            </div>
            <Layers3 size={20} />
          </div>
          <div className="review-list">
            {reviewQueue.map((item) => (
              <div className="review-row" key={`${item.state}-${item.status}`}>
                <span className={`priority ${item.priority.toLowerCase()}`}>{item.priority}</span>
                <div>
                  <strong>{item.state}</strong>
                  <p>{item.incident}</p>
                </div>
                <small>{item.status}</small>
                <b>{item.sourceCount} sources</b>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="agent-section" id="agent">
        <article className="agent-console">
          <div className="console-bar">
            <Command size={18} />
            <span>source-review / civic-monitor</span>
            <button type="button" aria-label="Run review">
              <Play size={16} />
            </button>
          </div>
          <pre>{`npm run poll:news
review source coverage and confidence
export anonymized aggregate dashboard data`}</pre>
        </article>

        <article className="agent-copy">
          <span className="section-kicker">Evidence workflow</span>
          <h2>Built for accountability, not outrage.</h2>
          <p>
            The workflow should gather evidence, protect survivor identity, keep uncertain records out of public charts,
            and leave an audit trail that journalists, NGOs, lawyers, and citizens can inspect.
          </p>
          <div className="agent-steps">
            {agentSteps.map((step, index) => (
              <div className="agent-step" key={step}>
                <span>{index + 1}</span>
                <p>{step}</p>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="impact-section" id="impact">
        <article className="impact-card">
          <ArrowUpRight size={20} />
          <h2>Correction ledger</h2>
          <p>
            Add a public correction form and timestamped audit trail so journalists, NGOs, and citizens can flag errors
            without exposing survivors.
          </p>
        </article>
        <article className="impact-card">
          <LockKeyhole size={20} />
          <h2>Privacy firewall</h2>
          <p>
            Block names, addresses, schools, family details, photos, graphic descriptions, and any quote that could
            identify a survivor.
          </p>
        </article>
        <article className="impact-card">
          <DatabaseZap size={20} />
          <h2>District drilldown</h2>
          <p>
            Let analysts move from national patterns to district-level reporting gaps while keeping the public view
            aggregated.
          </p>
        </article>
        <article className="impact-card">
          <Eye size={20} />
          <h2>Attribution</h2>
          <p>
            India map geometry is provided by @svg-maps/india under CC BY 4.0. Live statistics must cite audited source
            trails.
          </p>
        </article>
      </section>
      <SiteFooter />
    </main>
  )
}

function SiteFooter() {
  return (
    <footer className="site-footer" id="bottom">
      <a href="#map">Map</a>
      <a href="#sources">Sources</a>
      <a href="#agent">Workflow</a>
      <a href="#references">References</a>
    </footer>
  )
}

function ReferencesPage() {
  return (
    <main className="references-page" id="references">
      <header className="references-hero">
        <a href="#map">Back to map</a>
        <span>Source registry</span>
        <h1>References</h1>
        <p>
          These are the official references and RSS feeds configured for the project. The current country data remains
          prototype or feed-scanned until a human review process confirms it.
        </p>
      </header>

      <section className="reference-notice">
        <AlertTriangle size={18} />
        <p>{references.notice}</p>
      </section>

      <section className="reference-grid">
        <article className="reference-group">
          <span className="section-kicker">Official and statistical</span>
          <h2>Primary references</h2>
          <div className="reference-list">
            {references.officialReferences.map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                <strong>{source.name}</strong>
                <span>{source.publisher}</span>
                <p>{source.purpose}</p>
              </a>
            ))}
          </div>
        </article>

        <article className="reference-group">
          <span className="section-kicker">Court and legal</span>
          <h2>Legal references</h2>
          <div className="reference-list">
            {references.courtAndLegalReferences.map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                <strong>{source.name}</strong>
                <span>{source.publisher}</span>
                <p>{source.purpose}</p>
              </a>
            ))}
          </div>
        </article>

        <article className="reference-group">
          <span className="section-kicker">5-minute polling</span>
          <h2>News, search, and article scans</h2>
          <div className="reference-list strategy-list">
            {references.searchStrategy.map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                <strong>{source.name}</strong>
                <span>{source.publisher}</span>
                <p>{source.purpose}</p>
              </a>
            ))}
          </div>
          <div className="reference-list">
            {references.newsFeeds.map((source) => (
              <a href={source.url} key={source.url} target="_blank" rel="noreferrer">
                <strong>{source.name}</strong>
                <span>{source.publisher}</span>
                <p>{source.purpose}</p>
                {source.feedUrl ? <small>{source.feedUrl}</small> : null}
              </a>
            ))}
          </div>
        </article>
      </section>

      <section className="poller-card">
        <DatabaseZap size={20} />
        <div>
          <h2>Live refresh command</h2>
          <p>
            Use <code>npm start</code> after <code>npm run build</code> for a production server that refreshes live data
            every 5 minutes. Static-only deployments need an external worker and <code>VITE_LIVE_DATA_URL</code>.
          </p>
        </div>
      </section>

      <SiteFooter />
    </main>
  )
}

function App() {
  const route = useHashRoute()

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(route || 'map')?.scrollIntoView({ block: 'start' })
    })

    return () => window.cancelAnimationFrame(frame)
  }, [route])

  if (route === 'references') {
    return <ReferencesPage />
  }

  return <DashboardPage />
}

export default App
