import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import Parser from 'rss-parser'
import indiaMap from '@svg-maps/india'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const defaultRegistryPath = path.join(projectRoot, 'src/data/sourceRegistry.json')
const defaultOutputPath = path.join(projectRoot, 'public/data/live-incidents.json')
const defaultPollIntervalMs = 5 * 60 * 1000

const parser = new Parser({
  timeout: 15000,
  headers: {
    'User-Agent': 'NirbhayaWatchPrototype/0.1 (+local civic monitoring prototype)',
  },
})

const incidentPatterns = [
  /\brape\b/i,
  /\bgang[-\s]?rape\b/i,
  /\bsexual assault\b/i,
  /\bsexual violence\b/i,
  /\bmolestation\b/i,
  /\bPOCSO\b/i,
]

const minorPatterns = [/\bminor\b/i, /\bchild\b/i, /\bgirl\b/i, /\bteen\b/i, /\bPOCSO\b/i]
const articleFetchLimit = 80

const stateAliases = {
  an: ['andaman', 'nicobar'],
  ap: ['andhra pradesh'],
  ar: ['arunachal pradesh'],
  as: ['assam'],
  br: ['bihar'],
  ch: ['chandigarh'],
  ct: ['chhattisgarh', 'chattisgarh'],
  dn: ['dadra', 'nagar haveli'],
  dd: ['daman', 'diu'],
  dl: ['delhi', 'new delhi', 'nct'],
  ga: ['goa'],
  gj: ['gujarat'],
  hr: ['haryana'],
  hp: ['himachal pradesh'],
  jk: ['jammu', 'kashmir'],
  jh: ['jharkhand'],
  ka: ['karnataka'],
  kl: ['kerala'],
  ld: ['lakshadweep'],
  mp: ['madhya pradesh'],
  mh: ['maharashtra', 'mumbai', 'nagpur', 'pune'],
  mn: ['manipur'],
  ml: ['meghalaya'],
  mz: ['mizoram'],
  nl: ['nagaland'],
  or: ['odisha', 'orissa'],
  py: ['puducherry', 'pondicherry'],
  pb: ['punjab'],
  rj: ['rajasthan'],
  sk: ['sikkim'],
  tn: ['tamil nadu', 'chennai'],
  tg: ['telangana', 'hyderabad'],
  tr: ['tripura'],
  up: ['uttar pradesh', 'lucknow'],
  ut: ['uttarakhand'],
  wb: ['west bengal', 'kolkata'],
}

const locations = indiaMap.locations.map((location) => ({
  id: location.id,
  state: location.name,
  aliases: [location.name.toLowerCase(), ...(stateAliases[location.id] ?? [])],
}))

function googleNewsStateFeed(location) {
  const query = `("rape" OR "sexual assault" OR "gang rape" OR POCSO) "${location.state}" India when:30d`
  return {
    name: `Google News ${location.state}`,
    publisher: 'Google News',
    url: `https://news.google.com/search?q=${encodeURIComponent(query)}`,
    feedUrl: `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN%3Aen`,
    purpose: 'State-specific news discovery search. Requires corroboration before publication.',
    stateId: location.id,
  }
}

function normalize(value = '') {
  return value
    .toString()
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function hasIncidentSignal(text) {
  return incidentPatterns.some((pattern) => pattern.test(text))
}

function hasMinorSignal(text) {
  return minorPatterns.some((pattern) => pattern.test(text))
}

function findState(text) {
  const lower = text.toLowerCase()
  return locations.find((location) =>
    location.aliases.some((alias) => new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(lower)),
  )
}

function classifyRisk(cases) {
  if (cases >= 8) return 'critical'
  if (cases >= 4) return 'high'
  return 'watch'
}

function getPollIntervalMs(options = {}) {
  const configuredInterval = Number(options.pollIntervalMs ?? process.env.POLL_INTERVAL_MS)
  return Number.isFinite(configuredInterval) && configuredInterval > 0 ? configuredInterval : defaultPollIntervalMs
}

async function readRegistry(registryPath) {
  return JSON.parse(await readFile(registryPath, 'utf8'))
}

async function fetchArticleText(url) {
  if (!url || !/^https?:\/\//i.test(url)) return ''

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 10000)

  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': 'NirbhayaWatchPrototype/0.1 (+local civic monitoring prototype)',
      },
    })

    const contentType = response.headers.get('content-type') ?? ''
    if (!response.ok || !contentType.includes('text/html')) return ''

    const html = await response.text()
    return normalize(
      html
        .replace(/<script[\s\S]*?<\/script>/gi, ' ')
        .replace(/<style[\s\S]*?<\/style>/gi, ' ')
        .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
        .replace(/<footer[\s\S]*?<\/footer>/gi, ' '),
    )
  } catch {
    return ''
  } finally {
    clearTimeout(timeout)
  }
}

async function scanFeed(source) {
  if (!source.feedUrl) return []

  try {
    const feed = await parser.parseURL(source.feedUrl)
    return (feed.items ?? []).map((item) => ({
      source: source.name,
      publisher: source.publisher,
      stateId: source.stateId ?? null,
      title: normalize(item.title),
      link: item.link,
      publishedAt: item.isoDate ?? item.pubDate ?? null,
      text: normalize(`${item.title ?? ''} ${item.contentSnippet ?? ''} ${item.content ?? ''}`),
    }))
  } catch (error) {
    console.warn(`[poll-news] Failed feed: ${source.name} (${source.feedUrl}) ${error.message}`)
    return []
  }
}

export async function runOnce(options = {}) {
  const registryPath = options.registryPath ?? process.env.SOURCE_REGISTRY_PATH ?? defaultRegistryPath
  const outputPath = options.outputPath ?? process.env.LIVE_DATA_OUTPUT_PATH ?? defaultOutputPath
  const pollIntervalMs = getPollIntervalMs(options)
  const registry = await readRegistry(registryPath)
  const generatedStateFeeds = locations.map(googleNewsStateFeed)
  const sources = [...(registry.newsFeeds ?? []), ...generatedStateFeeds]
  const feedItems = (await Promise.all(sources.map(scanFeed))).flat()
  const deduped = new Map()

  for (const item of feedItems) {
    const key = item.link || item.title
    if (!key || deduped.has(key)) continue
    deduped.set(key, item)
  }

  const dedupedItems = [...deduped.values()]
  const articleTexts = await Promise.all(
    dedupedItems.slice(0, articleFetchLimit).map((item) => fetchArticleText(item.link)),
  )
  const enrichedItems = dedupedItems.map((item, index) => ({
    ...item,
    text: articleTexts[index] ? `${item.text} ${articleTexts[index]}` : item.text,
  }))
  const fetchedArticles = articleTexts.filter(Boolean).length

  const matchedItems = enrichedItems
    .filter((item) => hasIncidentSignal(item.text))
    .map((item) => ({
      ...item,
      state: locations.find((location) => location.id === item.stateId) ?? findState(item.text),
      hasMinorSignal: hasMinorSignal(item.text),
    }))
    .filter((item) => item.state)

  const byState = new Map(
    locations.map((location) => [
      location.id,
      {
        id: location.id,
        state: location.state,
        cases: 0,
        verified: 0,
        minors: 0,
        avgReportLag: 0,
        risk: 'watch',
        sourceCount: 0,
      },
    ]),
  )

  for (const item of matchedItems) {
    const current = byState.get(item.state.id)
    current.cases += 1
    current.minors += item.hasMinorSignal ? 1 : 0
    current.sourceCount += 1
  }

  const now = new Date()
  const states = [...byState.values()].map((state) => ({
    ...state,
    risk: classifyRisk(state.cases),
    avgReportLag: state.cases ? 1 : 0,
  }))

  const payload = {
    generatedAt: now.toISOString(),
    status: 'unverified-multi-source-scan',
    refreshIntervalMs: pollIntervalMs,
    sourceCount: sources.length,
    articleFetchLimit,
    fetchedArticles,
    matchedArticleCount: matchedItems.length,
    notice:
      'Multi-source discovery scan only. Counts are deduplicated news/search/article matches, not official statistics or verified victim totals.',
    states,
    sourceSummary: sources.slice(0, 80).map((source) => ({
      name: source.name,
      publisher: source.publisher,
      url: source.url,
      feedUrl: source.feedUrl,
      stateId: source.stateId ?? null,
    })),
  }

  await mkdir(path.dirname(outputPath), { recursive: true })
  await writeFile(outputPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8')
  console.log(`[poll-news] ${now.toISOString()} wrote ${matchedItems.length} matched feed items`)

  return payload
}

export async function startWatch(options = {}) {
  const pollIntervalMs = getPollIntervalMs(options)

  await runOnce({ ...options, pollIntervalMs }).catch((error) => {
    console.error(`[poll-news] ${error.stack || error.message}`)
  })

  return setInterval(() => {
    runOnce({ ...options, pollIntervalMs }).catch((error) => {
      console.error(`[poll-news] ${error.stack || error.message}`)
    })
  }, pollIntervalMs)
}

async function main() {
  const watch = process.argv.includes('--watch')

  if (watch) {
    await startWatch()
    return
  }

  await runOnce()
}

if (path.resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.stack || error.message)
    process.exitCode = 1
  })
}
