import { useState } from 'react'
import { Image, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import Feather from '@expo/vector-icons/Feather'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import ActionSheet from '../../components/ActionSheet'
import { useToast } from '../../context/ToastContext'
import StatusPill from '../../components/StatusPill'
import StatusBadge from './StatusBadge'
import PickerSheet from './PickerSheet'
import {
  PROCESS_STATUS_OPTIONS,
  STATUS,
  applyProcessStatus,
  applyStatus,
  applyTypology,
  fieldErrors,
  isLocked,
  isProcessLocked,
  isReferenceLocked,
  processErrors,
  sheetReference,
  statusLabel,
  statusOptionsFor,
  statusTone,
} from './sheetModel'

/**
 * Tarjeta de una ficha técnica en la lista (una fila de la tabla de la web), ordenada en tres bloques:
 *  - Encabezado: ícono de fotos (al tocarlo se elige ver la foto delantera o la trasera), referencia, observación y
 *    estado de la ficha.
 *  - Datos: tabla de "Tipo de prenda / Tono de lavado / Tipo de bota", cada valor con su nombre.
 *  - Procesos: tabla Proceso · Tipología · Estado (el color de la etiqueta es el estado, como en la web).
 * `pending` y `hasErrors` muestran si la ficha tiene cambios sin guardar o errores del último guardado. Al tocar la
 * tarjeta se abren sus acciones.
 *
 * Código, referencia y observación son campos de texto en la propia tarjeta; los insumos se eligen en su tabla. Un campo
 * con error se resalta en rojo con su mensaje. Ya no hay que abrir otra pantalla para editar.
 *
 * Si la ficha se puede editar (`onChange` y no está aprobada ni cancelada), todo se cambia desde aquí mismo, sin abrir el
 * editor: tipo de prenda, tono, bota, estado de la ficha, tipología y estado de cada proceso, y las fotos. Cada valor
 * editable lleva una flechita; al tocarlo se abre la lista para elegir. Los cambios quedan como "sin guardar".
 *
 * @param {Function} [onChange] - (current => nueva ficha) como el de SheetEditor; sin él la tarjeta es de solo lectura
 * @param {Object} [error] - Errores del último guardado fallido de esta ficha: se listan arriba y se marcan junto a cada campo
 * @param {Object} [original] - Versión guardada de la ficha (de ahí salen los estados que se pueden elegir)
 */
const makeStyles = (t) => ({
  card: { gap: 12, backgroundColor: t.surface, borderRadius: radius.card, padding: 12, borderWidth: 1, borderColor: t.surface, ...cardShadow },
  cardPending: { borderColor: t.blue },
  cardError: { borderColor: t.danger },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  leftover: { fontFamily: font.inter, fontSize: 12, color: t.danger },
  rowInvalid: { backgroundColor: t.dangerSoft },
  fieldError: { fontFamily: font.inter, fontSize: 11, color: t.danger, paddingHorizontal: 10, paddingBottom: 6, backgroundColor: t.dangerSoft },
  photoInvalid: { borderWidth: 2, borderColor: t.danger },
  photoButton: { width: 52, height: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  headBody: { flex: 1, gap: 3 },
  reference: { fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  code: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  headSide: { alignItems: 'flex-end', gap: 8 },
  flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  table: { borderRadius: radius.input, borderWidth: 1, borderColor: t.border, overflow: 'hidden' },
  tableHead: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6, paddingHorizontal: 10, backgroundColor: t.tertiaryBg },
  th: { fontFamily: font.interSemi, fontSize: 10, letterSpacing: 0.5, color: t.gray500, textTransform: 'uppercase' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, paddingHorizontal: 10, borderTopWidth: 1, borderTopColor: t.border },
  rowFirst: { borderTopWidth: 0 },
  rowLabel: { width: 104, fontFamily: font.interSemi, fontSize: 12, color: t.gray500 },
  rowValue: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.gray800 },
  empty: { color: t.gray400 },
  colProcess: { flex: 1.1 },
  colTypology: { flex: 1.2 },
  colStatus: { width: 112, alignItems: 'center' },
  pick: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pickText: { flexShrink: 1 },
  lockNote: { fontFamily: font.inter, fontSize: 11, color: t.textMuted, paddingHorizontal: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: t.border },
  processName: { fontFamily: font.interSemi, fontSize: 13, color: t.gray800 },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', alignItems: 'center', justifyContent: 'center' },
  viewerImage: { width: '100%', height: '80%' },
  viewerClose: { position: 'absolute', top: 48, right: 20, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.18)' },
  viewerTitle: { position: 'absolute', top: 58, left: 20, fontFamily: font.montserratBold, fontSize: 15, color: '#fff' },
})

const MAX_BYTES = 2048 * 1024 // el backend acepta máximo 2 MB por foto
const NONE = '__none'

const SheetCard = ({ sheet, original, error, catalogs, canEdit, onChange, pending = false, hasErrors = false, onPress }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [menu, setMenu] = useState(false)
  const toast = useToast()
  const [viewing, setViewing] = useState(null) // { title, uri }
  const [picker, setPicker] = useState(null) // { title, subtitle, icon, options: [{ id, name }], onSelect }
  const label = (options, id) => options.find((item) => item.value === id)?.data?.name
  const front = sheet.photo_d?.path ?? sheet.photo_d?.uri
  const back = sheet.photo_t?.path ?? sheet.photo_t?.uri
  const referenceLocked = isReferenceLocked(sheet, original)
  const setText = (apply) => (text) => onChange((current) => apply(current, text))
  // Filas de la tabla de datos: texto (Código, Referencia, Observación) o lista (prenda, tono, bota)
  const rows = [
    {
      kind: 'text',
      label: 'Código',
      value: sheet.code,
      errors: fieldErrors(error, 'code'),
      locked: referenceLocked,
      upper: true,
      placeholder: pending ? 'Se asigna al salir de Pendiente' : 'Código',
      onText: setText((current, text) => ({ ...current, code: text })),
    },
    {
      kind: 'text',
      label: 'Referencia',
      value: sheet.product?.code,
      errors: [...fieldErrors(error, 'product.code'), ...fieldErrors(error, 'product.trademark_id')],
      locked: referenceLocked,
      upper: true,
      placeholder: 'Referencia',
      onText: setText((current, text) => ({ ...current, product: { ...current.product, code: text } })),
    },
    {
      kind: 'select',
      label: 'Tipo de prenda',
      field: 'garment_type_id',
      options: catalogs.garmentTypes,
      icon: 'scissors',
      value: label(catalogs.garmentTypes, sheet.garment_type_id) ?? sheet.garment_type?.name,
    },
    { kind: 'select', label: 'Tono de lavado', field: 'wash_tone_id', options: catalogs.washTones, icon: 'droplet', value: label(catalogs.washTones, sheet.wash_tone_id) ?? sheet.wash_tone?.name },
    { kind: 'select', label: 'Tipo de bota', field: 'boot_type_id', options: catalogs.bootTypes, icon: 'layers', value: label(catalogs.bootTypes, sheet.boot_type_id) ?? sheet.boot_type?.name },
    { kind: 'photo', label: 'Foto delantera', value: front ? 'Cargada' : null, errors: fieldErrors(error, 'photo_d') },
    { kind: 'photo', label: 'Foto trasera', value: back ? 'Cargada' : null, errors: fieldErrors(error, 'photo_t') },
    {
      kind: 'text',
      label: 'Observación',
      value: sheet.observation,
      errors: fieldErrors(error, 'observation'),
      maxLength: 255,
      placeholder: 'Opcional',
      onText: setText((current, text) => ({ ...current, observation: text })),
    },
  ].map((row) => ({ ...row, errors: row.kind === 'select' ? fieldErrors(error, row.field) : row.errors }))
  const setSupply = (typeId, option) => onChange((current) => ({ ...current, supplies: { ...current.supplies, [typeId]: option?.data } }))
  const editable = canEdit && !isLocked(sheet)
  const inline = editable && !!onChange
  // Errores que no son de ningún campo visible de la tarjeta (se muestran como texto rojo, no como un bloque)
  const KNOWN = ['code', 'product.code', 'product.trademark_id', 'observation', 'garment_type_id', 'wash_tone_id', 'boot_type_id', 'photo_d', 'photo_t', 'supply.', 'technical_sheet_details.']
  const leftover = Object.entries(error?.errors ?? {})
    .filter(([key]) => !KNOWN.some((known) => key === known || key.startsWith(known.endsWith('.') ? known : `${known}.`)))
    .flatMap(([key, messages]) => [].concat(messages).map((message) => ({ label: error.attributes?.[key] ?? key, message: String(message).trim() })))
  const photoInvalid = fieldErrors(error, 'photo_d').length + fieldErrors(error, 'photo_t').length > 0
  const processesLocked = isProcessLocked(sheet)

  // Foto nueva (galería o cámara): se guarda como { local, uri, mimeType, original } y se renombra al guardar la ficha
  const receive = (field, result) => {
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    if (asset.fileSize && asset.fileSize > MAX_BYTES) {
      toast.error('La foto pesa más de 2 MB. Elige una más liviana.')
      return
    }
    onChange((current) => ({ ...current, [field]: { local: true, uri: asset.uri, mimeType: asset.mimeType, original: current[field]?.local ? current[field].original : current[field] } }))
  }
  const fromGallery = async (field) => receive(field, await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 }))
  const fromCamera = async (field) => {
    const permission = await ImagePicker.requestCameraPermissionsAsync()
    if (!permission.granted) {
      toast.warning('Se necesita permiso para usar la cámara')
      return
    }
    receive(field, await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.6 }))
  }
  const closeAnd = (action) => () => {
    setMenu(false)
    action()
  }
  const show = (title, uri) => {
    setMenu(false)
    if (uri) setViewing({ title, uri })
  }

  const photoActions = [
    { icon: 'eye', label: 'Ver foto delantera', disabled: !front, onPress: () => show('Foto delantera', front) },
    { icon: 'eye', label: 'Ver foto trasera', disabled: !back, onPress: () => show('Foto trasera', back) },
    ...(inline
      ? [
          { icon: 'upload', label: front ? 'Cambiar foto delantera' : 'Subir foto delantera', onPress: closeAnd(() => fromGallery('photo_d')) },
          { icon: 'upload', label: back ? 'Cambiar foto trasera' : 'Subir foto trasera', onPress: closeAnd(() => fromGallery('photo_t')) },
          ...(Platform.OS !== 'web'
            ? [
                { icon: 'camera', label: 'Tomar foto delantera', onPress: closeAnd(() => fromCamera('photo_d')) },
                { icon: 'camera', label: 'Tomar foto trasera', onPress: closeAnd(() => fromCamera('photo_t')) },
              ]
            : []),
        ]
      : []),
  ]

  const choose = ({ title, subtitle, icon, options, clearLabel, onSelect }) =>
    setPicker({
      title,
      subtitle,
      icon,
      options: [...(clearLabel ? [{ id: NONE, name: clearLabel }] : []), ...options.map((option) => ({ id: option.value, name: option.label, option }))],
      onSelect,
    })

  const statusOptions = statusOptionsFor(original ?? sheet)
  const changeStatus = () => {
    if (!inline || statusOptions.length === 0) return
    choose({
      title: 'Estado de la ficha',
      subtitle: sheetReference(sheet),
      icon: 'flag',
      options: statusOptions,
      onSelect: (item) => onChange((current) => applyStatus(current, item.id)),
    })
  }

  // Valor que se puede tocar para cambiar: con flechita cuando la tarjeta es editable
  const pick = (children, onPress, disabled = false) =>
    inline && !disabled ? (
      <Pressable style={styles.pick} onPress={onPress} hitSlop={6}>
        {children}
        <Feather name="chevron-down" size={14} color={theme.gray500} />
      </Pressable>
    ) : (
      children
    )

  return (
    <>
      <Pressable
        style={[styles.card, pending && styles.cardPending, hasErrors && styles.cardError]}
        onPress={onPress}
        accessibilityLabel={`${editable ? 'Editar' : 'Consultar'} ficha ${sheetReference(sheet)}`}
      >
        <View style={styles.head}>
          <Pressable style={[styles.photoButton, photoInvalid && styles.photoInvalid]} onPress={() => setMenu(true)} accessibilityLabel="Ver fotos de la ficha">
            <Feather name="image" size={22} color={theme.navyText} />
          </Pressable>
          <View style={styles.headBody}>
            <Text style={styles.reference} numberOfLines={1}>
              {sheetReference(sheet) || 'Sin referencia'}
            </Text>
            {sheet.code && sheet.product?.code ? <Text style={styles.code}>Código {sheet.code}</Text> : null}
            {sheet.observation ? (
              <Text style={styles.code} numberOfLines={1}>
                {sheet.observation}
              </Text>
            ) : null}
          </View>
          <View style={styles.headSide}>
            {pick(<StatusBadge status={sheet.status} />, changeStatus, statusOptions.length === 0)}
            {onPress ? <Feather name="more-vertical" size={18} color={theme.gray400} /> : null}
          </View>
        </View>

        {pending || hasErrors ? (
          <View style={styles.flags}>
            {pending ? <StatusPill label={String(sheet.id).startsWith('temp-') ? 'Nueva sin guardar' : 'Sin guardar'} tone="info" /> : null}
            {hasErrors ? <StatusPill label="Con errores" tone="danger" /> : null}
          </View>
        ) : null}

        {leftover.map((item, index) => (
          <Text key={index} style={styles.leftover}>
            {item.label}: {item.message}
          </Text>
        ))}

        <View style={styles.table}>
          {rows.map((item, index) => {
            const invalid = item.errors.length > 0
            return (
              <View key={item.label}>
                <View style={[styles.row, index === 0 && styles.rowFirst, invalid && styles.rowInvalid]}>
                  <Text style={styles.rowLabel}>{item.label}</Text>
                  {item.kind === 'text' ? (
                    inline && !item.locked ? (
                      <TextInput
                        value={item.value ?? ''}
                        onChangeText={(text) => item.onText(item.upper ? text.toUpperCase() : text)}
                        placeholder={item.placeholder}
                        placeholderTextColor={theme.gray400}
                        autoCapitalize={item.upper ? 'characters' : 'none'}
                        autoCorrect={false}
                        maxLength={item.maxLength}
                        style={[styles.input, invalid && styles.inputInvalid]}
                      />
                    ) : (
                      <Text style={[styles.rowValue, !item.value && styles.empty]} numberOfLines={2}>
                        {item.value || 'Sin definir'}
                      </Text>
                    )
                  ) : (
                    pick(
                      <Text style={[styles.rowValue, styles.pickText, !item.value && styles.empty]} numberOfLines={2}>
                        {item.value || 'Sin definir'}
                      </Text>,
                      () =>
                        item.kind === 'photo'
                          ? setMenu(true)
                          : choose({
                              title: item.label,
                              subtitle: sheetReference(sheet),
                              icon: item.icon,
                              options: item.options,
                              onSelect: (option) => onChange((current) => ({ ...current, [item.field]: option.id })),
                            }),
                    )
                  )}
                </View>
                {item.errors.map((message, position) => (
                  <Text key={position} style={styles.fieldError}>
                    {message}
                  </Text>
                ))}
              </View>
            )
          })}
          {inline && referenceLocked ? <Text style={styles.lockNote}>Para editar código y referencia primero cambia el estado de la ficha.</Text> : null}
        </View>

        {catalogs.supplyTypes.length ? (
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={styles.th}>Insumos</Text>
            </View>
            {catalogs.supplyTypes.map((type) => {
              const supply = sheet.supplies[type.id]
              const errors = fieldErrors(error, `supply.${type.id}`)
              const value = supply ? `${supply.name ?? 'N/A'} - ${supply.description ?? 'N/A'}` : null
              return (
                <View key={type.id}>
                  <View style={[styles.row, errors.length > 0 && styles.rowInvalid]}>
                    <Text style={styles.rowLabel}>{type.name}</Text>
                    {pick(
                      <Text style={[styles.rowValue, styles.pickText, !value && styles.empty]} numberOfLines={2}>
                        {value || 'Sin definir'}
                      </Text>,
                      () =>
                        choose({
                          title: type.name,
                          subtitle: sheetReference(sheet),
                          icon: 'package',
                          options: catalogs.supplies[type.id] ?? [],
                          onSelect: (option) => setSupply(type.id, option.option),
                        }),
                    )}
                  </View>
                  {errors.map((message, index) => (
                    <Text key={index} style={styles.fieldError}>
                      {message}
                    </Text>
                  ))}
                </View>
              )
            })}
          </View>
        ) : null}

        {catalogs.processes.length ? (
          <View style={styles.table}>
            <View style={styles.tableHead}>
              <Text style={[styles.th, styles.colProcess]}>Proceso</Text>
              <Text style={[styles.th, styles.colTypology]}>Tipología</Text>
              <Text style={[styles.th, styles.colStatus, { textAlign: 'center' }]}>Estado</Text>
            </View>
            {catalogs.processes.map((process) => {
              const detail = sheet.technical_sheet_details[process.id]
              const typology = detail?.typology?.[0]?.name
              // Un proceso aprobado no se toca, ni ninguno con la ficha en Pendiente (mismas reglas del editor)
              const locked = processesLocked || detail?.status === STATUS.APPROVED
              const typologyOptions = catalogs.typologies.filter((item) => item.processes.includes(process.id))
              return (
                <View key={process.id}>
                  <View style={[styles.row, processErrors(sheet, error, process.id).length > 0 && styles.rowInvalid]}>
                    <Text style={[styles.processName, styles.colProcess]} numberOfLines={2}>
                      {process.name}
                    </Text>
                    <View style={styles.colTypology}>
                      {pick(
                        <Text style={[styles.rowValue, styles.pickText, !typology && styles.empty]} numberOfLines={2}>
                          {typology || '—'}
                        </Text>,
                        () =>
                          choose({
                            title: `Tipología · ${process.name}`,
                            subtitle: sheetReference(sheet),
                            icon: 'list',
                            options: typologyOptions,
                            clearLabel: 'Sin tipología',
                            onSelect: (item) => onChange((current) => applyTypology(current, process, item.id === NONE ? null : item.option)),
                          }),
                        locked || typologyOptions.length === 0,
                      )}
                    </View>
                    <View style={styles.colStatus}>
                      {pick(
                        <StatusPill label={statusLabel(detail?.status)} tone={statusTone(detail?.status)} />,
                        () =>
                          choose({
                            title: `Estado · ${process.name}`,
                            subtitle: sheetReference(sheet),
                            icon: 'flag',
                            options: PROCESS_STATUS_OPTIONS,
                            onSelect: (item) => onChange((current) => applyProcessStatus(current, process, item.id, catalogs.processes)),
                          }),
                        locked,
                      )}
                    </View>
                  </View>
                  {processErrors(sheet, error, process.id).map((message, index) => (
                    <Text key={index} style={styles.fieldError}>
                      {message}
                    </Text>
                  ))}
                </View>
              )
            })}
            {inline && processesLocked ? <Text style={styles.lockNote}>Con la ficha en Pendiente los procesos no se editan: primero cambia el estado de la ficha.</Text> : null}
          </View>
        ) : null}
      </Pressable>
      {picker ? (
        <PickerSheet
          visible
          onClose={() => setPicker(null)}
          title={picker.title}
          subtitle={picker.subtitle}
          icon={picker.icon}
          options={picker.options}
          onSelect={(item) => {
            setPicker(null)
            picker.onSelect(item)
          }}
        />
      ) : null}
      {menu ? <ActionSheet visible onClose={() => setMenu(false)} title={sheetReference(sheet) || 'Ficha técnica'} subtitle="Fotos de la ficha" actions={photoActions} /> : null}
      {viewing ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setViewing(null)} statusBarTranslucent>
          <Pressable style={styles.viewer} onPress={() => setViewing(null)}>
            <Image source={{ uri: viewing.uri }} style={styles.viewerImage} resizeMode="contain" resizeMethod="resize" />
            <Text style={styles.viewerTitle}>{viewing.title}</Text>
            <View style={styles.viewerClose}>
              <Feather name="x" size={22} color="#fff" />
            </View>
          </Pressable>
        </Modal>
      ) : null}
    </>
  )
}

export default SheetCard
