# ADR 001: Monorepo con npm workspaces

La letra del obligatorio pide que se cree un único repositorio en la organización de GitHub del curso, el cual debe incluir código, colecciones de Postman para probar endpoints, y documentación de arquitectura con ADRs.

De los requisitos funcionales se pueden desprender algunos modulos asociados a funcionalidades, como reservas, traslados, catálogo, telemetría y pagos. Ademas, es probable que estos modulos compartan recursos de infraestructura o paquetes/librerias para evitar repetir codigo. Se necesita mantener todos estos modulos y paquetes dentro de un mismo repositorio de forma ordenada y prolija. Asimismo, somos un equipo de tres personas que estaran trabajado en distintos modulos o paquetes a la vez, y estos modulos pueden tener dependencias con dichos paquetes o incluso entre si, por lo que nos conviene poder versionarlos y compilarlos de alguna forma mas estandarizada.

## Decisión

Para cumplir con esto decidimos que el repositorio de Github sea un monorepo con npm workspaces (Node 20 LTS, npm 10+). 

En la raiz del repositorio estara el `package.json` declarando los paquetes del workspace. Las carpetas de `modules/` agrupan aplicaciones o servicios desplegables segun funcionalidades comunes de la letra, mientras que el directorio `packages/` agrupa librerías compartidas reutilizables entre módulos.

## Justificación

Primero, la letra especifica que NO se pueden crear multiples repositorios, por lo que si o si necesitamos poner todo en un unico repositorio. De todas formas aunque se nos permitiera, no optariamos por esta opcion porque lo consideramos excesivo para lo que se pide para la aplicacion, y para el contexto de un equipo de tres personas.

La letra describe dominios con cargas distintas (reservas, traslados, catálogo, telemetría, pagos). Dos requisitos no funcionales guían cómo partimos el sistema:

1. **R7** (Con respecto a los servicios externos y a la interacción entre los componentes del sistema... minimizar el impacto de fallas, permitiendo operación degradada o alternativa). Si algo falla en una parte del sistema, no debe dejar fuera de servicio algunos grupos de funcionalidades que segun la letra son críticos. La letra los menciona en dos grupos:
  - Desde F2 (Ingreso) hasta F6 (Confirmar y pagar), más F21. En el apartado de funcionalidades del mismo documento no aparece un requisito F21 con nombre propio; solo se cita F21 dentro del texto del R7.
  - F13 (Iniciar traslado), **F14 (Recibir y verificar GPS) y F15 (Detectar situaciones relevantes).

Eso no nos obliga a microservicios, pero sí a **límites claros** entre piezas (por ejemplo, aislar el camino de GPS del flujo de reserva/pago cuando despleguemos).

2. **R8** (El sistema deberá soportar incrementos de carga de hasta 50 veces en períodos de alta demanda...): conviene poder escalar o repartir carga por componente cuando haga falta.


No necesariamente implica usar microservicios, porque igualmente podriamos separar procesos o contenedores sin necesidad de hacer una arquitectura de microservicios pura. Pero mantener algunos modulos separados y que estos puedan desplegarse de forma independiente nos facilitaria el aislar mejor las funcionalidades criticas, asi como el escalamiento de algunos servicios como el de GPS si es necesario.

El capitulo 22 (Views and Beyond) del Software Architecture in Practice enfatiza que las decisiones deben poder relacionarse con vistas del 
sistema (incluida la vista de implementación, que muestra cómo se refleja la arquitectura en la estructura del código). Un monorepo con 
convención `modules/` y `packages/` ayuda a ver esos límites en el código. Los capitulos 3 y 19 tratan requisitos de calidad y requisitos 
arquitectónicamente significativos (ASRs): RNFs como R7 y R8 condicionan la estructura y el despliegue. El monorepo permite satisfacerlos con 
varias unidades de ejecución dentro del mismo repositorio.


## Estado

Aceptado

## Consecuencias

**Positivas:** 
1. Un solo `npm install` en la raíz y dependencias entre paquetes del workspace resueltas de forma estándar (`workspace:*`)
2. Historial Git único para correlacionar cambios de código con ADRs y revisiones en equipo
3. CI más simple (un pipeline que construye o valida los workspaces activos)

**Negativas:** 
1. El repositorio puede crecer y los tiempos de build aumentan si siempre se compila todo el árbol 
2. Existe riesgo de acoplamiento innecesario entre módulos si no se respetan los límites
3. Hay que mantener actualizada la lista `workspaces` del `package.json` raíz al incorporar nuevos paquetes; si no, quedan fuera del monorepo.
