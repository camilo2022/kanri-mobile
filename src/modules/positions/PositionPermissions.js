import { useEffect, useMemo, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import api, { toApiError } from '../../api/api'
import StatusPill from '../../components/StatusPill'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import RolePermissionsManager from '../users/RolePermissionsManager'
import { createPositionsService } from './positions.service'
import Spinner from '../../components/Spinner'

/**
 * Permisos de un cargo (areas/positions/Show.js de la web, "Gestionar permisos" del listado de cargos). Los
 * permisos que se asignan al cargo son los que heredan los usuarios nuevos de ese cargo (UserController::store
 * sincroniza roles y permisos del cargo). Misma pantalla que "Gestionar permisos" de un usuario, pero sobre
 * POST <base>/authorization/assign|remove/{id}; cada respuesta trae el cargo actualizado (data.position).
 * Requiere organizational_structure.areas.positions.authorization.assign y .remove (y .find para cargarlo).
 *
 * @param {Object} config - CATALOGS.areas.children (base, perm, singular…)
 * @param {string|number} id - id del cargo
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  loading: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  icon: { width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  body: { flex: 1, gap: 3 },
  name: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  description: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  area: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  areaText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.navyText },
})

const PositionPermissions = ({ config, id }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const service = useMemo(() => createPositionsService(config.base), [config.base])
  const [position, setPosition] = useState(null)
  const [roles, setRoles] = useState(null)
  const canManage = can(`${config.perm}authorization.assign`) && can(`${config.perm}authorization.remove`)

  usePageAction(`Permisos del ${config.singular}`)

  useEffect(() => {
    let active = true
    Promise.all([service.find(id), api.get('/authorization/roles/all')])
      .then(([positionResponse, rolesResponse]) => {
        if (!active) return
        setPosition(positionResponse.data?.position)
        setRoles(rolesResponse.data?.data?.roles ?? [])
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? toApiError(error)?.error?.message ?? 'No se pudo cargar la información')
        router.back()
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, service])

  // Asigna o retira un permiso del cargo; devuelve true si salió bien
  const change = async (permissionId, assign) => {
    try {
      const response = await (assign ? service.assign(id, permissionId) : service.revoke(id, permissionId))
      if (response.data?.position) setPosition(response.data.position)
      return true
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo actualizar el permiso')
      return false
    }
  }

  if (!position || !roles) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  const inactive = !!position.deleted_at

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.card}>
        <View style={styles.icon}>
          <Feather name="briefcase" size={24} color={theme.navyText} />
        </View>
        <View style={styles.body}>
          <Text style={styles.name} numberOfLines={2}>
            {position.name}
          </Text>
          {position.description ? (
            <Text style={styles.description} numberOfLines={2}>
              {position.description}
            </Text>
          ) : null}
          <View style={styles.area}>
            <Feather name="map-pin" size={13} color={theme.navyText} />
            <Text style={styles.areaText} numberOfLines={1}>
              {position.area?.[0]?.name ?? 'Área no disponible'}
            </Text>
          </View>
        </View>
        {inactive ? <StatusPill label="Inactivo" tone="danger" /> : null}
      </View>

      <RolePermissionsManager
        roles={roles}
        ownedIds={(position.permissions ?? []).map((permission) => permission.id)}
        roleIds={(position.roles ?? []).map((role) => role.id)}
        canManage={canManage && !inactive}
        onChange={change}
      />
    </ScrollView>
  )
}

export default PositionPermissions
