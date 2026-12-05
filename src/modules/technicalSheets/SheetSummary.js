import { useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import ErrorState from '../../components/ErrorState'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { open, useRouteParams } from '../../navigation/params'
import Feather from '@expo/vector-icons/Feather'
import { useAuth } from '../../context/AuthContext'
import { usePageAction } from '../../context/ChromeContext'
import { useToast } from '../../context/ToastContext'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import Button from '../../components/Button'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import PickerSheet from '../collectionManagement/PickerSheet'
import TechnicalSheetsService from '../../services/technicalSheets.service'
import useTechnicalSheetData from './useTechnicalSheetData'
import SheetInfoCard from './SheetInfoCard'
import { buildInitial } from './SheetEditor'
import { buildPayload, keyOf, PHOTO_SUBTYPE_ID, PHOTO_TYPE_ID, PROCESS_MODEL, statusTone, typologyLabel } from './sheetModel'
import { NAV_SPACE } from '../../theme/layout'

/**
 * Pantalla principal de la ficha técnica de un producto (/products/<id>/technical-sheet): datos del producto, la
 * ficha (o el botón para crearla), el estado de la ficha, y la lista de procesos. Tocar un proceso abre su edición.
 */
const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE },
  center: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  centerText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500, textAlign: 'center' },
  row: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  rowLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  rowValue: { fontFamily: font.montserrat, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  photos: { flexDirection: 'row', gap: 12, marginTop: 8 },
  photo: { flex: 1, height: 140, borderRadius: 12, backgroundColor: t.gray100 },
  actions: { gap: 10, marginTop: 12 },
  process: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.border },
  processName: { flex: 1, fontFamily: font.montserratBold, fontSize: 15, color: t.textEmphasis },
  processMeta: { fontFamily: font.inter, fontSize: 12, color: t.textMuted, marginTop: 2 },
  empty: { fontFamily: font.inter, fontSize: 14, color: t.textMuted, marginBottom: 12 },
})

const SheetSummary = ({ productId }) => {
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const router = useRouter()
  const toast = useToast()
  const { can } = useAuth()
  const data = useTechnicalSheetData(productId)
  const { changeStatus: openStatus } = useRouteParams()
  const [picker, setPicker] = useState(false)
  const [dismissed, setDismissed] = useState(false)
  const [saving, setSaving] = useState(false)

  usePageAction('Ver Ficha Técnica')

  const product = data.product
  const sheet = data.sheet
  const canCreate = can('technical_sheets.store') && can('products.update')
  const canAudit = can('products.audit') && !!sheet?.id
  const canEdit = can('technical_sheets.update') && can('products.update') && !product?.deleted_at
  const detailMap = sheet
    ? (sheet.technical_sheet_details ?? []).reduce((acc, detail) => {
        acc[keyOf(detail.model_type, detail.model_id)] = detail
        return acc
      }, {})
    : {}

  // Cambiar el estado manda la ficha completa, con el estado nuevo (como la web)
  const changeStatus = async (status) => {
    setPicker(false)
    setDismissed(true)
    setSaving(true)
    try {
      const init = buildInitial(data, productId)
      const payload = buildPayload({
        form: { ...init.form, status },
        details: init.details,
        dinamicValues: init.dinamicValues,
        staticValues: init.staticValues,
        supplies: init.supplies,
        photoD: { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID },
        photoT: { photo_type_id: PHOTO_TYPE_ID, photo_subtype_id: PHOTO_SUBTYPE_ID },
      })
      await TechnicalSheetsService.update(sheet.id, payload)
      toast.success('Estado de la ficha técnica actualizado')
      data.reload()
    } catch (error) {
      toast.error(error?.message ?? 'No se pudo cambiar el estado')
    } finally {
      setSaving(false)
    }
  }

  if (data.loading) {
    return (
      <View style={styles.center}>
        <Spinner screen>
          <Text style={styles.centerText}>CARGANDO DATOS...</Text>
        </Spinner>
      </View>
    )
  }
  if (data.error || !product) {
    return (
      <ErrorState error={data.error ?? 'No se encontró el producto.'} onRetry={data.error ? data.reload : undefined} />
    )
  }

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      <PageCard title="Producto">
        <InfoLine first icon="bookmark" label="Referencia" value={product.code || '-'} />
        <InfoLine icon="tag" label="Marca" value={product.trademark?.name || '-'} />
        <InfoLine icon="layers" label="Grupo" value={product.trademark?.group?.[0]?.name || '-'} />
        <InfoLine icon="folder" label="Categoría" value={product.subcategory?.category?.[0]?.name || '-'} />
        <InfoLine icon="grid" label="Subcategoría" value={product.subcategory?.name || '-'} />
      </PageCard>

      {!sheet ? (
        <PageCard title="Ficha técnica">
          <Text style={styles.empty}>Este producto aún no tiene ficha técnica.</Text>
          {canCreate ? (
            <Button title="Crear ficha técnica" icon="plus" variant="add" onPress={() => open(router, '/products/technical-sheet/create', { id: productId })} />
          ) : null}
        </PageCard>
      ) : (
        <>
          <SheetInfoCard sheet={sheet} />
          {canEdit || canAudit ? (
          <PageCard title="Acciones">
            <View style={styles.actions}>
              {canEdit ? (
                <Button title="Editar ficha técnica" icon="edit-2" variant="save" onPress={() => open(router, '/products/technical-sheet/edit', { id: productId })} />
              ) : null}
              {canEdit ? (
                <Button title="Cambiar estado" icon="refresh-cw" variant="add" loading={saving} disabled={saving} onPress={() => setPicker(true)} />
              ) : null}
              {canAudit ? (
                <Button
                  title="Ver historial de cambios"
                  icon="clock"
                  variant="add"
                  onPress={() => open(router, '/audit_timeline', { path: '/technical_sheets', permission: 'products.audit', id: sheet.id, title: product.code })}
                />
              ) : null}
            </View>
          </PageCard>
          ) : null}

          <PageCard title="Procesos">
            {data.processes.length === 0 ? <Text style={styles.empty}>No hay procesos configurados para la ficha.</Text> : null}
            {data.processes.map((process) => {
              const detail = detailMap[keyOf(PROCESS_MODEL, process.id)]
              const typology = typologyLabel(detail?.typology?.[0])
              return (
                <Pressable
                  key={process.id}
                  style={styles.process}
                  onPress={() => open(router, '/products/technical-sheet/processes/edit', { id: productId, processId: process.id })}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.processName}>{process.name}</Text>
                    <Text style={styles.processMeta}>{typology}</Text>
                  </View>
                  <StatusPill label={detail?.status ?? 'Pendiente'} tone={statusTone(detail?.status ?? 'Pendiente')} />
                  <Feather name="chevron-right" size={18} color={theme.gray500} />
                </Pressable>
              )
            })}
          </PageCard>
        </>
      )}

      {picker || (openStatus && !dismissed && !!sheet) ? (
        <PickerSheet
          visible
          onClose={() => {
            setPicker(false)
            setDismissed(true)
          }}
          title="Cambiar Estado"
          subtitle="Selecciona el nuevo estado de la ficha técnica"
          options={data.sheetStatuses.map((status) => ({ id: status, name: status }))}
          onSelect={(option) => changeStatus(option.id)}
        />
      ) : null}
    </ScrollView>
  )
}

export default SheetSummary
