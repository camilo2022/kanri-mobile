/**
 * Código de barras de una prenda: REFERENCIA-TALLA-COLOR. La referencia puede traer guion, así que la talla y el color son
 * siempre las dos últimas partes.
 *
 * @returns {{ reference: string, size: string }|null}
 */
const plain = (text) => text.replace(/[-\s]/g, '').toUpperCase()

// «T08», «08» y «8» son la misma talla
const plainSize = (text) => plain(text).replace(/^T(?=.)/, '').replace(/^0+(?=.)/, '')

export const parseGarment = (code) => {
  const parts = String(code ?? '').trim().split('-').map((part) => part.trim())
  if (parts.length < 3 || parts.some((part) => !part)) return null
  return { reference: parts.slice(0, -2).join('-'), size: parts[parts.length - 2] }
}

export const sameReference = (a, b) => plain(a ?? '') === plain(b ?? '')

export const sameSize = (size, text) => [size?.settings?.code, size?.name].some((name) => name && plainSize(name) === plainSize(text))
