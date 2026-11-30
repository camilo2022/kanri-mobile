import { useRef, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import Ionicons from '@expo/vector-icons/Ionicons'
import Svg, { Path } from 'react-native-svg'
import { useAuth } from '../context/AuthContext'
import TextField from '../components/TextField'
import FormScreen, { FormScroll } from '../components/FormScreen'
import Button from '../components/Button'
import Gradient from '../components/Gradient'
import Reveal from '../components/Reveal'
import { LightOnly, useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { floatShadow } from '../theme/layout'

const LOGO = require('../../assets/logo-b.png')
const MONOGRAM = require('../../assets/logo-b-white.png')

/**
 * Inicio de sesión. Es el de la web en pantallas pequeñas (kanri-frontend/src/views/pages/Login.js): fondo azul marino
 * en diagonal con luces suaves y ondas, la B de Bless grande y casi transparente detrás de una sola tarjeta blanca con
 * el logo azul, título y subtítulo centrados, campos con relleno animado al enfocar (y la @ del usuario) y el © al pie.
 * El enlace de recuperar contraseña no va: esa pantalla se va a quitar.
 *
 * Errores como en la web: 422 debajo de cada campo y los demás (contraseña incorrecta, usuario que no existe, sin
 * conexión) en un aviso arriba del botón.
 */
const makeStyles = (t) => ({
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 16, paddingTop: 36, paddingBottom: 56 },
  light: { position: 'absolute', borderRadius: 999 },
  monogram: { position: 'absolute', overflow: 'hidden', opacity: 0.08 },
  // El KANRI de la imagen queda cortado por los lados al agrandar la B; se escribe aparte, completo y con las letras más juntas
  monogramName: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontFamily: font.montserratBold, letterSpacing: 2, color: 'rgba(255,255,255,0.08)' },
  card: {
    backgroundColor: t.surface,
    borderRadius: 18,
    paddingHorizontal: 24,
    paddingTop: 36,
    paddingBottom: 28,
    width: '100%',
    maxWidth: 450,
    alignSelf: 'center',
    ...floatShadow,
  },
  logo: { width: 150, height: 109, alignSelf: 'center', marginBottom: 24 },
  head: { alignItems: 'center', marginBottom: 20 },
  title: { fontFamily: font.poppinsBold, fontSize: 24, color: t.gray900 },
  subtitle: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, marginTop: 4, textAlign: 'center' },
  alert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.dangerSoft,
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
  },
  alertText: { flex: 1, fontFamily: font.inter, color: t.dangerDark, fontSize: 13 },
  eye: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -8 },
  copy: { position: 'absolute', left: 0, right: 0, bottom: 16, fontFamily: font.inter, fontSize: 11.5, letterSpacing: 0.4, color: 'rgba(255,255,255,0.45)', textAlign: 'center' },
})

const Waves = () => (
  <Svg style={StyleSheet.absoluteFill} viewBox="0 0 1280 800" preserveAspectRatio="none" pointerEvents="none">
    <Path d="M0 600 C260 540 520 690 820 610 C1000 560 1140 620 1280 590 L1280 800 L0 800 Z" fill="rgba(255,255,255,0.035)" />
    <Path d="M0 660 C280 610 560 760 860 680 C1040 630 1170 690 1280 665 L1280 800 L0 800 Z" fill="rgba(255,255,255,0.035)" />
    <Path d="M0 725 C300 685 600 800 900 740 C1070 705 1190 750 1280 735 L1280 800 L0 800 Z" fill="rgba(255,255,255,0.035)" />
  </Svg>
)

const LoginScreen = () => {
  const { signIn } = useAuth()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { width, height } = useWindowDimensions()
  const passwordRef = useRef(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState(null)

  // La B se agranda al doble del ancho y se centra un poco por encima de la mitad, como en la web
  const monogramWidth = Math.max(width * 2.1, 700)
  const monogramHeight = monogramWidth * (826 / 1110)
  const monogramTop = height * 0.5 - monogramHeight * 0.42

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
    <Gradient colors={['#17175a', theme.navy, theme.blueDark]} direction="diagonal" steps={40} style={styles.flex}>
      <View style={[styles.light, { width: 340, height: 340, right: -150, top: -60, backgroundColor: 'rgba(93,135,255,0.2)' }]} pointerEvents="none" />
      <View style={[styles.light, { width: 260, height: 260, left: -130, top: height * 0.22, backgroundColor: 'rgba(255,255,255,0.06)' }]} pointerEvents="none" />
      <View style={[styles.light, { width: 360, height: 360, left: width * 0.3, bottom: -190, backgroundColor: 'rgba(24,87,182,0.4)' }]} pointerEvents="none" />
      <Waves />
      <View
        pointerEvents="none"
        style={[styles.monogram, { width: monogramWidth, height: monogramHeight * 0.73, left: (width - monogramWidth) / 2, top: monogramTop }]}
      >
        <Image source={MONOGRAM} resizeMode="contain" style={{ width: monogramWidth, height: monogramHeight }} />
      </View>
      <Text pointerEvents="none" style={[styles.monogramName, { top: monogramTop + monogramHeight * 0.73 + height * 0.03, fontSize: width * 0.25 }]}>
        KANRI
      </Text>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <StatusBar style="light" />
        {/* Sigue al teclado: el campo enfocado queda visible (FormScreen, sin reservar el menú inferior) */}
        <FormScreen sheet style={styles.flex}>
          <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <Reveal index={1} distance={24}>
              <View style={styles.card}>
                <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityLabel="Kanri" />
                <View style={styles.head}>
                  <Text style={styles.title}>¡Bienvenido!</Text>
                  <Text style={styles.subtitle}>Ingresa con el usuario de Kanri para continuar</Text>
                </View>

                <TextField
                                    prefix="@"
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
                      <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.gray400} />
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

                <Button title="Iniciar sesión" icon="arrow-right" iconRight variant="save" onPress={handleSubmit} loading={loading} />
              </View>
            </Reveal>
          </FormScroll>
        </FormScreen>
        <Text style={styles.copy} pointerEvents="none">
          © Organización Bless · Kanri
        </Text>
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
