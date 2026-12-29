/** The EventJim website. No framework: one list, one event page, one map. The iPhone app shows the same. */
const API = 'https://api.eventjim.com/v1', PAGE = 48
const $ = s => document.querySelector(s), main = $('#main')
const KINDS = { music: 'Music', nightlife: 'Nightlife', comedy: 'Comedy', theater: 'Theater', sports: 'Sports', family: 'Family', festival: 'Festivals', dance: 'Dance', art: 'Art', film: 'Film', food: 'Food & drink', community: 'Community', talk: 'Talks', tour: 'Outdoors & tours', class: 'Classes' }

/* Small helpers */
/** Builds elements, so that text from other websites can never run as code. */
const el = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v)
  e.append(...kids.flat(Infinity).filter(x => x !== undefined && x !== null && x !== false && x !== ''))
  return e
}
const web = u => /^https?:\/\//.test(u ?? '') ? u : undefined
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Los_Angeles' })
const plus = (d, n) => new Date(Date.parse(d + 'T12:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const day = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-US', { timeZone: 'UTC', ...o })
const clock = t => t && `${t.slice(0, 2) % 12 || 12}${t.slice(3) === '00' ? '' : ':' + t.slice(3)} ${t.slice(0, 2) < 12 ? 'AM' : 'PM'}`
const money = p => '$' + (Number.isInteger(p) ? p.toLocaleString('en-US') : p.toFixed(2))
const nice = d => d === today() ? 'Today' : d === plus(today(), 1) ? 'Tomorrow' : day(d, { weekday: 'short', month: 'short', day: 'numeric' })
const ask = async path => {
  const r = await fetch(API + path), j = await r.json().catch(() => ({}))
  if (!r.ok) throw Object.assign(new Error(j.error ?? 'The event list did not answer.'), { status: r.status })
  return j
}
const kept = { get list() { try { return JSON.parse(localStorage.saved ?? '[]') } catch { return [] } }, has: id => kept.list.some(e => e.id === id), flip(e) { localStorage.saved = JSON.stringify(kept.has(e.id) ? kept.list.filter(x => x.id !== e.id) : [...kept.list, e]); count() } }
const count = () => { $('#count').textContent = kept.list.length || '' }

/* What is chosen. It lives in the address, so a filtered list can be shared and Back works. */
const chosen = () => { const p = new URLSearchParams(location.search); return { when: p.get('when') ?? '', kind: p.get('kind') ?? '', free: p.get('free') === '1', sort: p.get('sort') ?? 'best', q: p.get('q') ?? '', map: p.get('map') === '1' } }
const choose = change => {
  const c = { ...chosen(), ...change }, p = new URLSearchParams()
  for (const k of ['when', 'kind', 'q']) if (c[k]) p.set(k, c[k])
  if (c.free) p.set('free', '1'); if (c.map) p.set('map', '1'); if (c.sort !== 'best') p.set('sort', c.sort)
  history[change.q === undefined ? 'pushState' : 'replaceState']({}, '', '/' + (p.size ? '?' + p : '')); route()
}
const weekend = n => { const t = today(), d = new Date(t + 'T12:00:00Z').getUTCDay(), sat = plus(t, (d === 0 ? -1 : 6 - d) + 7 * n); return [n || d < 5 ? plus(sat, -1) : t, plus(sat, 1)] }
const span = c => c.when === 'weekend' ? weekend(0) : c.when === 'next' ? weekend(1) : /^\d{4}-/.test(c.when) ? [c.when, c.when] : c.q || c.when === 'all' ? [today(), plus(today(), 20)] : [today(), today()]

/* Pieces */
const picture = (e, lazy = true) => el('div', { class: 'pic' }, web(e.image) && el('img', { src: e.image, alt: '', loading: lazy ? 'lazy' : 'eager', referrerpolicy: 'no-referrer', onerror: x => x.target.remove() }))
const price = e => e.soldOut && e.low < (e.price ?? Infinity) ? el('span', { class: 'price' }, el('small', {}, 'resale from '), money(e.low)) : e.price === 0 ? el('span', { class: 'price free' }, 'Free') : e.price ? el('span', { class: 'price' }, el('small', {}, 'from '), money(e.price)) : e.low ? el('span', { class: 'price' }, el('small', {}, 'resale from '), money(e.low)) : el('span', { class: 'price none' }, 'Price on event page')
const card = e => el('a', { class: 'card', href: '/e/' + e.id },
  el('div', { class: 'top' }, picture(e), el('div', { class: 'text' }, el('div', { class: 'when' }, [nice(e.date), clock(e.start)].filter(Boolean).join(', ')), el('h3', {}, e.title), el('div', { class: 'where' }, [e.venue, e.city].filter(Boolean).join(', ')))),
  el('div', { class: 'stub' }, price(e), e.cancelled ? el('span', { class: 'flag' }, 'Cancelled') : e.soldOut ? el('span', { class: 'flag' }, 'Sold out') : ''))
const message = (title, text, ...more) => el('div', { class: 'message' }, el('img', { src: '/mark.svg', alt: '' }), el('h2', {}, title), el('p', {}, text), ...more)
const show = (...x) => main.replaceChildren(...x.filter(Boolean))

/* The list */
let turn = 0, status
async function home() {
  const c = chosen(), mine = ++turn, [from, to] = span(c)
  status ??= ask('/status').catch(() => { status = undefined })
  const days = el('div', { class: 'row', role: 'group', 'aria-label': 'Day' }), t = today()
  const pick = (when, a, b) => el('button', { class: 'day' + (c.when === when || (!c.when && !c.q && when === t) ? ' on' : ''), 'aria-pressed': String(c.when === when || (!c.when && !c.q && when === t)), onclick: () => choose({ when: when === t ? '' : when }) }, el('small', {}, a), el('b', {}, b))
  days.append(pick(t, 'Today', day(t, { day: 'numeric' })), pick('weekend', 'This', 'Weekend'), pick('next', 'Next', 'Weekend'), ...Array.from({ length: 13 }, (_, i) => plus(t, i + 1)).map(d => pick(d, day(d, { weekday: 'short' }), day(d, { day: 'numeric' }))))
  const kinds = el('div', { class: 'row', role: 'group', 'aria-label': 'Kind of event' }, el('button', { class: 'chip' + (c.free ? ' on' : ''), 'aria-pressed': String(c.free), onclick: () => choose({ free: !c.free }) }, 'Free'),
    Object.entries(KINDS).map(([k, name]) => el('button', { class: 'chip' + (c.kind === k ? ' on' : ''), 'aria-pressed': String(c.kind === k), onclick: () => choose({ kind: c.kind === k ? '' : k }) }, name)))
  const line = el('p', { role: 'status' }, 'Looking…'), body = el('div', { class: 'grid' })
  const heading = c.q ? `“${c.q}”` : c.when === 'weekend' ? 'This weekend' : c.when === 'next' ? 'Next weekend' : c.when ? day(c.when, { weekday: 'long', month: 'long', day: 'numeric' }) : 'What’s on today?'
  show(el('h1', {}, heading), days, el('div', { style: 'height:10px' }), kinds,
    el('div', { class: 'bar' }, line, el('div', {}, el('button', { class: 'chip', onclick: () => choose({ sort: c.sort === 'best' ? 'time' : 'best' }) }, c.sort === 'best' ? 'Sort by time' : 'Best first'), el('button', { class: 'chip', onclick: () => choose({ map: !c.map }) }, c.map ? 'List' : 'Map'))), body)
  document.title = 'EventJim: what’s on in the San Francisco Bay Area'
  days.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  const p = new URLSearchParams({ from, to, sort: c.sort })
  for (const k of ['kind', 'q']) if (c[k]) p.set(k, c[k])
  if (c.free) p.set('free', '1')
  const load = async offset => { p.set('limit', c.map ? 1000 : PAGE); p.set('offset', offset); return ask('/events?' + p) }
  try {
    const r = await load(0)
    if (mine !== turn) return
    line.textContent = `${r.total.toLocaleString('en-US')} ${r.total === 1 ? 'event' : 'events'}`
    if (!r.total) return body.replaceWith(message('Nothing here yet', 'Try another day, or remove a filter.', el('button', { class: 'big', onclick: () => choose({ when: 'all', kind: '', free: false, q: '' }) }, 'Show the next three weeks')))
    if (c.map) return drawMap(body, r.events, line)
    body.append(...r.events.map(card))
    let shown = r.events.length
    if (shown < r.total) {
      const more = el('button', { class: 'big more', onclick: async () => { more.disabled = true; try { const n = await load(shown); body.append(...n.events.map(card)); shown += n.events.length; if (shown >= r.total || !n.events.length) more.remove() } finally { more.disabled = false } } }, 'Show more')
      body.after(more)
    }
  } catch (e) { if (mine === turn) { line.textContent = ''; body.replaceWith(message('That did not work', e.message, el('button', { class: 'big', onclick: route }, 'Try again'))) } }
}

/* The map */
let leaflet
async function drawMap(place, events, line) {
  leaflet ??= new Promise((yes, no) => { document.head.append(el('link', { rel: 'stylesheet', href: '/vendor/leaflet.css' }), el('script', { src: '/vendor/leaflet.js', onload: yes, onerror: no })) })
  await leaflet
  const box = el('div', { id: 'map' }), spots = Map.groupBy(events.filter(e => e.lat && e.lon), e => `${e.lat.toFixed(4)},${e.lon.toFixed(4)}`)
  place.replaceWith(box)
  const n = [...spots.values()].flat().length
  if (n < events.length) line.textContent += `, ${n} on the map`
  const map = L.map(box, { preferCanvas: true }).setView([37.72, -122.27], 10)
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map)
  for (const list of spots.values()) L.circleMarker([list[0].lat, list[0].lon], { radius: 7 + Math.min(list.length, 8), color: '#fff', weight: 2, fillColor: '#f5124f', fillOpacity: .9 }).addTo(map)
    .bindPopup(() => el('div', {}, el('b', {}, list[0].venue ?? list[0].city ?? ''), ...list.slice(0, 8).map(e => el('p', { style: 'margin:8px 0' }, el('a', { href: '/e/' + e.id }, e.title), el('br'), [nice(e.date), clock(e.start), e.price === 0 ? 'Free' : e.price ? 'from ' + money(e.price) : ''].filter(Boolean).join(', '))), list.length > 8 ? `and ${list.length - 8} more` : ''))
}

/* One event */
async function event(id) {
  const mine = ++turn
  show(message('One moment', 'Opening the event.'))
  let e
  try { e = await ask('/events/' + encodeURIComponent(id)) } catch (x) { if (mine === turn) show(message(x.status === 404 ? 'We don’t have this event' : 'That did not work', x.status === 404 ? 'The link may be old or have a typing mistake.' : x.message, el('a', { class: 'big', href: '/' }, 'See all events'))); return }
  if (mine !== turn) return
  document.title = `${e.title} · EventJim`
  const official = e.offers.filter(o => o.kind === 'official'), resale = e.offers.filter(o => o.kind === 'resale')
  // When the official tickets are gone, the cheapest reseller is the way in.
  const cheapest = [...resale].sort((a, b) => a.price - b.price)[0], closed = e.cancelled || e.gone
  const next = !closed && e.soldOut && cheapest ? ['Resale tickets from ' + money(cheapest.price), cheapest.url] : [closed || e.soldOut || e.price === undefined ? 'Open event page' : e.price ? 'Get tickets from ' + money(e.price) : 'Free: open event page', e.link]
  const offer = o => el('a', { class: 'offer', href: web(o.url), target: '_blank', rel: 'noopener' }, el('span', {}, o.seller, o.fees && el('small', {}, 'fees included')), el('b', {}, o.price === 0 ? 'Free' : money(o.price)))
  const address = [e.address?.includes(e.city) ? e.address : [e.address, e.city].filter(Boolean).join(', ')].filter(Boolean).join(), where = [e.venue, address].filter(Boolean).join(', ')
  const heart = el('button', { class: 'big calm' }), label = () => { heart.textContent = kept.has(e.id) ? 'Saved ✓' : 'Save'; heart.setAttribute('aria-pressed', String(kept.has(e.id))) }
  heart.addEventListener('click', () => { kept.flip({ id: e.id, date: e.date, start: e.start, title: e.title, venue: e.venue, city: e.city, price: e.price, low: Math.min(...e.offers.map(o => o.price)), image: e.image }); label() }); label()
  const share = el('button', { class: 'big calm', onclick: async () => {
    const url = `https://eventjim.com/e/${e.id}`, text = `Do you want to come with me to this event? ${e.title}, ${[day(e.date, { weekday: 'long', month: 'long', day: 'numeric' }), clock(e.start)].filter(Boolean).join(' at ')}`
    try { if (navigator.share) await navigator.share({ text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); share.textContent = 'Message copied: paste it to a friend' } } catch { /* the person closed the menu */ }
  } }, 'Ask friends to come')
  const times = [e.start && ['Starts', e.start], e.doors && e.doors !== e.start && ['doors', e.doors], e.end && ['ends', e.end]].filter(Boolean).map(([a, b]) => `${a} ${clock(b)}`).join(', ')
  show(el('a', { class: 'back', href: '/', onclick: x => { if (history.state?.inside) { x.preventDefault(); x.stopPropagation(); history.back() } } }, '← All events'),
    el('article', { class: 'event' },
      el('div', {}, picture(e, false), el('h1', {}, e.title),
        (e.gone || e.cancelled || e.soldOut) && el('p', { class: 'note' }, el('b', {}, e.cancelled ? 'Cancelled or postponed. ' : e.soldOut ? 'Sold out. ' : 'No source lists this event any more. '), e.soldOut && !closed && cheapest ? 'Resellers still have tickets.' : 'Check the event’s own page.'),
        el('p', { class: 'fact' }, el('b', {}, day(e.date, { weekday: 'long', month: 'long', day: 'numeric' })), el('span', {}, times || 'No source gives a time')),
        e.times?.length && el('p', { class: 'fact' }, el('b', {}, 'Entry times'), el('span', {}, e.times.map(clock).join(', '))),
        where && el('p', { class: 'fact' }, el('b', {}, e.venue ?? e.city), el('span', {}, address, ' ', el('a', { href: 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(where), target: '_blank', rel: 'noopener' }, 'Directions'))),
        e.about && el('p', { class: 'about' }, e.about),
        (e.organizer || e.age !== undefined) && el('p', { class: 'fact' }, el('span', {}, [e.organizer && `By ${e.organizer}`, e.age ? `Ages ${e.age} and over` : e.age === 0 ? 'All ages' : ''].filter(Boolean).join('. '))),
        e.conflicts.length > 0 && el('div', { class: 'note' }, el('b', {}, 'The sources disagree'), ...e.conflicts.map(c => el('div', {}, c)))),
      el('aside', { class: 'side' },
        official.length ? [el('h2', {}, 'Official price'), official.map(offer)] : [el('h2', {}, 'Official price'), el('p', { class: 'hint' }, 'We could not find it. See the event’s page.')],
        resale.length > 0 && [el('h2', {}, 'Resellers'), el('p', { class: 'hint' }, 'Other people’s tickets. Fees may be added.'), resale.map(offer)],
        el('div', { class: 'actions' }, web(next[1]) && el('a', { class: 'big', href: next[1], target: '_blank', rel: 'noopener' }, next[0]), e.guests.map(g => el('a', { class: 'big calm', href: web(g.url), target: '_blank', rel: 'noopener' }, `See who’s going on ${g.name}`)), share, heart, el('button', { class: 'big calm', onclick: () => calendar(e, where) }, 'Add to calendar'))),
      el('div', {}, el('h2', {}, 'Where this comes from'), el('p', { class: 'sources' }, e.sources.map(s => el('a', { href: web(s.url), target: '_blank', rel: 'noopener' }, s.name + (s.own ? ' (own page)' : '')))))))
  scrollTo(0, 0)
}
function calendar(e, where) {
  const s = t => t.replace(/[\\;,]/g, '\\$&').replace(/\n/g, ' '), d = e.date.replaceAll('-', ''), t = e.start ?? e.doors, z = 'TZID=America/Los_Angeles'
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//EventJim//EN', 'BEGIN:VEVENT', `UID:${e.id}@eventjim.com`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, t ? `DTSTART;${z}:${d}T${t.replace(':', '')}00` : `DTSTART;VALUE=DATE:${d}`, t ? 'DURATION:PT2H' : '', `SUMMARY:${s(e.title)}`, where && `LOCATION:${s(where)}`, `URL:https://eventjim.com/e/${e.id}`, 'END:VEVENT', 'END:VCALENDAR'].filter(Boolean)
  const a = el('a', { href: URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/calendar' })), download: 'event.ics' })
  a.click(); URL.revokeObjectURL(a.href)
}

function saved() {
  turn++
  const list = kept.list.sort((a, b) => (a.date + (a.start ?? '')).localeCompare(b.date + (b.start ?? ''))), next = list.filter(e => e.date >= today()), past = list.filter(e => e.date < today())
  document.title = 'Saved events · EventJim'
  show(el('h1', {}, 'Saved'), !list.length ? message('Nothing saved yet', 'Open an event and press Save. It stays on this device.', el('a', { class: 'big', href: '/' }, 'Find something')) : '', el('div', { class: 'grid' }, next.map(card)), past.length > 0 && el('h2', {}, 'Past'), el('div', { class: 'grid' }, past.map(card)))
}

/* Moving around without loading the page again */
function route() {
  const id = location.pathname.match(/^\/e\/([^/]+)/)?.[1]
  if (id) return event(id)
  if (location.hash === '#saved') return saved()
  const q = $('#q'), c = chosen()
  if (document.activeElement !== q) q.value = c.q
  return home()
}
addEventListener('popstate', route)
addEventListener('click', x => {
  const a = x.target.closest?.('a')
  if (!a || a.target || a.origin !== location.origin || a.hasAttribute('download') || a.pathname.endsWith('.html') || x.metaKey || x.ctrlKey || x.shiftKey || x.button) return
  x.preventDefault(); history.pushState({ inside: true }, '', a.href); route(); if (!a.pathname.startsWith('/e/')) scrollTo(0, 0)
})
let typing
$('#q').addEventListener('input', x => { clearTimeout(typing); typing = setTimeout(() => choose({ q: x.target.value.trim(), when: '', map: false }), 350) })
count(); route()
