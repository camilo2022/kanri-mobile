import { useEffect, useMemo, useState } from 'react'
import { Image, Modal, Platform, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import TrademarksService from '../../services/trademarks.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius, NAV_SPACE, navInsetOf } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import Button from '../../components/Button'
import { InputField } from '../../components/forms'
import PageCard from '../../components/PageCard'
import Pagination from '../../components/Pagination'
import SearchInput from '../../components/SearchInput'
import Dots from '../../components/Dots'
import StatusPill from '../../components/StatusPill'
import { NO_CHANGES_MESSAGE } from '../../utils/changedFields'
import { fileUrl } from './fileUrl'
import FormScreen from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'
import MoreDots from '../../components/MoreDots'

/**
 * Gestionar Configuración de una marca (Trademarks > Show.js de la web, permiso trademarks.settings):
 * - Resumen de la marca arriba (logo, nombre, descripción, código y conteos).
 * - Tallas asociadas: un interruptor por talla de producto terminado (assign / remove), con buscador local.
 * - Validaciones: reglas regex con las que se valida el código de las referencias de la marca. El backend guarda
 *   todas juntas (PUT /trademarks/setting/{id}), por eso cada cambio reenvía la lista completa; "desactivar" solo
 *   marca la regla con `deleted_at`. Cada regla es una tarjeta que abre la hoja de acciones; el "+" abre el editor.
 *
 * @param {string|number} id - Id de la marca
 */
const EMPTY_RULE = { id: '', regex: '', message: '', created_at: '', updated_at: '', deleted_at: '' }

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },

  // Resumen
  summary: { flexDirection: 'row', gap: 14, alignItems: 'center', backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 16, ...cardShadow },
  logo: { width: 64, height: 64, borderRadius: 16, borderWidth: 1, borderColor: t.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  logoImage: { width: '100%', height: '100%' },
  logoInitial: { fontFamily: font.montserratBold, fontSize: 22, color: '#24247f' },
  summaryBody: { flex: 1, gap: 3 },
  summaryName: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  summaryDescription: { fontFamily: font.inter, fontSize: 13, color: t.gray600 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },

  // Encabezado de sección con acción a la derecha
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 },
  sectionSub: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  addButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: t.navy, alignItems: 'center', justifyContent: 'center' },

  // Tallas
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border },
  sizeInfo: { flex: 1 },
  sizeName: { fontFamily: font.montserratSemi, fontSize: 14, color: t.textEmphasis },
  sizeDescription: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 1 },
  sizeList: { marginTop: 10 },
  empty: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  emptyText: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, textAlign: 'center' },

  // Validaciones
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
  rule: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.isDark ? t.tertiaryBg : t.gray50, borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 12, marginBottom: 8 },
  ruleInactive: { opacity: 0.6 },
  ruleIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  ruleBody: { flex: 1, gap: 2 },
  ruleRegex: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13, color: t.textEmphasis },
  ruleMessage: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  ruleSide: { alignItems: 'flex-end', gap: 6 },
  ruleId: { fontFamily: font.interBold, fontSize: 11, color: t.textMuted },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },

  // Editor de regla (hoja desde abajo)
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10, paddingHorizontal: 20 },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 12 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  sheetTitle: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: t.tertiaryBg },
  sheetHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: -10, marginBottom: 14 },
})

const TrademarkSettings = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const { can } = useAuth()
  const [trademark, setTrademark] = useState(null)
  const [sizes, setSizes] = useState([])
  const [loading, setLoading] = useState(true)
  const [busySize, setBusySize] = useState(null)
  const [sizeQuery, setSizeQuery] = useState('')
  const [rule, setRule] = useState(null) // regla del editor (null = editor cerrado)
  const [editing, setEditing] = useState(false)
  const [selectedRule, setSelectedRule] = useState(null) // regla cuya hoja de acciones está abierta
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  const [page, setPage] = useState(1)
  const [perPage, setPerPage] = useState(10)

  usePageAction('Configuración de Marca')

  useEffect(() => {
    let active = true
    Promise.all([TrademarksService.find(id), TrademarksService.sizes()])
      .then(([found, all]) => {
        if (!active) return
        setTrademark(found.data?.trademark ?? null)
        setSizes(all.data?.sizes ?? [])
      })
      .catch((error) => {
        toast.error(error?.error?.message ?? 'No se pudo cargar la información de la marca')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // ---- Tallas ----
  const canToggleSizes = can('trademarks.size.assign') && can('trademarks.size.remove')
  const assignedIds = useMemo(() => new Set((trademark?.sizes ?? []).map((item) => item.id)), [trademark])
  const visibleSizes = useMemo(() => {
    const text = sizeQuery.trim().toLowerCase()
    if (!text) return sizes
    return sizes.filter((size) => `${size.name} ${size.description ?? ''}`.toLowerCase().includes(text))
  }, [sizes, sizeQuery])

  const toggleSize = async (size) => {
    const has = assignedIds.has(size.id)
    setBusySize(size.id)
    try {
      const response = await (has ? TrademarksService.removeSize(id, size.id) : TrademarksService.assignSize(id, size.id))
      // La respuesta trae la marca con `sizes` pero sin logo ni grupo: se conserva lo que ya se tenía
      setTrademark((current) => ({ ...current, ...(response.data?.trademark ?? {}), logo: current.logo, cover: current.cover, group: current.group }))
      toast.success(response.message ?? 'Talla actualizada')
    } catch (error) {
      toast.error(error?.errors?.size_id?.[0] ?? error?.error?.message ?? error?.message ?? 'No se pudo actualizar la talla')
    } finally {
      setBusySize(null)
    }
  }

  // ---- Validaciones ----
  const validations = trademark?.settings?.validations ?? []
  const activeValidations = validations.filter((item) => !item.deleted_at).length
  const totalPages = Math.max(1, Math.ceil(validations.length / perPage))
  const current = Math.min(page, totalPages)
  const visibleRules = validations.slice((current - 1) * perPage, current * perPage)

  // Envía la lista completa de validaciones junto al resto de `settings` (el backend reemplaza todo el objeto)
  const saveValidations = async (next) => {
    const response = await TrademarksService.setting(id, { settings: { ...trademark.settings, validations: next } })
    setTrademark((currentValue) => ({ ...currentValue, ...(response.data?.trademark ?? {}), logo: currentValue.logo, cover: currentValue.cover, group: currentValue.group, sizes: currentValue.sizes }))
    return response
  }

  const closeEditor = () => {
    setRule(null)
    setEditing(false)
    setErrors({})
  }

  const openCreate = () => {
    setErrors({})
    setEditing(false)
    setRule({ ...EMPTY_RULE })
  }

  const openEdit = (item) => {
    setErrors({})
    setEditing(true)
    setRule({ ...item })
  }

  // Posición de la regla en la lista: el backend reporta los errores como settings.validations.<posición>.regex
  const ruleIndex = editing ? validations.findIndex((item) => item.id === rule?.id) : validations.length
  const fieldError = (field) => errors[`settings.validations.${ruleIndex}.${field}`]
  const generalErrors = [].concat(errors['settings.validations'] ?? errors.settings ?? [])

  const submitRule = async () => {
    const stored = editing ? validations[ruleIndex] : null
    if (stored && stored.regex === rule.regex && stored.message === rule.message) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    setSaving(true)
    try {
      let next
      if (editing) {
        next = validations.map((item) =>
          item.id === rule.id ? { ...item, regex: rule.regex, message: rule.message, updated_at: new Date().toISOString() } : item,
        )
      } else {
        // Primer id libre, como la web
        const ids = new Set(validations.map((item) => item.id))
        let newId = 1
        while (ids.has(newId)) newId++
        next = [...validations, { ...rule, id: newId, created_at: new Date().toISOString() }]
      }
      const response = await saveValidations(next)
      toast.success(response.message ?? 'Guardado')
      closeEditor()
    } catch (error) {
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar la validación')
      }
    } finally {
      setSaving(false)
    }
  }

  const toggleRule = async (item) => {
    const active = !item.deleted_at
    const ok = await confirm({
      icon: 'warning',
      title: `${active ? 'Desactivar' : 'Activar'} Validación`,
      message: `Se ${active ? 'desactivará' : 'activará'} la validación`,
      emphasis: item.message,
      question: '¿Deseas continuar?',
      confirmText: `Sí, ${active ? 'desactivar' : 'activar'}`,
      cancelText: 'Cancelar',
      danger: active,
      success: !active,
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    try {
      const next = validations.map((value) =>
        value.id === item.id ? { ...value, deleted_at: active ? new Date().toISOString() : null } : value,
      )
      const response = await saveValidations(next)
      toast.success(response.message ?? 'Guardado')
    } catch (error) {
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo completar la acción')
    }
  }

  const ruleActions = (item) => {
    const inactive = !!item.deleted_at
    return [
      { icon: 'edit-2', label: 'Editar', disabled: inactive, onPress: () => openEdit(item) },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar validación', success: true, onPress: () => toggleRule(item) }
        : { icon: 'trash-2', label: 'Desactivar validación', danger: true, onPress: () => toggleRule(item) },
    ]
  }

  if (loading || !trademark) {
    return (
      <View style={[styles.scroll, { paddingTop: 20 }]}>
        <View style={styles.loading}>
          <Spinner screen>
            <Text style={styles.loadingText}>CARGANDO INFORMACIÓN...</Text>
          </Spinner>
        </View>
      </View>
    )
  }

  const logo = fileUrl(trademark.logo?.path)

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.summary}>
          <View style={styles.logo}>
            {logo ? (
              <Image source={{ uri: logo }} style={styles.logoImage} resizeMode="contain" resizeMethod="resize" />
            ) : (
              <Feather name="award" size={24} color={theme.navyText} />
            )}
          </View>
          <View style={styles.summaryBody}>
            <Text style={styles.summaryName} numberOfLines={2}>
              {trademark.name}
            </Text>
            {trademark.description ? (
              <Text style={styles.summaryDescription} numberOfLines={2}>
                {trademark.description}
              </Text>
            ) : null}
            <View style={styles.chips}>
              <StatusPill label={trademark.settings?.code ? `Código ${trademark.settings.code}` : 'Sin código'} tone={trademark.settings?.code ? 'info' : 'warning'} />
              <StatusPill label={`${activeValidations} ${activeValidations === 1 ? 'validación activa' : 'validaciones activas'}`} tone={activeValidations ? 'success' : 'gray'} />
            </View>
          </View>
        </View>

        <PageCard title="Tallas Asociadas">
          <Text style={styles.sectionSub}>
            {assignedIds.size} de {sizes.length} tallas de producto terminado asociadas.
            {canToggleSizes ? '' : ' No tienes permiso para cambiarlas.'}
          </Text>
          {sizes.length > 6 ? (
            <View style={{ marginTop: 18 }}>
              <SearchInput placeholder="Buscar talla..." onSearch={setSizeQuery} delay={150} />
            </View>
          ) : null}
          <View style={styles.sizeList}>
            {visibleSizes.length === 0 ? (
              <View style={styles.empty}>
                <Feather name="inbox" size={32} color={theme.gray400} />
                <Text style={styles.emptyText}>{sizes.length === 0 ? 'No hay tallas de producto terminado' : 'Ninguna talla coincide con la búsqueda'}</Text>
              </View>
            ) : (
              visibleSizes.map((size) => (
                <View key={size.id} style={styles.sizeRow}>
                  <View style={styles.sizeInfo}>
                    <Text style={styles.sizeName}>{size.name}</Text>
                    {size.description ? <Text style={styles.sizeDescription}>{size.description}</Text> : null}
                  </View>
                  {busySize === size.id ? <Dots /> : null}
                  <Switch
                    disabled={!canToggleSizes || busySize !== null}
                    value={assignedIds.has(size.id)}
                    onValueChange={() => toggleSize(size)}
                    trackColor={{ false: theme.gray300, true: '#1857b6' }}
                    thumbColor="#fff" activeThumbColor="#fff"
                    accessibilityLabel={`Talla ${size.name}`}
                  />
                </View>
              ))
            )}
          </View>
        </PageCard>

        <PageCard title="Validaciones">
          <View style={styles.sectionHead}>
            <Text style={styles.sectionSub}>
              Expresiones regulares que debe cumplir el código de las referencias de la marca.
            </Text>
            <Pressable style={styles.addButton} onPress={openCreate} accessibilityLabel="Agregar validación">
              <Feather name="plus" size={22} color="#fff" />
            </Pressable>
          </View>

          {visibleRules.length === 0 ? (
            <View style={styles.empty}>
              <Feather name="shield" size={32} color={theme.gray400} />
              <Text style={styles.emptyText}>Aún no hay validaciones. Toca el botón + para agregar la primera.</Text>
            </View>
          ) : (
            visibleRules.map((item) => {
              const inactive = !!item.deleted_at
              return (
                <Pressable key={item.id} style={[styles.rule, inactive && styles.ruleInactive]} onPress={() => setSelectedRule(item)}>
                  <View style={styles.ruleIcon}>
                    <Feather name="terminal" size={18} color={theme.navyText} />
                  </View>
                  <View style={styles.ruleBody}>
                    <Text style={styles.ruleRegex}>{item.regex}</Text>
                    <Text style={styles.ruleMessage} numberOfLines={2}>
                      {item.message}
                    </Text>
                  </View>
                  <View style={styles.ruleSide}>
                    <Text style={styles.ruleId}>#{item.id}</Text>
                    {inactive ? <StatusPill label="Inactivo" tone="danger" /> : <MoreDots />}
                  </View>
                </Pressable>
              )
            })
          )}
          {validations.length > perPage ? (
            <Pagination
              current={current}
              last={totalPages}
              perPage={perPage}
              total={validations.length}
              onPage={setPage}
              onPerPage={(value) => {
                setPerPage(value)
                setPage(1)
              }}
            />
          ) : null}
        </PageCard>
      </ScrollView>

      <ActionSheet
        visible={!!selectedRule}
        onClose={() => setSelectedRule(null)}
        title={selectedRule?.regex ?? ''}
        subtitle={selectedRule ? `Validación #${selectedRule.id} · ${selectedRule.message}` : ''}
        actions={selectedRule ? ruleActions(selectedRule) : []}
      />

      {/* Editor de la regla: hoja desde abajo con los dos campos y un solo botón Guardar */}
      <Modal visible={!!rule} transparent animationType="slide" onRequestClose={closeEditor} statusBarTranslucent>
        <FormScreen sheet>
          <Pressable style={styles.backdrop} onPress={closeEditor}>
            <Pressable style={[styles.sheet, { paddingBottom: keyboard.open ? 16 : navInsetOf(insets) + 16 }]}>
              <View style={styles.grabber} />
              <View style={styles.sheetHead}>
                <Text style={styles.sheetTitle}>{editing ? 'Editar Validación' : 'Nueva Validación'}</Text>
                <Pressable style={styles.close} onPress={closeEditor} accessibilityLabel="Cerrar">
                  <Feather name="x" size={18} color={theme.gray600} />
                </Pressable>
              </View>
              {rule ? (
                <>
                  <InputField
                    icon="terminal"
                    label="Expresión Regular (Regex)"
                    required
                    value={rule.regex}
                    onChangeText={(text) => setRule({ ...rule, regex: text })}
                    errors={fieldError('regex')}
                    placeholder="Ej: /^LM[0-9]{6}$/"
                    autoCorrect={false}
                    autoCapitalize="none"
                  />
                  <Text style={styles.sheetHint}>Debe incluir los delimitadores, por ejemplo /^LM[0-9]{'{6}'}$/</Text>
                  <InputField
                    icon="message-square"
                    label="Mensaje de Error"
                    required
                    value={rule.message}
                    onChangeText={(text) => setRule({ ...rule, message: text })}
                    errors={fieldError('message')}
                    placeholder="Ej: Debe iniciar con LM y tener 6 números"
                    maxLength={255}
                  />
                  {generalErrors.map((message, index) => (
                    <View key={index} style={styles.feedback}>
                      <Feather name="alert-circle" size={13} color={theme.danger} />
                      <Text style={styles.feedbackText}>{message}</Text>
                    </View>
                  ))}
                  <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={submitRule} />
                </>
              ) : null}
            </Pressable>
          </Pressable>
        </FormScreen>
      </Modal>
    </View>
  )
}

export default TrademarkSettings
