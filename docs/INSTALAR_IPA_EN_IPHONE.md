# Instalar el IPA de Kanri en un iPhone desde otro computador (Windows)

El IPA se compila en GitHub (sin firmar) y se firma e instala desde el computador con **Sideloadly**. No hace falta Mac.

## 1. Qué necesitas

- Un computador con Windows y un cable USB para el iPhone.
- El archivo `app-unsigned.ipa` (ver el paso 2).
- Un **Apple ID** (el correo y la clave de Apple del dueño del iPhone). Con una cuenta gratuita la app dura **7 días**: pasado ese tiempo hay que volver a instalarla. Las claves las escribe cada persona en Sideloadly y no se guardan en este documento.
- iTunes y iCloud **de la página de Apple**, no de la Microsoft Store: https://www.apple.com/itunes/ (Sideloadly los necesita para reconocer el iPhone).
- Sideloadly: https://sideloadly.io

## 2. Conseguir el IPA

Opción A: copiar el archivo ya compilado `app-unsigned.ipa` (carpeta `Downloads\kanri-app` del computador principal) con una USB o por la nube.

Opción B: compilarlo de nuevo en GitHub (tarda unos 18 minutos).

1. Entrar a https://github.com/camilo2022/kanri-mobile/actions
2. Elegir el flujo **iOS IPA sin firmar** > **Run workflow** > rama `main`.
3. Cuando termine en verde, abrir la ejecución y descargar el artefacto **ipa** (viene en un .zip: dentro está `app-unsigned.ipa`).

El IPA usa la API de producción: `https://kanri-backend.orgbless.com/api`.

## 3. Preparar el iPhone (una sola vez)

1. Conectarlo al computador con el cable y tocar **Confiar en este equipo** (en el iPhone).
2. Activar el **Modo desarrollador**: Ajustes > Privacidad y seguridad > Modo desarrollador > activar. El iPhone se reinicia y al volver a encender pide confirmar con "Activar".

## 4. Instalar con Sideloadly

1. Abrir Sideloadly y comprobar que el iPhone aparece en la lista de dispositivos.
2. Arrastrar `app-unsigned.ipa` a la ventana (o usar el botón **IPA**).
3. Escribir el Apple ID en el campo correspondiente.
4. Pulsar **Start**. Sideloadly pedirá la clave del Apple ID: se escribe ahí, no en otro sitio.
5. Esperar el mensaje **Done**.

## 5. Confiar en la app (una sola vez por Apple ID)

En el iPhone: Ajustes > General > VPN y gestión de dispositivos > tocar el correo del Apple ID > **Confiar**. Después ya se puede abrir Kanri.

## 6. Problemas frecuentes

| Síntoma | Qué hacer |
|---|---|
| Sideloadly no ve el iPhone | Instalar iTunes e iCloud desde la página de Apple, desbloquear el iPhone y tocar "Confiar". |
| "No me deja abrir" la app | Falta activar el Modo desarrollador o tocar "Confiar" en VPN y gestión de dispositivos. |
| La app dejó de abrir a los 7 días | Es el límite de la cuenta gratuita: volver a instalar con Sideloadly (los datos se conservan si se instala encima). |
| Error con la cuenta de Apple | Cerrar sesión en Sideloadly (Settings) y volver a iniciar, o usar una contraseña específica de app si la cuenta tiene verificación en dos pasos. |
| Límite de apps con el Apple ID gratis | Las cuentas gratuitas permiten pocas apps firmadas a la vez: borrar alguna instalada con Sideloadly o usar otro Apple ID. |
| La app abre pero no conecta | Revisar que el iPhone tenga internet; el IPA apunta a la API de producción. |

## 7. Android

El APK se genera aparte con EAS Build (`npx eas-cli@latest build -p android --profile preview`) y se instala copiando el `.apk` al celular.
