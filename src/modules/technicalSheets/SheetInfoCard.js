import InfoLine from '../../components/InfoLine'
import PageCard from '../../components/PageCard'
import { SheetPhotoView } from './SheetPhotos'
import { statusTone } from './sheetModel'

/**
 * Datos de la ficha técnica en solo lectura (InformationTechnicalSheetProcess.js de la web, que es la cabecera de la
 * edición de un proceso): código, subgrupo, fecha, estado, colección, medidas, tipos, patronista, observación,
 * descripción y las dos fotos (que se amplían al tocarlas). También es la vista de la ficha en la pantalla principal.
 */
const codeName = (item) => (item?.name ? `${item.settings?.code ?? 'N/A'} - ${item.name}` : '-')

const SheetInfoCard = ({ sheet, title = 'Ficha técnica' }) => {
  if (!sheet) return null
  const maker = sheet.pattern_maker
  return (
    <PageCard title={title}>
      <SheetPhotoView label="Foto Delantera" uri={sheet.photo_d?.path ?? null} />
      <SheetPhotoView label="Foto Trasera" uri={sheet.photo_t?.path ?? null} />
      <InfoLine first icon="hash" label="Código" value={sheet.code || '-'} />
      <InfoLine icon="list" label="Consecutivo" value={sheet.consecutive ? String(sheet.consecutive) : '-'} />
      <InfoLine icon="layers" label="Subgrupo" value={sheet.subgroup?.name || '-'} />
      <InfoLine icon="calendar" label="Fecha" value={sheet.date || '-'} />
      <InfoLine icon="flag" label="Estado" value={sheet.status ?? 'Sin estado'} tone={statusTone(sheet.status)} />
      <InfoLine icon="folder" label="Colección" value={sheet.collection?.name ? `${sheet.collection.name} - ${sheet.collection.description ?? ''}` : '-'} />
      <InfoLine icon="maximize-2" label="Medida de Pretina" value={sheet.measure_of_waistband ? String(sheet.measure_of_waistband) : '-'} />
      <InfoLine icon="disc" label="N° de Botones" value={sheet.number_of_buttons ? String(sheet.number_of_buttons) : '-'} />
      <InfoLine icon="check-square" label="Muestra Física" value={sheet.physical_sample ? 'Sí' : 'No'} />
      <InfoLine icon="droplet" label="Color" value={codeName(sheet.color)} />
      <InfoLine icon="scissors" label="Tipo de Prenda" value={codeName(sheet.garment_type)} />
      <InfoLine icon="droplet" label="Tono de Lavado" value={codeName(sheet.wash_tone)} />
      <InfoLine icon="package" label="Tipo de Trasero" value={codeName(sheet.back_type)} />
      <InfoLine icon="package" label="Tipo de Bota" value={codeName(sheet.boot_type)} />
      <InfoLine icon="package" label="Tipo de Cotilla" value={codeName(sheet.yoke_type)} />
      <InfoLine icon="package" label="Tipo de Pretina" value={codeName(sheet.waistband_type)} />
      <InfoLine
        icon="user"
        label="Patronista"
        value={maker ? `${maker.person?.names ?? ''} ${maker.person?.last_names ?? ''} | ${maker.person?.document ?? ''} | ${maker.position?.name || '-'}` : '-'}
      />
      <InfoLine icon="message-square" label="Observación" value={sheet.observation || '-'} />
      <InfoLine icon="align-left" label="Descripción" value={sheet.description || '-'} />
    </PageCard>
  )
}

export default SheetInfoCard
