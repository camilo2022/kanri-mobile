import { useRef, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import ProductsService from '../../services/products.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { FieldLabel } from '../../components/forms'
import SearchInput from '../../components/SearchInput'

/**
 * Prendas de un conjunto (Create.js y Edit.js de la web): un producto de una categoría marcada como conjunto se arma con
 * 2 o 3 productos que ya existen y que no son conjuntos. Las elegidas quedan como filas que se pueden quitar; debajo se
 * buscan más por referencia y se tocan para agregarlas.
 *
 * @param {Array<{ label, value }>} value - Prendas elegidas
 * @param {Function} onChange - (prendas) => void
 * @param {string|number} [excludeId] - El conjunto que se edita: no puede ser prenda de sí mismo
 */
export const MIN_SET_PRODUCTS = 2
export const MAX_SET_PRODUCTS = 3

// ¿La categoría arma conjuntos? (settings.product_set)
export const isSetCategory = (category) => !!category?.settings?.product_set

export const garmentOption = (product) => ({ label: [product.code, product.subcategory?.name].filter(Boolean).join(' · '), value: product.id })

const makeStyles = (t) => ({
  group: { marginBottom: 16 },
  hint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 14, marginBottom: 8, borderRadius: 12, backgroundColor: t.infoSoft },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: t.border },
  text: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, paddingVertical: 12, textAlign: 'center' },
  error: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginTop: 4 },
})

const SetProductsField = ({ value = [], onChange, errors, excludeId = null }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [results, setResults] = useState(null) // null = todavía no se busca
  const request = useRef(0)
  const full = value.length >= MAX_SET_PRODUCTS

  const search = async (text) => {
    request.current += 1
    const current = request.current
    if (!text) {
      setResults(null)
      return
    }
    try {
      const response = await ProductsService.all({ search: text, per_page: 20 })
      if (current !== request.current) return
      setResults(
        (response.data?.products ?? [])
          .filter((product) => !(product.subcategory?.category ?? []).some(isSetCategory) && String(product.id) !== String(excludeId))
          .map(garmentOption),
      )
    } catch {
      if (current === request.current) setResults([])
    }
  }

  const options = (results ?? []).filter((option) => !value.some((item) => item.value === option.value))

  return (
    <View style={styles.group}>
      <FieldLabel icon="layers" label="Prendas del conjunto" required />
      <Text style={styles.hint}>
        Elige mínimo {MIN_SET_PRODUCTS} y máximo {MAX_SET_PRODUCTS} referencias. Van {value.length}.
      </Text>
      {value.map((item) => (
        <View key={item.value} style={styles.row}>
          <Text style={styles.text}>{item.label}</Text>
          <Pressable hitSlop={12} onPress={() => onChange(value.filter((other) => other.value !== item.value))} accessibilityLabel={`Quitar ${item.label}`}>
            <Feather name="x" size={18} color={theme.danger} />
          </Pressable>
        </View>
      ))}
      {!full ? (
        <>
          <SearchInput placeholder="Buscar referencia..." onSearch={search} />
          {options.map((option) => (
            <Pressable key={option.value} style={styles.option} onPress={() => onChange([...value, option])} accessibilityLabel={`Agregar ${option.label}`}>
              <Feather name="plus-circle" size={18} color={theme.gray500} />
              <Text style={styles.text}>{option.label}</Text>
            </Pressable>
          ))}
          {results && options.length === 0 ? <Text style={styles.empty}>No hay productos con esa referencia</Text> : null}
        </>
      ) : null}
      {(errors ?? []).map((message, index) => (
        <Text key={index} style={styles.error}>
          {message}
        </Text>
      ))}
    </View>
  )
}

export default SetProductsField
