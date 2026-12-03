# Movimientos: datos nuevos que usa la app móvil (para llevarlos a la web)

Para quien mantiene el frontend web. Son los datos que la app móvil ya muestra en Movimientos y que la web todavía no
muestra, o muestra distinto. Todos salen de lo que el backend ya manda en `/movements` y `/movements/{id}`; no hace
falta tocar el backend, salvo el punto 3.

## 1. Color del proceso

- **Dato:** `movement.model.settings.color` (texto `#RRGGBB`). Es el color que se configura en Procesos (campo "Color").
- **Dónde se muestra:** en el listado, una etiqueta con el nombre del proceso (`movement.model.name`, por ejemplo
  "CORTE") junto a la referencia. Fondo del mismo color con transparencia, borde y texto del color, y un punto.
- **Sin color:** si el proceso no tiene color (o no es un `#RRGGBB` válido) se usa el azul marino de la app.

## 2. Subcategoría

- **Dato:** `production_order_detail.model.subcategory.name`.
- **Dónde se muestra:** en una línea propia, debajo del tipo de prenda, junto a la categoría: `CATEGORÍA · SUBCATEGORÍA`
  (por ejemplo `MODA · WIDE LEG`). La categoría ya salía en la web (`model.subcategory.category[0].name`); la
  subcategoría no.
- **Orden de las líneas de la tarjeta:** referencia con el proceso a la derecha → marca · colección → tipo de prenda →
  categoría · subcategoría → color → destino.

## 3. Categoría y subcategoría no tienen código

`Category` y `Subcategory` solo guardan `item_id`, `name`, `description` y `settings`; los seeders y los formularios
(web y móvil) solo piden nombre y descripción. Por eso se muestran sin código. A diferencia del tipo de prenda
(`garment_type.settings.code`, "1006 - CLASICO") y del color (`color.settings.code`, "10031 - CLARO").

Si se quiere mostrar `código - nombre` también en ellas, hay que agregar el código en `settings` de categoría y
subcategoría (backend y formularios). La app ya está lista para mostrarlo cuando exista.

## 4. Color del destino

La web ya define el color de cada destino en `src/scss/style.scss` (`.destination-indicator`). La app móvil usa el mismo
en el listado de Movimientos, como una barra vertical junto a "Destino · …":

| Destino  | Color     |
| -------- | --------- |
| NACIONAL | `#3b82f6` |
| MEDELLIN | `#8b5cf6` |
| STARA    | `#10b981` |

Cualquier otro destino se muestra con una barra gris. En la web, el listado de Movimientos no usa este color hoy.

## 5. Ocultar las tallas en 0

La web muestra todas las tallas de la marca como columnas aunque no estén en la orden de producción. En la app móvil
se ocultan las que no tienen nada, en tres lugares:

- **Curva por talla** (Curva / Ingreso / Salida / Saldo): se oculta la talla si los cuatro valores son 0.
- **Traslado de unidades:** se oculta la talla si su saldo es 0, no se pidió trasladar nada de ella y no falta nada
  por cubrir ("Disponible 0 de 0").
- **Resumen de ingresos y salidas:** al abrir un grupo (Aprobado, Pendiente…) solo se listan las tallas con unidades.

Una talla con cualquier valor distinto de 0 se sigue mostrando, para no esconder datos reales.
