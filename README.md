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

## Catálogo público

La carpeta `docs/` contiene una página para clientes que consulta `apk_catalog` en Supabase. Los cambios del catálogo aparecen al recargar la página. La tabla debe existir para que la página muestre las aplicaciones.

Para publicarla en GitHub Pages, abre **Settings → Pages**, elige **Deploy from a branch**, selecciona `main` y `/docs`, y guarda. GitHub mostrará la dirección pública cuando termine la publicación.

### Logos

Ejecuta `supabase-apk-logos.sql` una vez en **Supabase → SQL Editor** si ya habías creado el catálogo. En **Administrar aplicaciones** puedes editar cada aplicación y pegar el enlace HTTPS de su logo. El catálogo público mostrará el logo al recargarse. Algunos logos locales se recortaron de la imagen proporcionada y tienen la resolución de esa captura. Las aplicaciones sin logo muestran sus iniciales.

## Asistente del panel

El panel incluye un asistente flotante con saludo por usuario, ayuda de uso y avisos de códigos vencidos o por vencer (7 días). El estado exacto de los códigos se procesa localmente en la app; las preguntas generales se envían a una Supabase Edge Function junto con estadísticas sin teléfonos ni códigos de acceso.

Para activarlo en el proyecto Supabase:

1. Ejecuta `supabase-panel-assistant.sql` una vez en **Supabase → SQL Editor**.
2. Instala e inicia sesión en Supabase CLI, enlaza el proyecto `sxhupinyysffokplogvj` y despliega `supabase/functions/panel-assistant` con `supabase functions deploy panel-assistant`.
3. Inicia sesión como administrador en el APK, abre el asistente con el botón flotante, pulsa ⚙ y guarda una clave nueva de Gemini. La clave se guarda en Supabase Vault; no se muestra ni se incorpora al APK.

El asistente limita las consultas a 20 por minuto por IP y 500 al día en total. La clave de Gemini compartida anteriormente debe revocarse antes de guardar una nueva.
