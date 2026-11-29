import { useRef, useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useAuth } from '../context/AuthContext'
import TextField from '../components/TextField'
import FormScreen, { FormScroll } from '../components/FormScreen'
import Button from '../components/Button'
import Gradient from '../components/Gradient'
import Reveal from '../components/Reveal'
import { LightOnly, useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { floatShadow, radius } from '../theme/layout'

const LOGO = require('../../assets/logo-b-white.png')

/**
 * Inicio de sesión. Igual que la web: correo y contraseña, errores 422 debajo de cada campo y los demás errores
 * (contraseña incorrecta, usuario que no existe, sin conexión) en un aviso arriba del botón.
 *
 * Presentación del rediseño: fondo con el degradado profundo de la marca y burbujas, logo en un cuadrado de
 * "cristal", y la tarjeta blanca con los campos entrando con una animación suave.
 */
const makeStyles = (t) => ({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20, paddingTop: 36 },
  bubble: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.07)' },
  bubbleAccent: { backgroundColor: 'rgba(194,17,17,0.28)' },
  brand: { alignItems: 'center', marginBottom: 26 },
  logoBox: {
    width: 92,
    height: 92,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.onBrandSoft,
    borderWidth: 1,
    borderColor: t.onBrandBorder,
    marginBottom: 14,
  },
  brandName: { fontFamily: font.montserratXBold, fontSize: 40, color: t.onBrand, letterSpacing: 1 },
  brandTagline: { fontFamily: font.poppins, fontSize: 14, color: t.onBrandMuted, marginTop: -2 },
  card: {
    backgroundColor: t.surface,
    borderRadius: radius.xl,
    padding: 22,
    paddingTop: 24,
    ...floatShadow,
  },
  title: { fontFamily: font.montserratBold, fontSize: 24, color: t.textEmphasis },
  subtitle: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, marginTop: 4, marginBottom: 20 },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.dangerSoft,
    borderRadius: radius.input,
    padding: 12,
    marginBottom: 16,
  },
  alertText: { flex: 1, fontFamily: font.inter, color: t.dangerDark, fontSize: 13 },
  eye: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  foot: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, textAlign: 'center', marginTop: 16 },
  version: { fontFamily: font.poppins, fontSize: 12, color: t.onBrandFaint, textAlign: 'center', marginTop: 22 },
})

const LoginScreen = () => {
  const { signIn } = useAuth()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const passwordRef = useRef(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)

  const handleSubmit = async () => {
    setErrors({})
    setMessage(null)
    setLoading(true)
    try {
      // Al iniciar sesión, el layout raíz cambia solo a la pantalla de inicio
      await signIn({ username: username.trim(), password })
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
      } else {
        setMessage(error.error?.message ?? error.message ?? 'Error desconocido')
      }
      setLoading(false)
    }
  }

  return (
    <Gradient colors={theme.gradients.brandDeep} direction="vertical" steps={40} style={styles.flex}>
      <View style={[styles.bubble, { width: 260, height: 260, right: -110, top: -80 }]} pointerEvents="none" />
      <View style={[styles.bubble, { width: 160, height: 160, left: -70, top: 140 }]} pointerEvents="none" />
      <View style={[styles.bubble, styles.bubbleAccent, { width: 120, height: 120, right: 20, bottom: 60 }]} pointerEvents="none" />
      <View style={[styles.bubble, { width: 220, height: 220, left: -60, bottom: -120 }]} pointerEvents="none" />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        {/* Sigue al teclado: el campo enfocado queda visible (FormScreen, sin reservar el menú inferior) */}
        <FormScreen sheet style={styles.flex}>
          <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Reveal from="scale" style={styles.brand}>
              <View style={styles.logoBox}>
                <Image source={LOGO} style={{ width: 60, height: 60 }} resizeMode="contain" />
              </View>
              <Text style={styles.brandName}>KANRI</Text>
            </Reveal>

            <Reveal index={2} distance={24}>
              <View style={styles.card}>
                <Text style={styles.title}>¡Bienvenido!</Text>
                <Text style={styles.subtitle}>Ingresa tus credenciales para continuar</Text>

                <TextField
                  label="Usuario"
                  icon="person-circle-outline"
                  placeholder="Ingresa tu usuario"
                  value={username}
                  onChangeText={setUsername}
                  errors={errors.username}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="username"
                  textContentType="username"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  submitBehavior="submit"
                />

                <TextField
                  ref={passwordRef}
                  label="Contraseña"
                  icon="lock-closed-outline"
                  placeholder="Ingresa la contraseña"
                  value={password}
                  onChangeText={setPassword}
                  errors={errors.password}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                  right={
                    <Pressable
                      onPress={() => setShowPassword((value) => !value)}
                      hitSlop={8}
                      style={styles.eye}
                      accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      accessibilityRole="button"
                    >
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.gray500} />
                    </Pressable>
                  }
                />

                {message ? (
                  <Reveal from="scale" duration={200}>
                    <View style={styles.alert}>
                      <Ionicons name="alert-circle" size={18} color={theme.danger} />
                      <Text style={styles.alertText}>{message}</Text>
                    </View>
                  </Reveal>
                ) : null}

                <Button title="Iniciar sesión" icon="log-in" onPress={handleSubmit} loading={loading} />
                <Text style={styles.foot}>Usa las mismas credenciales que en la web.</Text>
              </View>
            </Reveal>
          </FormScroll>
        </FormScreen>
      </SafeAreaView>
    </Gradient>
  )
}

const Login = () => (
  <LightOnly>
    <LoginScreen />
  </LightOnly>
)

export default Login
