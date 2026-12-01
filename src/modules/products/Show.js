import { useEffect, useState } from 'react'
import { Image, ScrollView, Text, View } from 'react-native'
import Feather from '@expo/vector-icons/Feather'
import Spinner from '../../components/Spinner'
import { useRouter } from 'expo-router'
import { useToast } from '../../context/ToastContext'
import { usePageAction } from '../../context/ChromeContext'
import ProductsService from '../../services/products.service'
import { processesService } from '../../services/processes.service'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { radius, NAV_SPACE } from '../../theme/layout'
import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import PressableScale from '../../components/PressableScale'
import StatusPill from '../../components/StatusPill'
import { fileUrl } from '../trademarks/fileUrl'
import PhotoViewer from './PhotoViewer'

/**
 * Ver un producto con toda la información que la web muestra en las columnas de la tabla de productos
 * (views/pages/products/List.js): "Información del Producto", "Información de la Ficha Técnica" (código, consecutivo,
 * colección, fotos delantera/trasera ampliables, tipo de prenda, tono de lavado, tipo de bota y estado) y "Procesos"
 * (estado de cada proceso de la ficha o "No asociado").
 *
 * GET /products/find/{id} no trae la ficha técnica, así que el listado pasa la fila completa (`product`, que viene de
 * GET /products/all con la ficha y sus detalles). Si se abre sin ella, se consulta el producto y solo se ven sus datos.
 *
 * @param {string|number} id - Identificador del producto
 * @param {object} [product] - Fila del listado de productos (con technical_sheet)
 */
const PROCESS_MODEL = 'App\\Models\\Process'

// Mismos colores que getStatusClass / getProcessClass de la web
const SHEET_TONES = { Aprobado: 'success', 'En revision': 'info', Pendiente: 'warning', Cancelado: 'danger' }
// El backend guarda "En revision" sin tilde; en pantalla se muestra bien escrito
const statusLabel = (status) => (status === 'En revision' ? 'En revisión' : status)

const makeStyles = (t) => ({
  scroll: { paddingHorizontal: 12, paddingBottom: 40 + NAV_SPACE, gap: 14 },
  loading: { alignItems: 'center', paddingVertical: 48, gap: 12 },
  loadingText: { fontFamily: font.montserratBold, fontSize: 12, letterSpacing: 1.5, color: t.gray500 },
  photos: { flexDirection: 'row', gap: 12, marginBottom: 6 },
  photoBox: { flex: 1, gap: 6 },
  photoLabel: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  // Fondo blanco fijo (`white`): las fotos de la ficha suelen tener fondo claro
  photo: { height: 170, borderRadius: radius.input, borderWidth: 1, borderColor: t.border, backgroundColor: t.white, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photoImage: { width: '100%', height: '100%' },
  photoEmpty: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  process: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  processFirst: { borderTopWidth: 0 },
  number: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: t.surfaceAlt },
  numberText: { fontFamily: font.montserratBold, fontSize: 12, color: t.textEmphasis },
  processName: { flex: 1, fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  empty: { fontFamily: font.inter, fontSize: 13, color: t.textMuted },
})

const capitalize = (text) => (text ? `${text.charAt(0).toUpperCase()}${text.slice(1).toLowerCase()}` : '')

const Photo = ({ label, photo, onOpen }) => {
  const styles = useStyles(makeStyles)
  const uri = fileUrl(photo?.path)
  return (
    <View style={styles.photoBox}>
      <Text style={styles.photoLabel}>{label}</Text>
      {uri ? (
        <PressableScale style={styles.photo} onPress={() => onOpen({ uri, title: label })} accessibilityLabel={`Ampliar ${label}`}>
          <Image source={{ uri }} style={styles.photoImage} resizeMode="contain" resizeMethod="resize" />
        </PressableScale>
      ) : (
        <View style={styles.photo}>
          <Text style={styles.photoEmpty}>-</Text>
        </View>
      )}
    </View>
  )
}

const ProductShow = ({ id, product: initial }) => {
  const router = useRouter()
  const toast = useToast()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const [product, setProduct] = useState(initial ?? null)
  const [loading, setLoading] = useState(!initial)
  const [processes, setProcesses] = useState([])
  const [preview, setPreview] = useState(null)

  usePageAction('Ver Producto')

  useEffect(() => {
    if (initial) return undefined
    let active = true
    ProductsService.find(id)
      .then((response) => {
        if (active) setProduct(response.data?.product ?? null)
      })
      .catch((error) => {
        if (!active) return
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el producto')
        router.back()
      })
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  // Columnas "Procesos" de la web: los procesos que van en la ficha técnica (in_technical_sheet)
  useEffect(() => {
    let active = true
    processesService
      .all({ in_technical_sheet: true })
      .then((body) => active && setProcesses(Array.isArray(body?.data?.processes) ? body.data.processes : []))
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  const sheet = product?.technical_sheet
  // Estado de cada proceso en la ficha (la web los indexa por model_id de technical_sheet_details)
  const processStatus = (sheet?.technical_sheet_details ?? []).reduce((acc, detail) => {
    if (!detail.model_type || detail.model_type === PROCESS_MODEL) acc[detail.model_id] = detail.status
    return acc
  }, {})
  const collection = sheet?.collection?.name ? `${sheet.collection.name} - ${sheet.collection.description ?? ''}` : null
  const sheetStatus = sheet?.status || 'No definido'

  return (
    <>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {loading ? (
          <View style={styles.loading}>
            <Spinner screen>
              <Text style={styles.loadingText}>CARGANDO DATOS...</Text>
            </Spinner>
          </View>
        ) : product ? (
          <>
            <PageCard title="Información del Producto">
              <InfoLine first icon="hash" label="#" value={product.id} />
              <InfoLine icon="bookmark" label="Referencia" value={product.code} />
              <InfoLine icon="tag" label="Marca" value={product.trademark?.name} />
              <InfoLine icon="layers" label="Grupo" value={product.trademark?.group?.[0]?.name} />
              <InfoLine icon="folder" label="Categoría" value={product.subcategory?.category?.[0]?.name} />
              <InfoLine icon="grid" label="Subcategoría" value={product.subcategory?.name} />
              <InfoLine icon="power" label="Estado" value={product.deleted_at ? 'Inactivo' : 'Activo'} tone={product.deleted_at ? 'danger' : 'success'} />
            </PageCard>

            {initial ? (
              <PageCard title="Información de la Ficha Técnica">
                {sheet ? (
                  <>
                    <View style={styles.photos}>
                      <Photo label="Foto Delantera" photo={sheet.photo_d} onOpen={setPreview} />
                      <Photo label="Foto Trasera" photo={sheet.photo_t} onOpen={setPreview} />
                    </View>
                    <InfoLine icon="file-text" label="Código" value={sheet.code || '-'} />
                    <InfoLine icon="hash" label="Consecutivo" value={sheet.consecutive || '-'} />
                    <InfoLine icon="archive" label="Colección" value={collection || '-'} />
                    <InfoLine icon="scissors" label="Tipo Prenda" value={sheet.garment_type?.name || '-'} />
                    <InfoLine icon="droplet" label="Tono Lavado" value={sheet.wash_tone?.name || '-'} />
                    <InfoLine icon="chevrons-down" label="Tipo Bota" value={sheet.boot_type?.name || '-'} />
                    <InfoLine icon="flag" label="Estado" value={statusLabel(sheetStatus)} tone={SHEET_TONES[sheetStatus] ?? 'gray'} />
                  </>
                ) : (
                  <Text style={styles.empty}>Este producto aún no tiene ficha técnica.</Text>
                )}
              </PageCard>
            ) : null}

            {initial ? (
              <PageCard title="Procesos">
                {processes.length === 0 ? <Text style={styles.empty}>No hay procesos configurados para la ficha.</Text> : null}
                {processes.map((process, index) => {
                  const status = processStatus[process.id]
                  return (
                    <View key={process.id} style={[styles.process, index === 0 && styles.processFirst]}>
                      <View style={styles.number}>
                        <Text style={styles.numberText}>{index + 1}</Text>
                      </View>
                      <Text style={styles.processName} numberOfLines={2}>
                        {capitalize(process.name)}
                      </Text>
                      {status ? (
                        <StatusPill label={statusLabel(status)} tone={SHEET_TONES[status] ?? 'gray'} />
                      ) : (
                        <StatusPill label="No asociado" tone="gray" dot={false} />
                      )}
                    </View>
                  )
                })}
              </PageCard>
            ) : null}

            {!initial ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Feather name="info" size={14} color={theme.textMuted} />
                <Text style={[styles.empty, { flex: 1 }]}>Abre el producto desde el listado para ver su ficha técnica y procesos.</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </ScrollView>
      <PhotoViewer photo={preview} onClose={() => setPreview(null)} />
    </>
  )
}

export default ProductShow
