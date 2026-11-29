import { useEffect, useState } from 'react'
import { Modal, Pressable, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import Button from '../../components/Button'
import { InputField } from '../../components/forms'
import ProductsService from '../../services/products.service'
import TrademarksService from '../../services/trademarks.service'
import { trademarkOfReference } from '../transformations/transformationModel'
import FormScreen, { FormScroll } from '../../components/FormScreen'
import useKeyboard from '../../hooks/useKeyboard'

/**
 * "Crear Producto" de la web para el destino STARA cuando la ficha no tiene producto STARA asociado. Se escribe la
 * referencia; la marca (y su grupo) se detecta sola por el prefijo del código, y la categoría y la subcategoría son
 * las de la ficha. Se guarda con POST /products/store con `reference_relation: true` y la ficha, para dejar el
 * producto asociado. Al crearlo avisa con `onCreated({ id, code })`.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 20, maxHeight: '90%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  title: { flex: 1, fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  readLabel: { fontFamily: font.poppinsSemi, fontSize: 13, color: t.gray700, marginBottom: 6 },
  readBox: { minHeight: 48, borderRadius: radius.input, backgroundColor: t.surfaceAlt, borderWidth: 1.5, borderColor: t.border, paddingHorizontal: 14, justifyContent: 'center', marginBottom: 14 },
  readValue: { fontFamily: font.montserrat, fontSize: 14, color: t.textEmphasis },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: -8, marginBottom: 12 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 6 },
})

const ReadOnly = ({ label, value, errors = [] }) => {
  const styles = useStyles(makeStyles)
  return (
    <View>
      <Text style={styles.readLabel}>{label} *</Text>
      <View style={styles.readBox}>
        <Text style={styles.readValue}>{value || '—'}</Text>
      </View>
      {errors.map((message, index) => (
        <Text key={index} style={styles.error}>
          {message}
        </Text>
      ))}
    </View>
  )
}

const StaraProductSheet = ({ visible, sheet, onClose, onCreated }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const keyboard = useKeyboard()
  const toast = useToast()
  const confirm = useConfirm()
  const [code, setCode] = useState('')
  const [trademarks, setTrademarks] = useState([])
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)

  // Las marcas (con sus validaciones) se piden al abrir la hoja la primera vez
  useEffect(() => {
    if (!visible || trademarks.length) return
    let active = true
    TrademarksService.all()
      .then((body) => {
        if (active) setTrademarks(body.data?.trademarks ?? [])
      })
      .catch((failure) => toast.error(failure?.error?.message ?? failure?.message ?? 'No se pudieron cargar las marcas'))
    return () => {
      active = false
    }
  }, [visible, trademarks.length, toast])

  const trademark = code ? trademarkOfReference(code, trademarks) : null
  const category = sheet?.product?.subcategory?.category?.[0]
  const subcategory = sheet?.product?.subcategory

  const close = () => {
    setCode('')
    setErrors({})
    onClose()
  }

  const save = async () => {
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Producto',
      message: 'Se guardará la información del producto en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, crear',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const response = await ProductsService.store({
        code,
        trademark_id: trademark?.id ?? null,
        subcategory_id: sheet?.product?.subcategory_id ?? subcategory?.id ?? null,
        reference_relation: true,
        technical_sheet_id: sheet?.id,
      })
      toast.success(response.message ?? 'Producto creado')
      const product = response.data?.product
      setCode('')
      setErrors({})
      onCreated({ id: product?.id, code: product?.code })
    } catch (failure) {
      setErrors(failure?.errors ?? {})
      toast.error(failure?.message ?? failure?.error?.message ?? 'No se pudo crear el producto')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close} statusBarTranslucent>
      <FormScreen sheet>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={[styles.sheet, { paddingBottom: keyboard.open ? 16 : navInsetOf(insets) + 16 }]} onPress={() => null}>
            <View style={styles.grabber} />
            <View style={styles.head}>
              <Feather name="package" size={18} color={theme.navyText} />
              <Text style={styles.title}>Crear Producto</Text>
            </View>
            <FormScroll keyboardShouldPersistTaps="handled">
              <InputField icon="type" label="Referencia" required upper value={code} onChangeText={setCode} errors={errors.code} autoCorrect={false} />
              <ReadOnly label="Marca" value={trademark?.name} errors={errors.trademark_id} />
              <ReadOnly label="Grupo" value={trademark?.group?.[0]?.name} />
              <ReadOnly label="Categoría" value={category?.name} errors={errors.category_id} />
              <ReadOnly label="Subcategoría" value={subcategory?.name} errors={errors.subcategory_id} />
              <View style={styles.actions}>
                <Button variant="light" title="Cancelar" onPress={close} style={{ flex: 1 }} />
                <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={!code} onPress={save} style={{ flex: 1 }} />
              </View>
            </FormScroll>
          </Pressable>
        </Pressable>
      </FormScreen>
    </Modal>
  )
}

export default StaraProductSheet
