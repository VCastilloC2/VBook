# VBook

VBook es una aplicación de lectura digital desarrollada con React Native que transforma tu celular o tablet en un lector de libros electrónicos. Permite leer PDF, EPUB, DOCX y otros documentos, con almacenamiento local y en la nube, lectura sin conexión, marcadores, notas, resaltados y sincronización entre dispositivos.

---

## Características principales

* **Soporte multiformato:** Lectura fluida de archivos PDF, EPUB, DOCX y otros formatos de documentos.
* **Almacenamiento híbrido:** Acceso a libros guardados localmente en el dispositivo y respaldados en la nube.
* **Modo sin conexión:** Descarga tus documentos para leer en cualquier lugar sin necesidad de conexión a internet.
* **Herramientas de estudio:** Creación de marcadores, notas personalizadas y resaltado de texto.
* **Sincronización multiplataforma:** Continuidad de lectura, progreso y anotaciones sincronizados entre todos tus dispositivos.

---

## Requisitos previos

* **Node.js** (versión LTS recomendada) y **npm**, **yarn** o **pnpm**.
* **Android:** Android Studio, Android SDK y un emulador configurado o dispositivo físico con depuración USB (`adb`).
* **iOS:** macOS con **Xcode** y simulador iOS instalado (obligatorio para compilar iOS).
* **Web:** Navegador moderno (Chrome, Edge, Firefox, Safari).
* *(Opcional)* **Expo CLI / EAS CLI** si el proyecto utiliza el ecosistema Expo.

---

## Instalación de dependencias

```bash
git clone <URL_DEL_REPOSITORIO>
cd VBook
npm install
```

> Si el proyecto usa **Expo**, instala o verifica dependencias compatibles con tu SDK ejecutando:
> ```bash
> npx expo install
> ```

---

## Ejecución en todos los entornos

### 1. Servidor de desarrollo (Metro Bundler)

* **Con Expo:**
  ```bash
  npx expo start
  ```

* **Con React Native CLI (sin Expo):**
  ```bash
  npx react-native start
  ```

---

### 2. Android (Emulador o dispositivo físico)

* **Con Expo:**
  ```bash
  npx expo run:android
  ```
  *(Para probar rápido en dispositivo con Expo Go sin compilar nativo, usa `npx expo start` y escanea el QR).*

* **Con React Native CLI:**
  ```bash
  npx react-native run-android
  ```

* **Dispositivo físico por USB (verificación):**
  ```bash
  adb devices
  ```

---

### 3. iOS (Simulador o dispositivo físico — solo macOS)

* **Con Expo:**
  ```bash
  npx expo run:ios
  ```

* **Con React Native CLI:**
  ```bash
  npx react-native run-ios
  ```

---

### 4. Web (Navegador)

React Native ejecuta en web principalmente mediante **Expo Web** (o `react-native-web` en configuraciones personalizadas):

```bash
npx expo start --web
```

---

## Compilación para producción y distribución

* **Con EAS (Android, iOS y Web):**
  ```bash
  npm install -g eas-cli
  eas login
  eas build --platform all
  ```

* **Android Release local (React Native CLI):**
  ```bash
  cd android && ./gradlew assembleRelease
  ```
  *(En Windows PowerShell usa `.\gradlew.bat assembleRelease`).*

* **Exportación Web estática (Expo):**
  ```bash
  npx expo export --platform web
  ```