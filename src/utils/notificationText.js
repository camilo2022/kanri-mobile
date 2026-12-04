/**
 * El backend guarda el mensaje de la notificación como HTML con un conjunto cerrado de etiquetas (p, br, strong, b, em,
 * i, u, s, ul, ol, li, span, h2, h3) y los valores ya escapados. En el celular no hay DOMParser, así que se pasa a
 * texto plano a mano: los cierres de bloque y <br> son saltos de línea, el resto de etiquetas se quita y se
 * decodifican las entidades.
 */
const ENTITIES = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&#039;': "'", '&apos;': "'", '&nbsp;': ' ' }

export const plainText = (html) =>
  String(html ?? '')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<\/(p|li|h2|h3|ul|ol)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|apos|nbsp|#39|#039);/g, (entity) => ENTITIES[entity] ?? entity)
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim()

/** "Hace 5 min", como la campana de la web. La fecha llega como 'Y-m-d H:i:s'. */
export const timeAgo = (value) => {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000))
  if (seconds < 60) return 'Ahora'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `Hace ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `Hace ${hours} h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `Hace ${days} ${days === 1 ? 'día' : 'días'}`
  return date.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: 'numeric' })
}
