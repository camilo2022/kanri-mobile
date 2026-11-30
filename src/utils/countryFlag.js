/**
 * Bandera de un país a partir de su código ISO 3166-1 alfa-2 ("CO" → 🇨🇴). Cada letra se convierte en su símbolo
 * regional (U+1F1E6 es la "A"); el sistema junta el par y dibuja la bandera. Devuelve '' si el código no son dos letras,
 * para que quien llama pueda mostrar otro ícono en su lugar.
 */
const REGIONAL_A = 0x1f1e6

export const flagEmoji = (iso2) => {
  const code = String(iso2 ?? '').trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(code)) return ''
  return String.fromCodePoint(...[...code].map((letter) => REGIONAL_A + letter.charCodeAt(0) - 65))
}
