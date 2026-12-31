import { useState } from 'react'
import { Pressable, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { cardShadow, radius } from '../../theme/layout'
import { animateLayout } from '../../components/Appear'
import CardHead from './CardHead'

const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.lg, padding: 16, gap: 14, ...cardShadow },
  aside: { flexDirection: 'row', alignItems: 'center', gap: 8 },
})

/**
 * Tarjeta del puesto en acordeón: el encabezado (CardHead) siempre se ve y al tocarlo se despliega o se recoge el
 * contenido. Empieza cerrada, salvo con `startOpen`.
 */
const CollapsibleCard = ({ icon, tint, title, subtitle, aside, startOpen = false, children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState(startOpen)
  const toggle = () => {
    animateLayout()
    setOpen((current) => !current)
  }
  return (
    <View style={styles.card}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ expanded: open }}>
        <CardHead
          icon={icon}
          tint={tint}
          title={title}
          subtitle={subtitle}
          aside={
            <View style={styles.aside}>
              {aside}
              <Feather name={open ? 'chevron-up' : 'chevron-down'} size={20} color={theme.gray500} />
            </View>
          }
        />
      </Pressable>
      {open ? children : null}
    </View>
  )
}

export default CollapsibleCard
