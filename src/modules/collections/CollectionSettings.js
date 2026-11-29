import { useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import api, { toApiError } from '../../api/api'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import { InputField } from '../../components/forms'
import Spinner from '../../components/Spinner'

/**
 * Configurar colecciones (collections/Settings.js de la web, permiso collections.settings): el formato que deben cumplir
 * el nombre, la descripción y el código de una colección al crearla o editarla (expresión regular y mensaje de cada
 * campo). Vive en el ítem de colecciones, que llega en `data.item` del listado (PUT /collections/setting/{id}).
 *
 * Las tallas tienen la misma configuración (sizes/Settings.js de la web, permiso sizes.settings): app/(app)/sizes/settings.js
 * reutiliza esta pantalla con `base="/sizes"`, `title="Configurar Tallas"` y `plural="las tallas"`.
 *
 * @param {string} [base] - Ruta de la API del catálogo (GET <base>/all trae `data.item`; PUT <base>/setting/{id})
 * @param {string} [title] - Título de la pantalla y de la confirmación
 * @param {string} [plural] - "las colecciones" / "las tallas" (texto de la confirmación)
 * @param {string} [hint] - Aviso opcional sobre las reglas, arriba de los campos
 */
const FIELDS = [
  { key: 'name', label: 'Nombre' },
  { key: 'description', label: 'Descripción' },
  { key: 'code', label: 'Código' },
]

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  hint: { fontFamily: font.inter, fontSize: 12, lineHeight: 18, color: t.textMuted, paddingHorizontal: 4 },
  cardTitle: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, textTransform: 'uppercase', marginBottom: 14 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
})

const toForm = (item) => Object.fromEntries(FIELDS.map(({ key }) => [key, { regex: item?.settings?.formats?.[key]?.regex ?? '', message: item?.settings?.formats?.[key]?.message ?? '' }]))

const CollectionSettings = ({ base = '/collections', title = 'Configurar Colecciones', plural = 'las colecciones', hint }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const [state, setState] = useState({ loading: true, error: null, item: null })
  const [form, setForm] = useState(() => toForm(null))
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  usePageAction(title)

  // `attempt` cambia al reintentar y vuelve a pedir el ítem
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    // El ítem de colecciones viene con cualquier página del listado; se pide una sola fila
    api
      .get(`${base}/all`, { params: { per_page: 1 } })
      .then((response) => {
        if (!alive) return
        const item = response.data?.data?.item ?? null
        setForm(toForm(item))
        setState({ loading: false, error: null, item })
      })
      .catch((error) => {
        if (alive) setState({ loading: false, error: toApiError(error), item: null })
      })
    return () => {
      alive = false
    }
  }, [attempt, base])

  const change = (field, name, value) => {
    setForm((prev) => ({ ...prev, [field]: { ...prev[field], [name]: value } }))
    setErrors((prev) => ({ ...prev, [`settings.formats.${field}.${name}`]: undefined }))
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title,
      message: `Se guardará el formato que deben cumplir ${plural} al crearlas o editarlas.`,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'No, cancelar',
    })
    if (!ok) return
    setSaving(true)
    try {
      const response = await api.put(`${base}/setting/${state.item.id}`, { settings: { formats: form } })
      toast.success(response.data?.message ?? 'Configuración guardada correctamente')
      router.back()
    } catch (caught) {
      const failure = toApiError(caught)
      if (failure.errors) {
        setErrors(failure.errors)
        toast.error(failure.message ?? 'Error de validación.')
      } else {
        toast.error(failure?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  if (state.error)
    return (
      <ErrorState
        error={state.error}
        onRetry={() => {
          setState((prev) => ({ ...prev, loading: true, error: null }))
          setAttempt((value) => value + 1)
        }}
      />
    )

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {state.loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            {hint ? <Text style={styles.hint}>{hint}</Text> : null}
            {FIELDS.map(({ key, label }) => (
              <View key={key} style={styles.card}>
                <Text style={styles.cardTitle}>{label}</Text>
                <InputField
                  icon="code"
                  label="Expresión regular"
                  value={form[key].regex}
                  onChangeText={(text) => change(key, 'regex', text)}
                  errors={errors[`settings.formats.${key}.regex`]}
                  autoCorrect={false}
                  maxLength={255}
                />
                <InputField
                  icon="message-square"
                  label="Mensaje"
                  value={form[key].message}
                  onChangeText={(text) => change(key, 'message', text)}
                  errors={errors[`settings.formats.${key}.message`]}
                  maxLength={255}
                />
              </View>
            ))}
          </>
        )}
      </ScrollView>

      {state.loading ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={saving} onPress={save} />
        </View>
      )}
    </KeyboardAvoidingView>
  )
}

export default CollectionSettings
