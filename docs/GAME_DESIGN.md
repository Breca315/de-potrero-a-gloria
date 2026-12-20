# De Potrero a Gloria — diseño v0.1
## Concepto
Fundar un club de barrio y convertirlo en potencia mundial. El usuario es fundador y DT. Referencia mecánica: Potrero El Ídolo (cartas, decisiones, temporadas); diferencial: club propio, instalaciones que evolucionan y minijuegos de habilidad que alteran momentos decisivos. Identidad visual original.
## Ciclo
Crear club (nombre, colores, escudo geométrico), recibir plantilla ficticia y presupuesto; elegir objetivo, cuerpo técnico, formación y estilo; fichar/vender; simular fechas con eventos; intervenir en ocasiones decisivas; cerrar temporada, ascender o permanecer, cobrar premios, mejorar instalaciones y repetir. Guardar tras cada acción.
## Formato inicial (partidas anteriores)
El formato nuevo y su migración se describen en [Temporadas y jornadas](TEMPORADAS_Y_JORNADAS.md).
Liga barrial de 8 clubes, 7 fechas todos contra todos, tabla consistente (3/1/0, diferencia de gol), ascenso de los dos primeros; siguientes niveles regional, tercera, segunda, primera, copa continental y mundial como progresión ficticia. En niveles superiores aumentar dificultad y premios. No bloquear el juego por descender o perder.
Plantel inicial 15 jugadores ficticios con edad, posición, media, potencial, moral y valor. Atributos agregados arco/defensa/medio/ataque. Formaciones 4-4-2, 4-3-3, 3-5-2, 5-3-2; estilos posesión, contraataque, presión, defensivo. Fichajes limitados por presupuesto, negociación 80/90/100% con probabilidades visibles, venta y préstamos que vencen. Directiva, vestuario, hinchas y prestigio con límites 0–100 donde corresponda. Instalaciones estadio, cantera y entrenamiento con mejoras y costes visibles.
## Motor
Simular todos los partidos de cada fecha una sola vez. Goles mediante distribución Poisson o equivalente calibrado, dependientes de ataque rival/defensa, localía, moral y táctica. No garantizar victorias. Eventos con opciones y consecuencias transparentes. Mantener historial, trofeos, temporadas y finanzas. Economía en unidades enteras; impedir saldo negativo. Semilla reproducible en tests.
## Minijuegos
P0 penales: apuntar a zonas, barra de potencia/precisión con timing, arquero animado y dificultad dependiente del rival; 5 tiros y muerte súbita si corresponde. Táctil y teclado. En partido, resolver una ocasión una sola vez y aplicar resultado al marcador sin duplicar goles.
P1 tiros libres: apuntar, potencia y efecto, barrera y arquero; feedback visual y reinicio rápido.
P2 regates: esquivar obstáculos con controles táctiles/teclado, tiempo limitado.
Modo práctica separado sin recompensas repetibles. Minijuegos opcionales con resolución automática. Evitar azar puro, premiar habilidad, ofrecer dificultad razonable y animaciones reducidas.
## UI
Dashboard deportivo oscuro, acentos verdes y colores del club, tipografía legible, cartas originales, marcador y tabla, estadio ilustrado que mejora visualmente. Navegación Inicio/Plantel/Mercado/Competición/Club. Mobile first. Sin anuncios, monetización, apuestas ni marcas reales necesarias.
## Regalo
Pantalla de bienvenida y dedicatoria configurable; nombre del destinatario y referencias familiares pendientes de aprobación. No inventar ni publicar datos personales.
## Aceptación
Crear club, jugar temporada completa, fichar, mejorar instalaciones, jugar penal, ascender, recargar y recuperar partida. Probar móvil 390px y escritorio. Build y tests verdes. Priorizar MVP antes de P1/P2.
