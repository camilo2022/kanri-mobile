# Notificaciones en el celular: lo que necesita el backend (push y Reverb)

Para la desarrolladora (backend). Es una solicitud de la app móvil: **no se cambió nada** en `kanri-backend` ni en
`kanri-frontend`. Revisado con el backend en `feature/back_009` (`c25591be`, "Notificaciones: eventos por trigger con
condiciones…") y el frontend en `main` (`793686c`).

## 1. Qué ya hace la app móvil

Con las rutas actuales (`GET /notifications/all`, `PUT /notifications/update/{id}`, `PUT /notifications/update_all`) la app ya
tiene la pestaña de notificaciones, el numerito rojo en la campana (`meta.unread`), tocar una para abrir la ficha técnica u
orden de producción (por `model_type` + `model_id`), "Marcar todas" y, **con la app abierta**, vibración, sonido y un aviso
arriba cuando llega una nueva. Con la app en segundo plano muestra una notificación del sistema con la vista previa, pero
solo si la app sigue viva.

Lo que **falta y depende del backend** (sin crear tablas nuevas, ver punto 2): que llegue la notificación con el celular bloqueado o la app cerrada, "como
WhatsApp" (sonido, vista previa en la pantalla de bloqueo, numerito en el ícono). Eso solo lo hace una notificación **push**
enviada por los servidores de Google (Android) y Apple (iPhone). Hoy el backend no tiene nada de eso (se buscó `expo`, `fcm`,
`device_token`, `push_token`, `apns`: sin resultados). Además el tiempo real por Reverb no está configurado en ningún `.env`
que se pueda ver (ver punto 5).

## 2. Qué hay que construir en el backend (push con Expo)

La app usa Expo, así que lo más simple es enviar el push con la **Expo Push API** (no hace falta hablar directo con Google ni
Apple desde el backend).

### 2.1 Dónde guardar el token del celular: en la sesión (sin tabla nueva)

Regla del backend: **no crear tablas nuevas**. No hace falta una `user_devices`: cada inicio de sesión ya crea una fila en
`personal_access_tokens` (Sanctum, `AuthController::login`, línea ~176: `$user->createToken('auth_token')`), y esa fila ya es
**un celular o navegador por sesión**. Ahí mismo se guarda el token de Expo:

- Migración que **solo agrega dos columnas nulas** a la tabla existente `personal_access_tokens` (no crea tablas):
  - `push_token` `string(255)` nullable (formato `ExponentPushToken[xxxxxxxx]`), con índice.
  - `push_platform` `string(10)` nullable (`android` / `ios`).
- Guardarlas con `$request->user()->currentAccessToken()->forceFill([...])->save()` (el modelo de Sanctum no las trae en
  `$fillable`).

Por qué es mejor que una tabla aparte:

- **Cerrar sesión borra el aviso solo.** `AuthController::logout` (línea ~285) ya hace `currentAccessToken()->delete()`: al
  borrarse la sesión desaparece su `push_token` y ese celular deja de recibir avisos. No hace falta ruta de borrado.
- **Cambio de usuario en el mismo celular:** el segundo usuario inicia sesión y crea su propia fila; la del primero ya se borró
  al cerrar sesión. No hay tokens duplicados ni que "mover" de dueño.
- **Varios celulares por usuario:** cada uno es una sesión distinta, con su propio `push_token`.
- **Expiración:** si la sesión vence o se revoca, el push también se corta. (Si el token de la sesión tiene `expires_at`,
  filtrar las que ya vencieron al enviar.)

Alternativa **sin tocar el esquema** (solo si ni siquiera se permite agregar columnas): guardar el token dentro de
`abilities` de la misma sesión (que es un arreglo JSON, hoy `["*"]`) como una habilidad extra, por ejemplo
`["*", "push:ExponentPushToken[xxxx]"]`. `tokenCan()` sigue funcionando por el `*`. Es menos limpio (se mezcla un dato con los
permisos y hay que buscarlo con `LIKE`/JSON), por eso la recomendación es la de las dos columnas.

### 2.2 Cómo llega el token desde la app (una sola ruta, sin tabla)

Una ruta autenticada que guarda el token en la sesión actual:

- `PUT /auth/push_token` (en el grupo `/auth` de `routes/api.php`, junto a `/logout` y `/user`), body
  `{ push_token, platform }` (ambos `required`; `push_token` con la forma `ExponentPushToken[...]` o `ExpoPushToken[...]`;
  `platform` `in:android,ios`). Guarda en `currentAccessToken()` y responde con el mensaje estándar. Con su `FormRequest`
  y Swagger como el resto. No necesita permiso por rol: cualquier usuario con sesión registra su propio celular.
- Si el celular manda un token que ya está en **otra** sesión (por ejemplo, la sesión vieja de otro usuario que no cerró
  bien), limpiar `push_token` de esa otra fila para que el aviso no llegue a la persona equivocada.

La app llama esta ruta después de iniciar sesión (y cuando Expo cambia el token). Al cerrar sesión no hace falta otra llamada.

### 2.3 Enviar el push

En `app/Jobs/SendNotification.php`, después de marcar la notificación como `Enviada` y de `NotificationSent::dispatch(...)`
(línea ~31), enviar también el push a **todas las sesiones del usuario que tengan `push_token`** (
`PersonalAccessToken::where('tokenable_type', User::class)->where('tokenable_id', $user->id)->whereNotNull('push_token')`,
sin las vencidas):

```
POST https://exp.host/--/api/v2/push/send
Content-Type: application/json
Accept: application/json

[
  {
    "to": "ExponentPushToken[...]",
    "title": "<notification->title>",
    "body": "<texto plano del message>",
    "data": { "id": 12, "path": null, "model_type": "App\\Models\\TechnicalSheet", "model_id": 212 },
    "sound": "default",
    "channelId": "kanri-notifications",
    "priority": "high",
    "badge": <notificaciones sin leer del usuario>
  }
]
```

Puntos importantes:

- **`body` en texto plano.** `message` es HTML (etiquetas permitidas: `p, br, strong, b, em, i, u, s, ul, ol, li, span, h2, h3`,
  ver `NotificationService.php` líneas 25 y 363-389). Para el push usar `strip_tags` (con saltos de línea en `</p>`, `<br>`,
  `</li>`) y decodificar entidades. Acortar a ~150 caracteres; el celular corta lo demás.
- **`channelId` debe ser exactamente `kanri-notifications`** (el canal de Android que crea la app, con el sonido propio). Si el
  canal no existe en el celular, Android lo manda con el sonido por defecto.
- **`badge`** (iPhone): el total sin leer del usuario (el mismo que `meta.unread` de `GET /notifications/all`).
- **`data`**: lo que la app necesita para abrir el registro al tocar. Enviar `id`, `path`, `model_type`, `model_id` tal como
  están en la notificación.
- **Lotes de hasta 100 mensajes** por petición a Expo.
- **No bloquear** el guardado ni la cola si Expo falla: capturar el error, registrarlo en el log y seguir (el aviso ya queda en
  la lista de la app y por Reverb).
- **Excluir al actor** si la alerta tiene `exclude_actor` (ya lo resuelve `NotificationService::notify` antes de guardar; solo
  hay que enviar a quienes recibieron la fila).

### 2.4 Limpiar tokens inválidos (recibos)

Expo responde en cada envío con un `ticket`. Si el celular desinstaló la app o el token venció, el recibo llega después con
`details.error = "DeviceNotRegistered"`. Un job programado ~15 minutos después debe pedir
`POST https://exp.host/--/api/v2/push/getReceipts` con los `ticket id` y **poner en `null` el `push_token`** de esa sesión (la sesión sigue
valida para la API, solo deja de recibir push). Si no, se siguen enviando avisos a tokens muertos y Expo puede limitar el envío.

### 2.5 Cola

`SendNotification` es un job (`ShouldQueue`, `tries = 3`). Hoy el `.env` local tiene `QUEUE_CONNECTION=sync`. En producción el
worker de colas (`php artisan queue:work`) debe estar corriendo; si no, ni el push ni el evento de Reverb salen. Confirmar que
está configurado y supervisado.

## 3. Credenciales (las pone el dueño de la cuenta en EAS, no el backend)

El push real solo funciona con una build de la app (no con Expo Go):

- **Android:** proyecto de Firebase y la llave de cuenta de servicio **FCM V1** subida a EAS (`eas credentials`).
- **iPhone:** una cuenta de Apple Developer (de pago) y la llave **APNs** subida a EAS.
- Opcional: activar el "token de acceso" de Expo para la Push API (seguridad reforzada) y guardarlo en el `.env` del backend.

La app ya tiene el `projectId` de EAS (`app.json` → `extra.eas.projectId`). Cuando el backend tenga la ruta `PUT /auth/push_token`,
la app registrará el token al iniciar sesión.

## 4. Datos de las notificaciones que conviene revisar

Hallazgos de la revisión, útiles para el push y para abrir bien el registro al tocar:

1. **`path` siempre llega `null`.** `NotificationService::notify` (líneas ~106-115) guarda `model_type` y `model_id`, pero nunca
   asigna `path`. La app abre la pantalla por `model_type` (hoy solo `App\Models\TechnicalSheet` y `App\Models\ProductionOrder`).
   Si el backend va a llenar `path`, que sea una ruta que exista en la app (por ejemplo `/products/technical-sheet`); si no, se
   puede dejar vacío.
2. **Payload de `NotificationSent` (Reverb):** `broadcastWith` manda `$this->notification->toArray()`, que **no incluye**
   `notification_type` (ícono y color) ni las fechas con formato. Por eso las apps (la web también) no insertan el evento tal
   cual: lo usan solo para volver a pedir la primera página de `GET /notifications/all`. Si se quiere evitar esa segunda
   petición, mandar el mismo recurso que `NotificationResource`.
3. **`/notifications/all` solo trae las `Enviada`** (`where('status', Notification::SENT)`). Está bien, pero para el push usar el
   mismo criterio: enviar solo cuando pasa a `Enviada`.

## 5. Reverb (tiempo real con la app abierta)

La web y la app abierta reciben las notificaciones por **Reverb** (`NotificationSent` en el canal privado
`App.Models.User.{id}`, evento `.notification.sent`; autenticación en `POST /api/broadcasting/auth`). En el repo:

- `.env` y `.env.example` del backend: `BROADCAST_CONNECTION=log` y sin ninguna variable `REVERB_*`.
- `.env` del frontend: solo `VITE_BASE_URL_API`, sin `VITE_REVERB_*`.

Es decir, el código existe pero no se ve configurado en este entorno. Para activarlo (local y producción):

1. Backend: `BROADCAST_CONNECTION=reverb`, `REVERB_APP_ID`, `REVERB_APP_KEY`, `REVERB_APP_SECRET`, `REVERB_HOST`, `REVERB_PORT`,
   `REVERB_SCHEME`, y `php artisan reverb:start` corriendo (con proxy/SSL en producción).
2. Pasar a la app móvil (**son públicos, sin el secret**): `REVERB_APP_KEY`, `REVERB_HOST`, `REVERB_PORT` y `REVERB_SCHEME`. La
   app los lee de `EXPO_PUBLIC_REVERB_APP_KEY`, `EXPO_PUBLIC_REVERB_HOST`, `EXPO_PUBLIC_REVERB_PORT` y
   `EXPO_PUBLIC_REVERB_SCHEME`. Sin ellos, la app solo revisa las notificaciones cada 45 segundos con la app abierta.
3. Confirmar que el socket del canal privado funciona con Bearer (Sanctum) desde fuera del navegador (sin cookie): la app
   llama a `POST /api/broadcasting/auth` con `socket_id` y `channel_name` y el token en el encabezado.

## 6. Pruebas sugeridas

- Registrar un token (`PUT /auth/push_token`) con el mismo usuario desde dos celulares (dos sesiones): cada sesión guarda el suyo.
  Registrar el mismo token desde otra sesión: se limpia de la anterior, no queda repetido.
- Cambiar el estado de una ficha técnica que dispare una alerta: el job envía el push a todos los tokens del usuario y el
  `body` sale sin HTML.
- Con la app cerrada y el celular bloqueado: llega con sonido, título y vista previa; al tocarla abre la ficha u orden.
- Cerrar sesión en la app (`POST /auth/logout`): la sesión se borra con su `push_token` y ese celular deja de recibir avisos.
- Token inválido: el recibo trae `DeviceNotRegistered` y el job deja el `push_token` de esa sesión en `null`.
- Expo caído o respuesta de error: la notificación igual queda `Enviada`, sale por Reverb y aparece en la lista.
