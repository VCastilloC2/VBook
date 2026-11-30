# Configuración de nube para VBook

## Supabase

1. Crea un proyecto Supabase y ejecuta `migrations/0001_initial.sql` en SQL Editor, o aplica la migración con Supabase CLI.
2. Configura las variables del proyecto en el entorno local copiando `.env.example` a `.env` y completando la URL, la clave publicable (anon/publishable) y Cloudinary.
3. No pongas claves privadas de Tigris en `.env` de Expo: `EXPO_PUBLIC_*` termina dentro del bundle de la app.

## Respaldo Tigris

El bucket de Tigris debe ser privado. Configura estos secretos en el proyecto Supabase, nunca en el cliente:

```sh
supabase secrets set TIGRIS_ENDPOINT=https://fly.storage.tigris.dev
supabase secrets set TIGRIS_BUCKET=vbook-library
supabase secrets set TIGRIS_ACCESS_KEY_ID=...
supabase secrets set TIGRIS_SECRET_ACCESS_KEY=...
```

Despliega `tigris-upload-url`, `tigris-download-url` y `tigris-quota` con Supabase CLI. Las funciones validan el JWT, aíslan objetos por ID de usuario, firman URLs válidas durante cinco minutos y limitan el respaldo a 5 GiB por usuario.

La app envía archivos directamente a Tigris con una URL prefirmada y mantiene los libros localmente. La clave S3 nunca sale del servidor.

## Cloudinary

Usa un upload preset unsigned dedicado a imágenes, con límites de tamaño y formatos de imagen activados en Cloudinary. El cliente solo sube portadas; no sube archivos de libros a Cloudinary.