import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import Avatar from '../../components/Avatar'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'

/** Nombre completo de un usuario a partir de su empleado. */
export const userFullName = (user) => `${user?.employee?.person?.names ?? ''} ${user?.employee?.person?.last_names ?? ''}`.trim()

/**
 * Encabezado del usuario que se está gestionando (arriba de "Gestionar permisos" y "Gestionar procesos"):
 * foto o inicial, nombre, cargo y documento, y el correo. Es la "Información" de solo lectura de la web.
 */
const makeStyles = (t) => ({
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  body: { flex: 1, gap: 3 },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  detail: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  mail: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  mailText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.navyText },
})

const UserSummary = ({ user }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const person = user?.employee?.person
  const detail = [user?.employee?.position?.name, person?.document ? `${person.document}` : null].filter(Boolean).join(' · ')
  return (
    <View style={styles.card}>
      <Avatar name={person?.names} size={56} />
      <View style={styles.body}>
        <Text style={styles.name} numberOfLines={2}>
          {userFullName(user) || '—'}
        </Text>
        <Text style={styles.detail} numberOfLines={2}>
          {detail || 'Sin cargo'}
        </Text>
        <View style={styles.mail}>
          <Feather name="mail" size={13} color={theme.navyText} />
          <Text style={styles.mailText} numberOfLines={1}>
            {user?.email ?? ''}
          </Text>
        </View>
      </View>
    </View>
  )
}

export default UserSummary
