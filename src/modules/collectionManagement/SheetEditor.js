import { useState } from 'react'
import { Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { withCurrentOption } from '../../utils/currentOption'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { cardShadow, radius } from '../../theme/layout'
import CollectionManagementService from '../../services/collectionManagement.service'
import { FieldLabel, InputField, SelectField } from '../../components/forms'
import StatusPill from '../../components/StatusPill'
import PhotoField from './PhotoField'
import StatusBadge from './StatusBadge'
import {
  PROCESS_STATUS_OPTIONS,
  STATUS,
  applyLocation,
  applyProcessStatus,
  applyStatus,
  applyTypology,
  changedFields,
  fieldErrors,
  isNewSheet,
  isProcessLocked,
  isReferenceLocked,
  processErrors,
  statusLabel,
  statusOptionsFor,
  statusTone,
} from './sheetModel'

/**
 * Campos de una ficha técnica (la fila completa de la tabla de la web) en tarjetas por sección: ubicación, datos
 * generales, fotos, insumos y procesos. No guarda ni navega: recibe la ficha y avisa cada cambio con `onChange`.
 * La pantalla que lo usa pone el pie "Guardar" y el aviso de cambios sin guardar.
 */
const makeStyles = (t) => ({
  card: { backgroundColor: t.surface, borderRadius: radius.card, padding: 16, marginBottom: 14, ...cardShadow },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  cardTitle: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14 },
  heroIcon: { width: 46, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: t.infoSoft },
  heroTitle: { fontFamily: font.montserratBold, fontSize: 18, color: t.textEmphasis },
  heroPath: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  lockNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.tertiaryBg, borderRadius: 12, padding: 12, marginBottom: 14 },
  lockText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  errorBox: { backgroundColor: t.dangerSoft, borderRadius: 12, padding: 12, marginBottom: 14, gap: 6 },
  errorTitle: { fontFamily: font.montserratBold, fontSize: 13, color: t.dangerDark },
  errorLine: { fontFamily: font.inter, fontSize: 12, color: t.dangerDark },
  readGroup: { marginBottom: 16 },
  readValue: { fontFamily: font.montserrat, fontSize: 15, color: t.textEmphasis, paddingVertical: 4 },
  process: { borderWidth: 1, borderColor: t.border, borderRadius: 12, padding: 12, marginBottom: 12 },
  processHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 },
  processName: { flex: 1, fontFamily: font.montserratBold, fontSize: 14, color: t.textEmphasis },
  processError: { fontFamily: font.inter, fontSize: 12, color: t.danger, marginBottom: 6 },
  lockHint: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginBottom: 10 },
  emptyNote: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  emptyText: { flex: 1, fontFamily: font.inter, fontSize: 13, color: t.textMuted },
  pendingNote: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: t.infoSoft, borderRadius: 12, padding: 12, marginBottom: 14 },
})

const ReadField = ({ label, value, icon }) => {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.readGroup}>
      <FieldLabel icon={icon} label={label} />
      <Text style={styles.readValue}>{value || '—'}</Text>
    </View>
  )
}

// `modified`: la sección tiene cambios sin guardar (en la web la celda modificada se resalta)
const Section = ({ icon, title, modified, children }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <Feather name={icon} size={16} color={theme.navyText} />
        <Text style={styles.cardTitle}>{title}</Text>
        {modified ? <StatusPill label="Modificado" tone="info" /> : null}
      </View>
      {children}
    </View>
  )
}

const SheetEditor = ({ sheet, original, error, catalogs, readOnly, canReassign = !readOnly, unsaved = false, onChange }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const confirm = useConfirm()
  const toast = useToast()
  const trademark = sheet.product?.trademark
  const subcategory = sheet.product?.subcategory
  const category = subcategory?.category?.[0]
  const [moveCategory, setMoveCategory] = useState(category?.id ?? null)
  const [moveOptions, setMoveOptions] = useState(null)
  const isNew = isNewSheet(sheet)
  const pending = sheet.status === STATUS.PENDING
  // Reglas de bloqueo de la web: Código/Referencia (aprobada o en revisión sin cambiarle el estado) y procesos
  // (con la ficha en Pendiente primero hay que cambiar su estado)
  const referenceLocked = isReferenceLocked(sheet, original)
  // En una ficha nueva (siempre empieza en Pendiente) sí se eligen estado y tipología de cada proceso
  const processesLocked = !isNew && isProcessLocked(sheet)
  const processes = catalogs.processes
  // Los estados posibles salen de la ficha guardada: así un Cancelado elegido por error se puede deshacer antes de guardar
  const statusOptions = statusOptionsFor(original ?? sheet)

  const set = (patch) => onChange((current) => ({ ...current, ...patch }))
  const setProduct = (patch) => onChange((current) => ({ ...current, product: { ...current.product, ...patch } }))
  const err = (field) => fieldErrors(error, field)
  // Un catálogo desactivado que la ficha ya tenía se sigue viendo y se conserva (el backend lo acepta si no cambia)
  const withSaved = (options, relation) => {
    const saved = original?.[relation]
    return withCurrentOption(options, saved ? { id: saved.id, name: `${saved.settings?.code ?? 'N/A'} - ${saved.name ?? 'N/A'}` } : null)
  }
  const garmentTypes = withSaved(catalogs.garmentTypes, 'garment_type')
  const washTones = withSaved(catalogs.washTones, 'wash_tone')
  const bootTypes = withSaved(catalogs.bootTypes, 'boot_type')
  const supplyOptions = (typeId) => {
    const saved = original?.supplies?.[typeId]
    return withCurrentOption(catalogs.supplies[typeId] ?? [], saved ? { id: saved.id, name: `${saved.name ?? 'N/A'} - ${saved.description ?? 'N/A'}` } : null)
  }
  const optionLabel = (options, id) => options.find((item) => item.value === id)?.label
  // Contra la versión guardada (en una ficha nueva no hay con qué comparar)
  const changed = (fields) => !isNew && changedFields(sheet, original, fields)
  const locationChanged = !isNew && original && sheet.product?.subcategory_id !== original.product?.subcategory_id

  const setSupply = (typeId, supplyId) => {
    const option = catalogs.supplies[typeId]?.find((item) => item.value === supplyId)
    // El insumo guardado puede estar desactivado y no venir en el catálogo: se conserva el de la ficha
    const saved = original?.supplies?.[typeId]
    onChange((current) => ({ ...current, supplies: { ...current.supplies, [typeId]: option?.data ?? (saved?.id === supplyId ? saved : undefined) } }))
  }

  const chooseMoveCategory = async (categoryId) => {
    setMoveCategory(categoryId)
    setMoveOptions(null)
    try {
      const response = await CollectionManagementService.subcategories(categoryId)
      setMoveOptions((response.data?.subcategories ?? []).map((item) => ({ label: item.name, value: item.id, data: item })))
    } catch (failure) {
      toast.error(failure?.error?.message ?? 'No se pudieron cargar las subcategorías')
    }
  }

  // El modal "Reasignar" de la web: cambiar la ficha de categoría/subcategoría pide confirmación
  const moveToSubcategory = async (subcategoryId) => {
    const target = moveOptions?.find((item) => item.value === subcategoryId)?.data
    const targetCategory = catalogs.categories.find((item) => item.id === moveCategory)
    if (!target || !targetCategory) return
    const ok = await confirm({
      icon: 'warning',
      title: 'Reasignar ficha',
      message: 'La información seleccionada es importante y puede afectar la asociación actual de la ficha técnica.',
      question: '¿Deseas continuar?',
      confirmText: 'Sí, reasignar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    onChange((current) => applyLocation(current, targetCategory, target))
    toast.success('Ficha reasignada correctamente')
  }

  return (
    <>
      <View style={styles.card}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Feather name="file-text" size={22} color={theme.navyText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle} numberOfLines={1}>
              {isNew ? 'Crear ficha técnica' : sheet.product?.code || sheet.code || 'Ficha técnica'}
            </Text>
            <Text style={styles.heroPath} numberOfLines={2}>
              {[sheet.collection?.name ? `${sheet.collection.name} - ${sheet.collection.description ?? ''}` : null, trademark?.name, category?.name, subcategory?.name].filter(Boolean).join('  ›  ')}
            </Text>
          </View>
          <StatusBadge status={sheet.status} />
        </View>

        {readOnly ? (
          <View style={styles.lockNote}>
            <Feather name="lock" size={16} color={theme.gray500} />
            <Text style={styles.lockText}>Esta ficha solo se puede consultar (está aprobada o cancelada, o no tienes permiso para guardar).</Text>
          </View>
        ) : null}

        {unsaved ? (
          <View style={styles.pendingNote}>
            <Feather name="edit-3" size={16} color={theme.navyText} />
            <Text style={styles.lockText}>
              {isNew ? 'Ficha nueva sin guardar.' : 'Esta ficha tiene cambios sin guardar.'} Se guardan aquí o desde «Guardar cambios» en la colección.
            </Text>
          </View>
        ) : null}

        {readOnly || statusOptions.length === 0 ? (
          <ReadField icon="flag" label="Estado" value={statusLabel(sheet.status)} />
        ) : (
          <SelectField
            icon="flag"
            label="Estado"
            required
            value={sheet.status}
            onChange={(value) => onChange((current) => applyStatus(current, value))}
            options={statusOptions}
            tone={statusTone}
            errors={err('status')}
          />
        )}
      </View>

      <Section icon="map-pin" title="Ubicación" modified={locationChanged}>
        <ReadField icon="layers" label="Colección" value={sheet.collection?.name ? `${sheet.collection.name} - ${sheet.collection.description ?? ''}` : null} />
        <ReadField icon="bookmark" label="Marca" value={trademark?.name} />
        {!canReassign ? (
          <>
            <ReadField icon="folder" label="Categoría" value={category?.name} />
            <ReadField icon="folder" label="Subcategoría" value={subcategory?.name} />
          </>
        ) : (
          <>
            <SelectField
              icon="folder"
              label="Categoría"
              value={moveCategory}
              onChange={chooseMoveCategory}
              options={catalogs.categories.map((item) => ({ label: item.name, value: item.id }))}
            />
            <SelectField
              icon="folder"
              label="Subcategoría"
              value={moveCategory === category?.id ? subcategory?.id : null}
              onChange={moveToSubcategory}
              options={moveOptions ?? (moveCategory === category?.id && subcategory ? [{ label: subcategory.name, value: subcategory.id }] : [])}
              placeholder={moveOptions ? 'Seleccione...' : 'Elige una categoría'}
              errors={err('product.subcategory_id')}
            />
          </>
        )}
      </Section>

      <Section
        icon="info"
        title="Datos generales"
        modified={changed(['code', 'garment_type_id', 'wash_tone_id', 'boot_type_id', 'observation']) || (!isNew && sheet.product?.code !== original?.product?.code)}
      >
        {readOnly ? (
          <>
            <ReadField icon="hash" label="Código" value={sheet.code} />
            <ReadField icon="tag" label="Referencia" value={sheet.product?.code} />
            <ReadField icon="scissors" label="Tipo de prenda" value={optionLabel(garmentTypes, sheet.garment_type_id)} />
            <ReadField icon="droplet" label="Tono" value={optionLabel(washTones, sheet.wash_tone_id)} />
            <ReadField icon="layers" label="Tipo de bota" value={optionLabel(bootTypes, sheet.boot_type_id)} />
            <ReadField icon="message-square" label="Observación" value={sheet.observation} />
          </>
        ) : (
          <>
            {referenceLocked ? (
              <>
                <ReadField icon="hash" label="Código" value={sheet.code} />
                <ReadField icon="tag" label="Referencia" value={sheet.product?.code} />
                <Text style={styles.lockHint}>
                  {sheet.status === STATUS.CANCELLED
                    ? 'Código y referencia no se editan en una ficha cancelada.'
                    : 'Para editar código y referencia primero cambia el estado de la ficha.'}
                </Text>
                {err('code').concat(err('product.code'), err('product.trademark_id')).map((message, index) => (
                  <Text key={index} style={styles.processError}>
                    {message}
                  </Text>
                ))}
              </>
            ) : (
              <>
                <InputField
                  icon="hash"
                  label="Código"
                  required={!pending}
                  upper
                  value={sheet.code}
                  onChangeText={(text) => set({ code: text })}
                  errors={err('code')}
                  placeholder={pending ? 'Se asigna al salir de Pendiente' : 'Código de la ficha'}
                />
                <InputField
                  icon="tag"
                  label="Referencia"
                  required
                  upper
                  value={sheet.product?.code}
                  onChangeText={(text) => setProduct({ code: text })}
                  errors={err('product.code').concat(err('product.trademark_id'))}
                  placeholder={pending ? `${trademark?.settings?.code ?? 'MARCA'}-000000` : 'Referencia del producto'}
                />
              </>
            )}
            <SelectField
              icon="scissors"
              label="Tipo de prenda"
              required
              value={sheet.garment_type_id}
              onChange={(value) => set({ garment_type_id: value })}
              options={garmentTypes}
              errors={err('garment_type_id')}
            />
            <SelectField
              icon="droplet"
              label="Tono"
              required
              value={sheet.wash_tone_id}
              onChange={(value) => set({ wash_tone_id: value })}
              options={washTones}
              errors={err('wash_tone_id')}
            />
            <SelectField
              icon="layers"
              label="Tipo de bota"
              required
              value={sheet.boot_type_id}
              onChange={(value) => set({ boot_type_id: value })}
              options={bootTypes}
              errors={err('boot_type_id')}
            />
            <InputField
              icon="message-square"
              label="Observación"
              value={sheet.observation}
              onChangeText={(text) => set({ observation: text })}
              maxLength={255}
              multiline
              errors={err('observation')}
              placeholder="Observación (opcional)"
            />
          </>
        )}
      </Section>

      <Section icon="image" title="Fotos" modified={changed(['photo_d', 'photo_t'])}>
        <PhotoField label="Foto delantera" photo={sheet.photo_d} disabled={readOnly} onChange={(photo) => set({ photo_d: photo })} errors={err('photo_d')} />
        <PhotoField label="Foto trasera" photo={sheet.photo_t} disabled={readOnly} onChange={(photo) => set({ photo_t: photo })} errors={err('photo_t')} />
      </Section>

      {catalogs.supplyTypes.length === 0 ? (
        <Section icon="package" title="Insumos">
          <View style={styles.emptyNote}>
            <Feather name="alert-circle" size={16} color={theme.gray500} />
            <Text style={styles.emptyText}>No hay tipos de insumo registrados.</Text>
          </View>
        </Section>
      ) : (
        <Section icon="package" title="Insumos" modified={changed(['supplies'])}>
          {catalogs.supplyTypes.map((type) =>
            readOnly ? (
              <ReadField
                key={type.id}
                icon="package"
                label={type.name}
                value={sheet.supplies[type.id] ? `${sheet.supplies[type.id].name ?? 'N/A'} - ${sheet.supplies[type.id].description ?? 'N/A'}` : null}
              />
            ) : (
              <SelectField
                key={type.id}
                icon="package"
                label={type.name}
                required
                value={sheet.supplies[type.id]?.id ?? null}
                onChange={(value) => setSupply(type.id, value)}
                options={supplyOptions(type.id)}
                errors={err(`supply.${type.id}`)}
              />
            ),
          )}
        </Section>
      )}

      <Section icon="git-branch" title="Procesos" modified={changed(['technical_sheet_details'])}>
        {!readOnly && pending && !isNew ? (
          <Text style={styles.lockHint}>Con la ficha en Pendiente los procesos no se editan: primero cambia el estado de la ficha.</Text>
        ) : null}
        {processes.map((process) => {
          const detail = sheet.technical_sheet_details[process.id]
          // Un proceso aprobado no se toca, ni ninguno con la ficha en Pendiente (mismas reglas de la web)
          const disabled = readOnly || processesLocked || detail?.status === STATUS.APPROVED
          const typologyOptions = withCurrentOption(
            catalogs.typologies.filter((item) => item.processes.includes(process.id)),
            original?.technical_sheet_details?.[process.id]?.typology?.[0],
          )
          const messages = processErrors(sheet, error, process.id)
          return (
            <View key={process.id} style={styles.process}>
              <View style={styles.processHead}>
                <Text style={styles.processName}>{process.name}</Text>
                <StatusBadge status={detail?.status || STATUS.PENDING} />
              </View>
              {disabled ? (
                <ReadField icon="flag" label="Estado" value={statusLabel(detail?.status)} />
              ) : (
                <SelectField
                  icon="flag"
                  label="Estado"
                  value={detail?.status || STATUS.PENDING}
                  onChange={(value) => onChange((current) => applyProcessStatus(current, process, value, processes))}
                  options={PROCESS_STATUS_OPTIONS}
                />
              )}
              {disabled ? (
                <ReadField icon="list" label="Tipología" value={detail?.typology?.[0]?.name} />
              ) : (
                <SelectField
                  icon="list"
                  label="Tipología"
                  clearable
                  value={detail?.typology?.[0]?.id ?? null}
                  onChange={(value) => onChange((current) => applyTypology(current, process, typologyOptions.find((item) => item.value === value)))}
                  options={typologyOptions}
                  placeholder={typologyOptions.length ? 'Seleccione...' : 'Sin tipologías para este proceso'}
                />
              )}
              {messages.map((message, index) => (
                <Text key={index} style={styles.processError}>
                  {message}
                </Text>
              ))}
            </View>
          )
        })}
      </Section>
    </>
  )
}

export default SheetEditor
