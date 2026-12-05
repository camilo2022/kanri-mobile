# El menú trae "Reportes" antes que "Planta" aunque Reportes tiene el id mayor

Para la desarrolladora (backend). Es un hallazgo de revisión: **no se cambió nada** en `kanri-backend` ni en
`kanri-frontend`. Revisado con el backend en `feature/back_009` (`1025ccf6`), con la base local del 4 de diciembre de 2026
(volcado de las 15:39) y con la respuesta real de `GET /auth/user` en `kanri-backend.orgbless.com` (usuario `supera`).

## 1. Qué pasa

El menú (módulos y sus opciones) llega en el campo `navegation` de `GET /auth/user`. La app móvil y la web lo pintan **en el
mismo orden en que llega**: no lo reordenan. En producción llega así:

| Posición | `id` | Módulo | Opciones |
| --- | --- | --- | --- |
| 1 | 1 | Configuración | 7 |
| 2 | 2 | Administración | 7 |
| 3 | 3 | Caracterizacion | 25 |
| 4 | 4 | Gestión | 4 |
| 5 | **6** | **Reportes** | 1 |
| 6 | **5** | **Planta** | 2 |

Lo esperado es el orden por `id` (el de creación): Planta (5) antes que Reportes (6). Con la base local pasa lo contrario de lo
que se ve en producción en el celular: en una captura con el backend local el orden salió Planta, Reportes; con producción,
Reportes, Planta. Es decir, **el orden no es estable**: depende de cómo ejecute la consulta el motor de base de datos.

## 2. Causa

`app/Http/Controllers/AuthController.php`, método `user()` (línea 227):

```php
$navegation = Module::with(['submodules' => fn ($query) => $query->whereIn('permission_id', $permission_ids)])
    ->whereHas('submodules', fn ($query) => $query->whereIn('permission_id', $permission_ids))
    ->get();
```

La consulta **no tiene `orderBy`**. Sin `ORDER BY`, MySQL devuelve las filas en el orden que le convenga al plan de ejecución, y
no está garantizado que sea por `id`. Aquí además hay un `whereHas` (un `EXISTS` sobre `submodules`) que MySQL suele
resolver como "semi-join", recorriendo `submodules` por un índice.

El orden observado coincide con ese recorrido: `submodules.permission_id` tiene índice único
(`submodules_permission_id_unique`) y el menor `permission_id` de cada módulo es:

| Módulo | `id` | Menor `permission_id` de sus opciones |
| --- | --- | --- |
| Gestión | 4 | 259 |
| Reportes | 6 | **329** (opción "Reportes", permiso `reports.view`) |
| Planta | 5 | **343** (opción "Movimientos") |

Los módulos salen ordenados por el menor `permission_id` de sus opciones (329 < 343), no por `id`. Es la explicación más
probable (el plan de ejecución exacto no se pudo ver desde fuera del servidor): el orden depende del orden de los permisos, que
no tiene nada que ver con el orden que se quiere mostrar. Cualquier cambio en los permisos, un nuevo índice, un cambio de
versión de MySQL o más datos puede mover los módulos de lugar.

## 3. Qué debería corregir la desarrolladora

1. **`AuthController::user()` (línea 227): ordenar explícitamente.**

   ```php
   $navegation = Module::with(['submodules' => fn ($query) => $query
           ->whereIn('permission_id', $permission_ids)
           ->orderBy('id')])
       ->whereHas('submodules', fn ($query) => $query->whereIn('permission_id', $permission_ids))
       ->orderBy('id')
       ->get();
   ```

   Con `orderBy('id')` el orden queda el de creación (Planta antes que Reportes). Las opciones de cada módulo también
   deben salir en un orden fijo (`submodules.id`), porque hoy tampoco lo tienen.
2. **`ModuleController::all` (línea 179, `Module::with(['submodules'])`)** y cualquier otro listado de módulos o submódulos que
   alimente menús: mismo `orderBy('id')`.
3. **Si el orden del menú debe poder cambiarse sin depender del `id`:** agregar una columna `position` (o `order`) a `modules`
   y `submodules` y ordenar por ella. Si no se quiere tocar el esquema, `id` es suficiente con el orden de creación.
4. **Revisar el resto de consultas sin `orderBy`** que alimenten pantallas visibles (catálogos del menú, permisos agrupados,
   alertas): el mismo problema puede mover filas de lugar sin que nadie toque nada.
5. **Pruebas sugeridas:**
   - `GET /auth/user` con un usuario con permisos en los 6 módulos: `navegation` debe venir `Configuración, Administración,
     Caracterizacion, Gestión, Planta, Reportes` (por `id`).
   - Lo mismo con un usuario con solo Planta y Reportes: Planta debe ir antes que Reportes.
   - Repetirlo en la base local y en producción: el orden debe ser el mismo.

## 4. Por qué no se corrige en las apps

La web y la app móvil usan el menú tal como llega del backend (no hay `sort` sobre `navegation` en ninguna). Se podría ordenar
por `id` en cada cliente, pero el orden se tiene que decidir en un solo lugar para que todos los clientes (web, móvil y los que
vengan) coincidan, así que la corrección va en el backend.

## 5. Cómo reproducirlo

1. Iniciar sesión (app o web) con un usuario con acceso a Planta y Reportes.
2. Mirar el orden de los módulos en el menú. O llamar `GET /api/auth/user` con el token y leer el orden de `data.navegation`.
3. Resultado actual: Reportes (`id` 6) antes que Planta (`id` 5) en producción. Resultado esperado: Planta antes que
   Reportes, siempre.
