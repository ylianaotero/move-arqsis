# ADR 009: Gateway de pagos y adaptador

## Contexto

El flujo F6 (Cobro de reserva individual) requiere procesar el pago de un servicio mediante tarjeta de crédito u otros medios de pago. Gestionar datos sensibles de tarjetas de crédito (PAN, CVV, fecha de expiración) implica una altísima carga legal, de seguridad y de cumplimiento con los estrictos estándares PCI-DSS (Payment Card Industry Data Security Standard). Almacenar o transmitir estos datos crudos en nuestros propios servidores incrementa radicalmente la superficie de ataque y el riesgo operativo del negocio frente a posibles filtraciones de datos (data breaches). 

Además, el sistema podría necesitar en el futuro interactuar con múltiples proveedores o cambiar su pasarela primaria según acuerdos comerciales, por lo que atarse al SDK de un proveedor particular a nivel del código de negocio resultaría en una deuda técnica importante.

## Decisión

Se decide **no recibir, procesar ni almacenar bajo ningún concepto números de tarjeta de crédito en crudo** dentro de los servidores de MOVE. La captura de los datos de pago la realizará el cliente web (frontend) directamente contra el proveedor externo mediante una integración segura tipo "drop-in" (iframe o similar), la cual envía de manera directa y cifrada los datos al proveedor y devuelve un token opaco o "Identificador de Intento de Pago". Este identificador es el único dato que el frontend envía al módulo interno `payments` de MOVE para concretar o confirmar el cargo.

Para este alcance del laboratorio, se seleccionó como proveedor de pasarela de pago externa a **Stripe**, debido a su robustez, ambiente de pruebas claro y soporte técnico. 

A nivel arquitectónico, la solución se implementó utilizando el **Patrón Adaptador**. Se definió una interfaz de abstracción genérica (Puerto) dentro de la capa de aplicación del módulo `payments`, la cual describe las capacidades del proveedor (ej. `processPayment`), independientemente de quién sea. Esta interfaz es finalmente implementada por el `StripePaymentAdapter` en la capa de infraestructura, encapsulando toda la lógica propietaria del SDK de Stripe.

## Justificación

De acuerdo con el marco de referencia **SAP 4e**, esta decisión satisface directamente las tácticas de Seguridad:
- **Limitar el acceso, por confidencialidad:** Al extraer completamente los datos financieros sensibles del alcance operativo (scope) del sistema y ceder el manejo de la tarjeta a una plataforma que ya cumple con PCI-DSS Nivel 1. Al no poseer el dato sensible, no hay dato sensible que pueda ser filtrado por nuestras bases de datos.

Por otra parte, la utilización del **Patrón Adaptador** (y su enfoque de puertos e interfaces de la Arquitectura Hexagonal) atiende primariamente a tácticas de Modificabilidad:
- **"Abstracción de servicios y limitar dependencias":** Al esconder los detalles del API o SDK de Stripe detrás de una interfaz genérica orientada al dominio de MOVE, el núcleo lógico del módulo queda completamente libre de dependencias con Stripe. Si mañana se decidiera cambiar la pasarela a MercadoPago, PayPal o Braintree, bastaría con añadir un nuevo adaptador en la capa de infraestructura e inyectarlo en tiempo de inicialización, sin necesidad de modificar ni una sola línea de los casos de uso (`ProcessPaymentUseCase`).

Esto garantiza cumplir con los requisitos funcionales del obligatorio (procesar pagos de reserva) y requisitos no funcionales (mantenibilidad a futuro), y establece un puente sólido con el ADR 002 (Organización Service-based).

## Estado

Aceptado

## Consecuencias

**Positivas:**
1. Cumplimiento automático de aspectos críticos de PCI-DSS de forma inmediata al no tocar jamás el PAN (Primary Account Number).
2. Modificabilidad: Desacoplamiento total del proveedor de pagos, permitiendo cambios de proveedor sin reescribir lógica de negocio central.
3. Testabilidad: Se facilita el testing de unidad de los casos de uso a través del mocking, pudiendo simular el puerto de pagos para respuestas aprobadas o rechazadas, agilizando el flujo CI/CD sin llamadas lentas a red.

**Negativas:**
1. **Dependencia Externa:** Incorporamos un punto de fallo en el negocio dependiente enteramente de la disponibilidad en red hacia el proveedor externo (Stripe).
2. Requiere instrumentar estrategias de comunicación asíncronas adicionales (Webhooks) para lograr notificar de manera tardía la resolución de un pago (si Stripe lo retiene temporalmente por 3D Secure u otras verificaciones), lo que añade cierta complejidad frente a un enfoque síncrono simple. Aunque esto es algo muy estándar en la industria actual de pasarelas de pagos, por lo que no hay tanta alternativa.

## Anexos: Diagramas Arquitectónicos

### Diagrama de Secuencia: Flujo de autorización de pago

```mermaid
sequenceDiagram
    autonumber
    actor Cliente
    participant FE as Frontend (MOVE App)
    participant B as Backend (MOVE Core)
    participant P as Backend (MOVE Payments)
    participant Stripe as Stripe API

    Cliente->>FE: Ingresa datos de tarjeta (PAN, CVV)
    Note over Cliente,FE: Los datos se ingresan en un iframe/drop-in seguro
    FE->>Stripe: Envía datos crudos de tarjeta (Cifrado)
    Stripe-->>FE: Retorna Token de Pago (Identificador seguro)
    FE->>B: Solicita Pagar Reserva (Enviando Token, NO Tarjeta)
    B->>P: Delega cobro (Token, Monto, Moneda)
    P->>Stripe: Captura fondos usando el Token
    Stripe-->>P: Pago Aprobado
    P-->>B: Evento: Pago Completado
    B-->>FE: Reserva Pagada Exitosamente
```

###  Diagrama de componentes del patrón adaptador

```mermaid
classDiagram
    class ProcessPaymentUseCase {
        -PaymentGatewayPort paymentPort
        +execute(command: ProcessPaymentCommand)
    }

    class PaymentGatewayPort {
        <<Interface>>
        +processPayment(amount, currency, token) PaymentResult
        +refundPayment(paymentId) void
    }

    class StripePaymentAdapter {
        -StripeSDK stripeClient
        +processPayment(amount, currency, token) PaymentResult
        +refundPayment(paymentId) void
    }

    class MercadoPagoAdapter {
        -MercadoPagoSDK mpClient
        +processPayment(amount, currency, token) PaymentResult
    }

    %% Relaciones
    ProcessPaymentUseCase --> PaymentGatewayPort : Usa
    StripePaymentAdapter ..|> PaymentGatewayPort : Implementa
    MercadoPagoAdapter ..|> PaymentGatewayPort : Implementa
    
    note for ProcessPaymentUseCase "Capa de Aplicación\n(Totalmente agnóstica del proveedor)"
    note for StripePaymentAdapter "Capa de Infraestructura\n(Encapsula el SDK externo)"
```