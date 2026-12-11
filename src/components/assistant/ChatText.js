import { Text, View } from 'react-native'
import { font } from '../../theme/fonts'

/**
 * Texto de una respuesta de Blessi. Igual que en la web solo se interpreta `**negrita**` y las listas con guion;
 * lo demás es texto plano.
 */
const inline = (text, base, key) =>
  text.split(/\*\*(.+?)\*\*/g).map((part, index) =>
    index % 2 === 1 ? (
      <Text key={`${key}-${index}`} style={{ fontFamily: font.interBold }}>
        {part}
      </Text>
    ) : (
      part
    ),
  )

const ChatText = ({ text, color, size = 14.5 }) => {
  const base = { fontFamily: font.inter, fontSize: size, lineHeight: size * 1.45, color }
  return (
    <View style={{ gap: 4 }}>
      {text.split('\n').map((line, index) => {
        const item = line.match(/^\s*[-*]\s+(.*)$/)
        if (item) {
          return (
            <View key={index} style={{ flexDirection: 'row', gap: 8, paddingLeft: 4 }}>
              <Text style={base}>•</Text>
              <Text style={[base, { flex: 1 }]}>{inline(item[1], base, index)}</Text>
            </View>
          )
        }
        if (!line.trim()) return <View key={index} style={{ height: 4 }} />
        return (
          <Text key={index} style={base}>
            {inline(line, base, index)}
          </Text>
        )
      })}
    </View>
  )
}

export default ChatText
