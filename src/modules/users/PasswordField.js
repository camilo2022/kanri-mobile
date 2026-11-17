import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { FieldLabel } from '../../components/forms'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'

/**
 * Campo de contraseña con el ojo para mostrarla u ocultarla (el CInputGroupText de la web), con el mismo estilo
 * que InputField de components/forms.js. Los errores 422 del backend van debajo; el de formato trae varias líneas.
 */
const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    paddingLeft: 14,
    paddingRight: 4,
    minHeight: 52,
  },
  focused: { borderColor: t.focus },
  invalid: { borderColor: t.danger },
  input: { flex: 1, fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis, paddingVertical: 10 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  feedback: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger, lineHeight: 17 },
})

const PasswordField = ({ label, required, errors, value, onChangeText, placeholder }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [visible, setVisible] = useState(false)
  const [focused, setFocused] = useState(false)
  const list = Array.isArray(errors) ? errors : errors ? [errors] : []
  return (
    <View style={styles.group}>
      <FieldLabel icon="lock" label={label} required={required} />
      <View style={[styles.box, focused && styles.focused, list.length > 0 && styles.invalid]}>
        <TextInput
          value={value ?? ''}
          onChangeText={onChangeText}
          style={styles.input}
          placeholder={placeholder}
          placeholderTextColor={theme.gray400}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="password"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        <Pressable
          style={styles.eye}
          onPress={() => setVisible((current) => !current)}
          accessibilityLabel={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        >
          <Feather name={visible ? 'eye-off' : 'eye'} size={18} color={theme.gray500} />
        </Pressable>
      </View>
      {list.map((message, index) => (
        <View key={index} style={styles.feedback}>
          <Feather name="alert-circle" size={13} color={theme.danger} style={{ marginTop: 2 }} />
          <Text style={styles.feedbackText}>{message}</Text>
        </View>
      ))}
    </View>
  )
}

export default PasswordField
