import { useEffect, useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import api, { toApiError } from '../../api/api'
import UsersService from '../../services/users.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import RolePermissionsManager from './RolePermissionsManager'
import UserSummary from './UserSummary'
import Spinner from '../../components/Spinner'
import { NAV_SPACE } from '../../theme/layout'

/**
 * Gestionar permisos de un usuario (user/ManagementPermissions.js de la web). Lista los roles con sus permisos y
 * asigna o retira cada uno con POST /users/authorization/assign|remove/{id} y { permission_id }; cada respuesta
 * trae el usuario actualizado (data.user), que es lo que se muestra.
 * Requiere users.authorization.assign y users.authorization.remove (sin ellos solo se consulta).
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, paddingBottom: 40 + NAV_SPACE, gap: 12 },
  loading: { alignItems: 'center', paddingVertical: 64, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

const UserPermissions = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { can } = useAuth()
  const [user, setUser] = useState(null)
  const [roles, setRoles] = useState(null)
  const canManage = can('users.authorization.assign') && can('users.authorization.remove')

  usePageAction('Gestionar Permisos')

  useEffect(() => {
    let active = true
    Promise.all([UsersService.find(id), api.get('/authorization/roles/all')])
      .then(([userResponse, rolesResponse]) => {
        if (!active) return
        setUser(userResponse.data?.user)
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
  }, [id])

  // Asigna o retira un permiso; devuelve true si salió bien (el gestor corta el switch maestro si falla)
  const change = async (permissionId, assign) => {
    try {
      const response = await (assign ? UsersService.assign(id, permissionId) : UsersService.revoke(id, permissionId))
      if (response.data?.user) setUser(response.data.user)
      return true
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo actualizar el permiso')
      return false
    }
  }

  if (!user || !roles) {
    return (
      <View style={styles.loading}>
        <Spinner screen>
          <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <UserSummary user={user} />
      <RolePermissionsManager
        roles={roles}
        ownedIds={(user.permissions ?? []).map((permission) => permission.id)}
        roleIds={(user.roles ?? []).map((role) => role.id)}
        canManage={canManage}
        onNotify={toast.success}
        onChange={change}
      />
    </ScrollView>
  )
}

export default UserPermissions
