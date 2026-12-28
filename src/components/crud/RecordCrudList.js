import { useCallback, useMemo } from 'react'
import { Text, View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import { open } from '../../navigation/params'
import { useStyles, useTheme } from '../../theme/ThemeContext'
import { font } from '../../theme/fonts'
import { errorReason } from '../../utils/errorReason'
import IconBadge from '../IconBadge'
import ParentLabel from '../ParentLabel'
import RecordList, { RecordCard, useToggleActive } from '../RecordList'

/**
 * Listado de un registro con CRUD completo sobre `RecordList`: historial, editar, las acciones propias y desactivar o
 * activar, con los permisos `<perm>audit|find|update|delete|restore|store`.
 *
 * @param {Object} service - all(params, parentId), remove(id) y restore(id)
 * @param {string} api - Ruta de la API para el historial ('/zones/subzones')
 * @param {string} basePath - Ruta de la lista en la app; cuelgan de ella /create y /edit
 * @param {{ id, name, label, params }} [parent] - Registro padre ({ label: 'Zona', name: 'NORTE' }); `params` llega también a sus formularios
 * @param {Function} [nameOf] - (fila) => nombre que se muestra
 * @param {Function} [detail] - (fila) => texto bajo el nombre
 * @param {Function} [tags] - (fila) => etiquetas de la tarjeta (ver RecordCard)
 * @param {Function} [lines] - (fila) => [{ label, value }] en texto plano, bajo las etiquetas; sin valor no salen
 * @param {Function} [avatar] - (fila) => imagen de la izquierda, en vez del ícono
 * @param {Function} [actions] - (fila, params) => acciones propias; `params` son los de las pantallas de esa fila
 * @param {React.ReactNode} [header] - Contenido sobre el buscador (avisos, botones)
 */
const makeStyles = (t) => ({
  line: { fontFamily: font.inter, fontSize: 13, color: t.gray600, marginTop: 2 },
})

const RecordCrudList = ({ service, listKey, api, basePath, perm, title, singular, feminine = false, icon, sorts, parent, nameOf = (row) => row.name, detail, tags, lines, avatar, actions, header }) => {
  const router = useRouter()
  const styles = useStyles(makeStyles)
  const { theme } = useTheme()
  const { can } = useAuth()
  const parentId = parent?.id
  const fetcher = useCallback((params) => service.all(params, parentId), [service, parentId])
  const lower = singular.toLowerCase()

  // El motivo por el que no se puede desactivar o activar llega en errors.id: useToggleActive lee error.error.message
  const toggleService = useMemo(() => {
    const explain = (request) =>
      request.catch((error) => {
        throw { error: { message: errorReason(error) } }
      })
    return { remove: (id) => explain(service.remove(id)), restore: (id) => explain(service.restore(id)) }
  }, [service])
  const toggle = useToggleActive({ service: toggleService, singular, feminine })

  // Rutas sin ids (ver navigation/params.js): `childId` es el registro y, si depende de otro, `id` y `name` son su padre
  const parentParams = parent ? { id: parent.id, name: parent.name, ...parent.params } : {}
  const paramsFor = (row) => ({ ...parentParams, childId: row.id })

  const actionsFor = (row, { reload }) => {
    const inactive = !!row.deleted_at
    return [
      {
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !row.has_audits || !can(`${perm}audit`),
        onPress: () => open(router, '/audit_timeline', { path: api, permission: `${perm}audit`, id: row.id, title: nameOf(row) }),
      },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can(`${perm}find`) || !can(`${perm}update`),
        onPress: () => open(router, `${basePath}/edit`, paramsFor(row)),
      },
      ...(actions?.(row, paramsFor(row)) ?? []),
      inactive
        ? { icon: 'rotate-ccw', label: `Activar ${lower}`, success: true, disabled: !can(`${perm}restore`), onPress: () => toggle(row, nameOf(row), reload) }
        : { icon: 'trash-2', label: `Desactivar ${lower}`, danger: true, disabled: !can(`${perm}delete`), onPress: () => toggle(row, nameOf(row), reload) },
    ]
  }

  return (
    <View style={{ flex: 1 }}>
      {parent ? <ParentLabel label={`${parent.label}: ${parent.name ?? `#${parent.id}`}`} style={{ marginHorizontal: 12, marginBottom: 12 }} /> : null}
      {header ? <View style={{ paddingHorizontal: 12 }}>{header}</View> : null}
      <RecordList
        action={`Listar ${title}`}
        searchPlaceholder={`Buscar ${lower}...`}
        fetcher={fetcher}
        listKey={listKey}
        sorts={sorts}
        renderItem={(row, openSheet) => (
          <RecordCard
            id={row.id}
            inactive={!!row.deleted_at}
            avatar={avatar?.(row) ?? <IconBadge icon={icon} solid style={{ backgroundColor: theme.navy }} />}
            name={nameOf(row)}
            detail={detail?.(row)}
            tags={tags?.(row)}
            onPress={openSheet}
          >
            {lines?.(row)
              .filter((line) => line.value)
              .map((line) => (
                <Text key={line.label} style={styles.line}>{`${line.label}: ${line.value}`}</Text>
              ))}
          </RecordCard>
        )}
        actionsFor={actionsFor}
        sheetTitle={nameOf}
        sheetSubtitle={(row) => `${singular} #${row.id}`}
        canAdd={can(`${perm}store`)}
        addLabel={`Agregar ${singular}`}
        onAdd={() => open(router, `${basePath}/create`, parentParams)}
      />
    </View>
  )
}

export default RecordCrudList
