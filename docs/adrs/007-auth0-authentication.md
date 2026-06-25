
## Anexos: Diagramas Arquitectónicos

### Diagrama de Secuencia: Gateway Token Translation

``mermaid
sequenceDiagram
    autonumber
    
    actor Client as Cliente (Navegador/App)
    participant Gateway as API Gateway
    participant Auth0 as Auth0 (IDaaS)
    participant DB as postgres-users (DB Local)
    participant Microservice as Core / Transfers
    
    Client->>Gateway: HTTP Request (Ej: POST /bookings)<br/>Header: Authorization: Bearer {JWT_Token}
    
    rect rgb(230, 240, 255)
        Note over Gateway, Auth0: 1. Validación de Perímetro (Zero-Trust Edge)
        Gateway->>Auth0: Fetch Public Keys (JWKS) (cacheadas)
        Auth0-->>Gateway: Retorna llaves públicas
        Gateway->>Gateway: Valida firma criptográfica del JWT y expiración
        Gateway->>Gateway: Extrae 'email' del payload JWT
    end
    
    rect rgb(240, 255, 240)
        Note over Gateway, DB: 2. Traducción y Enriquecimiento (Token Translation)
        Gateway->>DB: SELECT id, role FROM users WHERE email = ?
        DB-->>Gateway: Retorna { internal_id: "7a2b9", role: "Company" }
    end
    
    rect rgb(255, 245, 230)
        Note over Gateway, Microservice: 3. Comunicación de Red Interna Segura
        Gateway->>Gateway: Remueve Header 'Authorization'<br/>Inyecta: x-user-id="7a2b9", x-user-role="Company"
        Gateway->>Microservice: Proxy Pass (POST /bookings) con Headers
        
        Microservice->>Microservice: Middleware 'requireRole'<br/>Verifica x-user-role vs Permisos Requeridos
        Microservice-->>Gateway: 201 Created (Respuesta Exitosa)
    end
    
    Gateway-->>Client: 201 Created (Payload de la Reserva)
``
