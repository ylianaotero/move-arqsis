# ADR 002: Uso de Service Based Arquitecture

La letra define distintos tipos de usuarios (clientes empresa/particular, conductor, operador, administrador), y como se menciono en el ADR anterior, tambien define RNFs de **disponibilidad y aislamiento** (R7: que ciertos grupos funcionales no se vean afectados por fallos en otras partes), **rendimiento y carga** (R1, R2, R8) y un volumen alto de **telemetría GPS** frente al **núcleo de reservas y pagos**. Un único despliegue monolítico dificulta un poco aislar correctamente algunos componentes de otros, y escalar unicamente algunos componentes. Seria conveniente tener límites definidos que se mapeen a los subdominios de la letra y permitan desplegar o escalar por separado los modulos que lo necesiten, sin forzar microservicios innecesarios.

## Decisión

Adoptamos una arquitectura orientada a servicios, donde el código se organiza en módulos nombrados según responsabilidades del dominio que nosotros detectamos a partir de la letra: 

1. `api` (fachada HTTP y políticas)
2. `bookings` (reservas y flujo comercial — F4–F7, F19)
3. `catalog` (categorías, reglas, zonas, vehículos — F3, F8–F10)
4. `transfers` (asignación y ciclo de vida del traslado — F12, F13, F17)
5. `telemetry` (ingesta GPS, detección y alertas — F14–F16)
6. `payments` (integración con pasarela de pagos en F6 como componente intercambiable)

Los módulos son unidades de desarrollo y empaquetado, y luego el despliegue agrupa más de un módulo en un proceso o contenedor según sea necesario.

### Topología de despliegue

Definimos los siguientes servicios desplegables (cada uno en su propio contenedor / proceso):

1. `api`: gateway HTTP y capa de autenticación/autorización (BD de usuarios propia).
2. **`bookings` + `catalog` agrupados en un único servicio/proceso**: comparten contenedor porque entre ellos hay una dependencia directa y síncrona (F4.2 usa el preregistro de `catalog`, y la clasificación/reglas de F8 también). Mantenerlos en el mismo proceso evita llamadas de red entre ambos y conserva consistencia fuerte; `catalog` de todos modos "falla con" `bookings` desde el punto de vista funcional.
3. `transfers`: servicio/proceso separado.
4. `payments`: servicio separado con su propio almacenamiento (`BD2`).
5. `telemetry`: servicio separado con almacenamiento propio (MongoDB), por el alto volumen de GPS.

`transfers` y el servicio `bookings`+`catalog` **comparten una misma base de datos relacional (`BD1`)**. Esto es lo que mantiene la arquitectura como *service based* y no como microservicios: en microservicios cada servicio tendría su propia base (database-per-service); acá la base compartida es una elección deliberada por consistencia y simplicidad operativa para un equipo de tres personas.

Para que la base compartida no se vuelva un acoplamiento descontrolado, fijamos dos reglas:

- **Propiedad de tablas por servicio**: cada servicio es dueño de sus tablas; los demás no las leen/escriben directamente. Lo que un servicio necesite de otro llega por evento (o por un contrato/vista acotada), no leyendo sus tablas.
- **Aislamiento lógico dentro de `BD1`**: esquemas y *connection pools* separados por servicio, para que un pico de carga de uno no agote los recursos del otro (bulkhead a nivel de datos).

La comunicación **entre contenedores** (p. ej. `bookings` → `transfers` cuando una reserva se confirma, o eventos hacia `telemetry`/auditoría) se hace por **eventos vía un broker/cola** (ver [ADR 005](005-event-bus-y-proyeccion-uso-categorias.md): el `EventBus` actual es in-memory para el monolito modular y se reemplaza por un adapter real —RabbitMQ/Kafka/Redis— al separar contenedores). **Dentro** del servicio `bookings`+`catalog`, en cambio, la comunicación es in-process (llamadas directas o `EventBus` in-memory), sin cola.

## Justificación

La letra agrupa funcionalidades en reservas, traslados, monitoreo, catálogo y pagos.

Como se menciono en el ADR anterior (ya que esta relacionado a este), hay dos requisitos no funcionales que guían cómo partimos el sistema, pues son *architecturally significant requirements*:

1. **R7** (Con respecto a los servicios externos y a la interacción entre los componentes del sistema... minimizar el impacto de fallas, permitiendo operación degradada o alternativa). Si algo falla en una parte del sistema, no debe dejar fuera de servicio algunos grupos de funcionalidades que segun la letra son críticos. La letra los menciona en dos grupos:
  - Desde F2 (Ingreso) hasta F6 (Confirmar y pagar), más F21. En el apartado de funcionalidades del mismo documento no aparece un requisito F21 con nombre propio; solo se cita F21 dentro del texto del R7.
  - F13 (Iniciar traslado), **F14 (Recibir y verificar GPS) y F15 (Detectar situaciones relevantes).
2. **R8** (El sistema deberá soportar incrementos de carga de hasta 50 veces en períodos de alta demanda...): conviene poder escalar o repartir carga por componente cuando haga falta.


Preferimos no utilizar una arquitectura monolitica porque la separación lógica en módulos delimita dónde vive cada requerimiento funcional y nos permite desplegar con límites claros. 

Sin embargo, usar microservicios puros nos parece excesivo para este caso porque nos veriamos forzados a que cada modulo se despliegue de forma independiente, con su propia base de datos, su propio pipeline de despliegue y artefactos, y mayor probabilidad de latencia y puntos de fallos en llamadas de red entre servicios. Todo esto para un equipo de tres personas y un proyecto cuyo alcance no es tan amplio.

Consideramos que una arquitectura service based nos brinda un equilibrio entre compeljidad y control de estos limites.

El corte de despliegue elegido responde directamente a esos *architecturally significant requirements*:

- Separar `transfers` (parte del grupo crítico F13–F15) del servicio de reservas (grupo crítico F2–F6) los aísla **a nivel de proceso**: un crash o un pico de carga en uno no tumba al otro, que es lo que pide R7 entre esos dos grupos. `telemetry` (F14–F15) y `payments` también quedan aislados en sus propios contenedores y almacenamientos.
- Tener varios contenedores permite **escalar por separado** los que lo necesiten (R8), en particular `telemetry` frente al núcleo de reservas.
- Agrupar `bookings`+`catalog` evita convertir una dependencia interna y síncrona en una llamada de red frágil, lo que además ayuda a R7 (no introducimos un punto de fallo de red dentro del flujo crítico de reservas).

## Estado

Aceptado

## Consecuencias

**Positivas:** 
1. Correspondencia explícita los requerimientos de la letra y las carpetas del repositorio. Podemos tener mayor claridad en donde poner foco para cumplir con los requerimientos solicitados.
2. Preparación para Docker por modulo o por grupo de módulos.
3. Facilita la division del trabajo porque nos podemos repartir los modulos (tanto desarrollo como despliegue) entre los tres.
4. Aislamiento de fallos/carga a nivel de proceso entre los dos grupos críticos de R7 (reservas vs traslados) y para `telemetry`/`payments`.

**Negativas:** 
1. Hay que coordinar como van a ser los contratos e integración entre módulos 
2. Debemos decidir donde usar eventos, REST interno, colas, etc. para la comunicacion
3. **`BD1` compartida = dominio de fallo común a nivel de datos**: aunque `transfers` y `bookings`+`catalog` estén aislados por proceso, si `BD1` cae se ven afectados ambos. Es el trade-off intrínseco de service based; lo mitigamos con esquemas/pools separados y propiedad de tablas por servicio. Un aislamiento total (database-per-service) quedaría para una eventual migración hacia microservicios si R7 lo exigiera.
