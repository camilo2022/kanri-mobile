import { useState } from 'react'
import { Pressable, Text } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import useHeadquarter from '../hooks/useHeadquarter'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius, size } from '../theme/layout'
import DropdownMenu from './DropdownMenu'
import HeadquarterItems from './HeadquarterItems'

/** Franja con la sede en uso para las pantallas que consultan por sede; con varias sedes, al tocarla se cambia. */
const makeStyles = (t) => ({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.touch, backgroundColor: t.tints.blue.bg, borderRadius: radius.input, paddingHorizontal: 12 },
  text: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.tints.blue.fg },
  change: { fontFamily: font.poppins, fontSize: 12, color: t.tints.blue.fg },
})

const HeadquarterBar = ({ style }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { headquarters, headquarter } = useHeadquarter()
  const [open, setOpen] = useState(false)
  const several = headquarters.length > 1
  if (!headquarters.length) return null
  return (
    <>
      <Pressable style={[styles.bar, style]} onPress={() => setOpen(true)} disabled={!several} accessibilityRole="button" accessibilityLabel="Sede en uso">
        <Feather name="map-pin" size={16} color={theme.tints.blue.fg} />
        <Text style={styles.text} numberOfLines={1}>
          {`Sede: ${headquarter?.name ?? '...'}`}
        </Text>
        {several ? <Text style={styles.change}>Cambiar</Text> : null}
        {several ? <Feather name="chevron-down" size={16} color={theme.tints.blue.fg} /> : null}
      </Pressable>
      <DropdownMenu visible={open} onClose={() => setOpen(false)}>
        <HeadquarterItems onPick={() => setOpen(false)} />
      </DropdownMenu>
    </>
  )
}

export default HeadquarterBar
