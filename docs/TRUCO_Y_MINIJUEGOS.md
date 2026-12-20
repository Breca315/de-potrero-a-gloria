# Truco y minijuegos

## Reglas de la mesa

Se usa la baraja española de 40 cartas, se reparten tres cartas alternadas y se cambia la mano después de cada reparto. Orden de mayor a menor:

1. As de espadas, as de bastos, siete de espadas, siete de oros.
2. Treses, doses, ases de oro y copa.
3. Doces, onces, dieces, sietes de basto y copa, seises, cincos y cuatros.

Ganan dos bazas. Una primera parda deja la decisión a la primera baza ganada. Si la segunda o tercera empata, prevalece la primera baza ganada. Tres pardas favorecen a mano.

El envido admite envido, envido sobre envido, real envido y falta envido. Se canta durante la primera baza antes de jugar la carta propia. Puede suspender el primer truco para resolverse antes. Empatar tantos favorece a mano. Las figuras cuentan cero. Las dos mejores cartas de un palo suman 20 a sus valores. El rechazo paga lo comprometido antes del último canto, con mínimo de un punto.

La mano sin canto vale un punto. Querer truco, retruco o vale cuatro la lleva a dos, tres o cuatro. Si se rechaza un aumento, cobra quien cantó por el valor anterior. Irse al mazo entrega el valor vigente de la mano. Mientras hay un canto pendiente se responde con los botones del canto. La mesa funciona sin flor y sin un anunciante de tantos separado. Al resolver el envido muestra el puntaje ganador.

### Rápido y clásico

- **A 3, 6 o 9**. Un solo tramo. La falta vale lo que le falta a quien va adelante para llegar al objetivo. En el modo de 3, un real envido querido puede cerrar la partida en la primera mano.
- **A 15**. Un tramo a buenas. La falta vale lo que le falta a quien va adelante para llegar a 15.
- **A 30**. Malas hasta 14 y buenas desde 15. Si ambos están en malas, la falta vale lo que le falta a quien gana el tanto para llegar a 15. En buenas, vale lo que le falta al que va adelante para llegar a 30.

Una falta querida sustituye el valor acumulado del envido. Una falta rechazada conserva los cantos anteriores. Si alguien alcanza el objetivo con el envido, se termina la partida allí.

La IA recibe sus cartas, los cantos y las cartas ya visibles. Estima resultados con muestras de cartas compatibles y busca las jugadas de cada muestra. Los cinco perfiles cambian los umbrales de aceptación, riesgo, bluff y variación. Es un cálculo de probabilidad con información pública.

## Carrera y práctica

En **Minijuegos** se pueden retomar sesiones, consultar récords y ajustar volumen, vibración y movimiento reducido. El truco y los ejercicios guardan cada acción o jugada completada. Al reabrir un ejercicio, la jugada en curso vuelve a empezar con la misma situación. La práctica no otorga premios de carrera.

Las invitaciones se alternan durante la temporada. Un éxito puede habilitar una rebaja única en el fichaje o la obra, renovar una vez un préstamo, aumentar apoyo o hinchada, o sumar dos puntos de rendimiento a la próxima fecha. Las rebajas vencen al empezar esa fecha y se consumen al concretar la operación. Cerrar un desafío desde el menú lo guarda para retomar. Abandonarlo o rechazarlo permite seguir por la vía habitual.

Penales y tiros libres conservan la resolución automática. El resultado de un tiro jugado se guarda antes de confirmar la fecha. Los ejercicios cognitivos nunca modifican un marcador ya simulado.

## Pruebas

Ejecutar `npm test` y `npm run build`. Con Vite en el puerto 3000, `npm run test:e2e` verifica la carrera, la mesa táctil y los ejercicios en Chromium. Para validar el APK, instalarlo en un dispositivo y repetir la prueba de pausa, botón Atrás y recuperación en modo avión.
