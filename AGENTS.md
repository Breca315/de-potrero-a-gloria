# De Potrero a Gloria
Juego web de gestión futbolística, regalo para un niño de 11 años. Leer docs/GAME_DESIGN.md antes de implementar.
- React + TypeScript + Vite, CSS responsive, Canvas o SVG para minijuegos. Sin backend, cuentas, anuncios, pagos ni APIs externas.
- Separar motor puro en src/engine, datos en src/data, UI en src/components, minijuegos en src/minigames. Persistencia versionada localStorage con exportación/importación JSON validada.
- Priorizar un ciclo jugable completo antes de añadir contenido. No copiar marca, recursos ni interfaz exacta de Potrero.
- RNG inyectable y pruebas de simulación, ascensos, economía y recompensas. Evitar estados imposibles, dinero negativo y recompensas duplicadas.
- Ejecutar npm run build y npm test antes de entregar; informar fallos reales. No afirmar pruebas no ejecutadas.
- Interfaz español argentino, táctil y teclado, accesible, sin scroll horizontal en móvil. No depender de hover.
- No publicar datos personales, secretos ni desplegar sin autorización. Trabajar en rama de tarea y preparar PR revisable.
- Usar npm y conservar lockfile. Documentar comandos en README.

- Entregable final obligatorio: APK Android offline mediante Capacitor. Leer docs/ANDROID.md e implementar sus requisitos, incluyendo workflow manual de compilación y artefacto APK. Mantener versión web para pruebas.
