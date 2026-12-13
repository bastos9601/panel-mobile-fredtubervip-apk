# FREDTUBERVIP Panel para Android

La aplicación empaqueta el frontend en `www/`, por lo que no necesita abrir el sitio de Netlify. La interfaz y la librería de Supabase están incluidas localmente. Las funciones de cuenta y datos siguen conectándose al proyecto de Supabase configurado en `www/app.js`, así que esas funciones requieren internet.

## Requisitos para generar la APK

- Node.js 20 o posterior
- Android Studio con Android SDK y Build Tools instalados
- Java 17

## Preparar y compilar

```powershell
npm install
npm run android:debug
```

La APK de depuración se genera en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Catálogo de APKs en Supabase

La app usa `www/app.js` como catálogo de respaldo. Para administrar nombres y enlaces desde el panel sin recompilar la APK, ejecuta una vez `supabase-apk-catalog.sql` en **Supabase → SQL Editor**. El script crea la tabla `apk_catalog`, activa RLS, permite lectura pública del catálogo y edición a usuarios autenticados (el inicio de sesión administrativo del panel usa Supabase Auth), e inserta las 17 aplicaciones iniciales.

Después, inicia sesión como administrador y abre **Administrar aplicaciones**. Los nombres y enlaces modificados allí se usan en los códigos existentes y en los nuevos mensajes de WhatsApp. Los revendedores solo leen el catálogo y no ven la pantalla de administración.
