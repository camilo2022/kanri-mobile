import { Pressable } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useTheme } from '../../theme/ThemeContext'
import { size } from '../../theme/layout'

/**
 * Casilla para marcar una o varias referencias.
 *
 * @param {boolean} on
 * @param {boolean} [some] - solo algunas de las suyas están marcadas
 */
const Check = ({ label, on, some = false, disabled = false, onPress }) => {
  const { theme } = useTheme()
  return (
    <Pressable
      style={{ width: size.touch, height: size.touch, marginLeft: -8, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: some ? 'mixed' : on, disabled }}
      accessibilityLabel={label}
    >
      <Feather name={on ? 'check-square' : some ? 'minus-square' : 'square'} size={24} color={on || some ? theme.blue : theme.gray500} />
    </Pressable>
  )
}

export default Check
