# chiloe-biodiversidad-mobile

App Android (React Native bare CLI + módulo nativo C++ con NDK Camera2) para la biblioteca de **biodiversidad de Chiloé**. Cliente del backend de microservicios.

- Backend (origen del proyecto, plan maestro y ADRs): https://github.com/hapcosa/Chilo-FloraApiDevops
- Plan maestro: ver `docs/PLAN_MAESTRO.md` en el repo backend.
- Este repo está registrado como submódulo `mobile/` en el repo backend.

## Estado

- React Native 0.86, TypeScript estricto, Android bare sin Expo.
- Login local y Google Sign-In contra `auth-service`.
- JWT guardado en Keychain.
- Pantallas: Biblioteca, Detalle, Login y Perfil.
- Cache SQLite local (`react-native-quick-sqlite`) con sincronización inicial de especies.
- Cámara NDK MVP: módulo C++/JNI en `android/app/src/main/cpp/`, controles ISO/exposición/foco y `CameraScreen` sin preview para capturar JPEG. Pendiente validar en hardware real.
- Cola offline de avistamientos en SQLite y worker de sincronización al volver la red.
- Clima y mareas en la portada: chip con estado y temperatura sobre el hero; al tocarlo, una hoja con el veredicto para salir, hoy y mañana por franjas, amanecer y atardecer, y pleamares y bajamares del puerto más cercano (ver «Clima y mareas» abajo).
- Pendiente: generar/verificar el Gradle wrapper (`android/gradlew`).

## Stack

| Pieza | Tecnología |
|-------|------------|
| App | React Native (bare CLI, no Expo, por el NDK) |
| Lenguaje | TypeScript estricto |
| Auth | `@react-native-google-signin/google-signin` + JWT propio |
| Cache offline | SQLite (`react-native-quick-sqlite`) + cola de mutaciones |
| Cámara | Módulo nativo C++ usando NDK Camera2 (JPEG/HEIF, controles manuales) |
| Tests | Jest (lógica) + Detox (e2e Android) + gtest (lógica C++ pura en CI host) |

## Configuración local

1. Instala dependencias:

   ```bash
   npm install
   ```

2. Con el backend corriendo (`make dev` en la raíz del repo) y el dispositivo/emulador
   conectado por adb, expón el gateway en `localhost` del dispositivo:

   ```bash
   adb reverse tcp:8080 tcp:8080
   adb reverse tcp:9000 tcp:9000
   ```

   En builds de debug `appConfig.apiBaseUrl` apunta a `http://localhost:8080`, así
   que este comando basta tanto para emulador como para dispositivo físico — no
   hace falta editar el código para cada entorno. Configura además
   `googleWebClientId` con el OAuth Web Client ID usado también por `auth-service`.

   El segundo reverse (puerto 9000) es necesario porque la subida de fotos
   (avistamientos, avatar) va **directo a MinIO** con la URL presignada, sin pasar
   por el gateway — sin este túnel, esas subidas fallan con "network request
   failed" aunque el resto de la app funcione bien.

3. Arranca Metro:

   ```bash
   npm start
   ```

4. Ejecuta Android (dispositivo vía adb o emulador):

   ```bash
   npm run android
   ```

   Si falla por ausencia de `android/gradlew`, genera el wrapper con Gradle local
   (`gradle wrapper` dentro de `android/`) y commitea el resultado.

## Build de producción

`appConfig.apiBaseUrl` cambia según el tipo de build: debug usa
`http://localhost:8080` (con los `adb reverse` de arriba) y release usa
`https://api.piedrasdelrayadito.cl`. No hay que editar código para cambiar de entorno.

```bash
cd android && JAVA_HOME=/usr/lib/jvm/java-17-openjdk ./gradlew assembleRelease
adb install -r app/build/outputs/apk/release/app-release.apk
```

El APK resultante embebe el bundle JS, así que no depende de Metro y funciona en
cualquier red con internet. Las fotos no necesitan configuración: el cliente sube
a la URL presignada que devuelve la API, y es el backend quien decide el host del
object storage.

Dos límites a tener presentes:

- Gradle 8.14 no soporta Java 26; de ahí el `JAVA_HOME` explícito.
- Si `ANDROID_SDK_ROOT` y `ANDROID_HOME` apuntan a SDK distintos, Gradle aborta;
  deja solo `ANDROID_HOME`.

### Firma para Play Store

Sin configuración, `release` se firma con el **debug keystore**: vale para
sideload, no para Play. Para publicar se usa una *upload key* propia, que vive
**fuera del repo** (Play App Signing guarda la clave de firma final; si la upload
key se pierde, Google permite reemplazarla, pero no sin trámite).

1. Generar la clave una sola vez (pide las contraseñas de forma interactiva):

   ```bash
   mkdir -p ~/.config/chiloe-release
   keytool -genkeypair -v -keystore ~/.config/chiloe-release/upload.jks \
     -alias chiloe-upload -keyalg RSA -keysize 4096 -validity 10000
   ```

2. Declararla en `android/local.properties` (ignorado por git), o como variables
   de entorno con el mismo nombre en el CI:

   ```properties
   CHILOE_UPLOAD_STORE_FILE=/home/<usuario>/.config/chiloe-release/upload.jks
   CHILOE_UPLOAD_STORE_PASSWORD=...
   CHILOE_UPLOAD_KEY_ALIAS=chiloe-upload
   CHILOE_UPLOAD_KEY_PASSWORD=...
   ```

3. Generar el bundle que se sube a Play:

   ```bash
   cd android && JAVA_HOME=/usr/lib/jvm/java-17-openjdk ./gradlew bundleRelease
   # → app/build/outputs/bundle/release/app-release.aab
   ```

Respalda `upload.jks` y sus contraseñas en un lugar distinto del equipo de
desarrollo (gestor de contraseñas + copia cifrada).

## Scripts

```bash
npm run typecheck
npm run lint
npm test
npm run android
```

## Pipeline

Mismo que el backend: rama → tests CI → PR contra `master` → checks verdes → merge → release. Nunca push directo a `master`. Ver [CLAUDE.md](CLAUDE.md).

## Notas técnicas

- `npm start` fuerza `--host 127.0.0.1` para no exponer Metro en red local.
- La cache usa `react-native-quick-sqlite` y se inicializa desde `src/sync/initialSync.ts`.
- La app consume rutas `v1`: `/api/v1/auth/*`, `/api/v1/especies` y `/api/v1/avistamientos`.
- `src/db/mutationQueue.ts` persiste avistamientos offline y `src/sync/mutationSync.ts` los envía a `POST /api/v1/avistamientos` al recuperar red. La moderación vive en `PATCH /api/v1/avistamientos/{id}/moderacion` (backend).

## Clima y mareas

`src/components/ClimaWidget.tsx` consume `GET /api/v1/clima` y `GET /api/v1/mareas` de `salidas-service` (ADR #33 y #34 del backend), sin token.

- **Ubicación**: Castro por defecto. El GPS (aproximado) se usa solo si el permiso ya estaba concedido o la persona toca «Usar mi ubicación»; nunca se pide al abrir la app. La coordenada sale redondeada a 0,01° (~1 km) y solo hacia nuestro backend. Fuera de Chiloé se vuelve a Castro con un aviso.
- **Offline-first**: la última consulta queda en `sync_state` (`src/db/salidasCache.ts`). Sin red se muestra lo guardado con «Sin conexión» y su antigüedad; pasadas 3 h se marca como posiblemente cambiado. Sin red y sin nada guardado, el chip no aparece.
- Amanecer y atardecer se calculan en el teléfono (`src/utils/sol.ts`, la misma fórmula que el portal). Horas y días usan la hora del teléfono, como el resto de la app.
- Se cita a MET Norway (CC BY 4.0) y al SHOA, con el aviso de que las mareas son predicción astronómica y no sirven para navegar. Si no hay mareas (tabla sin cargar, puerto a más de 50 km), la hoja se muestra sin ellas.

## Licencia

Pendiente de decidir junto con la del backend (probablemente CC-BY-SA para contenido + MIT/Apache para código).
