// Formatos y colores de productividad, iguales a los de la web (views/pages/productivity)

// "07:00", "07:00:00" o "2026-10-24 07:00:00" → "7:00 AM"
export const formatTime = (value) => {
  if (!value) return '—'
  const text = String(value)
  const time = text.length > 8 ? text.slice(11, 16) : text.slice(0, 5)
  const [hours, minutes] = time.split(':').map(Number)
  return `${hours % 12 || 12}:${String(minutes).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`
}

// "12:00" + 30 min → "12:30" (sin formato, para volver a mostrarlo con formatTime)
export const addMinutes = (time, minutes) => {
  const [hours, mins] = String(time).split(':').map(Number)
  const total = hours * 60 + mins + Number(minutes || 0)
  return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

// Enteros con punto de miles (1234 → "1.234"). Se hace a mano para no depender del idioma del motor JS
export const formatNumber = (value) => {
  if (value === null || value === undefined || value === '') return '—'
  return String(Math.round(Number(value))).replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

// Porcentaje con coma decimal: 92.5 → "92,5 %"
export const formatPercent = (value) => `${String(Math.round(Number(value) * 100) / 100).replace('.', ',')} %`

// Minutos → "45 min" / "1 h 15 min"; menos de un minuto, en segundos: "30 s"
export const formatMinutes = (minutes) => {
  if (minutes === null || minutes === undefined) return '—'
  const seconds = Math.round((Number(minutes) || 0) * 60)
  if (seconds > 0 && seconds < 60) return `${seconds} s`
  const value = Math.round(Number(minutes) || 0)
  if (value < 60) return `${value} min`
  return `${Math.floor(value / 60)} h${value % 60 ? ` ${value % 60} min` : ''}`
}

// Estado del turno: por iniciar (azul), en curso (verde), terminado (gris), desactivado (rojo)
export const shiftTone = (shift) =>
  shift.deleted_at ? 'danger' : { 'Por iniciar': 'info', 'En curso': 'success', Terminado: 'gray' }[shift.status] ?? 'gray'

// Cumplimiento y eficiencia (en %): desde 90 buena (azul), desde 70 regular (amarillo), debajo mala (rojo)
export const percentTone = (value) => (value >= 90 ? 'info' : value >= 70 ? 'warning' : 'danger')

// Cumplimiento del turno (complianceClass de la web): más de 100 % azul, 90 a 100 verde, 70 a 90 amarillo, menos rojo
export const complianceTone = (value) => (value > 100 ? 'info' : value >= 90 ? 'success' : value >= 70 ? 'warning' : 'danger')

// Estado de un ingreso de unidades (Aprobado, Pendiente…) y de un trabajo en curso
export const workLogTone = (status) =>
  ({ Aprobado: 'success', Pendiente: 'warning', Rechazado: 'danger', Cancelado: 'gray', 'En curso': 'info' })[status] ?? 'gray'

// Duración del turno en horas (decimal) → "8 h" / "7 h 30 min" / "45 min" (formatDuration de la web)
export const formatDuration = (hours) => {
  if (hours === null || hours === undefined || hours === '') return '—'
  const total = Math.round(Number(hours) * 60)
  const whole = Math.floor(total / 60)
  const minutes = total % 60
  if (!whole) return `${minutes} min`
  return minutes ? `${whole} h ${minutes} min` : `${whole} h`
}
