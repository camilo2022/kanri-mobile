import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { isFilled, specificityOf } from './ruleModel'

const makeStyles = (t) => ({
  wrap: { gap: 5 },
  cells: { flexDirection: 'row', gap: 4 },
  cell: { width: 14, height: 8, borderRadius: 3, backgroundColor: t.gray200 },
  label: { fontFamily: font.interSemi, fontSize: 11 },
})

/** Barritas de especificidad: una por campo de producto; se pintan las que la regla llena, del color de su nivel. */
const SpecificityMeter = ({ fields, rule }) => {
  const styles = useStyles(makeStyles)
  const { percentage, level } = specificityOf(fields, rule)

  return (
    <View style={styles.wrap}>
      <View style={styles.cells}>
        {fields.map((f) => (
          <View key={f.key} style={[styles.cell, isFilled(rule, f.key) && { backgroundColor: level.color }]} />
        ))}
      </View>
      <Text style={[styles.label, { color: level.color }]}>
        {percentage}% · {level.label}
      </Text>
    </View>
  )
}

export default SpecificityMeter
