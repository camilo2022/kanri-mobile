import { Text, View } from 'react-native'
import { useStyles } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import PageCard from '../../components/PageCard'
import StatusPill from '../../components/StatusPill'
import { SheetPhotoView } from './SheetPhotos'
import { statusTone } from './sheetModel'

/**
 * Datos de la ficha técnica en solo lectura (InformationTechnicalSheetProcess.js de la web, que es la cabecera de la
 * edición de un proceso): código, subgrupo, fecha, estado, colección, medidas, tipos, patronista, observación,
 * descripción y las dos fotos (que se amplían al tocarlas). También es la vista de la ficha en la pantalla principal.
 */
const makeStyles = (t) => ({
  row: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.border },
  label: { fontFamily: font.inter, fontSize: 12, color: t.textMuted },
  value: { fontFamily: font.montserrat, fontSize: 14, color: t.textEmphasis, marginTop: 2 },
  pillRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
})

const codeName = (item) => (item?.name ? `${item.settings?.code ?? 'N/A'} - ${item.name}` : '-')

const Row = ({ label, children, last = false, styles }) => (
  <View style={[styles.row, last && { borderBottomWidth: 0 }]}>
    <Text style={styles.label}>{label}</Text>
    {typeof children === 'string' || typeof children === 'number' ? <Text style={styles.value}>{children}</Text> : children}
  </View>
)

const SheetInfoCard = ({ sheet, title = 'Ficha técnica' }) => {
  const styles = useStyles(makeStyles)
  if (!sheet) return null
  const maker = sheet.pattern_maker
  return (
    <PageCard title={title}>
      <SheetPhotoView label="Foto Delantera" uri={sheet.photo_d?.path ?? null} />
      <SheetPhotoView label="Foto Trasera" uri={sheet.photo_t?.path ?? null} />
      <Row styles={styles} label="Código">{sheet.code || '-'}</Row>
      <Row styles={styles} label="Consecutivo">{sheet.consecutive ? String(sheet.consecutive) : '-'}</Row>
      <Row styles={styles} label="Subgrupo">{sheet.subgroup?.name || '-'}</Row>
      <Row styles={styles} label="Fecha">{sheet.date || '-'}</Row>
      <Row styles={styles} label="Estado">
        <View style={[styles.pillRow, { marginTop: 4 }]}>
          <StatusPill label={sheet.status ?? 'Sin estado'} tone={statusTone(sheet.status)} />
        </View>
      </Row>
      <Row styles={styles} label="Colección">
        {sheet.collection?.name ? `${sheet.collection.name} - ${sheet.collection.description ?? ''}` : '-'}
      </Row>
      <Row styles={styles} label="Medida de Pretina">{sheet.measure_of_waistband ? String(sheet.measure_of_waistband) : '-'}</Row>
      <Row styles={styles} label="N° de Botones">{sheet.number_of_buttons ? String(sheet.number_of_buttons) : '-'}</Row>
      <Row styles={styles} label="Muestra Física">{sheet.physical_sample ? 'Sí' : 'No'}</Row>
      <Row styles={styles} label="Color">{codeName(sheet.color)}</Row>
      <Row styles={styles} label="Tipo de Prenda">{codeName(sheet.garment_type)}</Row>
      <Row styles={styles} label="Tono de Lavado">{codeName(sheet.wash_tone)}</Row>
      <Row styles={styles} label="Tipo de Trasero">{codeName(sheet.back_type)}</Row>
      <Row styles={styles} label="Tipo de Bota">{codeName(sheet.boot_type)}</Row>
      <Row styles={styles} label="Tipo de Cotilla">{codeName(sheet.yoke_type)}</Row>
      <Row styles={styles} label="Tipo de Pretina">{codeName(sheet.waistband_type)}</Row>
      <Row styles={styles} label="Patronista">
        {maker
          ? `${maker.person?.names ?? ''} ${maker.person?.last_names ?? ''} | ${maker.person?.document ?? ''} | ${maker.position?.name || '-'}`
          : '-'}
      </Row>
      <Row styles={styles} label="Observación">{sheet.observation || '-'}</Row>
      <Row styles={styles} label="Descripción" last>{sheet.description || '-'}</Row>
    </PageCard>
  )
}

export default SheetInfoCard
