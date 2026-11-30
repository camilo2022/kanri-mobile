# Emulador Android y flujo de trabajo — Kanri móvil

Guía para montar el emulador Android en un PC con Windows, ver ahí los cambios del código **al instante** (Expo Go + Metro) y trabajar con el agente de IA sin perder el contexto. Todo se hizo y se comprobó en el PC de Camilo el 30/11/2026; los problemas que aparecieron y su solución están en cada paso.

> **Para el agente de IA que lea esto:** este archivo es tu contexto. Lee primero la sección [Reglas de trabajo](#reglas-de-trabajo-para-el-agente) y la de [Flujo diario](#flujo-diario-cada-vez-que-se-cambia-código).

---

## 1. Cómo funciona (resumen)

```
Código (kanri-mobile)  ──►  Metro (npx expo start, puerto 8081)  ──►  Expo Go dentro del emulador
        ▲                                                                       │
   el agente edita                                              se recarga y se ve el cambio
```

- **Expo Go** es una app que ya viene instalada en el emulador y carga el código directamente desde Metro, el servidor de desarrollo que corre en el PC. Así no hay que generar un APK por cada cambio.
- El **APK** (`Kanri.apk`, paquete `com.orgbless.kanri`) es una copia congelada del código del día en que se construyó. **No recibe los cambios nuevos.** Para ver cambios de código hay que usar Expo Go.
- La app consume el backend de **producción**: `https://kanri-backend.orgbless.com/api`.

---

## 2. Requisitos

| Requisito | Detalle |
|---|---|
| Sistema | Windows 10/11 de 64 bits |
| RAM | 16 GB recomendados (funcionó con 12 GB) |
| Disco | Unos 8 GB libres (SDK + imagen del sistema) |
| Virtualización | **Activada en la BIOS** (ver paso 3). Sin ella el emulador no arranca |
| Node.js | 20 o superior (se usó Node 26) |
| Proyecto | `kanri-mobile` clonado, rama `main`, con `npm install` hecho |
| Internet | Para el SDK (~2 GB) |

---

## 3. Activar la virtualización (BIOS)

Se comprueba en el Administrador de tareas → Rendimiento → CPU: debe decir **Virtualización: Habilitada**. O en PowerShell:

```powershell
(Get-CimInstance Win32_Processor | Select -First 1).VirtualizationFirmwareEnabled   # debe dar True
```

Si da `False`, hay que activarla en la BIOS (no se puede desde Windows):

1. Reinicia y entra a la BIOS. En un Lenovo ThinkCentre es la tecla **F1** al encender (otras marcas: `Supr`, `F2`, `F10`).
2. Busca **Intel Virtualization Technology** (VT-x; en AMD, *SVM Mode*). En Lenovo suele estar en *Advanced → CPU Setup*.
3. Ponla en **Enabled**, guarda con **F10** y reinicia.

---

## 4. Instalar el emulador (Android SDK por línea de comandos)

No hace falta Android Studio. Todo va en `C:\android-sdk` (ruta corta y sin espacios, importante).

### 4.1 Java 17

El SDK necesita JDK 17 (el PC puede tener Java 8 por defecto: no importa, se usa 17 solo para el SDK).

```powershell
winget install EclipseAdoptium.Temurin.17.JDK
```

> En este PC `winget install Microsoft.OpenJDK.17` falló con "El hash del instalador no coincide". **No** se omitió la verificación: se usó Temurin, que sí pasó.

Queda en `C:\Program Files\Eclipse Adoptium\jdk-17.…-hotspot`. Ajusta la ruta exacta al comando de abajo.

### 4.2 Herramientas de línea de comandos

1. Descarga "Command line tools only" para Windows: <https://developer.android.com/studio#command-line-tools-only> (archivo `commandlinetools-win-…_latest.zip`).
2. Descomprímelo de forma que quede `C:\android-sdk\cmdline-tools\latest\bin\sdkmanager.bat`.

> **Trampa:** si descomprimes desde una ruta larga (por ejemplo la carpeta temporal del usuario) `Expand-Archive` falla con "No se puede encontrar una parte de la ruta". Descomprime en `C:\android-sdk\_tmp` y mueve la carpeta `cmdline-tools` a `C:\android-sdk\cmdline-tools\latest`.

### 4.3 Variables de entorno (sesión actual de PowerShell)

```powershell
$env:JAVA_HOME = "C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot"   # ajusta la versión
$env:Path = "$env:JAVA_HOME\bin;C:\android-sdk\cmdline-tools\latest\bin;C:\android-sdk\platform-tools;C:\android-sdk\emulator;" + $env:Path
$env:ANDROID_HOME = "C:\android-sdk"
$env:ANDROID_SDK_ROOT = "C:\android-sdk"
```

Para dejarlas fijas: Panel de control → Variables de entorno (agrega `ANDROID_HOME` y las rutas al `Path`).

### 4.4 Aceptar licencias

`sdkmanager --licenses` **no** acepta la entrada por tubería (`echo y |`) en PowerShell: dice "licenses not accepted". Funciona con un archivo de respuestas y `cmd`:

```powershell
Set-Content C:\android-sdk\yes.txt (("y`r`n") * 40) -NoNewline
cmd /c "C:\android-sdk\cmdline-tools\latest\bin\sdkmanager.bat --licenses < C:\android-sdk\yes.txt"
Remove-Item C:\android-sdk\yes.txt
```

Debe terminar con **"All SDK package licenses accepted"**.

### 4.5 Instalar los componentes

```powershell
sdkmanager "platform-tools" "emulator" "platforms;android-35" "system-images;android-35;google_apis;x86_64"
```

> **Trampa conocida:** `sdkmanager` se **colgó** descargando la imagen del sistema (1,6 GB): el porcentaje se quedó fijo y el archivo `.zip` en `C:\android-sdk\.temp` seguía en 0 MB. La conexión estaba bien (≈1–6 MB/s con `curl`).
>
> Solución: instala por `sdkmanager` solo `platform-tools`, `emulator` y `platforms;android-35`, y baja la imagen a mano con `curl` (se puede reanudar con `-C -`):
>
> ```powershell
> New-Item -ItemType Directory -Force C:\android-sdk\dl | Out-Null
> curl.exe -L -C - --retry 5 -o C:\android-sdk\dl\sysimg.zip https://dl.google.com/android/repository/sys-img/google_apis/x86_64-35_r09.zip
> New-Item -ItemType Directory -Force C:\android-sdk\system-images\android-35\google_apis | Out-Null
> Expand-Archive -LiteralPath C:\android-sdk\dl\sysimg.zip -DestinationPath C:\android-sdk\system-images\android-35\google_apis -Force
> ```
>
> Debe quedar `C:\android-sdk\system-images\android-35\google_apis\x86_64\` con `system.img` y `source.properties`. (Si el nombre `x86_64-35_r09.zip` ya no existe, ejecuta `sdkmanager --list` y busca la revisión vigente.) Cuando termine, borra `C:\android-sdk\dl`.
>
> Si tu CPU es ARM (Windows en ARM) usa la imagen `arm64-v8a`.

### 4.6 Driver de aceleración (AEHD) — con permisos de administrador

Aunque la virtualización esté activa, `emulator -accel-check` puede decir **"Android Emulator hypervisor driver is not installed"**. Hay que instalar el driver:

```powershell
sdkmanager "extras;google;Android_Emulator_Hypervisor_Driver"
# Instalarlo requiere administrador: esto abre el aviso de Windows (control de cuentas), acepta "Sí"
Start-Process cmd.exe -Verb RunAs -Wait -ArgumentList '/c','cd /d C:\android-sdk\extras\google\Android_Emulator_Hypervisor_Driver && silent_install.bat'
emulator -accel-check
```

Debe responder **"AEHD (version 2.2) is installed and usable."**

### 4.7 Crear el dispositivo virtual (Pixel 6, Android 15)

```powershell
cmd /c "echo no| avdmanager create avd -n kanri_test -k system-images;android-35;google_apis;x86_64 -d pixel_6 --force"
avdmanager list avd        # debe aparecer kanri_test
```

---

## 5. Arrancar el emulador

```powershell
Start-Process emulator -ArgumentList '-avd','kanri_test','-gpu','swiftshader_indirect'
adb wait-for-device
adb shell getprop sys.boot_completed      # cuando devuelva 1, ya cargó
adb devices                               # debe mostrar emulator-5554  device
```

El primer arranque tarda unos minutos. Opciones útiles: `-no-snapshot-load` (arranque limpio), `-wipe-data` (borra todo).

### El teclado no sale (solo una barrita lateral)

Si al tocar un campo de texto aparece solo una barra vertical a la izquierda (borrar, tab, emoji, menú) y no el teclado, **no es un error de la app**. El emulador expone un teclado físico y Gboard activa su modo de escritura con lápiz. Solución:

1. Toca el icono **≡** de la barra lateral → **Settings** → **Write in text fields**.
2. Apaga **"Use stylus to write in text fields"**.

Después el teclado sale normal, pegado abajo. (Mientras tanto, el teclado de tu PC escribe en el emulador.)

---

## 6. Ver el código en el emulador (Expo Go + Metro)

```powershell
cd C:\ruta\a\kanri-mobile
git checkout main
git pull
npm install

$env:EXPO_PUBLIC_API_URL = "https://kanri-backend.orgbless.com/api"
$env:ANDROID_HOME = "C:\android-sdk"
npx expo start --android --port 8081
```

- La primera vez Expo **descarga e instala Expo Go** en el emulador y abre el proyecto (tarda 1–3 minutos; el primer bundle unos 35 s).
- La primera vez Expo Go muestra su **menú de desarrollador**; ciérralo con la X.
- Deja esa terminal abierta: es **Metro**. Si se cierra, el emulador ya no recibe cambios.
- Comprobar que corre: `http://localhost:8081/status` responde `packager-status:running`.

### Iniciar sesión

Inicia sesión **a mano** en la app del emulador. Expo Go guarda su propia sesión, aparte de la del APK. **Nunca** escribas contraseñas en scripts, archivos ni se las des al agente.

### Recargar el emulador a mano (para que tome los últimos cambios)

Normalmente Metro recarga solo (Fast Refresh). Para forzarlo del todo, cierra Expo Go y vuelve a abrir el proyecto. La URL usa la IP de tu PC en la red (`ipconfig` → "Dirección IPv4"; en el PC de Camilo era `192.168.0.152`):

```powershell
adb shell am force-stop host.exp.exponent
adb shell am start -a android.intent.action.VIEW -d "exp://TU_IP:8081" host.exp.exponent
```

Expo Go muestra una pantalla de carga "KANRI" 20–40 s mientras trae el código; es normal.

---

## 7. Usar el APK (alternativa, solo para probar una versión congelada)

```powershell
adb install -r C:\ruta\al\Kanri.apk
adb shell monkey -p com.orgbless.kanri -c android.intent.category.LAUNCHER 1
```

El APK **no** incluye los cambios hechos después de construirlo. Para generar uno nuevo: `npx eas-cli@latest build -p android --profile preview` (requiere iniciar sesión en Expo con la cuenta del proyecto).

---

## 8. Comandos adb útiles

```powershell
adb devices                                  # ver emuladores
adb shell screencap -p /sdcard/x.png         # captura de pantalla…
adb pull /sdcard/x.png captura.png           # …y traerla al PC
adb shell input keyevent KEYCODE_BACK        # botón Atrás
adb logcat -s ReactNativeJS                  # logs de la app
adb shell svc wifi disable                   # simular sin conexión (enable para volver)
adb shell wm size 720x1280                   # pantalla pequeña (adb shell wm size reset)
```

> No uses `adb exec-out screencap -p > archivo.png` en PowerShell: corrompe el binario. Usa `screencap` + `pull`.
> En Git Bash antepón `MSYS_NO_PATHCONV=1` a los comandos `adb shell` con rutas (`/sdcard/...`).

---

## 9. Flujo diario: cada vez que se cambia código

1. `git pull` en `main` antes de empezar (y avisa si hay conflictos).
2. Metro corriendo y el emulador abierto en Expo Go.
3. Se hace el cambio de código.
4. `npx expo lint <archivos>` (y `npx tsc --noEmit` si aplica) sin errores.
5. **Se recarga el emulador** para ver el resultado (sección 6) y se revisa con una captura.
6. Solo cuando la persona lo pida: `git add`, `git commit` y `git push origin main`. Todo queda en la rama **main**.

---

## 10. Reglas de trabajo para el agente

Estas reglas salen de lo que pidió Camilo durante el trabajo. Sigue las que apliquen:

- **Recarga el emulador después de cada cambio de código**, sin que te lo pidan, y comprueba el resultado con una captura.
- **Mientras alguien use el emulador, no toques la pantalla** (`adb shell input tap/swipe`): ya pasó que un toque de prueba abrió un campo de un reporte. Usa capturas; toca solo si te lo piden o para verificar algo concreto.
- **Contraseñas:** nunca las escribas, guardes ni repitas. Si la sesión cae, la persona inicia sesión. Si una captura deja ver una contraseña, no la guardes ni la repitas.
- **Datos de prueba:** siempre marcados "PRUEBA CLAUDE". No borres registros reales (solo desactiva los que tú creaste). No toques roles/permisos, `@supera`, configuración global ni la Llave de IA. No subas archivos ni descargues Excel/PDF sin permiso. La app apunta a **producción**.
- **No actives ni reactives reglas** ni nada que afecte la producción.
- **Commit y push** solo cuando la persona lo pida, y a la rama `main`. Termina los mensajes de commit con la línea de coautoría que indique tu sistema.
- La **web es referencia funcional, no visual**: si algo no existe en la web (por ejemplo, filtros o etiquetas), no debe existir en el móvil. El móvil respeta `DISENO-MOVIL.md`.
- Las fallas que dependen del backend se anotan y se reportan, no se parchean en el móvil.
- Antes de tocar APIs de Expo/React Native, revisa `AGENTS.md` (Expo cambia en cada versión; el proyecto usa Expo SDK 58).

---

## 11. Lo que se hizo (30/11/2026) — para ponerse al día

Todo está en `main`. Commits recientes: `dd5202b`, `958f582`, `2c7c57b`, `43c53e5` y los posteriores.

- **Movimientos:** se quitaron las etiquetas Recientes/Antiguos/Actualizados (la web no tiene orden). "Solo con inventario / Todos los movimientos" quedó dentro del icono de filtro junto al buscador.
- **Gestión de Producción:**
  - El resumen de la programación es un acordeón cerrado por defecto (la marca queda como subtítulo).
  - Marca, categoría y subcategoría pasaron a una hoja de filtros con el icono junto al buscador. Se quitó el filtro por estado de la orden (la web no lo tiene).
  - La prioridad se muestra con **estrellas** como en la web (una por nivel, la actual con su número), en la tarjeta de cada orden y en el editor de prioridad.
- **Reportes:** "Filtros aplicables" es un acordeón cerrado por defecto.
- **Perfil:** se quitó el indicador de ingreso; "Salud" pasó a "Datos empleados" (ARL, Salud (EPS), Fondo de pensión, Caja de compensación); "Roles y permisos" es plegable y arranca cerrado.
- **Listados:** se quitaron las fichas "Todos/Activos" (la web no las tiene). Los listados siguen mostrando todo por defecto.
- **Países:** el círculo de cada tarjeta y la cabecera de las validaciones del teléfono muestran la **bandera** a partir del código ISO2 (`src/utils/countryFlag.js`).
- **Inicio → Atajos:** se quitó el acceso a Auditoría; quedan Mi perfil, Buscar una opción y Actualizar permisos.

Fallas abiertas que dependen del backend (detalle en el informe de pruebas): M-13 (crítica), M-14, M-15, K-13/M-20 y M-30 (lentitud en G. Colecciones/Producción). M-19 (memoria) está por confirmar.

---

## 12. Problemas frecuentes

| Problema | Solución |
|---|---|
| `emulator -accel-check`: "hypervisor driver is not installed" | Instalar AEHD con administrador (4.6) |
| `VirtualizationFirmwareEnabled: False` | Activar VT-x en la BIOS (3) |
| `sdkmanager` no encuentra Java o falla | Usar JDK 17 (`JAVA_HOME`) y reabrir la terminal |
| `sdkmanager --licenses` dice "not accepted" | Usar el archivo de respuestas con `cmd` (4.4) |
| La descarga de la imagen se queda fija | Bajarla con `curl -C -` (4.5) |
| `Expand-Archive` falla por ruta larga | Descomprimir en una ruta corta (4.2) |
| Pantalla en blanco/"KANRI" mucho rato | Esperar 20–40 s; si sigue, Metro no corre: reiniciarlo (6) |
| Expo Go no encuentra el servidor | Metro en el puerto 8081 y la IP correcta en `exp://TU_IP:8081` |
| Solo sale una barra lateral y no el teclado | Apagar la escritura con lápiz de Gboard (5) |
| Cambios que "no se ven" | Estás en el APK, no en Expo Go (7) |
| `adb devices` vacío | `adb kill-server` y `adb start-server`; espera a que el emulador cargue |

---

## 13. Desinstalar todo

```powershell
adb emu kill
Remove-Item -Recurse -Force C:\android-sdk
Remove-Item -Recurse -Force "$env:USERPROFILE\.android"      # contiene los AVD
winget uninstall EclipseAdoptium.Temurin.17.JDK
```

Y quita las variables `ANDROID_HOME` / `ANDROID_SDK_ROOT` y las rutas del `Path`. El driver AEHD se quita con `sc stop aehd` y `sc delete aehd` desde una consola de administrador.
