import { FlatList, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'

/**
 * Lista debajo del mapa: a quién o a qué pertenece cada color, o cuántos clientes hay por ciudad.
 *
 * @param {string} title
 * @param {Array<{ key, color?, mark?, time?, title, lines?: string[], aside?, header?, onPress? }>} items - `color` y `mark` son
 *   los del pin en el mapa; `header` es un separador (el día); con `onPress` el renglón se puede tocar
 * @param {Function} [onBack] - Muestra «volver» junto al título (para salir del historial de una persona)
 * @param {string} [empty] - Texto cuando no hay elementos
 */
const makeStyles = (t) => ({
  card: { flex: 1, borderRadius: radius.lg, backgroundColor: t.surface, overflow: 'hidden', ...cardShadow },
  title: { fontFamily: font.montserratBold, fontSize: 13, color: t.textEmphasis, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingHorizontal: 14, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: t.border },
  dot: { minWidth: 24, height: 24, borderRadius: 12, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  dotText: { fontFamily: font.interBold, fontSize: 11, color: '#fff' },
  name: { fontFamily: font.interSemi, fontSize: 13, color: t.textEmphasis },
  line: { fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted },
  aside: { fontFamily: font.interBold, fontSize: 12, color: t.textEmphasis },
  head: { flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: t.border },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  headerRow: { flexDirection: 'row', alignItems: 'center', minHeight: 36, backgroundColor: t.surfaceAlt },
  header: { fontFamily: font.interBold, fontSize: 12, color: t.textMuted, paddingHorizontal: 14, paddingVertical: 6 },
  time: { width: 76, fontFamily: font.inter, fontSize: 12, lineHeight: 17, color: t.textMuted },
  pressed: { backgroundColor: t.surfaceAlt },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, padding: 14 },
})

const SideList = ({ title, items, empty, onBack }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        {onBack ? (
          <Pressable style={styles.back} onPress={onBack} accessibilityRole="button" accessibilityLabel="Volver a la lista de personas">
            <Feather name="arrow-left" size={18} color={theme.gray600} />
          </Pressable>
        ) : null}
        <Text style={[styles.title, { flex: 1, borderBottomWidth: 0 }, onBack && { paddingLeft: 0 }]} accessibilityRole="header">
          {title}
        </Text>
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.key)}
        initialNumToRender={12}
        ListEmptyComponent={empty ? <Text style={styles.empty}>{empty}</Text> : null}
        renderItem={({ item }) =>
          item.header ? (
            <Pressable style={styles.headerRow} onPress={item.onPress} disabled={!item.onPress} accessibilityRole={item.onPress ? 'button' : undefined}>
              <Text style={[styles.header, { flex: 1 }]}>{item.title}</Text>
              {item.aside ? <Text style={styles.header}>{item.aside}</Text> : null}
            </Pressable>
          ) : (
            <Pressable style={({ pressed }) => [styles.row, pressed && item.onPress && styles.pressed]} onPress={item.onPress} disabled={!item.onPress} accessibilityRole={item.onPress ? 'button' : undefined}>
              {item.time ? (
              <Text style={styles.time} numberOfLines={1}>
                {item.time}
              </Text>
            ) : null}
              {item.color ? (
                <View style={[styles.dot, { backgroundColor: item.color }]}>{item.mark ? <Text style={styles.dotText}>{item.mark}</Text> : null}</View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{item.title}</Text>
                {(item.lines ?? []).filter(Boolean).map((line, index) => (
                  <Text key={index} style={styles.line}>
                    {line}
                  </Text>
                ))}
              </View>
              {item.aside ? <Text style={styles.aside}>{item.aside}</Text> : null}
              {item.chevron ? <Feather name="chevron-right" size={16} color={theme.gray500} /> : null}
            </Pressable>
          )
        }
      />
    </View>
  )
}

export default SideList
