// Dirección de la API (termina en /api). Se lee de .env.local (ver .env.example).
export const API_URL = process.env.EXPO_PUBLIC_API_URL ?? ''

// Reverb (tiempo real de las notificaciones): los mismos valores REVERB_* del backend. Sin clave no se conecta.
export const REVERB = {
  key: process.env.EXPO_PUBLIC_REVERB_APP_KEY ?? '',
  host: process.env.EXPO_PUBLIC_REVERB_HOST ?? '',
  port: Number(process.env.EXPO_PUBLIC_REVERB_PORT) || 443,
  scheme: process.env.EXPO_PUBLIC_REVERB_SCHEME ?? 'https',
}
