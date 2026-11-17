import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import EmployeesService from '../../services/employees.service'
import Avatar from '../../components/Avatar'
import FilterChips from '../../components/FilterChips'
import InfoLine from '../../components/InfoLine'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import { formatDate, personFullName } from '../people/PersonList'
import { fileUrl } from '../trademarks/fileUrl'
import Spinner from '../../components/Spinner'

/**
 * Visualizar empleado (employees/Show.js de la web): ficha de solo lectura con foto grande, cargo y área; datos
 * personales y de contratación en tarjetas; y, si tiene usuario, sus roles como fichas: al tocar uno se cargan
 * sus permisos (GET /authorization/roles/find/{id}) y se listan solo los que el usuario tiene asignados.
 * Requiere employees.find (y authorization.roles.find para ver los permisos de un rol).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  loading: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardTitle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  cardTitleText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, textTransform: 'uppercase' },
  hero: { alignItems: 'center', gap: 6, paddingVertical: 8 },
  name: { fontFamily: font.montserratXBold, fontSize: 20, color: t.textEmphasis, textAlign: 'center', marginTop: 10 },
  position: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  positionText: { fontFamily: font.montserratBold, fontSize: 15, color: t.navyText },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: t.tertiaryBg, borderWidth: 1, borderColor: t.border, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  pillText: { fontFamily: font.inter, fontSize: 13, color: t.text },
  roleDescription: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 10 },
  permHeading: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.textEmphasis, marginTop: 16, marginBottom: 4 },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  permIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  permTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  permName: { fontFamily: font.inter, fontSize: 12, color: t.blue, marginTop: 1 },
  permDescription: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  note: { flexDirection: 'row', gap: 10, backgroundColor: t.warningSoft, borderRadius: 12, padding: 12 },
  noteTitle: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.warningDark },
  noteText: { fontFamily: font.inter, fontSize: 12, color: t.warningDark, marginTop: 2 },
  muted: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingVertical: 10 },
})

// Encabezado de una tarjeta. Va fuera de EmployeeShow para que no se recree en cada render (perdería su estado)
const SectionTitle = ({ icon, title }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.cardTitle}>
      <Feather name={icon} size={15} color={theme.red} />
      <Text style={styles.cardTitleText}>{title}</Text>
    </View>
  )
}

const EmployeeShow = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [employee, setEmployee] = useState(null)
  const [role, setRole] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [loadingRole, setLoadingRole] = useState(false)

  usePageAction('Visualizar Empleado')

  const findRole = async (roleId) => {
    setLoadingRole(true)
    try {
      const response = await EmployeesService.findRole(roleId)
      setRole(response.data?.role ?? null)
      setPermissions(response.data?.role?.permissions ?? [])
    } catch (error) {
      toast.error(error?.error?.message ?? 'No se pudieron cargar los permisos del rol')
    } finally {
      setLoadingRole(false)
    }
  }

  useEffect(() => {
    let active = true
    EmployeesService.find(id)
      .then((response) => {
        if (!active) return
        const found = response.data?.employee
        setEmployee(found)
        // Como en la web, arranca con el primer rol seleccionado
        const first = found?.user?.roles?.[0]
        if (first) findRole(first.id)
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? 'No se pudo cargar el empleado')
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  if (!employee) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const person = employee.person
  const user = employee.user
  const roles = user?.roles ?? []
  const owned = (user?.permissions ?? []).map((permission) => permission.id)
  const visible = permissions.filter((permission) => owned.includes(permission.id))
  const inactive = !!employee.deleted_at

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <View style={[styles.card, styles.hero]}>
        <Avatar uri={fileUrl(person?.photo?.path)} name={person?.names} size={104} />
        <Text style={styles.name}>{personFullName(person) || '—'}</Text>
        <View style={styles.position}>
          <Feather name="briefcase" size={15} color={theme.navyText} />
          <Text style={styles.positionText}>{employee.position?.name || 'Sin cargo'}</Text>
        </View>
        <View style={styles.pill}>
          <Feather name="map-pin" size={13} color={theme.gray600} />
          <Text style={styles.pillText}>{employee.position?.area?.[0]?.name || 'Área no aplica'}</Text>
        </View>
      </View>

      <View style={styles.card}>
        <SectionTitle icon="user" title="Datos personales" />
        <InfoLine first icon="credit-card" label="Documento" value={person?.document} />
        <InfoLine icon="phone" label="Teléfono" value={person?.phone} />
        <InfoLine icon="droplet" label="Tipo de sangre" value={person?.blood_type?.name || 'No aplica'} tone="danger" />
        <InfoLine icon="users" label="Género" value={person?.gender?.description || 'No aplica'} />
        <InfoLine icon="calendar" label="Fecha de nacimiento" value={formatDate(person?.birth_date)} />
        <InfoLine icon="map-pin" label="Dirección" value={person?.address} />
      </View>

      <View style={styles.card}>
        <SectionTitle icon="briefcase" title="Datos de contratación" />
        <InfoLine first icon={inactive ? 'user-x' : 'user-check'} label="Estado del empleado" value={inactive ? 'Inactivo' : 'Activo'} tone={inactive ? 'danger' : 'success'} />
        <InfoLine icon="git-branch" label="Puesto de trabajo" value={employee.workstation?.name || 'No aplica'} />
        <InfoLine icon="home" label="Centro de operación" value={employee.operation_center || 'No aplica'} />
        <InfoLine icon="shield" label="Administradora de Riesgos" value={employee.risk_manager?.name || 'No aplica'} />
        <InfoLine icon="heart" label="Entidad de Salud" value={employee.health_entity?.name || 'No aplica'} />
        <InfoLine icon="database" label="Fondo de Pensión" value={employee.pension_fund?.name || 'No aplica'} />
        <InfoLine icon="archive" label="Caja de Compensación" value={employee.compensation_fund?.name || 'No aplica'} />
        <InfoLine icon="log-in" label="Fecha de inicio" value={formatDate(employee.start_date)} />
        <InfoLine icon="log-out" label="Fecha de fin" value={formatDate(employee.end_date) || 'No aplica'} />
      </View>

      <View style={styles.card}>
        <SectionTitle icon="lock" title="Seguridad y accesos" />
        {!user ? (
          <View style={styles.note}>
            <Feather name="info" size={16} color={theme.warningDark} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noteTitle}>Sin usuario</Text>
              <Text style={styles.noteText}>Este empleado no tiene usuario, por lo que no hay roles ni permisos asociados.</Text>
            </View>
          </View>
        ) : roles.length === 0 ? (
          <View style={styles.note}>
            <Feather name="info" size={16} color={theme.warningDark} style={{ marginTop: 1 }} />
            <View style={{ flex: 1 }}>
              <Text style={styles.noteTitle}>Sin roles registrados</Text>
              <Text style={styles.noteText}>No hay roles ni permisos asociados al usuario.</Text>
            </View>
          </View>
        ) : (
          <>
            <InfoLine first icon="mail" label="Usuario" value={user.username ? `@${user.username}` : null} />
            <Text style={[styles.permHeading, { marginTop: 10 }]}>Roles asignados</Text>
            <FilterChips options={roles.map((item) => ({ value: item.id, label: item.title ?? item.name }))} value={role?.id} onChange={findRole} />
            {role ? <Text style={styles.roleDescription}>{role.description || 'Sin descripción disponible'}</Text> : null}
            <Text style={styles.permHeading}>Permisos{role ? ` de ${role.title ?? role.name}` : ''}</Text>
            {loadingRole ? (
              <Spinner style={{ marginVertical: 12 }} />
            ) : visible.length === 0 ? (
              <Text style={styles.muted}>El usuario no tiene permisos asignados en este rol.</Text>
            ) : (
              visible.map((permission) => (
                <View key={permission.id} style={styles.perm}>
                  <View style={styles.permIcon}>
                    <Feather name="check" size={16} color={theme.navyText} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.permTitle}>{permission.title ?? permission.name}</Text>
                    <Text style={styles.permName}>{permission.name}</Text>
                    <Text style={styles.permDescription}>{permission.description || 'Sin descripción disponible'}</Text>
                  </View>
                </View>
              ))
            )}
          </>
        )}
      </View>
    </ScrollView>
  )
}

export default EmployeeShow
