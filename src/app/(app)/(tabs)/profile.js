import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import * as Clipboard from 'expo-clipboard'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../../context/AuthContext'
import { useToast } from '../../../context/ToastContext'
import { useConfirm } from '../../../context/ConfirmContext'
import api, { toApiError } from '../../../api/api'
import AssistantService from '../../../services/assistant.service'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import { radius, NAV_SPACE, navInsetOf } from '../../../theme/layout'
import Avatar from '../../../components/Avatar'
import Button from '../../../components/Button'
import DropdownMenu from '../../../components/DropdownMenu'
import HeadquarterItems from '../../../components/HeadquarterItems'
import HeroCard, { HeroChip, HeroText } from '../../../components/HeroCard'
import IconBadge from '../../../components/IconBadge'
import InfoLine from '../../../components/InfoLine'
import PageCard from '../../../components/PageCard'
import PressableScale from '../../../components/PressableScale'
import Reveal from '../../../components/Reveal'
import Spinner from '../../../components/Spinner'
import StatusPill from '../../../components/StatusPill'
import StatTile from '../../../components/StatTile'
import TabHeader from '../../../components/TabHeader'
import useHeadquarter from '../../../hooks/useHeadquarter'
import { fileUrl } from '../../../modules/trademarks/fileUrl'

/**
 * Perfil (solo lectura, como en la web): datos del usuario que entrega GET /auth/user, sus roles y, al tocar un rol,
 * los permisos de ese rol que el usuario tiene asignados (GET /authorization/roles/find/{id}). Los permisos salen en una
 * hoja desde abajo, así se ven al instante aunque el usuario tenga muchos roles y la lista quede lejos.
 *
 * Debajo de la cuenta va la empresa y la sede con la que trabaja; con varias sedes asignadas se cambia ahí mismo (se guarda
 * en el celular, ver hooks/useHeadquarter.js).
 *
 * Presentación: tarjeta destacada con la foto (aro de marca), indicadores de roles y permisos, tarjetas de datos con
 * ícono por línea, "Roles y permisos" plegable (cerrada al abrir) con los roles como fichas y "Cerrar sesión" abajo
 * (lo mismo que hace el menú del avatar).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 36 + NAV_SPACE },
  hero: { alignItems: 'center', gap: 6 },
  heroChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 10 },
  stats: { flexDirection: 'row', gap: 10, marginTop: 14, marginBottom: 18 },
  headquarter: { marginTop: 18, marginBottom: 0 },
  roles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  role: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: radius.chip,
    paddingHorizontal: 14,
    minHeight: 44,
    backgroundColor: t.surfaceAlt,
  },
  roleActive: { backgroundColor: t.blue, borderColor: t.blue },
  roleText: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.text },
  roleTextActive: { color: t.onBrand },
  muted: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  permTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  permName: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  permDescription: { fontFamily: font.inter, fontSize: 11, fontStyle: 'italic', color: t.textMuted, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, maxHeight: '80%', paddingTop: 10 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, marginBottom: 6 },
  sheetTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  sheetClose: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  sheetSub: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingHorizontal: 20, marginBottom: 6 },
  sheetList: { paddingHorizontal: 20, paddingBottom: 12 },
  sheetLoading: { paddingVertical: 32 },
  logout: { marginTop: 4 },
  keyBox: { borderWidth: 1.5, borderColor: t.border, borderRadius: radius.input, backgroundColor: t.surfaceAlt, padding: 12 },
  keyText: { fontFamily: font.inter, fontSize: 13, color: t.text },
  keyActions: { flexDirection: 'row', gap: 8, marginTop: 12 },
  keyAction: { flex: 1 },
})

const first = (value) => (Array.isArray(value) ? value[0] : value)
// La web muestra F y M como Femenino y Masculino; cualquier otro valor se deja tal cual
const genderLabel = (gender) => {
  if (gender?.name === 'F') return 'Femenino'
  if (gender?.name === 'M') return 'Masculino'
  return gender?.description ?? gender?.name ?? 'No aplica'
}
const date = (value) => (value ? String(value).slice(0, 10).split('-').reverse().join('/') : null)

const Profile = () => {
  const styles = useStyles(makeStyles)
  const toast = useToast()
  const confirm = useConfirm()
  const { user, signOut } = useAuth()
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const { headquarters, headquarter } = useHeadquarter()
  const [headquarterMenu, setHeadquarterMenu] = useState(false)
  const [selected, setSelected] = useState(null)
  // "Roles y permisos" arranca plegado: con varios roles la lista alargaba mucho la pantalla
  const [rolesOpen, setRolesOpen] = useState(false)
  const [rolePermissions, setRolePermissions] = useState([])
  const [loading, setLoading] = useState(false)
  const [assistantKey, setAssistantKey] = useState(null)
  const [keyVisible, setKeyVisible] = useState(false)
  const [keySaving, setKeySaving] = useState(false)

  const employee = user?.employee
  const person = employee?.person
  const position = employee?.position
  const area = first(position?.area)
  const fullName = [person?.names, person?.last_names].filter(Boolean).join(' ') || user?.username
  const roles = user?.roles ?? []
  const own = new Set(roles.flatMap((role) => role.permissions ?? []).map((item) => item.name))

  const selectedRole = roles.find((role) => role.id === selected)

  const selectRole = async (role) => {
    setSelected(role.id)
    setLoading(true)
    try {
      const response = await api.get(`/authorization/roles/find/${role.id}`)
      const perms = response.data?.data?.role?.permissions ?? []
      setRolePermissions(perms.filter((permission) => own.has(permission.name)))
    } catch (error) {
      toast.error(toApiError(error)?.error?.message ?? 'No se pudieron cargar los permisos')
      setSelected(null)
    } finally {
      setLoading(false)
    }
  }

  const generateAssistantKey = async () => {
    setKeySaving(true)
    try {
      const response = await AssistantService.storeKey()
      setAssistantKey(response.data)
      setKeyVisible(false)
      toast.success(response.message)
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo generar la llave de IA')
    } finally {
      setKeySaving(false)
    }
  }

  const revokeAssistantKey = async () => {
    const ok = await confirm({
      icon: 'warning',
      title: 'Revocar llave de IA',
      message: 'Estás a punto de revocar tu',
      emphasis: 'llave de IA',
      question: 'El asistente dejará de poder consultar con ella. ¿Deseas continuar?',
      confirmText: 'Sí, revocar',
      cancelText: 'No, cancelar',
      danger: true,
    })
    if (!ok) return
    setKeySaving(true)
    try {
      const response = await AssistantService.deleteKey()
      setAssistantKey(null)
      toast.success(response.message)
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo revocar la llave de IA')
    } finally {
      setKeySaving(false)
    }
  }

  const copyAssistantKey = () =>
    Clipboard.setStringAsync(assistantKey.key)
      .then(() => toast.success('Llave de IA copiada'))
      .catch(() => toast.error('No se pudo copiar la llave de IA'))

  const chipIcon = (name) => <Feather name={name} size={13} color={theme.onBrand} />

  return (
    <View style={{ flex: 1 }}>
      <TabHeader title="Perfil" subtitle="Tu cuenta en KANRI" />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Reveal distance={18}>
          <HeroCard>
            <View style={styles.hero}>
              <Avatar uri={fileUrl(person?.photo?.path)} name={fullName} size={84} ring onBrand />
              <HeroText variant="title" style={{ textAlign: 'center', marginTop: 6 }}>
                {fullName}
              </HeroText>
              {user?.username ? (
                <HeroText variant="muted" numberOfLines={1}>
                  @{user.username}
                </HeroText>
              ) : null}
              <View style={styles.heroChips}>
                {position?.name ? <HeroChip icon={chipIcon('briefcase')} label={position.name} /> : null}
                {area?.name ? <HeroChip icon={chipIcon('layers')} label={area.name} /> : null}
              </View>
            </View>
          </HeroCard>
        </Reveal>

        <PageCard title="Empresa y sede" style={styles.headquarter}>
          {headquarters.length ? (
            <>
              <InfoLine first icon="briefcase" label="Empresa" value={headquarter?.enterprise?.name} />
              <InfoLine icon="home" label="Sede en la que trabajas" value={headquarter?.name} />
              {headquarters.length > 1 ? (
                <Button variant="light" size="sm" icon="repeat" title="Cambiar sede" onPress={() => setHeadquarterMenu(true)} style={{ marginTop: 10 }} />
              ) : null}
            </>
          ) : (
            <Text style={styles.muted}>No tienes sedes asignadas.</Text>
          )}
        </PageCard>

        <Reveal index={1} style={styles.stats}>
          <StatTile icon="shield" tint="blue" value={roles.length} label={roles.length === 1 ? 'Rol' : 'Roles'} />
          <StatTile icon="key" tint="purple" value={own.size} label={own.size === 1 ? 'Permiso' : 'Permisos'} />
        </Reveal>

        <Reveal index={2}>
          <PageCard title="Datos personales">
            <InfoLine first icon="credit-card" label="Documento" value={person?.document} />
            <InfoLine icon="phone" label="Teléfono" value={person?.phone ? [person?.phone_country?.phone_code ? `+${person.phone_country.phone_code}` : null, person.phone].filter(Boolean).join(' ') : null} />
            <InfoLine icon="at-sign" label="Usuario" value={user?.username ? `@${user.username}` : null} />
            <InfoLine icon="mail" label="Correo" value={person?.email} />
            <InfoLine icon="map-pin" label="Dirección" value={person?.address} />
            <InfoLine icon="users" label="Género" value={genderLabel(person?.gender)} />
            <InfoLine icon="calendar" label="Nacimiento" value={date(person?.birth_date)} />
            <InfoLine icon="droplet" label="Tipo de sangre" value={person?.blood_type?.name} tone={person?.blood_type?.name ? 'danger' : undefined} />
          </PageCard>
        </Reveal>

        <Reveal index={3}>
          <PageCard title="Datos empleados">
            <InfoLine first icon="shield" label="ARL" value={employee?.risk_manager?.name} />
            <InfoLine icon="heart" label="Salud (EPS)" value={employee?.health_entity?.name} />
            <InfoLine icon="database" label="Fondo de pensión" value={employee?.pension_fund?.name} />
            <InfoLine icon="home" label="Caja de compensación" value={employee?.compensation_fund?.name} />
          </PageCard>
        </Reveal>

        <Reveal index={4}>
          <PageCard title="Datos de contratación">
            <InfoLine first icon="layers" label="Área" value={area?.name} />
            <InfoLine icon="briefcase" label="Cargo" value={position?.name} />
            <InfoLine icon="log-in" label="Fecha de inicio" value={date(employee?.start_date)} />
            <InfoLine icon="log-out" label="Fecha de fin" value={date(employee?.end_date)} />
          </PageCard>
        </Reveal>

        <Reveal index={5}>
          <PageCard title="Roles y permisos" open={rolesOpen} onToggle={() => setRolesOpen((value) => !value)}>
            {roles.length === 0 ? (
              <Text style={styles.muted}>No tienes roles asignados.</Text>
            ) : (
              <>
                <Text style={[styles.muted, { marginBottom: 12 }]}>Toca un rol para ver los permisos que tienes en él.</Text>
                <View style={styles.roles}>
                  {roles.map((role) => {
                    const active = selected === role.id
                    return (
                      <PressableScale key={role.id} scaleTo={0.94} style={[styles.role, active && styles.roleActive]} onPress={() => selectRole(role)} accessibilityRole="button">
                        <Feather name="shield" size={14} color={active ? theme.onBrand : theme.blue} />
                        <Text style={[styles.roleText, active && styles.roleTextActive]}>{role.title ?? role.name}</Text>
                      </PressableScale>
                    )
                  })}
                </View>
              </>
            )}
          </PageCard>
        </Reveal>

        {own.has('assistant.connect') ? (
          <Reveal index={6}>
            <PageCard title="Llave de IA" aside={<StatusPill label={assistantKey ? 'Activa' : 'Sin generar'} tone={assistantKey ? 'success' : 'gray'} />}>
              {assistantKey ? (
                <>
                  <View style={styles.keyBox}>
                    <Text style={styles.keyText} selectable={keyVisible} numberOfLines={keyVisible ? undefined : 1}>
                      {keyVisible ? assistantKey.key : '•'.repeat(24)}
                    </Text>
                  </View>
                  <Text style={[styles.muted, { marginTop: 10 }]}>
                    Vence el {date(assistantKey.expires_at)} {String(assistantKey.expires_at ?? '').slice(11, 16)} o a los {assistantKey.inactivity_minutes ?? 30} min sin uso.
                  </Text>
                  <View style={styles.keyActions}>
                    <Button variant="light" size="sm" icon={keyVisible ? 'eye-off' : 'eye'} title={keyVisible ? 'Ocultar' : 'Mostrar'} onPress={() => setKeyVisible(!keyVisible)} style={styles.keyAction} />
                    <Button variant="light" size="sm" icon="copy" title="Copiar" onPress={copyAssistantKey} style={styles.keyAction} />
                  </View>
                  <View style={styles.keyActions}>
                    <Button variant="light" size="sm" icon="refresh-cw" title="Generar otra" loading={keySaving} onPress={generateAssistantKey} style={styles.keyAction} />
                    <Button variant="outline-danger" size="sm" icon="trash-2" title="Revocar" disabled={keySaving} onPress={revokeAssistantKey} style={styles.keyAction} />
                  </View>
                </>
              ) : (
                <>
                  <Text style={[styles.muted, { marginBottom: 12 }]}>
                    Genera una llave de IA y pégala en el chat del asistente de IA. Vence a los 30 minutos sin uso o a las 4 horas como máximo, y deja de servir al cerrar sesión.
                  </Text>
                  <Button variant="add" icon="key" title="Generar llave de IA" loading={keySaving} onPress={generateAssistantKey} />
                </>
              )}
            </PageCard>
          </Reveal>
        ) : null}

        <Reveal index={7}>
          <Button
            variant="outline-danger"
            icon="log-out"
            title="Cerrar sesión"
            style={styles.logout}
            onPress={() => {
              toast.success('Cierre de sesión exitoso')
              signOut()
            }}
          />
        </Reveal>
      </ScrollView>

      <DropdownMenu visible={headquarterMenu} onClose={() => setHeadquarterMenu(false)}>
        <HeadquarterItems onPick={() => setHeadquarterMenu(false)} />
      </DropdownMenu>

      <Modal visible={!!selected} transparent animationType="slide" onRequestClose={() => setSelected(null)} statusBarTranslucent>
        <Pressable style={styles.backdrop} onPress={() => setSelected(null)}>
          <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
            <View style={styles.grabber} />
            <View style={styles.sheetHead}>
              <IconBadge icon="shield" tint="blue" size={40} />
              <Text style={styles.sheetTitle} numberOfLines={2}>
                {selectedRole?.title ?? selectedRole?.name}
              </Text>
              <Pressable style={styles.sheetClose} onPress={() => setSelected(null)} accessibilityLabel="Cerrar" accessibilityRole="button">
                <Feather name="x" size={18} color={theme.gray600} />
              </Pressable>
            </View>
            {selectedRole ? (
              <Text style={styles.sheetSub}>
                {selectedRole.name} · {selectedRole.description || 'Sin descripción disponible'}
              </Text>
            ) : null}
            {loading ? (
              <View style={styles.sheetLoading}>
                <Spinner />
              </View>
            ) : (
              <>
                <Text style={styles.sheetSub}>
                  {rolePermissions.length === 0
                    ? 'No tienes permisos asignados en este rol.'
                    : `${rolePermissions.length} ${rolePermissions.length === 1 ? 'permiso' : 'permisos'} que tienes en este rol`}
                </Text>
                <ScrollView contentContainerStyle={styles.sheetList} showsVerticalScrollIndicator={false}>
                  {rolePermissions.map((permission, index) => (
                    <View key={permission.id} style={[styles.perm, index === 0 && { borderTopWidth: 0 }]}>
                      <IconBadge icon="check" tint="green" size={32} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.permTitle}>{permission.title ?? permission.name}</Text>
                        <Text style={styles.permName}>{permission.name}</Text>
                        <Text style={styles.permDescription}>{permission.description || 'Sin descripción disponible'}</Text>
                      </View>
                    </View>
                  ))}
                </ScrollView>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  )
}

export default Profile
