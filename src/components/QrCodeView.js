import { useMemo } from 'react'
import { View } from 'react-native'

/**
 * Dibuja el QR que devuelve la API (`data:image/svg+xml;base64,...`, generado con bacon/qr-code) sin librerías extra:
 * el componente `Image` de React Native no sabe mostrar SVG y `react-native-svg` no está instalado.
 *
 * Como el SVG solo trae una figura (path) hecha de líneas rectas, se decodifica el base64, se leen sus puntos y se
 * comprueba, módulo por módulo, si queda dentro de la figura. Bacon dibuja todo el QR en un solo path con
 * `fill-rule="evenodd"` (regla par-impar: un punto está dentro si el número de cruces es impar); sin ese atributo se
 * usa la regla del número de vueltas. Luego se pintan las filas de módulos oscuros con `View`. Si el SVG trae algo distinto a lo esperado, devuelve null y la pantalla que
 * lo usa muestra el enlace en texto.
 */
const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'

// Hermes ya trae atob, pero se decodifica a mano para no depender de él
const decodeBase64 = (input) => {
  const clean = input.replace(/[^A-Za-z0-9+/]/g, '')
  let output = ''
  let bits = 0
  let value = 0
  for (const char of clean) {
    value = (value << 6) | BASE64.indexOf(char)
    bits += 6
    if (bits >= 8) {
      bits -= 8
      output += String.fromCharCode((value >> bits) & 0xff)
    }
  }
  return output
}

// Lee los <g transform="scale(..)|translate(..)"> anidados y arma: pantalla = escala * punto + desplazamiento
const readTransform = (svg) => {
  let scale = 1
  let x = 0
  let y = 0
  for (const match of svg.matchAll(/<g[^>]*transform="([^"]+)"/g)) {
    const scaleMatch = /scale\(([-\d.]+)/.exec(match[1])
    const moveMatch = /translate\(([-\d.]+)[ ,]+([-\d.]+)/.exec(match[1])
    if (scaleMatch) scale *= Number(scaleMatch[1])
    if (moveMatch) {
      x += scale * Number(moveMatch[1])
      y += scale * Number(moveMatch[2])
    }
  }
  return { scale, x, y }
}

// Solo M, L y Z: son los únicos comandos que usa el estilo cuadrado
const readPolygons = (d) => {
  const tokens = d.match(/[MLZ]|-?\d*\.?\d+/g) ?? []
  const polygons = []
  let current = null
  let command = null
  for (let i = 0; i < tokens.length; ) {
    if (/[MLZ]/.test(tokens[i])) {
      command = tokens[i++]
      if (command === 'Z') {
        if (current) polygons.push(current)
        current = null
      }
      continue
    }
    const point = [Number(tokens[i]), Number(tokens[i + 1])]
    i += 2
    if (command === 'M') {
      if (current) polygons.push(current)
      current = [point]
      command = 'L'
    } else if (current) {
      current.push(point)
    }
  }
  if (current) polygons.push(current)
  return polygons
}

// Número de vueltas de los polígonos alrededor del punto (distinto de 0 = está dentro)
const winding = (polygons, px, py) => {
  let total = 0
  for (const polygon of polygons) {
    for (let i = 0; i < polygon.length; i++) {
      const [x1, y1] = polygon[i]
      const [x2, y2] = polygon[(i + 1) % polygon.length]
      const side = (x2 - x1) * (py - y1) - (px - x1) * (y2 - y1)
      if (y1 <= py) {
        if (y2 > py && side > 0) total++
      } else if (y2 <= py && side < 0) {
        total--
      }
    }
  }
  return total
}

// Dentro de la figura: par-impar si el path lo pide; si no, número de vueltas distinto de 0
const inside = ({ polygons, evenOdd }, px, py) => {
  const turns = winding(polygons, px, py)
  return evenOdd ? Math.abs(turns) % 2 === 1 : turns !== 0
}

/** @returns {{ rows: Array<Array<[number, number]>>, total: number } | null} filas con tramos [inicio, largo] */
export const parseQr = (dataUri) => {
  try {
    const base64 = String(dataUri ?? '').split('base64,')[1]
    if (!base64) return null
    const svg = decodeBase64(base64)
    const size = Number(/<svg[^>]*\swidth="([\d.]+)"/.exec(svg)?.[1])
    // Cada <path> es una figura independiente: un módulo es oscuro si cae dentro de alguna
    const shapes = [...svg.matchAll(/<path([^>]*)\sd="([^"]+)"/g)]
      .map((match) => ({ polygons: readPolygons(match[2]), evenOdd: /fill-rule="evenodd"/.test(match[1]) }))
      .filter((item) => item.polygons.length > 0)
    if (!size || shapes.length === 0) return null

    const { scale, x } = readTransform(svg)
    // Margen en módulos (zona blanca alrededor); los módulos del path caen en coordenadas enteras
    const margin = Math.round(x / scale)
    const modules = Math.round(size / scale) - margin * 2
    if (modules < 10 || modules > 200) return null
    const total = modules + margin * 2

    const rows = []
    for (let row = 0; row < total; row++) {
      const runs = []
      let start = -1
      for (let col = 0; col <= total; col++) {
        const dark = col < total && shapes.some((shape) => inside(shape, col - margin + 0.5, row - margin + 0.5))
        if (dark && start < 0) start = col
        if (!dark && start >= 0) {
          runs.push([start, col - start])
          start = -1
        }
      }
      rows.push(runs)
    }
    return { rows, total }
  } catch {
    return null
  }
}

/**
 * Convierte el QR ya leído (`parseQr`) en una imagen BMP de 24 bits (bytes listos para escribir en un archivo).
 * Se eligió BMP porque se arma a mano en pocas líneas, sin librerías de compresión, y la hoja de compartir de
 * Android e iOS lo trata como imagen. `cell` = píxeles por módulo.
 */
export const qrToBmp = (parsed, cell = 10) => {
  const side = parsed.total * cell
  // Cada fila se rellena a múltiplo de 4 bytes, como exige el formato
  const rowBytes = Math.ceil((side * 3) / 4) * 4
  const pixelBytes = rowBytes * side
  const bytes = new Uint8Array(54 + pixelBytes)
  const view = new DataView(bytes.buffer)
  // Cabecera del archivo (14 bytes)
  bytes[0] = 0x42
  bytes[1] = 0x4d
  view.setUint32(2, bytes.length, true)
  view.setUint32(10, 54, true)
  // Cabecera de la imagen (BITMAPINFOHEADER, 40 bytes)
  view.setUint32(14, 40, true)
  view.setInt32(18, side, true)
  view.setInt32(22, side, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, pixelBytes, true)
  view.setInt32(38, 2835, true)
  view.setInt32(42, 2835, true)
  // Fondo blanco y módulos oscuros en negro; BMP guarda las filas de abajo hacia arriba
  bytes.fill(0xff, 54)
  parsed.rows.forEach((runs, row) => {
    for (let dy = 0; dy < cell; dy++) {
      const offset = 54 + (side - 1 - (row * cell + dy)) * rowBytes
      runs.forEach(([start, length]) => {
        bytes.fill(0x00, offset + start * cell * 3, offset + (start + length) * cell * 3)
      })
    }
  })
  return bytes
}

const QrCodeView = ({ qr, size = 240 }) => {
  const parsed = useMemo(() => parseQr(qr), [qr])
  if (!parsed) return null
  const cell = Math.max(1, Math.floor(size / parsed.total))
  const side = cell * parsed.total
  // El QR siempre va negro sobre blanco, también en modo oscuro, para que los lectores lo reconozcan
  return (
    <View style={{ width: side, height: side, backgroundColor: '#ffffff' }}>
      {parsed.rows.map((runs, row) =>
        runs.map(([start, length]) => (
          <View
            key={`${row}-${start}`}
            style={{ position: 'absolute', left: start * cell, top: row * cell, width: length * cell, height: cell, backgroundColor: '#000000' }}
          />
        )),
      )}
    </View>
  )
}

export default QrCodeView
