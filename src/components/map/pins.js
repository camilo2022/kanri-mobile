import { light } from '../../theme/palette'

/**
 * Colores de los pines por tono (los de StatusPill). Son los mismos en claro y en oscuro: el pin lleva borde y signo blancos
 * y va sobre el mapa, no sobre una tarjeta.
 */
const TONES = {
  success: light.success,
  danger: light.danger,
  warning: light.warning,
  orange: light.tints.orange.fg,
  info: light.blue,
  purple: light.tints.purple.fg,
  navy: light.navy,
  gray: light.gray500,
}

export const pinColor = (tone) => TONES[tone] ?? TONES.info

// Solo números de verdad: `Number(null)` daría 0 y pondría el punto en el golfo de Guinea
const isPosition = (pair) =>
  Array.isArray(pair) && Number.isFinite(pair[0]) && Number.isFinite(pair[1]) && Math.abs(pair[0]) <= 180 && Math.abs(pair[1]) <= 90

/**
 * Separa un FeatureCollection en puntos y líneas válidos. GeoJSON trae [longitud, latitud], en ese orden.
 *
 * @returns {{ points: Array<{ properties, longitude, latitude }>, lines: Array<{ properties, path }> }}
 */
export const splitCollection = (collection) => {
  const features = collection?.features ?? []
  const of = (type) => features.filter((feature) => feature?.geometry?.type === type)
  return {
    points: of('Point')
      .filter((feature) => isPosition(feature.geometry.coordinates))
      .map((feature) => ({ properties: feature.properties ?? {}, longitude: feature.geometry.coordinates[0], latitude: feature.geometry.coordinates[1] })),
    lines: of('LineString')
      .map((feature) => ({ properties: feature.properties ?? {}, path: feature.geometry.coordinates.filter(isPosition) }))
      .filter((line) => line.path.length > 1),
  }
}
