# Configuración de nube para VBook

## Supabase

1. Crea un proyecto Supabase y ejecuta `migrations/0001_initial.sql` en SQL Editor, o aplica la migración con Supabase CLI.
2. Configura las variables del proyecto en el entorno local copiando `.env.example` a `.env` y completando la URL, la clave publicable (anon/publishable) y Cloudinary.
3. No pongas claves privadas de Tigris en `.env` de Expo: `EXPO_PUBLIC_*` termina dentro del bundle de la app.
4. En Supabase Dashboard, habilita **Authentication → Providers → Anonymous Sign-Ins**. VBook usa una sesión anónima persistente para autorizar URLs firmadas de Tigris sin pedirle una cuenta al usuario.

## Respaldo Tigris

Desde la organización correcta de Tigris, crea el bucket privado que VBook espera y una clave limitada a ese bucket:

```sh
tigris mk vbook-library
tigris access-keys create vbook-supabase --bucket vbook-library --role Editor
```

`tigris mk` crea buckets privados por defecto. Guarda el ID y el secreto de la clave cuando Tigris los muestre; el secreto solo se revela al crearla. No uses `--public`.

Configura estos secretos en el proyecto Supabase, nunca en el cliente:

```sh
supabase secrets set TIGRIS_ENDPOINT=https://t3.storage.dev
supabase secrets set TIGRIS_BUCKET=vbook-library
supabase secrets set TIGRIS_ACCESS_KEY_ID=...
supabase secrets set TIGRIS_SECRET_ACCESS_KEY=...
```

Vincula el proyecto con `supabase link --project-ref <PROJECT_REF>` y despliega `tigris-upload-url`, `tigris-download-url` y `tigris-quota` con `supabase functions deploy <FUNCTION_NAME>`. Las funciones validan el JWT, aíslan objetos por ID de usuario, firman URLs válidas durante cinco minutos y limitan el respaldo a 5 GiB por usuario.

La app envía archivos directamente a Tigris con una URL prefirmada y mantiene los libros localmente. Al tocar **Enviar a Tigris** en un libro, se conserva una copia remota; si el teléfono está sin conexión, se pone en cola y se reintenta cuando vuelve la conectividad. La clave S3 nunca sale del servidor.

## Cloudinary

Usa un upload preset unsigned dedicado a imágenes, con límites de tamaño y formatos de imagen activados en Cloudinary. El cliente solo sube portadas; no sube archivos de libros a Cloudinary.
