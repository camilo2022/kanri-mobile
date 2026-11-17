import { useCallback, useEffect, useState } from 'react'
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import api, { toApiError } from '../../api/api'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE } from '../../theme/layout'
import Button from '../../components/Button'
import ErrorState from '../../components/ErrorState'
import { InputField } from '../../components/forms'
import Spinner from '../../components/Spinner'
import PickerSheet from '../collectionManagement/PickerSheet'

/**
 * Configurar un banco (banks/Settings.js de la web, permiso banks.settings): los tipos de cuenta que maneja el banco y,
 * para cada uno, la expresión regular con su mensaje que valida el número de cuenta. Se guarda todo junto en
 * `settings.validations` (PUT /banks/setting/{id}); un tipo que no esté en la lista es un tipo que el banco no maneja.
 *
 * @param {string|number} id - Id del banco
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 110 + NAV_SPACE, gap: 12 },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  parent: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: 12, padding: 12 },
  parentText: { flex: 1, fontFamily: font.poppinsSemi, fontSize: 13, color: t.navyText },
  empty: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center', paddingVertical: 24 },
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 14 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis, textTransform: 'uppercase' },
  remove: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.dangerSoft },
  typeError: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
})

const toRows = (bank) =>
  (bank?.settings?.validations ?? []).map((rule, index) => ({
    key: index,
    account_type_id: rule.account_type_id ?? '',
    regex: rule.regex ?? '',
    message: rule.message ?? '',
  }))

const BankSettings = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [state, setState] = useState({ loading: true, error: null, bank: null, accountTypes: [] })
  const [rows, setRows] = useState([])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [picking, setPicking] = useState(false)

  usePageAction('Configurar Banco')

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const [bankBody, typesBody] = await Promise.all([api.get(`/banks/find/${id}`), api.get('/typification/account_types/all')])
      const bank = bankBody.data?.data?.bank ?? null
      setRows(toRows(bank))
      setState({
        loading: false,
        error: null,
        bank,
        accountTypes: (typesBody.data?.data?.account_types ?? []).filter((type) => !type.deleted_at),
      })
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false, error: toApiError(error) }))
    }
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  const { loading, error, bank, accountTypes } = state
  const typeName = (typeId) => accountTypes.find((type) => String(type.id) === String(typeId))?.name ?? typeId
  const available = accountTypes.filter((type) => !rows.some((row) => String(row.account_type_id) === String(type.id)))

  const change = (key, name, value) => {
    setRows((prev) => prev.map((row) => (row.key === key ? { ...row, [name]: value } : row)))
    // El error de este campo desaparece en cuanto se escribe algo
    const index = rows.findIndex((row) => row.key === key)
    setErrors((prev) => ({ ...prev, [`settings.validations.${index}.${name}`]: undefined }))
  }

  const add = (type) => {
    setRows((prev) => [...prev, { key: prev.reduce((max, row) => Math.max(max, row.key), -1) + 1, account_type_id: type.id, regex: '', message: '' }])
    setErrors({})
  }

  const remove = (key) => {
    setRows((prev) => prev.filter((row) => row.key !== key))
    setErrors({})
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Configurar Banco',
      message: 'Se guardarán los tipos de cuenta que maneja el banco y la regla de cada uno. Los tipos que no estén en la lista no los maneja el banco.',
      emphasis: bank?.name,
      question: '¿Deseas continuar?',
      confirmText: 'Sí, guardar',
      cancelText: 'No, cancelar',
    })
    if (!ok) return
    setSaving(true)
    try {
      const response = await api.put(`/banks/setting/${id}`, {
        settings: { validations: rows.map(({ account_type_id, regex, message }) => ({ account_type_id, regex, message })) },
      })
      toast.success(response.data?.message ?? 'Banco configurado correctamente')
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

  if (error) return <ErrorState error={error} onRetry={load} />

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.center}>
            <Spinner screen>
              <Text style={styles.centerText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <>
            <View style={styles.parent}>
              <Feather name="dollar-sign" size={16} color={theme.navyText} />
              <Text style={styles.parentText}>Banco: {bank?.name}</Text>
            </View>

            {rows.length === 0 ? <Text style={styles.empty}>El banco no maneja ningún tipo de cuenta: no recibe cuentas.</Text> : null}

            {rows.map((row, index) => (
              <View key={row.key} style={styles.card}>
                <View style={styles.cardHead}>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {typeName(row.account_type_id)}
                  </Text>
                  <Pressable style={styles.remove} onPress={() => remove(row.key)} accessibilityLabel="Quitar">
                    <Feather name="trash-2" size={17} color={theme.danger} />
                  </Pressable>
                </View>
                <InputField
                  icon="code"
                  label="Expresión regular"
                  required
                  value={row.regex}
                  onChangeText={(text) => change(row.key, 'regex', text)}
                  errors={errors[`settings.validations.${index}.regex`]}
                  placeholder="/^\d{11}$/"
                  autoCorrect={false}
                  maxLength={255}
                />
                <InputField
                  icon="message-square"
                  label="Mensaje"
                  required
                  value={row.message}
                  onChangeText={(text) => change(row.key, 'message', text)}
                  errors={errors[`settings.validations.${index}.message`]}
                  placeholder="Mensaje que verá quien no cumpla la regla"
                  maxLength={255}
                />
                {errors[`settings.validations.${index}.account_type_id`] ? <Text style={styles.typeError}>{[].concat(errors[`settings.validations.${index}.account_type_id`]).join(' ')}</Text> : null}
              </View>
            ))}

            {available.length > 0 ? <Button variant="outline" icon="plus" title="Agregar tipo de cuenta" onPress={() => setPicking(true)} /> : null}
          </>
        )}
      </ScrollView>

      {loading ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + NAV_SPACE + 12 }]}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={saving} onPress={save} />
        </View>
      )}

      {picking ? (
        <PickerSheet
          visible
          onClose={() => setPicking(false)}
          title="Agregar tipo de cuenta"
          subtitle={bank?.name}
          icon="credit-card"
          options={available.map((type) => ({ id: type.id, name: type.name, data: type }))}
          empty="No hay más tipos de cuenta"
          onSelect={(option) => {
            setPicking(false)
            add(option.data)
          }}
        />
      ) : null}
    </KeyboardAvoidingView>
  )
}

export default BankSettings
