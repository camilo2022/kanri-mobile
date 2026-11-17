import FontAwesome5 from '@expo/vector-icons/FontAwesome5'
import { faIcon } from '../utils/icons'

// Ícono del menú a partir del nombre que guarda el backend (ver utils/icons.js)
const NavIcon = ({ name, size = 18, color }) => {
  const icon = faIcon(name)
  return (
    <FontAwesome5
      name={icon.name}
      solid={icon.style === 'solid'}
      brand={icon.style === 'brand'}
      size={size}
      color={color}
    />
  )
}

export default NavIcon
