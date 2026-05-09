# ADR 003: Pipes & Filters y Strategy para clasificación de descripciones

En el sistema MOVE, los clientes particulares deben poder crear reservas con descripcion de los bienes a transportar, y este debe clasificar estos bienes de forma automatica a traves de la descripcion, identificando asi a que categoria MOVE corresponden. En caso de no poder ser clasificados de forma automatica, se envia (en un tiempo menor a un segundo) una notificacion a un operador para que este pueda realizar la clasificacion de forma manual. Esto corresponde al F4.1 (Rol Cliente Particular - Crear reserva), y la responsabilidad del operador se describe en el F19 (Rol Operador - Clasificación de reservas no reconocidas).

Luego, el requerimiento no funcional R10 pide, para la funcionalidad F4.1, que se compare la categorizacion mediante IA Generativa utilizando modelos locales, búsqueda semántica y otra opción más a criterios del equipo. La evaluación se debe realizar teniendo en cuenta el impacto en los tiempos de respuesta, la precisión en la identificación de las categorías y la simplicidad del desarrollo. Por ende, seria util tener un diseno que nos permita sustituir o combinar estas distintas maneras de clasificar sin tener que duplicar todo el flujo de preparacion del texto a ser clasificado por estos modelos.


## Decisión

En general, el proceso de clasificacion de texto tiene varios pasos en comun, mas alla de la estrategia final que se utilice, pues se debe hacer una preparacion de los datos previa. Por eso consideramos apropiado implentar este proceso como un pipeline de clasificacion con todos estos pasos, pudiendo usar el estilo arquitectonico Pipes & Filters que vimos en clase. Asi cada paso sera un filtro con una responsabilidad unica (por ejemplo normalizacion del texto). 

Luego utilizaremos el patron Strategy para la clasificacion final. El paso final del pipeline recibe la descripcion ya pre-procesada, y clasificara el input con una estrategia intercambiable para poder cumplir con el requeriminto no funcional R10. Es un flujo de `descripción → … → categorías`.

El código del pipeline vivirá principalmente en el paquete **`@move/filters`**. 


## Justificación

El F4.1 (Rol Cliente Particular - Crear reserva) requiere procesamiento de texto para clasificar la descripcion. Luego el R10, que se centra en la modificabilidad, exige comparar estrategias de clasificacion. El patron Strategy resuelve la comparacion y sustitucion de una implementacion de clasificacion por otra, y el estilo Pipes & Filters suele usarse para sistemas de procesamiento por etapas, como es este caso. 

De esta forma podemos implementar la clasificacion de distintas maneras, pero sin tener que repetir el proceso de clasificacion entero para cada una. Tenemos un pipelin comun con un clasficador intercambiable. Ademas, cada paso tiene una responsabilidad unica y reducida. Asi se logra acotar el cambio a un filtro en particular o, en caso de que sea necesario, a algunos filtros en especifico y no a todos los pasos del proceso.


## Estado

Aceptado

## Consecuencias

**Positivas:** 
1. La separacion por filtro y por estrategia facilita el dividirse el trabajo si es necesario, y testear cada parte de forma independiente. 
2. Se cumple el experimento que pide el R10. Se favorece la modificabilidad.
3. Separacion de responsabilidades. Se gana modularidad.

pruebas unitarias por filtro y por estrategia; ADR y diagramas alineados a la vista pipe-and-filter; cumplimiento explícito del experimento R10.

**Negativas:** 
1. Latencia acumulada por etapas. Mas etapas implican mas trabajo secuencial. 
2. Se complejiza el flujo. Hay mas diseno de interfaces entre etapas, y hay que definir el orden de los pasos e implementar manejo de errores en todo el pipeline.
