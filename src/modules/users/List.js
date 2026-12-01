import { useCallback } from 'react'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import UsersService from '../../services/users.service'
import Avatar from '../../components/Avatar'
import RecordList, { RecordCard, useToggleActive } from '../../components/RecordList'
import { open } from '../../navigation/params'
import { userFullName } from './UserSummary'

/**
 * Listado de usuarios (Users.js + user/List.js de la web). Cada tarjeta abre la hoja de acciones: Editar,
 * Gestionar permisos, Gestionar procesos y Desactivar o Activar, con los mismos permisos que valida la web.
 * El backend permite ordenar por id, name y email (UserAllRequest).
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'email', label: 'Correo' },
]

const UserList = () => {
  const router = useRouter()
  const { can } = useAuth()
  const fetcher = useCallback((params) => UsersService.all(params), [])
  const toggle = useToggleActive({
    service: UsersService,
    singular: 'Usuario',
    offNote: 'El usuario ya no podrá acceder al sistema.',
    onNote: 'El usuario volverá a acceder al sistema.',
  })
  const canPermissions = can('users.authorization.assign') && can('users.authorization.remove')
  const canWorkflow = can('users.workflow.assign') && can('users.workflow.remove')

  const renderItem = (user, open) => {
    const person = user.employee?.person
    return (
      <RecordCard
        key={user.id}
        id={user.id}
        inactive={!!user.deleted_at}
        avatar={<Avatar name={person?.names} size={46} />}
        name={userFullName(user)}
        detail={user.email}
        tags={[
          { label: 'Cargo', value: user.employee?.position?.name },
          { label: 'Área', value: user.employee?.position?.area?.[0]?.name },
        ]}
        onPress={open}
      />
    )
  }

  const actionsFor = (user, { reload }) => {
    const inactive = !!user.deleted_at
    return [
      {
        // AuditTimelineButton de la web: GET /users/audit/{id}, con el permiso users.audit
        icon: 'clock',
        label: 'Ver historial de cambios',
        disabled: !can('users.audit'),
        onPress: () => open(router, '/audit_timeline', { path: '/users', permission: 'users.audit', id: user.id, title: user.email }),
      },
      {
        icon: 'edit-2',
        label: 'Editar',
        disabled: inactive || !can('users.find') || !can('users.update'),
        onPress: () => open(router, '/users/edit', { id: user.id }),
      },
      {
        icon: 'shield',
        label: 'Gestionar permisos',
        disabled: inactive || !canPermissions,
        onPress: () => open(router, '/users/permissions', { id: user.id }),
      },
      {
        icon: 'settings',
        label: 'Gestionar procesos',
        disabled: inactive || !canWorkflow,
        onPress: () => open(router, '/users/processes', { id: user.id }),
      },
      inactive
        ? { icon: 'rotate-ccw', label: 'Activar usuario', success: true, disabled: !can('users.restore'), onPress: () => toggle(user, userFullName(user), reload) }
        : { icon: 'trash-2', label: 'Desactivar usuario', danger: true, disabled: !can('users.delete'), onPress: () => toggle(user, userFullName(user), reload) },
    ]
  }

  return (
    <RecordList
      action="Listar Usuarios"
      searchPlaceholder="Buscar usuario..."
      fetcher={fetcher}
      listKey="users"
      sorts={SORTS}
      renderItem={renderItem}
      actionsFor={actionsFor}
      sheetTitle={(user) => userFullName(user) || user.email}
      sheetSubtitle={(user) => `Usuario #${user.id} · ${user.email}`}
      canAdd={can('users.store')}
      addLabel="Agregar Usuario"
      onAdd={() => router.push('/users/create')}
    />
  )
}

export default UserList
