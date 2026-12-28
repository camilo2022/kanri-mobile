/**
 * Fondo del mapa: teselas de OpenStreetMap, sin llave ni pago. La dirección y el crédito se pueden cambiar en .env
 * (EXPO_PUBLIC_MAP_TILES_URL y EXPO_PUBLIC_MAP_TILES_ATTRIBUTION) si algún día se usa otro proveedor. Al servidor solo se
 * le piden las imágenes de la zona que se ve: nunca nombres, direcciones ni los puntos.
 *
 * La política de OpenStreetMap (https://operations.osmfoundation.org/policies/tiles/) pide que las apps se identifiquen
 * con un User-Agent propio, no manden Referer y muestren siempre el crédito.
 */
export const TILES = {
  url: process.env.EXPO_PUBLIC_MAP_TILES_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: process.env.EXPO_PUBLIC_MAP_TILES_ATTRIBUTION || '© Colaboradores de OpenStreetMap',
  maxZoom: 19,
}

export const COPYRIGHT_URL = 'https://www.openstreetmap.org/copyright'
export const USER_AGENT = 'KANRI/1.0 (mobile app; com.orgbless.kanri)'
