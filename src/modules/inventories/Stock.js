import { useCallback, useEffect, useRef, useState } from 'react'
import { View } from 'react-native'
import Button from '../../components/Button'
import FilterCard from '../../components/FilterCard'
import IconBadge from '../../components/IconBadge'
import RecordList, { RecordCard } from '../../components/RecordList'
import { FieldHint } from '../../components/crud/RecordForm'
import { SelectField } from '../../components/forms'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import useOptions from '../../hooks/useOptions'
import InventoriesService from '../../services/inventories.service'
import { shareReportFile } from '../../services/reports.service'
import { useTheme } from '../../theme/ThemeContext'
import { errorReason } from '../../utils/errorReason'
import { canAny } from '../../utils/listPermissions'
import { nameWithCode } from '../../utils/nameWithCode'
import { formatDateTime } from '../visits/visit'
import WarehouseField from './WarehouseField'

/** Existencias por bodega, referencia, talla y color, con su Excel por bodega. */
const SORTS = [
  { column: 'product', label: 'Referencia' },
  { column: 'quantity', label: 'Cantidad' },
  { column: 'warehouse', label: 'Bodega' },
  { column: 'size', label: 'Talla' },
  { column: 'color', label: 'Color' },
  { column: 'updated_at', label: 'Actualización' },
]

const LIST = { with_trashed: false, column: 'name', dir: 'asc' }
// Solo las tallas de producto terminado: las demás son medidas de insumos
const SIZES = { url: '/sizes/all', params: { ...LIST, is_finished_product: true }, listKey: 'sizes', label: 'name' }
const COLORS = { url: '/colors/all', params: LIST, listKey: 'colors', label: nameWithCode }

// Permisos con los que el backend deja leer las tallas y los colores (SizeAllRequest y ColorAllRequest)
const SHARED_LISTS = [
  'workflow.processes.settings',
  'workflow.processes.subprocesses.settings',
  'workflow.processes.subprocesses.operations.settings',
  'supply_types.supplies.store',
  'supply_types.supplies.update',
  'technical_sheets.store',
  'technical_sheets.update',
  'technical_sheets.transformations.store',
  'technical_sheets.transformations.update',
]
const SIZE_LISTS = ['sizes.all', 'trademarks.find', 'reports.view', ...SHARED_LISTS]
const COLOR_LISTS = ['colors.all', 'rules.store', 'rules.update', ...SHARED_LISTS]

const units = (quantity) => `${Number(quantity).toLocaleString('es-CO')} ${Number(quantity) === 1 ? 'unidad' : 'unidades'}`

const Stock = ({ headquarterId, warehouses, warehouseId, onWarehouse, onReference }) => {
  const { can } = useAuth()
  const toast = useToast()
  const { theme } = useTheme()
  const canSizes = canAny(can, SIZE_LISTS)
  const canColors = canAny(can, COLOR_LISTS)
  const canDownload = can('inventories.download')
  const { options: sizes } = useOptions(canSizes ? SIZES : null)
  const { options: colors } = useOptions(canColors ? COLORS : null)
  const [sizeId, setSizeId] = useState(null)
  const [colorId, setColorId] = useState(null)
  const [downloading, setDownloading] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // El inventario trae el nombre de la bodega y del color; el código sale de las listas de los filtros
  const missing = [!canSizes && 'tallas', !canColors && 'colores'].filter(Boolean)

  // El inventario no maneja registros inactivos: `with_trashed` no se envía. El motivo de un 422 llega en `errors`
  const fetcher = useCallback(
    ({ with_trashed: _, ...params }) =>
      InventoriesService.all({ ...params, headquarter_id: headquarterId, ...(warehouseId && { warehouse_id: warehouseId }), ...(sizeId && { size_id: sizeId }), ...(colorId && { color_id: colorId }) }).catch((error) => {
        throw { error: { message: errorReason(error, 'No se pudo cargar el inventario') } }
      }),
    [headquarterId, warehouseId, sizeId, colorId],
  )

  const download = async () => {
    const code = warehouses.options.find((option) => option.value === warehouseId)?.code
    setDownloading(true)
    try {
      const file = await InventoriesService.download({ headquarter_id: headquarterId, warehouse_id: warehouseId }, code)
      // Si mientras descargaba se cambió de sede, ya no es lo que está en pantalla
      if (!mounted.current) return
      await shareReportFile(file, `Inventario ${code}`)
    } catch (error) {
      toast.error(errorReason(error, 'No se pudo descargar el inventario'))
    } finally {
      setDownloading(false)
    }
  }

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 12 }}>
        <FilterCard active={[warehouseId, sizeId, colorId].filter(Boolean).length}>
          <WarehouseField warehouses={warehouses} value={warehouseId} onChange={onWarehouse} placeholder="Todas las bodegas" clearable={warehouses.options.length > 1} />
          <SelectField icon="maximize-2" label="Talla" options={sizes} value={sizeId} onChange={setSizeId} placeholder="Todas las tallas" clearable disabled={!canSizes} />
          <SelectField icon="droplet" label="Color" options={colors} value={colorId} onChange={setColorId} placeholder="Todos los colores" clearable disabled={!canColors} />
          {missing.length ? <FieldHint>{`Para usar todos los filtros necesitas el permiso de listar: ${missing.join(', ')}.`}</FieldHint> : null}
          {canDownload && warehouseId ? null : <FieldHint>{canDownload ? 'Elige una bodega para descargar su inventario.' : 'Necesitas el permiso de descargar inventario para obtener el Excel.'}</FieldHint>}
          <Button variant="light" size="sm" icon="download" title="Descargar Excel de la bodega" onPress={download} loading={downloading} disabled={!canDownload || !warehouseId} />
        </FilterCard>
      </View>
      <RecordList
        // Se vuelve a montar al cambiar un filtro: empieza en la primera página y no deja a la vista la respuesta anterior
        key={[warehouseId, sizeId, colorId].join('-')}
        action="Inventario"
        searchPlaceholder="Buscar referencia..."
        fetcher={fetcher}
        listKey="inventories"
        sorts={SORTS}
        renderItem={(row, openSheet) => (
          <RecordCard
            id={row.id}
            avatar={<IconBadge icon="archive" solid style={{ backgroundColor: theme.navy }} />}
            name={row.product?.code}
            detail={units(row.quantity)}
            tags={[
              { label: 'Talla', value: row.size?.name },
              { label: 'Color', value: nameWithCode(row.color) },
              { label: 'Bodega', value: nameWithCode(row.warehouse) },
              { label: 'Actualizado', value: formatDateTime(row.updated_at) },
            ]}
            onPress={openSheet}
          />
        )}
        actionsFor={(row) => [{ icon: 'search', label: 'Ver disponible por talla', disabled: !onReference || !row.product || !row.warehouse, onPress: () => onReference(row) }]}
        sheetTitle={(row) => row.product?.code}
        sheetSubtitle={(row) => [nameWithCode(row.warehouse), row.size?.name && `Talla ${row.size.name}`, nameWithCode(row.color)].filter(Boolean).join(' · ')}
      />
    </View>
  )
}

export default Stock
