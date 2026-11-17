import { useMemo, useState } from 'react'
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import Button from '../../../components/Button'
import { SelectField } from '../../../components/forms'
import { parsePasted, pieceByName, piecesTotal } from './productionOrderFormModel'

/**
 * Piezas de la referencia (la tabla TablePieces de la web), en tarjetas: pieza, cantidad y quitar. Agregar, pegar y
 * quitar filas solo en el lote A, como la web; en otros lotes se cambian las piezas que ya vienen de la orden A.
 * "Insertar filas" abre el pegado desde Excel (pieza, tabulador, cantidad) con vista previa.
 */
const makeStyles = (t) => ({
  head: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  headButton: { flex: 1 },
  note: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 12, lineHeight: 17 },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted, textAlign: 'center', paddingVertical: 14 },
  card: { backgroundColor: t.tertiaryBg, borderRadius: 14, borderWidth: 1, borderColor: t.border, padding: 12, marginBottom: 12 },
  cardRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quantityBox: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: t.border,
    backgroundColor: t.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quantityLabel: { fontFamily: font.interBold, fontSize: 10, letterSpacing: 0.6, color: t.gray500 },
  quantityInput: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, padding: 0, paddingVertical: 2 },
  inlineAction: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, marginTop: 8 },
  errorText: { flex: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  totals: { flexDirection: 'row', gap: 8, marginTop: 4 },
  total: { flex: 1, borderRadius: 12, backgroundColor: t.tertiaryBg, paddingVertical: 10, alignItems: 'center' },
  totalLabel: { fontFamily: font.interBold, fontSize: 9, letterSpacing: 0.6, color: t.gray500 },
  totalValue: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis, marginTop: 2 },
  backdrop: { flex: 1, backgroundColor: t.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: t.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
    maxHeight: '90%',
    gap: 10,
  },
  sheetTitle: { fontFamily: font.montserratBold, fontSize: 16, color: t.textEmphasis },
  paste: {
    minHeight: 120,
    borderWidth: 1,
    borderColor: t.border,
    borderRadius: 12,
    padding: 12,
    fontFamily: font.inter,
    fontSize: 14,
    color: t.textEmphasis,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 6,
    backgroundColor: t.tertiaryBg,
  },
  previewName: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.gray700 },
  previewQty: { fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  sheetActions: { gap: 8 },
})

// Solo dígitos para cantidades (la web no deja escribir letras ni signos en la cantidad)
const onlyDigits = (text) => text.replace(/\D/g, '')

const ErrorList = ({ messages }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!messages?.length) return null
  return messages.map((message, index) => (
    <View key={index} style={styles.errorBox}>
      <Feather name="alert-circle" size={13} color={theme.danger} style={{ marginTop: 2 }} />
      <Text style={styles.errorText}>{message}</Text>
    </View>
  ))
}

const Total = ({ label, value }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.total}>
      <Text style={styles.totalLabel}>{label}</Text>
      <Text style={styles.totalValue}>{value}</Text>
    </View>
  )
}

// Ventana para pegar filas desde Excel: vista previa en vivo y las piezas que no existen resaltadas
const PasteSheet = ({ visible, catalog, onClose, onConfirm }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [text, setText] = useState('')
  const preview = useMemo(() => parsePasted(text), [text])

  const close = () => {
    setText('')
    onClose()
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet}>
          <Text style={styles.sheetTitle}>Insertar filas</Text>
          <ScrollView keyboardShouldPersistTaps="handled">
            <TextInput
              multiline
              value={text}
              onChangeText={setText}
              placeholder="Pegar información aquí (pieza, tabulador y cantidad)..."
              placeholderTextColor={theme.gray400}
              style={styles.paste}
              textAlignVertical="top"
            />
            {preview.length ? (
              <View style={{ marginTop: 12 }}>
                <Text style={styles.empty}>
                  {`Vista previa: ${preview.length} ${preview.length === 1 ? 'fila detectada' : 'filas detectadas'}`}
                </Text>
                {preview.map((row, index) => {
                  const known = !!pieceByName(catalog, row.piece)
                  return (
                    <View
                      key={index}
                      style={[styles.previewRow, !known && { backgroundColor: theme.dangerSoft }]}
                    >
                      <Text style={styles.previewName} numberOfLines={2}>
                        {row.piece || 'Vacío'}
                      </Text>
                      <Text style={styles.previewQty}>{row.quantity || 'Vacío'}</Text>
                    </View>
                  )
                })}
              </View>
            ) : null}
          </ScrollView>
          <View style={styles.sheetActions}>
            <Button
              variant="save"
              title="Confirmar e Ingresar Datos"
              disabled={!preview.length}
              onPress={() => {
                onConfirm(preview)
                setText('')
              }}
            />
            <Button variant="light" title="Cancelar" onPress={close} />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

/**
 * Tarjetas de piezas de la orden.
 * @param {Array} pieces - filas { id, piece, quantity } (quantity como texto)
 * @param {Array} catalog - piezas { label, value }
 * @param {boolean} canEdit - true solo en el lote A (la web deshabilita agregar, pegar y quitar en otros lotes)
 * @param {Function} errorsOf - (índice) → mensajes del backend de esa fila
 */
const ProductionOrderPiecesSection = ({ pieces, catalog, canEdit, errorsOf, onChange, onAdd, onRemove, onPasteConfirm }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [pasting, setPasting] = useState(false)
  const used = pieces.map((item) => item.piece)

  // Una pieza ya usada en otra fila no se ofrece de nuevo; la de esta fila sí, para que se vea su nombre
  const optionsFor = (row) => catalog.filter((option) => !used.includes(option.value) || option.value === row.piece)

  return (
    <>
      <View style={styles.head}>
        <View style={styles.headButton}>
          <Button
            variant="light"
            icon="clipboard"
            title="Insertar filas"
            disabled={!canEdit}
            onPress={() => setPasting(true)}
          />
        </View>
        <View style={styles.headButton}>
          <Button variant="add" icon="plus" title="Agregar fila" disabled={!canEdit} onPress={onAdd} />
        </View>
      </View>
      {!canEdit ? (
        <Text style={styles.note}>
          Las piezas se agregan y se quitan solo en el lote A. En este lote puedes cambiar las piezas y cantidades que ya
          vienen de la orden A.
        </Text>
      ) : null}

      {pieces.length === 0 ? <Text style={styles.empty}>Sin registros</Text> : null}
      {pieces.map((row, index) => (
        <View key={row.id} style={styles.card}>
          <SelectField
            icon="scissors"
            label="Pieza"
            options={optionsFor(row)}
            value={row.piece}
            onChange={(value) => onChange(row.id, { piece: value })}
            placeholder="Seleccione una pieza"
          />
          <View style={styles.cardRow}>
            <View style={styles.quantityBox}>
              <Text style={styles.quantityLabel}>CANTIDAD</Text>
              <TextInput
                value={String(row.quantity ?? '')}
                editable
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={theme.gray400}
                onChangeText={(text) => onChange(row.id, { quantity: onlyDigits(text) })}
                style={styles.quantityInput}
                selectTextOnFocus
              />
            </View>
            <Button
              variant="light"
              icon="trash-2"
              title=""
              disabled={!canEdit}
              style={styles.inlineAction}
              onPress={() => onRemove(row)}
            />
          </View>
          <ErrorList messages={errorsOf(index)} />
        </View>
      ))}

      {pieces.length ? (
        <View style={styles.totals}>
          <Total label="PIEZAS USADAS" value={pieces.length} />
          <Total label="TOTAL CANTIDADES" value={piecesTotal(pieces)} />
        </View>
      ) : null}

      <PasteSheet
        visible={pasting}
        catalog={catalog}
        onClose={() => setPasting(false)}
        onConfirm={(preview) => {
          onPasteConfirm(preview)
          setPasting(false)
        }}
      />
    </>
  )
}

export default ProductionOrderPiecesSection
