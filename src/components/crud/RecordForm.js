import { Text, View } from 'react-native'
import Button from '../Button'
import FormScreen, { FormFooter, FormScroll } from '../FormScreen'
import ParentLabel from '../ParentLabel'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'

/**
 * Marco de un formulario hecho con `hooks/useRecordForm.js`: la franja del registro padre, las tarjetas de campos
 * (`FormSection`) y el pie fijo con "Guardar".
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingTop: 4, gap: 14 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  title: { fontFamily: font.poppinsSemi, fontSize: 13, letterSpacing: 0.5, color: t.textMuted, marginBottom: 12, textTransform: 'uppercase' },
  hint: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted, marginTop: -8, marginBottom: 14 },
})

export const FormSection = ({ title, children }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.card}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children}
    </View>
  )
}

/** Ayuda gris bajo un campo. */
export const FieldHint = ({ children }) => {
  const styles = useStyles(makeStyles)
  return <Text style={styles.hint}>{children}</Text>
}

const RecordForm = ({ form, parentLabel, children }) => {
  const styles = useStyles(makeStyles)
  // Mientras carga el registro, FormGate muestra la pantalla de carga
  if (form.loading) return null
  return (
    <FormScreen dirty={form.dirty}>
      <FormScroll contentContainerStyle={styles.scroll}>
        {parentLabel ? <ParentLabel label={parentLabel} /> : null}
        {children}
      </FormScroll>
      <FormFooter>
        <Button variant="save" icon="save" title="Guardar" loading={form.saving} onPress={form.save} />
      </FormFooter>
    </FormScreen>
  )
}

export default RecordForm
