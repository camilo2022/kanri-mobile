import { useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import StatusPill from '../../components/StatusPill'
import PhotoViewer from '../products/PhotoViewer'
import ProductionOrderCard from './ProductionOrderCard'
import { ordersFor } from './productionModel'

/**
 * Ficha técnica dentro de la colección: referencia, código de la ficha, tipo de prenda, tono de lavado, tipo de bota,
 * observación, fotos delantera y trasera (se amplían al tocarlas) y sus órdenes de producción. Con permiso de guardar
 * muestra "Agregar orden" (como el botón de la fila de referencia de la web). Si el filtro de estado deja la ficha
 * sin órdenes, no se muestra (salvo que el filtro sea "Todas").
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reference: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  path: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  addButton: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, paddingHorizontal: 12, borderRadius: 10, backgroundColor: t.blue },
  addText: { fontFamily: font.poppinsSemi, fontSize: 12, color: t.onBrand },
  info: { gap: 2 },
  infoLine: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  infoLabel: { fontFamily: font.interSemi, color: t.gray700 },
  photos: { flexDirection: 'row', gap: 10 },
  photo: { width: 92, height: 104, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.surfaceAlt, padding: 3, alignItems: 'center', justifyContent: 'center' },
  photoImage: { width: '100%', height: '100%', borderRadius: 9 },
  photoCaption: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, textAlign: 'center', marginTop: 2 },
  photoEmpty: { fontFamily: font.inter, fontSize: 12, color: t.gray400 },
  orders: { gap: 10 },
})

const Photo = ({ uri, caption, onOpen }) => {
  const styles = useStyles(makeStyles)
  return (
    <View>
      <Pressable style={styles.photo} disabled={!uri} onPress={onOpen} accessibilityRole="imagebutton" accessibilityLabel={`Ver ${caption}`}>
        {/* resizeMethod="resize": Android decodifica la foto al tamaño de la miniatura (92x104) y no a resolución completa;
            con cientos de fichas a la vez las fotos completas agotaban la memoria (OutOfMemoryError en G. de Producción) */}
        {uri ? <Image source={{ uri }} style={styles.photoImage} resizeMode="contain" resizeMethod="resize" /> : <Text style={styles.photoEmpty}>N/A</Text>}
      </Pressable>
      <Text style={styles.photoCaption}>{caption}</Text>
    </View>
  )
}

/**
 * `onEditOrder(order)` abre la edición de la orden; `onReassignOrder(order)` la reasignación de curva; `onAddOrder()`
 * crea una orden nueva en la ficha. null oculta el botón.
 */
const ProductionSheetCard = ({ sheet, status = 'all', levels = [], processes = [], unworkedDates = [], onEditOrder, onReassignOrder, onAddOrder }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [photo, setPhoto] = useState(null)
  const orders = ordersFor(sheet, status)
  const brand = sheet.product?.trademark
  const subcategory = sheet.product?.subcategory
  const category = subcategory?.category?.[0]
  const sizes = brand?.sizes ?? []
  const value = (text) => text || 'N/A'

  if (orders.length === 0 && status !== 'all') return null

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.reference}>{sheet.product?.code ?? 'Sin referencia'}</Text>
          <Text style={styles.path}>{[brand?.name, category?.name, subcategory?.name].filter(Boolean).join(' › ') || 'Sin clasificar'}</Text>
        </View>
        {onAddOrder ? (
          <Pressable style={styles.addButton} onPress={onAddOrder} accessibilityRole="button" accessibilityLabel={`Agregar orden a ${sheet.product?.code ?? 'la ficha'}`}>
            <Feather name="plus" size={14} color={theme.onBrand} />
            <Text style={styles.addText}>Agregar orden</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.info}>
        <Text style={styles.infoLine}>
          <Text style={styles.infoLabel}>Código: </Text>
          {value(sheet.code)}
        </Text>
        <Text style={styles.infoLine}>
          <Text style={styles.infoLabel}>Tipo de prenda: </Text>
          {value(sheet.garment_type?.name)}
        </Text>
        <Text style={styles.infoLine}>
          <Text style={styles.infoLabel}>Tono de lavado: </Text>
          {value(sheet.wash_tone?.name)}
        </Text>
        <Text style={styles.infoLine}>
          <Text style={styles.infoLabel}>Tipo de bota: </Text>
          {value(sheet.boot_type?.name)}
        </Text>
        <Text style={styles.infoLine}>
          <Text style={styles.infoLabel}>Observación: </Text>
          {value(sheet.observation)}
        </Text>
      </View>

      <View style={styles.photos}>
        <Photo uri={sheet.photo_d?.path} caption="Delantera" onOpen={() => setPhoto({ uri: sheet.photo_d?.path, title: `${sheet.product?.code ?? ''} · Delantera` })} />
        <Photo uri={sheet.photo_t?.path} caption="Trasera" onOpen={() => setPhoto({ uri: sheet.photo_t?.path, title: `${sheet.product?.code ?? ''} · Trasera` })} />
      </View>

      {orders.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <StatusPill label="No hay órdenes de producción" tone="gray" />
        </View>
      ) : (
        <View style={styles.orders}>
          {/* Como la web: una orden que ya recibió curva reasignada no muestra "Reasignar curva" */}
          {orders.map((order) => (
            <ProductionOrderCard
              key={order.id}
              order={order}
              sheet={sheet}
              processes={processes}
              sizes={sizes}
              levels={levels}
              unworkedDates={unworkedDates}
              onEdit={onEditOrder ? () => onEditOrder(order) : null}
              onReassign={onReassignOrder && !(order.reassignments?.length > 0) ? () => onReassignOrder(order) : null}
            />
          ))}
        </View>
      )}

      <PhotoViewer photo={photo} onClose={() => setPhoto(null)} />
    </View>
  )
}

export default ProductionSheetCard
