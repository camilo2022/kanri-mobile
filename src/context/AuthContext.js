import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import AuthService from '../services/auth.service'
import { setOnUnauthorized } from '../api/api'
import { clearToken, loadToken, saveToken } from '../api/token'
import { MOCK } from '../dev/mockApi'

/**
 * Sesión del usuario: token, usuario y menú (`navegation`), tal como los entrega GET /auth/user.
 *
 * status: 'loading' (revisando si hay sesión guardada) · 'signedOut' · 'signedIn'
 */
const AuthContext = createContext(null)

export const AuthProvider = ({ children }) => {
  const [status, setStatus] = useState('loading')
  const [user, setUser] = useState(null)
  const [navegation, setNavegation] = useState([])

  const reset = useCallback(async () => {
    await clearToken()
    setUser(null)
    setNavegation([])
    setStatus('signedOut')
  }, [])

  const loadUser = useCallback(async () => {
    const response = await AuthService.user()
    setUser(response.data.user)
    setNavegation(response.data.navegation ?? [])
    setStatus('signedIn')
  }, [])

  // Al abrir la app: si hay un token guardado, se valida con el backend
  useEffect(() => {
    setOnUnauthorized(reset)
    const restore = async () => {
      try {
        const token = await loadToken()
        if (!token) return setStatus('signedOut')
        await loadUser()
      } catch {
        await reset()
      }
    }
    restore()
  }, [loadUser, reset])

  const signIn = useCallback(
    async ({ username, password }) => {
      const response = await AuthService.login({ username, password })
      await saveToken(response.data.token)
      try {
        await loadUser()
      } catch (error) {
        await reset()
        throw error
      }
      return response
    },
    [loadUser, reset],
  )

  // El backend borra todos los tokens del usuario; si falla (sin internet), igual se cierra en el celular
  const signOut = useCallback(async () => {
    try {
      await AuthService.logout()
    } catch {
      // la sesión local se cierra de todas formas
    }
    await reset()
  }, [reset])

  // El backend manda los permisos anidados en cada rol (solo los que el usuario tiene), igual que la web
  const permissions = useMemo(() => (user?.roles ?? []).flatMap((role) => role.permissions ?? []).map((item) => item.name), [user])

  // En modo de ejemplo (solo desarrollo) todos los botones están habilitados
  const can = useCallback((permission) => MOCK || permissions.includes(permission), [permissions])

  const value = useMemo(
    () => ({ status, user, navegation, permissions, can, signIn, signOut, reload: loadUser }),
    [status, user, navegation, permissions, can, signIn, signOut, loadUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
