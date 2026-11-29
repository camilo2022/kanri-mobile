import { useRef, useState } from 'react'
import { Text, TextInput, View } from 'react-native'
import { useErrorReveal, useFormKeyboard } from './FormScreen'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useStyles, useTheme } from '../theme/ThemeContext'
import { font } from '../theme/fonts'
import { radius, size } from '../theme/layout'

/**
 * Campo de texto con etiqueta, ícono y los errores 422 del backend debajo (un mensaje por línea).
 * Relleno suave y, al enfocarlo, borde azul de marca con un halo tenue (el ícono también se pinta de azul).
 *
 * @param {string[]} [errors] - Mensajes del campo, tal como llegan en `errors.<campo>`
 * @param {React.ReactNode} [right] - Contenido al final del campo (por ejemplo, el ojo de la contraseña)
 */
const makeStyles = (t) => ({
  wrapper: { marginBottom: 16 },
  label: { fontFamily: font.interSemi, fontSize: 13, color: t.gray700, marginBottom: 6, marginLeft: 2 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.surfaceAlt,
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    minHeight: size.input,
  },
  fieldFocused: { borderColor: t.focus, backgroundColor: t.surface, shadowColor: t.focus, shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 0 } },
  fieldError: { borderColor: t.danger },
  icon: { marginRight: 10 },
  input: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis, paddingVertical: 10 },
  error: { fontFamily: font.inter, color: t.danger, fontSize: 12, marginTop: 4, marginLeft: 2 },
})

const TextField = ({ ref, label, icon, errors, right, style, onFocus, onBlur, ...inputProps }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [focused, setFocused] = useState(false)
  // Dentro de un FormScreen, al enfocarlo el formulario se desplaza para dejarlo visible sobre el teclado
  const form = useFormKeyboard()
  const wrapperRef = useRef(null)
  useErrorReveal(wrapperRef, errors)
  const hasError = errors?.length > 0
  return (
    <View ref={wrapperRef} collapsable={false} style={[styles.wrapper, style]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}
      {/* collapsable={false}: en Android el shadowColor del foco cambiaba el aplanado de vistas, el TextInput se
          desmontaba y volvía a montar al enfocarlo, perdía el foco y el teclado se abría y cerraba en bucle */}
      <View collapsable={false} style={[styles.field, focused && styles.fieldFocused, hasError && styles.fieldError]}>
        {icon ? <Ionicons name={icon} size={19} color={focused ? theme.focus : theme.gray500} style={styles.icon} /> : null}
        <TextInput
          ref={ref}
          placeholderTextColor={theme.gray400}
          style={styles.input}
          onFocus={(event) => {
            setFocused(true)
            form?.reveal(wrapperRef.current)
            onFocus?.(event)
          }}
          onBlur={(event) => {
            setFocused(false)
            onBlur?.(event)
          }}
          {...inputProps}
        />
        {right}
      </View>
      {errors?.map((message, index) => (
        <Text key={index} style={styles.error}>
          {message}
        </Text>
      ))}
    </View>
  )
}

export default TextField
