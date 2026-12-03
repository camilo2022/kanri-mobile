# Traslado de unidades: el backend no valida que haya saldo (se puede trasladar dos veces lo mismo)

Para la desarrolladora (backend y frontend web). Es un hallazgo de revisión: **no se cambió nada** en `kanri-backend` ni en
`kanri-frontend`. Revisado con ambos repositorios al día (`git pull`: backend `feature/back_009` en `8e33b255`, frontend `main`).

## 1. Qué pasó

En Movimientos, con el proceso del lote que tenía la talla **08** con **8 unidades** de saldo, se hizo un traslado de las
8 al proceso siguiente. El traslado quedó **Pendiente** (el otro proceso aún no lo aprueba). Aun así la pantalla seguía
mostrando **"Disponible 8 de 8"** para esa talla.

Lo que debe pasar: con 8 unidades y 8 ya enviadas (aunque estén Pendientes) el saldo es **0**. La pantalla debe decir
**0 de 8** (0 disponibles de 8 recibidas) y **no debe dejar trasladar** más de esa talla, ni desde la web, ni desde la app,
ni llamando a la API directamente.

## 2. Cómo se calcula el saldo (igual en web y app)

`Show.js` de la web (líneas 57-91) y la app móvil usan la misma cuenta, por talla:

```
saldo = Σ ingresos APROBADOS
      − Σ (salidas APROBADAS o PENDIENTES − unidades recibidas por redistribución + unidades donadas por redistribución)
```

Es decir, un traslado **Pendiente ya descuenta** del saldo. Con el ejemplo: 8 − 8 = 0. Si la pantalla sigue en 8, es porque
no se volvió a cargar el movimiento después de guardar (ver punto 4), no porque la fórmula esté mal.

## 3. El problema de fondo: el backend no valida el saldo

Archivo: `app/Http/Requests/Movement/MovementSaveRequest.php`, método `withValidator`.

| Qué valida | Dónde | ¿Valida el saldo disponible? |
| --- | --- | --- |
| Proceso destino relacionado con el origen | líneas ~110-150 | No aplica |
| Detalle Pendiente / pertenece al movimiento (aprobar) | líneas ~152-215 | Solo compara con lo enviado, no con el saldo |
| Traslado **desde o hacia resguardo** | líneas 222-245 | **Sí**: "No hay suficientes unidades en el proceso. Disponible: N." (ingresos aprobados − salidas aprobadas y pendientes) |
| **Traslado normal** a un proceso anterior o siguiente | — | **No. No hay ninguna validación de saldo.** |
| Redistribuciones (talla que dona) | líneas 266-340 | Parcial, y con la cuenta incompleta (ver abajo) |

Consecuencias, todas comprobables leyendo el código:

1. **Un traslado normal con más unidades que el saldo se acepta.** `quantities.*.quantity` solo exige `required|numeric`
   (línea 62). No tiene `min`, ni se compara con nada. Se puede enviar 8 y luego otros 8 de la misma talla: el backend
   crea los dos (`MovementController::save`, rama sin `movement_detail_id`, líneas ~436-475) y el saldo queda en **−8**.
2. **Solo la pantalla impide el exceso.** La web limita lo que se escribe en el campo (`UnitTransferSection.js`, línea ~260:
   `Math.min(valor, availableTotal − otras)`), y la app móvil hace lo mismo. Si la pantalla tiene datos viejos, tiene dos
   pestañas abiertas, dos personas trasladan a la vez, o se llama a la API directo, el backend lo deja pasar.
3. **La cuenta de redistribución está incompleta.** En el bloque de redistribuciones (línea ~331):
   `available = original + received − donated`. Usa solo las redistribuciones de las salidas existentes y **no resta las
   unidades ya enviadas** de esa talla. Ejemplo: la talla 08 tiene 8, ya se enviaron 8 (Pendiente); ahora se pide donar
   5 de la talla 08 a otra talla: el backend calcula `8 + 0 − 0 = 8` disponibles y lo acepta; el saldo real es 0.
4. **No hay protección de concurrencia.** El guardado no corre en transacción ni bloquea el movimiento de origen. Dos
   peticiones simultáneas leen el mismo saldo y las dos pasan.
5. **Editar un traslado** (`movement_detail_id` sin `status`, líneas ~395-435): permite subir la cantidad de una talla sin
   mirar el saldo (solo recorta redistribuciones cuando baja).

## 4. Qué hace hoy cada front

**Web** (`kanri-frontend`):
- `src/views/pages/movements/Show.js` líneas 57-91 calcula `curve` (el saldo) desde `movement`, y se lo pasa a
  `UnitTransferSection` como `curve_original`.
- `src/components/UnitTransferSection.js`: `availableBySize` (línea 43) = ese saldo; limita lo escrito (línea ~260) y
  muestra la fila DISPONIBLE (líneas ~965-1040): el saldo tachado y el nuevo valor, en rojo si es 0.
- `src/views/pages/Movements.js` línea 105 (`save`): guarda y luego `await findMovement(...)`, así que el saldo se
  actualiza. Si `findMovement` falla, lanza el error.

**App móvil** (`kanri-mobile`):
- `src/modules/movements/movementModel.js` (`curveBySize`) con la misma fórmula.
- `src/modules/movements/MovementTransfer.js` y `transferModel.js` limitan lo escrito con el saldo.
- Después de guardar volvía a pedir el movimiento, pero si esa petición fallaba por red o por tiempo **no avisaba**: quedaba
  en pantalla el saldo viejo ("8 de 8"). Eso se corrigió en la app (ahora avisa y se puede deslizar para recargar).
- Se cambia el texto a **"Disponible X de Y"** con Y = unidades recibidas (aprobadas), para que el ejemplo diga "0 de 8".

## 5. Qué debería revisar y corregir la desarrolladora (o su agente)

### Backend (lo principal)

1. **Validar el saldo por talla en `MovementSaveRequest::withValidator` para todo traslado nuevo** (sin
   `movement_detail_id`), no solo el de resguardo. Reutilizar la cuenta que ya existe en el bloque de resguardo
   (líneas 227-245) y aplicarla a todos los destinos, con el mismo mensaje:
   `No hay suficientes unidades en el proceso. Disponible: N.`
   - Saldo de la talla = ingresos Aprobados − salidas Aprobadas y Pendientes (+ redistribuciones recibidas − donadas, como
     la cuenta de la web).
   - Rechazar también cantidades negativas o cero (`min:0`/`gt:0`) en `quantities.*.quantity`.
2. **Corregir la cuenta de las redistribuciones** (línea ~331) para que parta del saldo real de la talla (restando lo
   ya enviado), no de `original + received − donated`. Hoy acepta donar unidades que ya salieron.
3. **Edición de un traslado** (`movement_detail_id` pendiente): al subir una cantidad, validar contra el saldo sin contar
   el propio traslado que se edita.
4. **Concurrencia:** hacer el guardado dentro de `DB::transaction` y bloquear el movimiento de origen
   (`Movement::lockForUpdate()`) antes de calcular el saldo y crear el detalle, para que dos peticiones a la vez no pasen
   las dos. La validación del FormRequest corre antes de la transacción, así que conviene repetir la comprobación del saldo
   dentro del controlador/servicio (`MovementDetailService`) bajo el bloqueo.
5. **Pruebas sugeridas:**
   - saldo 8, traslado de 8 → ok; segundo traslado de 8 → 422 "Disponible: 0";
   - saldo 8, traslado de 9 → 422;
   - traslado Pendiente de 8 y luego rechazado/cancelado → el saldo vuelve a 8 y se puede volver a trasladar;
   - donar 5 de una talla cuyo saldo ya está en 0 → 422;
   - dos peticiones simultáneas de 8 sobre saldo 8 → una sola pasa.
6. Revisar `approve`, `decline` y `cancel` (`MovementApproveRequest`, `MovementDeclineRequest`, `MovementCancelRequest`) por
   si tienen el mismo hueco en otros flujos (aprobar más de lo enviado ya se valida; revisar que cancelar y rechazar
   devuelvan el saldo).

### Frontend web

1. **Mostrar el saldo en formato "disponible de recibido"** como pidió el negocio (ej. `0 de 8`) y deshabilitar las cajas
   de cantidad de las tallas con saldo 0 (hoy la web solo limita al escribir).
2. **Recarga después de guardar:** `Movements.js` ya hace `await findMovement`, pero conviene que, si esa recarga falla,
   se avise con un mensaje claro ("el traslado se guardó, pero no se pudo actualizar la pantalla") y no quede el saldo
   viejo en pantalla.
3. **Mostrar el error del backend** cuando llegue el 422 de saldo (campo `quantities.N.quantity`), cuando el backend lo
   empiece a devolver. Hoy la web limita en pantalla y no tendría dónde marcarlo.
4. **No confiar solo en la pantalla:** la web no debe ser la única barrera (punto 3.2); al corregir el backend, esta
   limitación del campo queda como ayuda visual.

## 6. Cómo reproducirlo (sin tocar datos reales)

1. Elegir un movimiento con una talla con saldo 8.
2. Trasladar 8 de esa talla al proceso siguiente → queda Pendiente.
3. Sin esperar la aprobación, enviar otro traslado de la misma talla (desde otra pestaña/ventana ya cargada antes del primer
   traslado, o con Postman al `POST /movements/save`).
4. Resultado actual: el backend responde 200 y crea el segundo traslado; el saldo de la talla queda en −8.
   Resultado esperado: 422 "No hay suficientes unidades en el proceso. Disponible: 0."
