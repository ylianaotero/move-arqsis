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

Los módulos son unidades de desarrollo y empaquetado, y luego el despliegue puede agrupar más de un módulo en un proceso o contenedor según sea necesario. Esto lo podemos ir viendo a futuro.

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

## Estado

Aceptado

## Consecuencias

**Positivas:** 
1. Correspondencia explícita los requerimientos de la letra y las carpetas del repositorio. Podemos tener mayor claridad en donde poner foco para cumplir con los requerimientos solicitados.
2. Preparación para Docker por modulo o por grupo de módulos.
3. Facilita la division del trabajo porque nos podemos repartir los modulos (tanto desarrollo como despliegue) entre los tres.

**Negativas:** 
1. Hay que coordinar como van a ser los contratos e integración entre módulos 
2. Debemos decidir donde usar eventos, REST interno, colas, etc. para la comunicacion
