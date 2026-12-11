/** Nombre y modelos de Blessi, los mismos de kanri-frontend/src/components/assistant/assistant.config.js. */
export const ASSISTANT_NAME = 'Blessi'

// Respaldo si el servidor no entrega las sugerencias; lo normal es que lleguen de GET /assistant/chat/suggestions
export const SUGGESTION_CARDS = [
  { icon: 'calendar', title: 'Programación del día', description: 'Mira qué lotes hay programados para hoy.', question: '¿Qué lotes hay programados para hoy?' },
  { icon: 'lot', title: 'Estado de un lote', description: 'Consulta en qué va un lote y cuándo se programó.', question: 'Quiero saber el estado de un lote' },
  { icon: 'help', title: '¿Qué puedes hacer?', description: 'Conoce lo que Blessi puede consultar por ti.', question: '¿Qué puedes hacer por mí?' },
]

// Ícono Feather de cada tarjeta sugerida (el backend manda el nombre del ícono de la web)
export const SUGGESTION_ICONS = { calendar: 'calendar', lot: 'tag', station: 'user', help: 'help-circle' }

export const MODEL_OPTIONS = [
  { id: 'claude-sonnet-5-5', label: 'Sonnet', description: 'Más preciso, para preguntas complejas' },
  { id: 'claude-haiku-5-5', label: 'Haiku', description: 'Más rápido y económico' },
]
// El chat siempre empieza con Haiku (más rápido y económico); Sonnet se elige a mano cuando hace falta
export const DEFAULT_MODEL = 'claude-haiku-5-5'
