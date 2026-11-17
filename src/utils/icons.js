import FontAwesome5 from '@expo/vector-icons/FontAwesome5'

/**
 * El menú del backend guarda los íconos con el nombre de react-icons/fa (Font Awesome 5), por ejemplo
 * 'FaTachometerAlt', 'FaRegCircle' o 'FaBuffer'. En el celular se usa el mismo Font Awesome 5, que los nombra en
 * kebab-case y por estilo: 'tachometer-alt' (sólido), 'circle' (regular, prefijo Reg) o 'buffer' (marca).
 * Si el nombre no existe, se muestra un círculo, como hace la web.
 *
 * @returns {{ name: string, style: 'solid'|'regular'|'brand' }}
 */
export const faIcon = (reactIconName) => {
  const fallback = { name: 'circle', style: 'regular' }
  if (!reactIconName?.startsWith('Fa')) return fallback
  let base = reactIconName.slice(2)
  const regular = base.startsWith('Reg')
  if (regular) base = base.slice(3)
  const name = base
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase()
  const styles = regular ? ['regular'] : ['solid', 'brand']
  const style = styles.find((item) => FontAwesome5.hasIcon(name, item))
  return style ? { name, style } : fallback
}

/**
 * Nombres de ícono al estilo del backend ('FaTachometerAlt') para elegir el ícono de un módulo. Salen de los
 * íconos sólidos de Font Awesome 5, que son los mismos nombres de react-icons/fa que usa la web.
 */
export const faIconNames = () =>
  Object.keys(FontAwesome5.getRawGlyphMap('solid'))
    .map((name) => `Fa${name.replace(/(^|-)([a-z0-9])/g, (_, __, char) => char.toUpperCase())}`)
    .sort()
