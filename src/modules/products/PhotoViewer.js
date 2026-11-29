import { useEffect, useRef, useState } from 'react'
import { Image, Modal, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { withAlpha } from '../../theme/color'
import { font } from '../../theme/fonts'
import { navInsetOf } from '../../theme/layout'

/**
 * Foto de la ficha técnica en pantalla completa (en la web, al tocar la foto delantera o trasera del listado de
 * productos se abre a pantalla completa sobre fondo oscuro). Se cierra tocando la X o el botón atrás.
 *
 * Puede ser una sola foto `{ uri, title }` o una galería `{ photos: [{ uri, title }], index }`: con varias fotos se
 * desliza de lado (o con las flechas) y abajo salen los puntos para saber en cuál va.
 *
 * @param {{ uri: string, title?: string } | { photos: Array<{ uri: string, title?: string }>, index?: number } | null} photo - null la cierra
 */
const makeStyles = (t) => ({
  backdrop: { flex: 1, backgroundColor: withAlpha(t.shadowColor, 0.94) },
  page: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  image: { width: '100%', height: '78%' },
  close: { position: 'absolute', right: 16, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.onBrandSoft },
  title: { position: 'absolute', left: 20, right: 76, fontFamily: font.montserratBold, fontSize: 16, color: t.onBrand },
  arrow: { position: 'absolute', top: '45%', width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: t.onBrandSoft },
  dots: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.onBrandSoft },
  dotActive: { width: 22, backgroundColor: t.onBrand },
})

const PhotoViewer = ({ photo, onClose }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const scroller = useRef(null)
  const photos = photo?.photos ?? (photo?.uri ? [photo] : [])
  const start = photo?.index ?? 0
  // La página actual se reinicia cuando se abre otra foto (se ajusta al renderizar, sin efecto)
  const [view, setView] = useState({ photo, page: start })
  if (view.photo !== photo) setView({ photo, page: start })
  const page = view.page
  const setPage = (next) => setView((current) => ({ ...current, page: next }))

  // Al abrir (o cambiar de foto abierta) se arranca en la foto pedida
  useEffect(() => {
    const id = setTimeout(() => scroller.current?.scrollTo({ x: start * width, animated: false }), 30)
    return () => clearTimeout(id)
  }, [photo, start, width])

  const go = (next) => {
    const target = Math.min(Math.max(next, 0), photos.length - 1)
    setPage(target)
    scroller.current?.scrollTo({ x: target * width, animated: true })
  }

  return (
    <Modal visible={!!photo} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.backdrop}>
        <ScrollView
          ref={scroller}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          scrollEnabled={photos.length > 1}
          onMomentumScrollEnd={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / width))}
          style={{ flex: 1 }}
        >
          {photos.map((item, index) => (
            <Pressable key={`${item.uri}-${index}`} style={[styles.page, { width, height }]} onPress={onClose}>
              <Image source={{ uri: item.uri }} style={styles.image} resizeMode="contain" resizeMethod="resize" />
            </Pressable>
          ))}
        </ScrollView>

        {photos[page]?.title ? (
          <Text style={[styles.title, { top: insets.top + 22 }]} numberOfLines={1}>
            {photos[page].title}
          </Text>
        ) : null}
        <Pressable style={[styles.close, { top: insets.top + 12 }]} onPress={onClose} accessibilityLabel="Cerrar">
          <Feather name="x" size={22} color={theme.onBrand} />
        </Pressable>

        {photos.length > 1 ? (
          <>
            {page > 0 ? (
              <Pressable style={[styles.arrow, { left: 12 }]} onPress={() => go(page - 1)} accessibilityLabel="Foto anterior">
                <Feather name="chevron-left" size={24} color={theme.onBrand} />
              </Pressable>
            ) : null}
            {page < photos.length - 1 ? (
              <Pressable style={[styles.arrow, { right: 12 }]} onPress={() => go(page + 1)} accessibilityLabel="Foto siguiente">
                <Feather name="chevron-right" size={24} color={theme.onBrand} />
              </Pressable>
            ) : null}
            <View style={[styles.dots, { bottom: navInsetOf(insets) + 28 }]}>
              {photos.map((item, index) => (
                <Pressable key={index} onPress={() => go(index)} hitSlop={8} style={[styles.dot, index === page && styles.dotActive]} accessibilityLabel={item.title ?? `Foto ${index + 1}`} />
              ))}
            </View>
          </>
        ) : null}
      </View>
    </Modal>
  )
}

export default PhotoViewer
