import { LEAFLET_CSS, LEAFLET_JS, MARKERCLUSTER_JS } from './leaflet'

/**
 * Página del mapa que se dibuja dentro de MapFrame (vista web en el celular, iframe en el navegador). Trae Leaflet incluido
 * y su política de seguridad (CSP) solo deja pedir las imágenes de las teselas: ni código, ni datos, ni otras páginas.
 *
 * Solo recibe coordenadas, colores, signos y textos cortos que arma la app (un número, cuánto duró una parada). Los nombres y direcciones NO entran aquí: la ficha la pinta React Native con el
 * índice del punto tocado. Los mensajes van y vienen como JSON:
 *   entran: data, theme, select, focus, fit, zoom, me, pick        salen: ready, tap, line, clear, pick, tiles, credit
 */

// Íconos Feather (trazo de 24×24), los mismos nombres que usa la leyenda
const GLYPHS = {
  home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  play: '<path d="M5 3l14 9-14 9z"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  slash: '<circle cx="12" cy="12" r="10"/><path d="M4.93 4.93l14.14 14.14"/>',
  'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3"/>',
  'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  'map-pin': '<circle cx="12" cy="12" r="5"/>',
}

const STYLES = `
html,body,#map{height:100%;margin:0;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#map{font-family:system-ui,-apple-system,Roboto,sans-serif;-webkit-tap-highlight-color:transparent}
.dark .leaflet-tile-pane{filter:invert(1) hue-rotate(180deg) brightness(.92) contrast(.88) saturate(.55)}
.leaflet-container .leaflet-control-attribution{margin:0;padding:3px 8px;font-size:11px;border-top-left-radius:8px;background:var(--surface);color:var(--text)}
.leaflet-control-attribution a{color:var(--link)}
.pin{background:none;border:0;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))}
.pin svg{display:block;overflow:visible;transform-origin:50% 100%;transition:transform .15s}
.pin text{font:700 13px system-ui,-apple-system,Roboto,sans-serif;fill:#fff;text-anchor:middle}
.leaflet-tooltip.note{padding:1px 6px;border:1px solid rgba(100,116,139,.4);border-radius:8px;box-shadow:none;background:var(--surface);color:var(--text);font-size:11px;font-weight:700}
.leaflet-tooltip.note:before{display:none}
.arrow{background:none;border:0;filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 1px #fff)}
.spot{box-sizing:border-box;border-radius:50%;border:3px solid #c21111;background:rgba(194,17,17,.2);box-shadow:0 0 0 2px #fff}
.pin.on svg{transform:scale(1.35)}
.group span,.group b{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:100%;height:100%;border-radius:50%}
.group span{padding:4px;box-shadow:0 0 0 1.5px #fff,0 2px 8px rgba(0,0,0,.4)}
.group b{background:var(--brand);color:#fff;font-weight:700;font-size:13px;box-shadow:0 0 0 1.5px #fff}
.me{box-sizing:border-box;border-radius:50%;border:3px solid #fff;background:#1a73e8;box-shadow:0 0 0 7px rgba(26,115,232,.25),0 1px 5px rgba(0,0,0,.4)}
`

// Se ejecuta en la página del mapa, no en la app. Sin acentos graves ni ${} para no chocar con la plantilla.
const SCRIPT = String.raw`
(function () {
  var post = function (message) {
    var text = JSON.stringify(message)
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(text)
    else window.parent.postMessage(text, '*')
  }
  var CREDIT = '<a href="#" id="credit"></a>'
  var map = L.map('map', { zoomControl: false, attributionControl: false, minZoom: 2, maxZoom: CONFIG.maxZoom, worldCopyJump: true, tapTolerance: 20, bounceAtZoomLimits: false })
  L.control.attribution({ position: 'bottomright', prefix: false }).addAttribution(CREDIT).addTo(map)
  var credit = document.getElementById('credit')
  credit.textContent = CONFIG.attribution
  credit.addEventListener('click', function (event) {
    event.preventDefault()
    post({ type: 'credit' })
  })
  map.setView(CONFIG.view, CONFIG.zoom)

  // Fondo: se avisa cuando las teselas no cargan (sin internet) y cuando vuelven
  var tilesOk = null
  var report = function (ok) {
    if (tilesOk === ok) return
    tilesOk = ok
    post({ type: 'tiles', ok: ok })
  }
  var tiles = L.tileLayer(CONFIG.tiles, { maxZoom: CONFIG.maxZoom, keepBuffer: 1 })
    .on('tileload', function () { report(true) })
    .on('tileerror', function () { report(false) })

  // glyph: un signo de GLYPHS o un número; ring: color del aro (de quién es el punto); flag: marca "!" en la esquina
  var PIN = 'M16 1C7.7 1 1 7.7 1 16c0 10.6 15 25 15 25s15-14.4 15-25C31 7.7 24.3 1 16 1z'
  var pinIcon = function (color, glyph, on, ring, flag) {
    var sign = /^[0-9]{1,4}$/.test(glyph)
      ? '<text x="16" y="20.5"' + (glyph.length > 2 ? ' style="font-size:10px"' : '') + '>' + glyph + '</text>'
      : '<g transform="translate(8.5 8) scale(.625)" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">' + (GLYPHS[glyph] || GLYPHS['map-pin']) + '</g>'
    return L.divIcon({
      className: on ? 'pin on' : 'pin',
      iconSize: [38, 47],
      iconAnchor: [19, 47],
      html: '<svg width="38" height="47" viewBox="-3 -6 38 47">'
        + (ring ? '<path d="' + PIN + '" fill="none" stroke="' + ring + '" stroke-width="8"/>' : '')
        + '<path d="' + PIN + '" fill="' + color + '" stroke="#fff" stroke-width="2"/>' + sign
        + (flag ? '<circle cx="27" cy="2" r="7" fill="#0f172a" stroke="#fff" stroke-width="1.5"/><path d="M27 -1.5v4M27 5.4v.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>' : '')
        + '</svg>',
    })
  }
  // Grupo: cuántos hay y, si son de varios colores, un aro con la parte de cada uno
  var groupIcon = function (cluster) {
    var children = cluster.getAllChildMarkers()
    var count = children.length
    var side = count < 10 ? 38 : count < 100 ? 44 : count < 1000 ? 50 : 58
    var colors = {}
    children.forEach(function (child) { colors[child.options.color] = (colors[child.options.color] || 0) + 1 })
    var names = Object.keys(colors).sort()
    var from = 0
    var ring = names.length < 2 ? '#fff' : 'conic-gradient(' + names.map(function (color) {
      var part = color + ' ' + from + 'turn ' + (from += colors[color] / count) + 'turn'
      return part
    }).join(',') + ')'
    return L.divIcon({ className: 'group', iconSize: [side, side], html: '<span style="background:' + ring + '"><b>' + count + '</b></span>' })
  }

  var lines = L.layerGroup().addTo(map)
  var canvas = L.canvas({ padding: 0.3, tolerance: 12 })
  var dots = L.layerGroup().addTo(map)
  var pins = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 46, spiderfyDistanceMultiplier: 1.8, chunkedLoading: true, iconCreateFunction: groupIcon, spiderLegPolylineOptions: { weight: 1.5, color: '#64748b', opacity: 0.7 } }).addTo(map)
  var markers = {}
  var selected = null
  var bounds = null
  var pendingFit = false

  var fit = function () {
    if (!bounds || !bounds.isValid()) return
    var size = map.getSize()
    if (!size.x || !size.y) { pendingFit = true; return }
    pendingFit = false
    map.fitBounds(bounds, { paddingTopLeft: [36, 56], paddingBottomRight: [64, 40], maxZoom: 16, animate: false })
  }

  var select = function (index) {
    var paint = function (item, on) {
      if (!item) return
      if (item.dot) item.layer.setStyle({ radius: on ? 10 : 6 }).bringToFront()
      else item.layer.setIcon(pinIcon(item.color, item.glyph, on, item.ring, item.flag)).setZIndexOffset(on ? 1000 : 0)
    }
    if (selected === index) return
    paint(markers[selected], false)
    selected = index
    paint(markers[index], true)
  }

  // Los círculos van muy seguidos y el dedo toca varios a la vez: vale el más cercano al toque
  var nearest = function (event) {
    var touch = map.mouseEventToLayerPoint(event.originalEvent) // event.latlng es el del círculo, no el del dedo
    var best = null
    var least = Infinity
    Object.keys(markers).forEach(function (key) {
      if (!markers[key].dot) return
      var distance = touch.distanceTo(map.latLngToLayerPoint(markers[key].layer.getLatLng()))
      if (distance < least) { least = distance; best = Number(key) }
    })
    return best
  }

  var tap = function (index, dot) {
    return function (event) {
      L.DomEvent.stopPropagation(event)
      var found = dot ? nearest(event) : index
      select(found)
      // El pin se corre si va a quedar debajo de la ficha o de los botones
      map.panInside(markers[found].layer.getLatLng(), { paddingTopLeft: [28, 64], paddingBottomRight: [76, 220] })
      post({ type: 'tap', index: found })
    }
  }

  // Flechas repartidas por una línea: cada una en la mitad de un tramo, apuntando hacia donde siguió
  var addArrows = function (path, color, total) {
    var step = Math.max(1, Math.ceil((path.length - 1) / total))
    for (var i = step; i < path.length; i += step) {
      var from = path[i - 1], to = path[i]
      var east = (to[1] - from[1]) * Math.cos(from[0] * Math.PI / 180), north = to[0] - from[0]
      if (!east && !north) continue
      var degrees = Math.atan2(east, north) * 180 / Math.PI
      lines.addLayer(L.marker([(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], { interactive: false, keyboard: false, icon: L.divIcon({ className: 'arrow', iconSize: [14, 14], iconAnchor: [7, 7], html: '<svg width="14" height="14" viewBox="0 0 14 14" style="transform:rotate(' + degrees + 'deg)"><path d="M7 1l6 12H1z" fill="' + color + '"/></svg>' }) }))
    }
  }

  // Al tocar una línea se avisa cuál y cuál de sus vértices quedó más cerca del dedo
  var lineTap = function (index, path) {
    return function (event) {
      L.DomEvent.stopPropagation(event)
      var best = 0, least = Infinity
      path.forEach(function (place, vertex) {
        var distance = event.latlng.distanceTo(place)
        if (distance < least) { least = distance; best = vertex }
      })
      select(null)
      setSpot(event.latlng)
      post({ type: 'line', index: index, vertex: best })
    }
  }

  // Aro que señala un lugar sin marcador: el tramo tocado o lo elegido en una lista
  var spot = null
  var setSpot = function (place) {
    if (spot) spot.remove()
    spot = place ? L.marker(place, { interactive: false, keyboard: false, zIndexOffset: 400, icon: L.divIcon({ className: 'spot', iconSize: [26, 26] }) }).addTo(map) : null
  }

  // Un punto: [indice, longitud, latitud, color, signo, pequeño, aro, marca, nota]
  // Una línea: { color, dash, gap (tramo sin señal: más tenue), arrows (cuántas flechas), tap, path: [[longitud, latitud], ...] }
  var setData = function (message) {
    pins.clearLayers(); dots.clearLayers(); lines.clearLayers(); setSpot(null)
    markers = {}; selected = null; bounds = L.latLngBounds([])
    message.lines.forEach(function (line, index) {
      var path = line.path.map(function (pair) { return [pair[1], pair[0]] })
      if (line.gap) lines.addLayer(L.polyline(path, { renderer: canvas, interactive: false, color: line.color, weight: 3, opacity: 0.45, dashArray: '1 14', lineCap: 'round' }))
      else if (line.dash) {
        // Borde blanco debajo: la línea se ve sobre el mapa claro y sobre el oscuro
        lines.addLayer(L.polyline(path, { renderer: canvas, interactive: false, color: '#fff', weight: 9, opacity: 0.8 }))
        lines.addLayer(L.polyline(path, { renderer: canvas, interactive: false, color: line.color, weight: 5, opacity: 0.95, dashArray: '1 10', lineCap: 'round' }))
      }
      else {
        lines.addLayer(L.polyline(path, { renderer: canvas, interactive: false, color: '#fff', weight: 8, opacity: 0.75 }))
        lines.addLayer(L.polyline(path, { renderer: canvas, interactive: false, color: line.color, weight: 4, opacity: 0.95 }))
      }
      if (line.arrows && !line.gap) addArrows(path, line.color, line.arrows)
      // Franja invisible y ancha encima: es la que recibe el toque
      if (line.tap) lines.addLayer(L.polyline(path, { renderer: canvas, color: '#000', weight: 20, opacity: 0, bubblingMouseEvents: false }).on('click', lineTap(index, path)))
      bounds.extend(path)
    })
    var grouped = []
    message.points.forEach(function (point) {
      var place = [point[2], point[1]]
      var item = { color: point[3], glyph: String(point[4]), dot: point[5], ring: point[6], flag: point[7] }
      bounds.extend(place)
      if (item.dot) dots.addLayer(item.layer = L.circleMarker(place, { renderer: canvas, radius: 6, color: '#fff', weight: 2, fillColor: item.color, fillOpacity: 1, bubblingMouseEvents: false }))
      else grouped.push(item.layer = L.marker(place, { icon: pinIcon(item.color, item.glyph, false, item.ring, item.flag), color: item.color, keyboard: false }))
      if (point[8]) {
        var note = document.createElement('span')
        note.textContent = point[8]
        item.layer.bindTooltip(note, { permanent: true, direction: 'bottom', className: 'note', interactive: false })
      }
      item.layer.on('click', tap(point[0], item.dot))
      markers[point[0]] = item
    })
    pins.addLayers(grouped)
    if (message.fit) fit()
    tiles.addTo(map) // después de ajustar: así no se piden imágenes de un lugar que no se va a ver
  }

  // Mi ubicación: solo se dibuja cuando la persona toca el botón
  var me = null
  var setMe = function (message) {
    var place = [message.latitude, message.longitude]
    if (me) me.setLatLng(place)
    else me = L.marker(place, { interactive: false, keyboard: false, zIndexOffset: 500, icon: L.divIcon({ className: 'me', iconSize: [20, 20] }) }).addTo(map)
    map.setView(place, Math.max(map.getZoom(), 15))
  }

  // Elegir un punto: se toca el mapa o se arrastra el pin
  var picked = null
  var round = function (value) { return Math.round(value * 1e7) / 1e7 }
  var sendPick = function () {
    var place = picked.getLatLng().wrap()
    post({ type: 'pick', latitude: round(place.lat), longitude: round(place.lng) })
  }
  var setPick = function (message) {
    if (message.latitude === null) {
      if (picked) picked.remove()
      picked = null
      tiles.addTo(map)
      return
    }
    var place = [message.latitude, message.longitude]
    if (picked) picked.setLatLng(place)
    else picked = L.marker(place, { draggable: true, autoPan: true, keyboard: false, zIndexOffset: 1000, icon: pinIcon(CONFIG.brand, 'map-pin', true) }).on('dragend', sendPick).addTo(map)
    if (message.move) map.setView(place, Math.max(map.getZoom(), 16))
    tiles.addTo(map)
  }

  // Lo elegido en una lista: si es un pin se abre el grupo hasta verlo; si no, se señala el lugar
  var focus = function (message) {
    var item = message.index === null ? null : markers[message.index]
    if (item && !item.dot) {
      setSpot(null)
      pins.zoomToShowLayer(item.layer, function () { select(message.index) })
      return
    }
    select(null)
    setSpot([message.latitude, message.longitude])
    map.setView([message.latitude, message.longitude], Math.max(map.getZoom(), 16))
  }

  map.on('click', function (event) {
    if (spot && !CONFIG.picker) { setSpot(null); post({ type: 'clear' }) }
    if (CONFIG.picker) {
      var place = event.latlng.wrap()
      setPick({ latitude: place.lat, longitude: place.lng })
      sendPick()
    } else if (selected !== null) {
      select(null)
      post({ type: 'clear' })
    }
  })

  var handlers = {
    data: setData,
    theme: function (message) {
      document.documentElement.className = message.dark ? 'dark' : ''
      Object.keys(message.colors).forEach(function (name) { document.documentElement.style.setProperty('--' + name, message.colors[name]) })
    },
    select: function (message) { select(message.index); if (message.index === null) setSpot(null) },
    focus: focus,
    fit: fit,
    zoom: function (message) { map.setZoom(map.getZoom() + message.by) },
    me: setMe,
    pick: setPick,
  }
  window.kanriMap = function (message) {
    if (handlers[message.type]) handlers[message.type](message)
  }
  if (!window.ReactNativeWebView) {
    window.addEventListener('message', function (event) {
      if (event.source === window.parent) window.kanriMap(JSON.parse(event.data))
    })
  }

  new ResizeObserver(function () {
    map.invalidateSize({ animate: false })
    if (pendingFit) fit()
  }).observe(document.getElementById('map'))
  post({ type: 'ready' })
})()
`

// De la plantilla de las teselas ('https://{s}.servidor/…') al origen que permite la CSP
const originOf = (url) => (url.match(/^https:\/\/[^/]+/)?.[0] ?? '').replace(/\{[^}]+\}/, '*')

// Dentro de un <script>, `<` escapado: ningún texto puede cerrar la etiqueta
const inline = (value) => JSON.stringify(value).replace(/</g, '\\u003c')

/**
 * @param {Object} config - { tiles, attribution, maxZoom, view: [latitud, longitud], zoom, brand, picker }
 */
export const buildPage = (config) => {
  const nonce = Math.random().toString(36).slice(2)
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: ${originOf(config.tiles)}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Mapa</title><style>${LEAFLET_CSS}${STYLES}</style></head>
<body><div id="map"></div>
<script nonce="${nonce}">${LEAFLET_JS}</script>
<script nonce="${nonce}">${MARKERCLUSTER_JS}</script>
<script nonce="${nonce}">var CONFIG=${inline(config)};var GLYPHS=${inline(GLYPHS)};${SCRIPT}</script>
</body></html>`
}
