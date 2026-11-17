import { useMemo, useState } from 'react'
import { Pressable, Switch, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import SearchInput from '../../components/SearchInput'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import Dots from '../../components/Dots'
import Appear, { animateLayout } from '../../components/Appear'

/**
 * Roles plegables con un switch por permiso y un switch maestro por rol (el acordeón de ManagementPermissions.js
 * y areas/positions/Show.js de la web). Lo usan "Gestionar permisos" de un usuario y "Permisos de un cargo":
 * el que lo usa decide a quién se asignan los permisos y pasa `onChange`.
 *
 * Arriba muestra el resumen ("12 de 40 permisos") y un buscador que filtra por nombre, título o descripción;
 * cuando se busca, los roles con coincidencias quedan abiertos.
 *
 * @param {Array} roles - roles con sus `permissions` (GET /authorization/roles/all)
 * @param {Array<number>} ownedIds - ids de los permisos ya asignados
 * @param {Array<number>} roleIds - ids de los roles ya asignados (para el ícono del rol)
 * @param {boolean} canManage - si el usuario actual puede asignar y retirar
 * @param {Function} onChange - (permissionId, assign) => Promise<boolean>; true si se guardó
 * @param {string} [emptyText] - texto si no hay roles
 */
const makeStyles = (t) => ({
  summary: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, gap: 10, ...cardShadow },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  summaryTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  summaryText: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  bar: { height: 8, borderRadius: 4, backgroundColor: t.gray200, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: t.navy },
  warning: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.warningSoft, borderRadius: 12, padding: 12 },
  warningText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.warningDark },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  headingText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 14, color: t.textEmphasis },
  headingCount: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  role: { backgroundColor: t.surface, borderRadius: radius.card, overflow: 'hidden', ...cardShadow },
  roleHead: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, minHeight: 64 },
  roleHeadOpen: { backgroundColor: t.surface },
  roleIcon: { width: 36, height: 36, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  roleIconOn: { backgroundColor: t.successSoft },
  roleIconOff: { backgroundColor: t.dangerSoft },
  roleTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  roleName: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  roleDescription: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  rolePill: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: t.gray100 },
  rolePillOn: { backgroundColor: t.successSoft },
  rolePillText: { fontFamily: font.interSemi, fontSize: 11, color: t.gray700 },
  rolePillTextOn: { color: t.successDark },
  body: { borderTopWidth: 1, borderTopColor: t.border },
  master: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, minHeight: 56, backgroundColor: t.infoSoft },
  masterText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  perm: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 56, borderTopWidth: 1, borderTopColor: t.border },
  permTitle: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  permName: { fontFamily: font.inter, fontSize: 12, color: t.blue, marginTop: 1 },
  permDescription: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  muted: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, paddingVertical: 12, paddingHorizontal: 14 },
  empty: { alignItems: 'center', paddingVertical: 32, gap: 8 },
})

const matches = (permission, text) =>
  [permission.name, permission.title, permission.description].some((value) => String(value ?? '').toLowerCase().includes(text))

const RolePermissionsManager = ({ roles = [], ownedIds = [], roleIds = [], canManage, onChange, onNotify, emptyText = 'No hay roles' }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [open, setOpen] = useState([])
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState([]) // ids de permisos que se están guardando
  const [busyRoles, setBusyRoles] = useState([]) // roles cuyo switch maestro está en marcha (también entre un permiso y el siguiente)

  const has = (permissionId) => ownedIds.includes(permissionId)

  // Resumen general: cuántos permisos de todos los roles están asignados
  const totals = useMemo(() => {
    const all = roles.flatMap((role) => role.permissions ?? [])
    const owned = all.filter((permission) => ownedIds.includes(permission.id)).length
    return { permissions: all.length, owned, roles: roles.length, assignedRoles: roles.filter((role) => roleIds.includes(role.id)).length }
  }, [roles, ownedIds, roleIds])

  // Con búsqueda, cada rol solo muestra los permisos que coinciden; los roles sin coincidencias se ocultan
  const text = query.trim().toLowerCase()
  const visibleRoles = useMemo(
    () =>
      roles
        .map((role) => ({ role, permissions: text ? (role.permissions ?? []).filter((permission) => matches(permission, text)) : role.permissions ?? [] }))
        .filter((item) => !text || item.permissions.length > 0),
    [roles, text],
  )

  const toggleOpen = (roleId) => {
    animateLayout()
    setOpen((current) => (current.includes(roleId) ? current.filter((item) => item !== roleId) : [...current, roleId]))
  }
  const isOpen = (roleId) => !!text || open.includes(roleId)

  const change = async (permissionId, assign) => {
    setBusy((current) => [...current, permissionId])
    try {
      return await onChange(permissionId, assign)
    } finally {
      setBusy((current) => current.filter((item) => item !== permissionId))
    }
  }

  // Switch maestro: si el rol está completo se retiran todos sus permisos, si no se asignan los que faltan.
  // Es secuencial porque el backend devuelve el registro completo en cada llamada (igual que la web).
  const toggleRole = async (role, permissions) => {
    const roleId = role.id
    if (busyRoles.includes(roleId)) return
    setBusyRoles((current) => [...current, roleId])
    try {
      const complete = permissions.every((permission) => has(permission.id))
      const done = await applyRole(permissions)
      // Mismo aviso de la web al terminar el switch maestro de un rol
      if (done) onNotify?.(`Permisos ${complete ? 'removidos' : 'asignados'} correctamente`)
    } finally {
      setBusyRoles((current) => current.filter((item) => item !== roleId))
    }
  }

  const applyRole = async (permissions) => {
    const complete = permissions.every((permission) => has(permission.id))
    const targets = complete ? permissions : permissions.filter((permission) => !has(permission.id))
    for (const permission of targets) {
      const ok = await change(permission.id, !complete)
      if (!ok) return false
    }
    return true
  }

  // Un permiso suelto: avisa con el mismo texto de la web
  const changeOne = async (permission, assign) => {
    const ok = await change(permission.id, assign)
    if (ok) onNotify?.(`Permiso ${assign ? 'asignado' : 'removido'} correctamente`)
  }

  // Azul de la marca; `activeThumbColor` evita el verde que el navegador pone por defecto a la perilla encendida
  const switchColors = { trackColor: { false: theme.gray300, true: theme.blue }, thumbColor: '#fff', activeThumbColor: '#fff' }
  const progress = totals.permissions ? totals.owned / totals.permissions : 0

  return (
    <>
      <View style={styles.summary}>
        <View style={styles.summaryRow}>
          <View style={styles.summaryIcon}>
            <Feather name="shield" size={20} color={theme.navyText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.summaryTitle}>
              {totals.owned} de {totals.permissions} permisos
            </Text>
            <Text style={styles.summaryText}>
              {totals.assignedRoles} de {totals.roles} roles con algún permiso asignado
            </Text>
          </View>
        </View>
        <View style={styles.bar}>
          <View style={[styles.barFill, { width: `${Math.round(progress * 100)}%` }]} />
        </View>
      </View>

      {!canManage ? (
        <View style={styles.warning}>
          <Feather name="lock" size={16} color={theme.warningDark} />
          <Text style={styles.warningText}>No tienes permiso para asignar o retirar permisos. Solo puedes consultarlos.</Text>
        </View>
      ) : null}

      {roles.length > 0 ? <SearchInput placeholder="Buscar permiso..." onSearch={setQuery} delay={250} /> : null}

      <View style={styles.heading}>
        <Feather name="key" size={16} color={theme.red} />
        <Text style={styles.headingText}>Roles y permisos disponibles</Text>
        <Text style={styles.headingCount}>
          {visibleRoles.length} {visibleRoles.length === 1 ? 'rol' : 'roles'}
        </Text>
      </View>

      {roles.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="inbox" size={36} color={theme.gray400} />
          <Text style={styles.muted}>{emptyText}</Text>
        </View>
      ) : visibleRoles.length === 0 ? (
        <View style={styles.empty}>
          <Feather name="search" size={36} color={theme.gray400} />
          <Text style={styles.muted}>Ningún permiso coincide con la búsqueda</Text>
        </View>
      ) : null}

      {visibleRoles.map(({ role, permissions }) => {
        const assigned = roleIds.includes(role.id)
        const opened = isOpen(role.id)
        const all = role.permissions ?? []
        const ownedCount = all.filter((permission) => has(permission.id)).length
        const complete = all.length > 0 && ownedCount === all.length
        const working = busyRoles.includes(role.id) || all.some((permission) => busy.includes(permission.id))
        return (
          <View key={role.id} style={styles.role}>
            <Pressable
              style={[styles.roleHead, opened && styles.roleHeadOpen]}
              onPress={() => toggleOpen(role.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: opened }}
            >
              <View style={[styles.roleIcon, assigned ? styles.roleIconOn : styles.roleIconOff]}>
                <Feather name={assigned ? 'check-circle' : 'x-circle'} size={18} color={assigned ? theme.success : theme.danger} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.roleTitle}>{role.title ?? role.name}</Text>
                <Text style={styles.roleName}>{role.name}</Text>
                {role.description ? <Text style={styles.roleDescription}>{role.description}</Text> : null}
              </View>
              <View style={[styles.rolePill, complete && styles.rolePillOn]}>
                <Text style={[styles.rolePillText, complete && styles.rolePillTextOn]}>
                  {ownedCount}/{all.length}
                </Text>
              </View>
              <Feather name={opened ? 'chevron-up' : 'chevron-down'} size={18} color={theme.gray500} />
            </Pressable>

              <Appear visible={opened} style={styles.body}>
                {all.length === 0 ? (
                  <Text style={styles.muted}>Este rol no tiene permisos.</Text>
                ) : (
                  <>
                    <Pressable style={styles.master} disabled={!canManage || working} onPress={() => toggleRole(role, all)}>
                      <Feather name="layers" size={16} color={theme.navyText} />
                      <Text style={styles.masterText}>Todos los permisos de este rol</Text>
                      {/* El toque lo recibe la fila; si el switch también lo recibiera, en la web se dispararía dos veces */}
                      <Switch value={complete} disabled={!canManage || working} pointerEvents="none" {...switchColors} />
                    </Pressable>
                    {permissions.map((permission) => {
                      const owned = has(permission.id)
                      const saving = busy.includes(permission.id)
                      return (
                        <Pressable
                          key={permission.id}
                          style={styles.perm}
                          disabled={!canManage || saving || working}
                          onPress={() => changeOne(permission, !owned)}
                          accessibilityRole="switch"
                          accessibilityState={{ checked: owned }}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.permTitle}>{permission.title ?? permission.name}</Text>
                            <Text style={styles.permName}>{permission.name}</Text>
                            {permission.description ? <Text style={styles.permDescription}>{permission.description}</Text> : null}
                          </View>
                          {saving ? <Dots /> : null}
                          <Switch value={owned} disabled={!canManage || saving} pointerEvents="none" {...switchColors} />
                        </Pressable>
                      )
                    })}
                  </>
                )}
              </Appear>
          </View>
        )
      })}
    </>
  )
}

export default RolePermissionsManager
