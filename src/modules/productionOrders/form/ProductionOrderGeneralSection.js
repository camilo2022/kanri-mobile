import { useState } from 'react'
import { Image, Modal, Pressable, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../../theme/ThemeContext'
import { font } from '../../../theme/fonts'
import InfoLine from '../../../components/InfoLine'
import { InputField, SelectField, SwitchField } from '../../../components/forms'
import { fieldErrorsOf } from './productionOrderFormModel'

/**
 * Datos generales de la orden: lo que la web muestra en InformationProductionOrder.js. La referencia, la marca y los
 * demás datos de la ficha solo se leen; lo editable es lugar, satélite, eficiencia, ancho, estado, bolsillo, tela,
 * color, observación y el PDF de trazos.
 */
const makeStyles = (t) => ({
  lot: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: t.blueAccent,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
  },
  lotLabel: { fontFamily: font.montserratBold, fontSize: 11, color: t.onBrand, opacity: 0.85 },
  lotValue: { fontFamily: font.montserratBold, fontSize: 15, color: t.onBrand },
  photos: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  photoBox: { flex: 1, gap: 6 },
  photoLabel: { fontFamily: font.inter, fontSize: 13, color: t.gray800 },
  photo: { width: '100%', height: 170, borderRadius: 12, borderWidth: 1, borderColor: t.border, backgroundColor: t.tertiaryBg },
  photoEmpty: { alignItems: 'center', justifyContent: 'center' },
  photoZoom: { position: 'absolute', top: 8, right: 8, width: 28, height: 28, borderRadius: 14, backgroundColor: t.overlay, alignItems: 'center', justifyContent: 'center' },
  zoomBackdrop: { flex: 1, backgroundColor: t.overlay, alignItems: 'center', justifyContent: 'center', padding: 16 },
  zoomImage: { width: '100%', height: '85%' },
  zoomClose: { position: 'absolute', top: 48, right: 20, width: 42, height: 42, borderRadius: 21, backgroundColor: t.glass, alignItems: 'center', justifyContent: 'center' },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  labelText: { fontFamily: font.inter, fontSize: 14, color: t.gray800 },
  trazos: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: t.gray400,
    borderRadius: 12,
    padding: 14,
    minHeight: 64,
    backgroundColor: t.isDark ? t.tertiaryBg : t.gray50,
  },
  trazosInvalid: { borderColor: t.danger },
  trazosText: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  trazosHint: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  feedbackText: { flexShrink: 1, fontFamily: font.inter, fontSize: 12, color: t.danger },
  group: { marginBottom: 16 },
})

const SATELLITE = 'SATELITE'

const PLACES = [
  { label: 'BLESS', value: 'BLESS' },
  { label: 'SATÉLITE', value: SATELLITE },
]

// Foto de la ficha (delantera o trasera), con toque para ampliarla; sin foto, un recuadro vacío
const SheetPhoto = ({ label, uri, onZoom }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.photoBox}>
      <Text style={styles.photoLabel}>{label}</Text>
      {uri ? (
        <Pressable onPress={() => onZoom(uri)} accessibilityRole="imagebutton" accessibilityLabel={`Ampliar ${label}`}>
          <Image source={{ uri }} style={styles.photo} resizeMode="contain" resizeMethod="resize" />
          <View style={styles.photoZoom}>
            <Feather name="zoom-in" size={14} color={theme.onBrand} />
          </View>
        </Pressable>
      ) : (
        <View style={[styles.photo, styles.photoEmpty]}>
          <Feather name="image" size={22} color={theme.gray400} />
        </View>
      )}
    </View>
  )
}

const ErrorText = ({ messages }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  if (!messages) return null
  return messages.map((message, index) => (
    <View key={index} style={styles.feedback}>
      <Feather name="alert-circle" size={13} color={theme.danger} />
      <Text style={styles.feedbackText}>{message}</Text>
    </View>
  ))
}

// Errores del PDF de trazos: el backend los devuelve como strokes_file.file (tipo, tamaño) o strokes (nombre)
const strokesErrorsOf = (errors) => fieldErrorsOf(errors, 'strokes_file.file', 'strokes', 'strokes_file')

const ProductionOrderGeneralSection = ({
  sheet,
  cut,
  general,
  errors,
  statuses,
  suppliers,
  fabrics,
  colors,
  onChange,
  onFabricChange,
  onPickStrokes,
  onRemoveStrokes,
  editing = false,
  existingStrokes = null,
}) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [zoomed, setZoomed] = useState(null)
  const product = sheet?.product
  const satellite = general.production_place === SATELLITE
  const strokesErrors = strokesErrorsOf(errors)
  const collection = sheet?.collection
    ? `${sheet.collection.name ?? ''} - ${sheet.collection.description ?? ''}`
    : null

  return (
    <>
      <View style={styles.lot}>
        <Text style={styles.lotLabel}>LOTE</Text>
        <Text style={styles.lotValue}>{cut || '-'}</Text>
      </View>

      <View style={styles.photos}>
        <SheetPhoto label="Foto Delantera" uri={sheet?.photo_d?.path} onZoom={setZoomed} />
        <SheetPhoto label="Foto Trasera" uri={sheet?.photo_t?.path} onZoom={setZoomed} />
      </View>
      <ErrorText messages={fieldErrorsOf(errors, 'photo_d.file')} />
      <ErrorText messages={fieldErrorsOf(errors, 'photo_t.file')} />

      <InfoLine first icon="hash" label="Referencia" value={product?.code} />
      <InfoLine icon="tag" label="Marca" value={product?.trademark?.name} />
      <InfoLine icon="layers" label="Grupo" value={product?.trademark?.group?.[0]?.name} />
      <InfoLine icon="scissors" label="Tipo de prenda" value={sheet?.garment_type?.name} />
      <InfoLine icon="grid" label="Categoría" value={product?.subcategory?.category?.[0]?.name} />
      <InfoLine icon="bookmark" label="Subcategoría" value={product?.subcategory?.name} />
      <InfoLine icon="folder" label="Colección" value={collection} />

      <View style={{ marginTop: 16 }}>
        <SelectField
          icon="map-pin"
          label="Lugar de producción"
          required
          options={PLACES}
          value={general.production_place}
          onChange={(value) => onChange('production_place', value)}
          errors={fieldErrorsOf(errors, 'production_place')}
        />

        {satellite ? (
          <SelectField
            icon="truck"
            label="Satélite"
            required
            options={suppliers}
            value={general.supplier_id || null}
            onChange={(value) => onChange('supplier_id', value)}
            errors={fieldErrorsOf(errors, 'supplier_id')}
            placeholder="Seleccione un proveedor"
          />
        ) : null}

        <InputField
          icon="percent"
          label="Eficiencia"
          required
          keyboardType="decimal-pad"
          value={String(general.efficiency ?? '')}
          onChangeText={(value) => onChange('efficiency', value)}
          errors={fieldErrorsOf(errors, 'efficiency')}
          placeholder={sheet?.efficiency ? `Sugerida: ${sheet.efficiency}` : 'Ingrese un número'}
        />

        <InputField
          icon="maximize-2"
          label="Ancho"
          required
          keyboardType="decimal-pad"
          value={String(general.width ?? '')}
          onChangeText={(value) => onChange('width', value)}
          errors={fieldErrorsOf(errors, 'width')}
          placeholder={sheet?.width ? `Sugerido: ${sheet.width}` : 'Ingrese un número'}
        />

        <SelectField
          icon="flag"
          label="Estado"
          required
          options={statuses}
          value={general.status}
          onChange={(value) => onChange('status', value)}
          errors={fieldErrorsOf(errors, 'status')}
          placeholder="Seleccione estado"
        />

        <SwitchField
          icon="package"
          label="¿Tela bolsillo?"
          value={general.pocket_fabric}
          onValueChange={(value) => onChange('pocket_fabric', value)}
          errors={fieldErrorsOf(errors, 'pocket_fabric')}
        />

        <SelectField
          icon="scissors"
          label="Tela"
          required
          options={fabrics}
          value={general.fabric_id}
          onChange={onFabricChange}
          errors={fieldErrorsOf(errors, 'fabric_id')}
          placeholder="Seleccione una tela"
        />

        <SelectField
          icon="droplet"
          label="Color"
          required
          options={colors}
          value={general.color_id}
          onChange={(value) => onChange('color_id', value)}
          errors={fieldErrorsOf(errors, 'color_id')}
          placeholder={general.fabric_id ? 'Seleccione un color' : 'Primero seleccione una tela'}
        />

        <InputField
          icon="message-square"
          label="Observación"
          upper
          multiline
          value={general.observation ?? ''}
          onChangeText={(value) => onChange('observation', value)}
          errors={fieldErrorsOf(errors, 'observation')}
          placeholder="Ingrese una observación"
          maxLength={1000}
        />

        <View style={styles.group}>
          <View style={styles.labelRow}>
            <Feather name="file-text" size={15} color={theme.gray700} />
            <Text style={styles.labelText}>Trazos (PDF)</Text>
            {editing ? null : <Text style={{ color: theme.danger }}>*</Text>}
          </View>
          {general.trazos ? (
            <View style={[styles.trazos, strokesErrors && styles.trazosInvalid]}>
              <Feather name="file-text" size={22} color={theme.danger} />
              <Text style={styles.trazosText} numberOfLines={2}>
                {general.trazos.name}
              </Text>
              <Pressable onPress={onRemoveStrokes} hitSlop={10} accessibilityLabel="Quitar archivo de trazos">
                <Feather name="x" size={18} color={theme.gray500} />
              </Pressable>
            </View>
          ) : (
            <Pressable onPress={onPickStrokes} style={[styles.trazos, strokesErrors && styles.trazosInvalid]}>
              <Feather name="upload-cloud" size={22} color={theme.gray500} />
              <Text style={styles.trazosHint}>
                {editing && existingStrokes
                  ? `Conservas el PDF actual (${existingStrokes}). Toca para reemplazarlo.`
                  : `Toca para elegir el PDF de trazos. Su nombre debe ser ${product?.code ?? 'REFERENCIA'}-${cut || 'LOTE'}.pdf`}
              </Text>
            </Pressable>
          )}
          <ErrorText messages={strokesErrors} />
        </View>
      </View>

      {/* Ampliar la foto (la lupa de la web) */}
      <Modal visible={!!zoomed} transparent animationType="fade" onRequestClose={() => setZoomed(null)}>
        <Pressable style={styles.zoomBackdrop} onPress={() => setZoomed(null)}>
          {zoomed ? <Image source={{ uri: zoomed }} style={styles.zoomImage} resizeMode="contain" resizeMethod="resize" /> : null}
          <Pressable style={styles.zoomClose} onPress={() => setZoomed(null)} hitSlop={10} accessibilityLabel="Cerrar foto">
            <Feather name="x" size={22} color={theme.onBrand} />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  )
}

export default ProductionOrderGeneralSection
