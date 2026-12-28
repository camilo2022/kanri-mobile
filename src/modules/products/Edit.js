import { useEffect, useState } from 'react'
import { Text, View } from 'react-native'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductsService from '../../services/products.service'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import { InputField, SelectField } from '../../components/forms'
import PageCard from '../../components/PageCard'
import { withCurrentOption } from '../../utils/currentOption'
import SetProductsField, { garmentOption, isSetCategory } from './SetProductsField'
import { NAV_SPACE } from '../../theme/layout'
import FormScreen, { FormFooter, FormScroll } from '../../components/FormScreen'
import { useDirty } from '../../hooks/useDiscardGuard'
import { changedFields, isEmpty, isNoChanges, NO_CHANGES_MESSAGE, noChangesMessage } from '../../utils/changedFields'

/**
 * Editar un producto (Products > Edit.js de la web). Se envían `code`, `trademark_id` y `subcategory_id`. Como en
 * la web, la referencia y la marca no se cambian (el backend no las pide cambiar); la categoría sirve solo para
 * filtrar las subcategorías.
 *
 * @param {string|number} id - Producto a editar
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 130 + NAV_SPACE },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: t.surface, borderTopWidth: 1, borderTopColor: t.border, paddingHorizontal: 12, paddingTop: 12 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
})

// Las listas llegan con formato de la API; aquí se convierten a opciones { label, value } para los selectores
const toOptions = (items, labelOf = (item) => item.name) =>
  (items ?? []).map((item) => ({ label: String(labelOf(item) ?? ''), value: item.id, item }))

const ProductEdit = ({ id }) => {
  const router = useRouter()
  const toast = useToast()
  const confirm = useConfirm()
  const styles = useStyles(makeStyles)
  const [values, setValues] = useState({ code: '', trademark_id: null, category_id: null, subcategory_id: null, products: [] })
  const [categories, setCategories] = useState([])
  // Guarda la categoría a la que pertenecen, para no mostrar subcategorías de otra categoría mientras carga
  const [subcategories, setSubcategories] = useState({ categoryId: null, items: [] })
  const [product, setProduct] = useState(null) // producto que se edita: marca y grupo que no cambian
  const [errors, setErrors] = useState({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  // Salir con datos sin guardar pide confirmación (flecha, Atrás de Android y menú inferior)
  const dirty = useDirty(values, !loading)

  usePageAction('Editar Producto')

  // Catálogos y el producto. Si algo falla no hay nada que llenar: se avisa y se regresa
  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const [categoryData, extra] = await Promise.all([ProductsService.categories(), ProductsService.find(id)])
        if (!active) return
        const record = extra.data?.product ?? {}
        // Una categoría desactivada que el producto ya tenía se sigue viendo
        setCategories(withCurrentOption(toOptions(categoryData.data?.categories), record.subcategory?.category?.[0]))
        setProduct(record)
        setValues({
          code: record.code ?? '',
          trademark_id: record.trademark_id ?? null,
          category_id: record.subcategory?.category?.[0]?.id ?? null,
          subcategory_id: record.subcategory_id ?? null,
          products: (record.products ?? []).map(garmentOption),
        })
      } catch (error) {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el formulario')
        router.back()
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Al cambiar de categoría se cargan sus subcategorías (la web hace lo mismo)
  useEffect(() => {
    if (!values.category_id) return
    let active = true
    const categoryId = values.category_id
    ProductsService.subcategories(categoryId)
      .then((response) => {
        if (active) setSubcategories({ categoryId, items: toOptions(response.data?.subcategories) })
      })
      .catch((error) => {
        if (active) toast.error(error?.error?.message ?? 'No se pudieron cargar las subcategorías')
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values.category_id])

  const set = (key, value) => {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  // Una subcategoría pertenece a una sola categoría: al cambiarla se limpia la subcategoría elegida
  const setCategory = (value) => {
    setValues((current) => ({ ...current, category_id: value, subcategory_id: null }))
    setErrors((current) => ({ ...current, subcategory_id: undefined }))
  }

  // Un producto de una categoría de conjuntos lleva sus prendas
  const isSet = isSetCategory(categories.find((item) => item.value === values.category_id)?.item)
  // La subcategoría desactivada que el producto ya tenía se conserva mientras no cambie de categoría
  const savedCategory = product?.subcategory?.category?.[0]?.id
  const subcategoryItems = subcategories.categoryId === values.category_id ? subcategories.items : []
  const subcategoryOptions = values.category_id && values.category_id === savedCategory ? withCurrentOption(subcategoryItems, product?.subcategory) : subcategoryItems

  const save = async () => {
    const garments = isSet ? values.products.map((item) => item.value) : []
    const payload = changedFields(
      { code: values.code, trademark_id: values.trademark_id, subcategory_id: values.subcategory_id, products: garments },
      { code: product.code ?? '', trademark_id: product.trademark_id ?? null, subcategory_id: product.subcategory_id ?? null, products: (product.products ?? []).map((item) => item.id) },
    )
    // Al cambiar la subcategoría el backend revisa de nuevo las prendas: viajan aunque no hayan cambiado
    if (isSet && 'subcategory_id' in payload) payload.products = garments
    if (isEmpty(payload)) {
      toast.info(NO_CHANGES_MESSAGE)
      return
    }
    const ok = await confirm({
      icon: 'question',
      title: 'Editar Producto',
      message: 'Se guardará la nueva información del producto en el sistema.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, actualizar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setSaving(true)
    try {
      const response = await ProductsService.update(id, payload)
      toast.success(response.message ?? 'Guardado')
      router.back()
    } catch (error) {
      // «Sin cambios» / «sin campos» (llave fields) es un aviso, no un error
      if (isNoChanges(error)) {
        setSaving(false)
        toast.info(noChangesMessage(error))
        return
      }
      if (error.errors) {
        setErrors(error.errors)
        toast.error(error.message ?? 'Error de validación.')
      } else {
        toast.error(error?.error?.message ?? 'No se pudo guardar')
      }
      setSaving(false)
    }
  }

  // Grupo de la marca: viene del producto
  const group = product?.trademark?.group?.[0]?.name ?? ''

  return (
    <FormScreen dirty={dirty && !saving}>
      <FormScroll contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : (
          <PageCard title="Datos del Producto">
            <InputField
              icon="hash"
              label="Referencia"
              required
              upper
              editable={false}
              value={values.code}
              onChangeText={(text) => set('code', text)}
              errors={errors.code}
              placeholder="Ej: LM1234"
              autoCorrect={false}
            />

            <InputField
              icon="tag"
              label="Marca"
              value={product?.trademark?.name ?? ''}
              editable={false}
              onChangeText={() => {}}
            />

            <InputField
              icon="layers"
              label="Grupo"
              value={group}
              editable={false}
              onChangeText={() => {}}
              placeholder="Se llena al elegir la marca"
            />

            <SelectField
              icon="folder"
              label="Categoría"
              required
              options={categories}
              value={values.category_id}
              onChange={setCategory}
              placeholder="Seleccione una categoría"
            />

            <SelectField
              icon="grid"
              label="Subcategoría"
              required
              options={subcategoryOptions}
              value={values.subcategory_id}
              onChange={(next) => set('subcategory_id', next)}
              errors={errors.subcategory_id}
              placeholder={values.category_id ? 'Seleccione una subcategoría' : 'Primero elija una categoría'}
            />

            {isSet ? <SetProductsField value={values.products} onChange={(next) => set('products', next)} errors={errors.products} excludeId={id} /> : null}
          </PageCard>
        )}
      </FormScroll>
      {loading ? null : (
        <FormFooter style={styles.footer}>
          <Button variant="save" icon="save" title="Guardar" loading={saving} onPress={save} />
        </FormFooter>
      )}
    </FormScreen>
  )
}

export default ProductEdit
