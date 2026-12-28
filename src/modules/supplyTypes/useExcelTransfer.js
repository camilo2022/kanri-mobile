import { useState } from 'react'
import * as DocumentPicker from 'expo-document-picker'
import { useConfirm } from '../../context/ConfirmContext'
import { useToast } from '../../context/ToastContext'
import { EXCEL_MIMES, XLSX_MIME, importReportFile, shareFile, suppliesService } from '../../services/supplyTypes.service'

/**
 * "Descargar información" y "Cargar información" de la lista de tipos de insumo de la web (Excel de insumos),
 * adaptados al celular:
 *  - descargar: se pide el archivo al backend, se guarda en el caché y se abre la hoja de compartir del sistema
 *    (guardar en Archivos, enviar por correo o WhatsApp…), porque el celular no tiene carpeta de descargas visible.
 *  - cargar: se elige el Excel con el selector de documentos, se confirma y se envía como multipart.
 *
 * @param {Function} [onImported] - Se llama cuando la importación terminó bien (para refrescar la lista)
 * @returns {{ busy, report, closeReport, download, upload, downloadReport }}
 *   busy    { title, text } mientras se descarga o se sube · report: errores 422 de la importación
 */
const useExcelTransfer = (onImported) => {
  const toast = useToast()
  const confirm = useConfirm()
  const [busy, setBusy] = useState(null)
  const [report, setReport] = useState(null)

  const download = async (type) => {
    setBusy({ title: 'Preparando archivo', text: `Descargando los insumos de ${type.name}…` })
    try {
      const file = await suppliesService.exportFile(type.id, type.name)
      setBusy(null)
      await shareFile(file, { title: `Insumos de ${type.name}`, mimeType: XLSX_MIME })
    } catch (error) {
      setBusy(null)
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo descargar el archivo')
    }
  }

  const upload = async (type) => {
    let result
    try {
      result = await DocumentPicker.getDocumentAsync({ type: EXCEL_MIMES, copyToCacheDirectory: true, multiple: false })
    } catch {
      toast.error('No se pudo abrir el selector de archivos')
      return
    }
    if (result.canceled || !result.assets?.length) return
    const asset = result.assets[0]
    const ok = await confirm({
      icon: 'question',
      title: 'Cargar información',
      message: `Se importarán a ${type.name} los insumos del archivo`,
      emphasis: asset.name,
      question: 'Los insumos que ya existan (mismo nombre) se actualizarán. ¿Deseas continuar?',
      confirmText: 'Sí, cargar',
      cancelText: 'Cancelar',
    })
    if (!ok) {
      toast.info('Acción cancelada')
      return
    }
    setBusy({ title: 'Cargando información', text: 'Validando e importando los insumos…' })
    try {
      const response = await suppliesService.importFile(type.id, { uri: asset.uri, name: asset.name, type: asset.mimeType ?? XLSX_MIME })
      setBusy(null)
      toast.success(response.message ?? 'Datos cargados con éxito')
      onImported?.()
    } catch (error) {
      setBusy(null)
      if (error?.errors) {
        setReport({ typeName: type.name, fileName: asset.name, message: error.message, errors: error.errors, file: error.file })
      } else {
        toast.error(error?.error?.message ?? error?.message ?? 'No se pudo cargar el archivo')
      }
    }
  }

  // Reporte de errores: el mismo Excel con las celdas marcadas. La hoja se cierra antes de abrir la de compartir
  const downloadReport = async () => {
    const path = report?.file
    setReport(null)
    if (!path) return
    setBusy({ title: 'Preparando archivo', text: 'Descargando el reporte de errores…' })
    try {
      const file = await importReportFile(path)
      setBusy(null)
      await shareFile(file, { title: 'Reporte de importación', mimeType: XLSX_MIME })
    } catch (error) {
      setBusy(null)
      toast.error(error?.error?.message ?? error?.message ?? 'No se pudo descargar el reporte')
    }
  }

  return { busy, report, closeReport: () => setReport(null), download, upload, downloadReport }
}

export default useExcelTransfer
