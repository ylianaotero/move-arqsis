# ADR 007: Autenticación delegada con Auth0 y Gateway Token Translation

## Contexto

El sistema requiere autenticación robusta y control de roles estructurado para distintos tipos de actores (clientes empresa, clientes particulares, conductores, operadores, administradores y un sysadmin). Gestionar el alta, almacenamiento seguro de contraseñas (con hashing tipo Bcrypt/Argon2), recuperación de cuentas, rotación de llaves criptográficas y generación de tokens JWT añade una carga inmensa de responsabilidad de seguridad y mantenimiento al equipo. Además, requerimos asegurar de manera efectiva los endpoints expuestos al exterior.

## Decisión

Se decide delegar la autenticación primaria a un proveedor externo de Identidad como Servicio (IDaaS), en este caso **Auth0**. 

El API Gateway será el único componente de toda la arquitectura que interactúe directa y criptográficamente con los tokens JWT emitidos por Auth0. Para ello utilizaremos el patrón arquitectónico **"Gateway Token Translation"** (también conocido como API Gateway Offloading):
1. El Gateway intercepta la petición, lee el JWT y valida la firma asimétrica descargando las llaves públicas (JWKS) de Auth0.
2. Extrae el `email` del usuario autenticado.
3. Consulta la base de datos de identidades local para obtener el identificador unívoco interno (`id`) y el `rol` de dominio del usuario.
4. El Gateway remueve el token original e inyecta esta información purificada en headers HTTP de texto plano (`x-user-id`, `x-user-role`) al re-enviar la solicitud proxy hacia los microservicios internos (Core, Transfers, etc.).

## Justificación

De acuerdo con el marco de referencia de **SAP 4e**, la táctica de seguridad *"Authenticate actors"* se satisface robustamente al ceder la responsabilidad criptográfica a una plataforma experta (IDaaS). Esto mitiga severamente los riesgos de brechas de seguridad por filtración de credenciales.

El patrón "Gateway Token Translation" asegura un **Desacoplamiento Total**. Los microservicios internos (Core, Transfers) no necesitan importar bibliotecas de encriptación, no necesitan acceso a internet para bajar JWKS, y son completamente agnósticos a que el proveedor subyacente es Auth0. Operan bajo un modelo donde el Gateway asegura el perímetro, y la red interna (Docker internal) confía en los headers inyectados.

Esta decisión también impacta positivamente la táctica de *"Optimize resources"* (Performance): al no obligar a la arquitectura a desencriptar el JWT repetidas veces en cada salto de red interno, ahorramos valiosos ciclos de CPU y disminuimos la sobrecarga (overhead) de ancho de banda.

## Estado

Aceptado

## Consecuencias

**Positivas:**
1. Altísimo nivel de seguridad delegando la gestión de identidad a expertos.
2. Los microservicios internos se mantienen simples, limpios y agnósticos a la autenticación; es trivial reemplazar Auth0 por AWS Cognito o Firebase en el futuro.
3. Mejor rendimiento global al verificar la criptografía del token exactamente una sola vez en el borde del sistema.

**Negativas:**
1. Dependencia estricta de la disponibilidad de un servicio SaaS externo de terceros.
2. Impone restricciones del proveedor al momento de automatizar pruebas y scripts de inicialización. Por ejemplo, tuvimos que configurar y habilitar explícitamente flujos como `grant_type: password` en "Machine to Machine" API para poder registrar usuarios base sin requerir interacción manual con navegadores.
3. El API Gateway asume el rol de Punto Único de Fallo (SPOF) para las validaciones de seguridad perimetral.


## Anexos: Diagramas Arquitectónicos

### Diagrama de Secuencia: Gateway Token Translation

```mermaid
sequenceDiagram
    autonumber
    
    actor Client as Cliente (Navegador/App)
    participant Gateway as API Gateway
    participant Auth0 as Auth0 (IDaaS)
    participant DB as postgres-users (DB Local)
    participant Microservice as Core / Transfers
    
    Client->>Gateway: HTTP Request (Ej: POST /bookings)<br/>Header: Authorization: Bearer {JWT_Token}
    
    rect rgb(230, 240, 255)
        Note over Gateway, Auth0: 1. Validaci�n de Per�metro (Zero-Trust Edge)
        Gateway->>Auth0: Fetch Public Keys (JWKS) (cacheadas)
        Auth0-->>Gateway: Retorna llaves p�blicas
        Gateway->>Gateway: Valida firma criptogr�fica del JWT y expiraci�n
        Gateway->>Gateway: Extrae 'email' del payload JWT
    end
    
    rect rgb(240, 255, 240)
        Note over Gateway, DB: 2. Traducci�n y Enriquecimiento (Token Translation)
        Gateway->>DB: SELECT id, role FROM users WHERE email = ?
        DB-->>Gateway: Retorna { internal_id: "7a2b9", role: "Company" }
    end
    
    rect rgb(255, 245, 230)
        Note over Gateway, Microservice: 3. Comunicaci�n de Red Interna Segura
        Gateway->>Gateway: Remueve Header 'Authorization'<br/>Inyecta: x-user-id="7a2b9", x-user-role="Company"
        Gateway->>Microservice: Proxy Pass (POST /bookings) con Headers
        
        Microservice->>Microservice: Middleware 'requireRole'<br/>Verifica x-user-role vs Permisos Requeridos
        Microservice-->>Gateway: 201 Created (Respuesta Exitosa)
    end
    
    Gateway-->>Client: 201 Created (Payload de la Reserva)
```

### Diagrama de Componentes (Vista Estructural)

```mermaid
flowchart TD
    %% Definición de Estilos
    classDef external fill:#f9f9f9,stroke:#333,stroke-width:2px,stroke-dasharray: 5 5;
    classDef edge fill:#e1f5fe,stroke:#0277bd,stroke-width:2px;
    classDef internal fill:#e8f5e9,stroke:#2e7d32,stroke-width:2px;
    classDef db fill:#fff3e0,stroke:#e65100,stroke-width:2px,shape:cylinder;

    subgraph Internet ["Internet Público"]
        Client(["Cliente (Frontend/Mobile)"])
        Auth0["Auth0 (Proveedor IDaaS)"]:::external
    end

    subgraph EdgeNetwork ["Red Perimetral (Edge - Expuesta en Puerto 8080)"]
        Gateway["API Gateway (Validador JWT)"]:::edge
    end

    subgraph InternalNetwork ["Red Interna (Docker Internal - Sin acceso desde Internet)"]
        Core["Core (Reservas/Catálogo)"]:::internal
        Transfers["Transfers"]:::internal
        Payments["Payments"]:::internal
        DB_Users[("postgres-users (Identidades)")]:::db
        DB_Main[("postgres (Negocio)")]:::db
    end

    %% Flujos de Red (Internet -> Edge)
    Client -- "1. HTTP Request + JWT" --> Gateway
    Gateway -- "2. Valida Firma (JWKS)" --> Auth0

    %% Flujos de Red (Edge -> Internal)
    Gateway -- "3. SELECT id, role" --> DB_Users
    Gateway -- "4. HTTP Proxy (Headers: x-user-id)" --> Core
    Gateway -- "4. HTTP Proxy (Headers: x-user-id)" --> Transfers
    Gateway -- "4. HTTP Proxy (Headers: x-user-id)" --> Payments

    %% Dependencias Internas de DB
    Core -.-> DB_Main
    Transfers -.-> DB_Main

    %% Leyendas
    class Client external
```