import { fileUrl } from '../trademarks/fileUrl'

/**
 * Guías del usuario, como en la web: GET /auth/user trae en cada permiso de `roles.permissions` sus `videos` (los
 * archivos del video de guía; lista vacía si no tiene). Solo salen los roles y permisos que tienen al menos uno.
 */
export const guideRoles = (user) =>
  (user?.roles ?? [])
    .map((role) => {
      const groups = (role.permissions ?? [])
        .filter((permission) => (permission.videos ?? []).length > 0)
        .map((permission) => ({ id: permission.id, title: permission.title ?? permission.name, videos: permission.videos }))
      return {
        id: role.id,
        title: role.title ?? role.name ?? '',
        description: role.description,
        groups,
        total: groups.reduce((sum, group) => sum + group.videos.length, 0),
      }
    })
    .filter((role) => role.total > 0)
    .sort((a, b) => a.title.localeCompare(b.title))

export const videosLabel = (total) => `${total} ${total === 1 ? 'video' : 'videos'}`

/** Dirección del video. El backend no codifica el nombre del archivo y el reproductor nativo no acepta espacios ni tildes. */
export const videoUrl = (path) => {
  const url = fileUrl(path)
  return url ? encodeURI(url).replace(/%25/g, '%') : null
}
