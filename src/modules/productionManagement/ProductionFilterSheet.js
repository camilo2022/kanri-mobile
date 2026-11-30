import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, navInsetOf } from '../../theme/layout'
import FilterChips from '../../components/FilterChips'
import PressableScale from '../../components/PressableScale'

/**
 * Hoja de filtros de Gestión de Producción (el icono junto al buscador): marca, categoría y subcategoría, el mismo
 * recorrido marca → categoría → subcategoría de la web. La categoría aparece al elegir una marca y la subcategoría
 * al elegir una categoría. Cada elección se aplica al momento; "Listo" solo cierra la hoja.
 *
 * Cada lista de opciones es `{ value, label, count? }[]`; una lista vacía (o sin pasar) oculta su sección.
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: t.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingTop: 10, paddingHorizontal: 16, maxHeight: '80%' },
  grabber: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: t.gray300, marginBottom: 14 },
  title: { fontFamily: font.montserratBold, fontSize: 17, color: t.textEmphasis },
  body: { gap: 10, paddingTop: 12, paddingBottom: 4 },
  label: { fontFamily: font.interBold, fontSize: 11, letterSpacing: 0.5, color: t.gray500, marginTop: 4 },
  done: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 10, borderRadius: radius.button, backgroundColor: t.surfaceAlt },
  doneText: { fontFamily: font.poppinsSemi, fontSize: 15, color: t.gray700 },
})

const ProductionFilterSheet = ({
  visible,
  onClose,
  brandOptions,
  brand,
  onBrand,
  categoryOptions = [],
  category,
  onCategory,
  subcategoryOptions = [],
  subcategory,
  onSubcategory,
}) => {
  const insets = useSafeAreaInsets()
  const styles = useStyles(makeStyles)
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={[styles.sheet, { paddingBottom: navInsetOf(insets) + 12 }]}>
          <View style={styles.grabber} />
          <Text style={styles.title}>Filtrar</Text>
          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            <Text style={styles.label}>MARCA</Text>
            <FilterChips options={brandOptions} value={brand} onChange={onBrand} />
            {categoryOptions.length > 0 ? (
              <>
                <Text style={styles.label}>CATEGORÍA</Text>
                <FilterChips options={categoryOptions} value={category} onChange={onCategory} />
              </>
            ) : null}
            {subcategoryOptions.length > 0 ? (
              <>
                <Text style={styles.label}>SUBCATEGORÍA</Text>
                <FilterChips options={subcategoryOptions} value={subcategory} onChange={onSubcategory} />
              </>
            ) : null}
          </ScrollView>
          <PressableScale scaleTo={0.98} style={styles.done} onPress={onClose} accessibilityRole="button">
            <Text style={styles.doneText}>Listo</Text>
          </PressableScale>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

export default ProductionFilterSheet
