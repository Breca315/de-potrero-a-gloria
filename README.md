# De Potrero a Gloria

Juego de gestión futbolística en español argentino. Fundá un club, elegí la táctica y llevá al plantel desde la Liga Barrial hasta el Mundial de Clubes. Cada temporada nueva dura 19 fechas con 20 clubes. Podés preparar cada encuentro, jugar las ocasiones decisivas o usar el avance rápido.

Encontrá truco argentino, memoria, reflejos y otros ejercicios en **Minijuegos**. Las reglas y las recompensas están en [Truco y minijuegos](docs/TRUCO_Y_MINIJUEGOS.md).

Leé [Temporadas y jornadas](docs/TEMPORADAS_Y_JORNADAS.md) para conocer el nuevo calendario, las etapas y la migración de partidas.

Leé [Dificultad y modos de resolución](docs/DIFICULTAD_Y_MODOS.md) para configurar la Fase 4.

## Desarrollo web

Requiere Node.js 22 y npm.

```sh
npm ci
npm run dev -- --host 0.0.0.0
npm test
npm run build
```

Los tests cubren calendario, tabla, simulación reproducible, ascensos, presupuesto, transferencias, persistencia y minijuegos. Para verificar el recorrido completo a 390 px y 1440 px, dejá Vite corriendo en el puerto 3000 y ejecutá `npm run test:e2e`. La prueba usa Chromium en `/usr/bin/chromium` por defecto. Podés configurar `POTRERO_CHROMIUM` y `POTRERO_TEST_URL`.

## Android offline

La app usa Capacitor 7 y empaqueta la interfaz, sus fuentes y el motor. Funciona sin cuenta y guarda la partida en el dispositivo. Desde **Club → Partida** podés guardar una copia JSON o importar una anterior.

### Descargar el APK

En GitHub abrí **Actions → APK Android**. Elegí una ejecución exitosa y descargá **De-Potrero-a-Gloria-Android** en *Artifacts*. El flujo corre al subir cambios a `main` o `codex/**`. Cuando el workflow esté en la rama predeterminada, también se puede iniciar con **Run workflow**.

Extraé `app-debug.apk` y abrilo en Android 6 o posterior. Si Android lo pide, permití la instalación desde la app de archivos que estés usando y solo si confiás en el origen del APK. En instalaciones de prueba, las actualizaciones pueden tener una firma debug distinta. Exportá una copia antes de desinstalar porque Android puede borrar la partida.

Para distribución estable, generá una versión release con una clave privada propia, conservada fuera del repositorio.

### Compilar en tu máquina

Requiere JDK 21, Android SDK Platform 35 y Build Tools 35.0.0, con `ANDROID_HOME` configurado.

```sh
npm ci
npm test
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

El archivo queda en `android/app/build/outputs/apk/debug/app-debug.apk`. Antes de distribuirlo, instalalo en un teléfono, probá una fecha en modo avión, cerrá la app por completo y volvé a abrirla para comprobar que se recupera la partida. Verificá también salir de un minijuego con el botón Atrás y exportar e importar una copia.
