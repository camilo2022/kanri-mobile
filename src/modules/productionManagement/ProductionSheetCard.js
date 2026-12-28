import { useState } from 'react'
import { Image, Pressable, Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import StatusPill from '../../components/StatusPill'
import ActionSheet from '../../components/ActionSheet'
import MoreDots from '../../components/MoreDots'
import PhotoViewer from '../products/PhotoViewer'
import ProductionOrderCard from './ProductionOrderCard'
import { ORDER_STATUS, ordersFor } from './productionModel'

/**
 * Ficha técnica dentro de la colección: referencia, código de la ficha, tipo de prenda, tono de lavado, tipo de bota,
 * observación, fotos delantera y trasera (se amplían al tocarlas) y sus órdenes de producción. Con permiso de guardar
 * muestra los tres puntos, que abren "Agregar orden". Si el filtro de estado deja la ficha
 * sin órdenes, no se muestra (salvo que el filtro sea "Todas").
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 14, gap: 10, ...cardShadow },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  reference: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  path: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  info: { gap: 2 },
  infoLine: { fontFamily: font.inter, fontSize: 12, color: t.gray600 },
  infoLabel: { fontFamily: font.interSemi, color: t.gray700 },
  // Pila de fotos como en Colecciones y Productos: la delantera al frente y la trasera detrás, un poco girada
  stack: { width: 92, height: 100 },
  stackBack: { position: 'absolute', left: 18, top: 0, transform: [{ rotate: '9deg' }], opacity: 0.9 },
  stackFront: { position: 'absolute', left: 0, top: 8, transform: [{ rotate: '-3deg' }] },
  stackSingle: { position: 'relative', left: 0, top: 6 },
  thumb: { width: 66, height: 84, borderRadius: 10, borderWidth: 1, borderColor: t.border, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  badge: { position: 'absolute', right: 0, bottom: 0, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: t.navy },
  badgeText: { fontFamily: font.interBold, fontSize: 11, color: t.onBrand },
  photoEmpty: { fontFamily: font.inter, fontSize: 11, color: t.gray400 },
  orders: { gap: 10 },
})

/**
 * `onEditOrder(order)` abre la edición de la orden; `onReassignOrder(order)` la reasignación de curva; `onAddOrder()`
 * crea una orden nueva en la ficha. null oculta el botón.
 */
const ProductionSheetCard = ({ sheet, status = 'all', levels = [], processes = [], unworkedDates = [], onEditOrder, onReassignOrder, onAddOrder }) => {
  const styles = useStyles(makeStyles)
  const [photo, setPhoto] = useState(null)
  const [menu, setMenu] = useState(false)
  const orders = ordersFor(sheet, status)
  const brand = sheet.product?.trademark
  const subcategory = sheet.product?.subcategory
  const category = subcategory?.category?.[0]
  const sizes = brand?.sizes ?? []
  const value = (text) => text || 'N/A'
  const front = sheet.photo_d?.path
  const back = sheet.photo_t?.path
  const openGallery = () => {
    const code = sheet.product?.code ?? ''
    const photos = [front && { uri: front, title: `${code} · Delantera` }, back && { uri: back, title: `${code} · Trasera` }].filter(Boolean)
    if (photos.length) setPhoto({ photos, index: 0 })
  }

  if (orders.length === 0 && status !== 'all') return null

  return (
    <View style={styles.card}>
      <Pressable style={styles.top} disabled={!onAddOrder} onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={`Opciones de ${sheet.product?.code ?? 'la ficha'}`}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.reference}>{sheet.product?.code ?? 'Sin referencia'}</Text>
          <Text style={styles.path}>{[brand?.name, category?.name, subcategory?.name].filter(Boolean).join(' › ') || 'Sin clasificar'}</Text>
        </View>
        {onAddOrder ? <MoreDots /> : null}
      </Pressable>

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

      {/* Tocar la pila abre la galería (delantera y trasera). resizeMethod="resize": Android decodifica la foto al tamaño de
          la miniatura y no a resolución completa; con cientos de fichas a la vez las fotos completas agotaban la memoria
          (OutOfMemoryError en G. de Producción) */}
      <Pressable style={styles.stack} disabled={!front && !back} onPress={openGallery} accessibilityRole="imagebutton" accessibilityLabel="Ver fotos de la ficha">
        {front && back ? (
          <View style={[styles.thumb, styles.stackBack]}>
            <Image source={{ uri: back }} style={styles.thumbImage} resizeMode="contain" resizeMethod="resize" />
          </View>
        ) : null}
        <View style={[styles.thumb, front && back ? styles.stackFront : styles.stackSingle]}>
          {front || back ? <Image source={{ uri: front ?? back }} style={styles.thumbImage} resizeMode="contain" resizeMethod="resize" /> : <Text style={styles.photoEmpty}>N/A</Text>}
        </View>
        {front && back ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>2</Text>
          </View>
        ) : null}
      </Pressable>

      {orders.length === 0 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <StatusPill label="No hay órdenes de producción" tone="gray" />
        </View>
      ) : (
        <View style={styles.orders}>
          {/* Como la web: no se ofrece "Reasignar curva" si el lote ya recibió curva reasignada, está cancelado o ya se empezó a trabajar */}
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
              onReassign={onReassignOrder && !(order.reassignments?.length > 0) && order.status !== ORDER_STATUS.CANCELLED && !order.in_traceability ? () => onReassignOrder(order) : null}
            />
          ))}
        </View>
      )}

      <PhotoViewer photo={photo} onClose={() => setPhoto(null)} />
      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        title={sheet.product?.code ?? 'Ficha técnica'}
        subtitle="Opciones de la ficha"
        actions={[{ icon: 'plus', label: 'Agregar orden', onPress: onAddOrder }]}
      />
    </View>
  )
}

export default ProductionSheetCard
