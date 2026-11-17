import { useEffect, useMemo, useState } from 'react'
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../../context/ConfirmContext'
import { useToast } from '../../../context/ToastContext'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import InfoLine from '../../../components/InfoLine'
import { InputField } from '../../../components/forms'
import ProductsService from '../../../services/products.service'
import TrademarksService from '../../../services/trademarks.service'

/**
 * Crear el producto Stara de la ficha (el modal "Crear Producto" que abre "Agregar producto" en TableCurveSpecifications
 * de la web). Se escribe la referencia; la marca se deduce del prefijo con las validaciones de las marcas (la regla de
 * la web: el prefijo de la expresión regular de la marca debe coincidir con lo escrito y debe haber una sola marca).
 * Categoría y subcategoría salen del producto de la ficha. Se guarda con POST /products/store, igual que la web.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '90%', padding: 16, gap: 10 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 8 },
  actions: { gap: 8, marginTop: 8 },
})

// Marca cuyo prefijo coincide con la referencia escrita (findTrademarkByCode de la web); null si hay cero o varias
const findTrademarkByCode = (code, trademarks) => {
  if (!code || !trademarks?.length) return null
  const upper = code.toUpperCase()
  const matches = trademarks.filter((trademark) =>
    (trademark.settings?.validations ?? []).some((validation) => {
      const match = String(validation.regex ?? '').match(/\/\^([A-Z0-9]+)\[0-9/)
      if (!match) return false
      const prefix = match[1]
      return prefix.startsWith(upper) || upper.startsWith(prefix)
    }),
  )
  return matches.length === 1 ? matches[0] : null
}

/**
 * @param {boolean} visible
 * @param {Object} sheet - ficha técnica (id)
 * @param {Object} product - producto de la ficha (subcategoría y categoría)
 * @param {Function} onClose
 * @param {Function} onCreated - (producto creado) => void
 */
const ProductionOrderStaraProductSheet = ({ visible, sheet, product, onClose, onCreated }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const toast = useToast()
  const confirm = useConfirm()
  const [code, setCode] = useState('')
  const [trademarks, setTrademarks] = useState(null)
  const [errors, setErrors] = useState({})
  const [saving, setSaving] = useState(false)
  // Mientras se pregunta si crear, la hoja se oculta: una confirmación no se muestra encima de otro Modal en iOS
  const [asking, setAsking] = useState(false)

  // Las marcas se piden la primera vez que se abre la hoja (la web las trae al entrar)
  useEffect(() => {
    if (!visible || trademarks) return undefined
    let active = true
    TrademarksService.all()
      .then((body) => {
        if (active) setTrademarks(body.data?.trademarks ?? [])
      })
      .catch((error) => {
        if (active) {
          setTrademarks([])
          toast.error(error?.error?.message ?? error?.message ?? 'No se pudieron cargar las marcas')
        }
      })
    return () => {
      active = false
    }
  }, [visible, trademarks, toast])

  const trademark = useMemo(() => findTrademarkByCode(code, trademarks), [code, trademarks])

  const close = () => {
    setCode('')
    setErrors({})
    onClose()
  }

  const save = async () => {
    setAsking(true)
    const ok = await confirm({
      icon: 'question',
      title: 'Crear Producto',
      message: 'Se guardará la información del producto en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, crear',
      cancelText: 'Cancelar',
    })
    setAsking(false)
    if (!ok) {
      toast.error('Acción cancelada')
      return
    }
    setSaving(true)
    setErrors({})
    try {
      const response = await ProductsService.store({
        code,
        trademark_id: trademark?.id ?? null,
        technical_sheet_id: sheet.id,
        subcategory_id: product.subcategory_id,
        reference_relation: true,
      })
      toast.success(response.message ?? 'Producto creado')
      setCode('')
      onCreated(response.data?.product)
    } catch (error) {
      if (error?.errors) setErrors(error.errors)
      else toast.error(error?.error?.message ?? error?.message ?? 'No se pudo crear el producto')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal visible={visible && !asking} transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.backdrop} onPress={close}>
          <Pressable style={styles.sheet}>
            <View style={styles.head}>
              <Text style={styles.title}>Crear Producto</Text>
              <Pressable onPress={close} hitSlop={10} accessibilityLabel="Cerrar">
                <Feather name="x" size={22} color={theme.gray600} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.hint}>La marca se detecta sola con el prefijo de la referencia.</Text>
              <InputField
                icon="hash"
                label="Referencia"
                required
                upper
                value={code}
                onChangeText={setCode}
                errors={errors.code}
              />
              <InfoLine first icon="tag" label="Marca" value={trademark?.name} />
              <InfoLine icon="layers" label="Grupo" value={trademark?.group?.[0]?.name} />
              <InfoLine icon="grid" label="Categoría" value={trademark ? product?.subcategory?.category?.[0]?.name : null} />
              <InfoLine icon="bookmark" label="Subcategoría" value={trademark ? product?.subcategory?.name : null} />
              {errors.trademark_id ? <Text style={[styles.hint, { color: theme.danger }]}>{errors.trademark_id.join(' ')}</Text> : null}
              {errors.subcategory_id ? <Text style={[styles.hint, { color: theme.danger }]}>{errors.subcategory_id.join(' ')}</Text> : null}
              <View style={styles.actions}>
                <Button variant="save" icon="save" title="Guardar" loading={saving} disabled={saving || !code} onPress={save} />
                <Button variant="light" title="Cancelar" onPress={close} />
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  )
}

export default ProductionOrderStaraProductSheet
