# Modelagem Nittio

```mermaid
---
title: Modelagem Nittio
---
erDiagram

    USER {
        string id PK
        string name
        string email
        string phone
        string cpf
        datetime deactivatedAt        
        datetime anonymizedAt        
        datetime createdAt
        datetime updatedAt
    }

    PRODUCER {
        string id PK
        string name
        string slug
        string cnpj
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    CUSTOMER {
        string id PK
        string userId FK
        string producerId FK
        string tags
        string notes
        string crmSegment
        string status
        int totalEvents
        datetime firstEventDate
        datetime lastEventDate
        datetime lastPurchaseAt
        decimal totalSpent
        datetime deactivatedAt        
        datetime anonymizedAt        
        datetime createdAt
        datetime updatedAt
    }

    EVENT {
        string id PK
        string producerId FK
        string name
        string description
        string location
        datetime startDate
        datetime endDate
        datetime refundDeadlineAt
        int capacity
        string status
        datetime createdAt
        datetime updatedAt
    }

    PARTICIPANT {
        string id PK
        string userId FK
        string customerId FK
        string eventId FK
        string producerId FK
        string ticketId FK
        string status
        int interactionsSentToday
        datetime interactionsSentDate        
        int profileViews
        datetime joinedAt
        datetime checkedInAt
        datetime cancelledAt        
        string cancellationReason        
        datetime createdAt
        datetime updatedAt
    }

    TICKET {
        string id PK
        string userId FK
        string eventId FK
        string producerId FK
        string customerId FK 
        string ticketTypeId FK
        string token UK
        decimal pricePaid
        string paymentMethod
        string paymentStatus
        datetime refundedAt        
        string refundReason        
        datetime createdAt
        datetime updatedAt
    }

    TICKET_TYPE {
        string id PK
        string eventId FK
        string name
        decimal price
        int totalQuantity
        int soldQuantity
        boolean active
        datetime createdAt
        datetime updatedAt
    }

    INTERACTION {
        string id PK
        string eventId FK
        string fromParticipantId FK
        string toParticipantId FK
        string matchId FK        
        datetime createdAt
    }

    MATCH {
        string id PK
        string eventId FK
        string initiatorParticipantId FK
        string reciprocalParticipantId FK
        string participantsPairKey UK
        datetime createdAt
    }

    USER ||--o{ CUSTOMER : "um usuário é cliente de várias produtoras"
    USER ||--o{ TICKET : "um usuário compra vários ingressos"

    PRODUCER ||--o{ EVENT : "uma produtora cria vários eventos"
    PRODUCER ||--o{ CUSTOMER : "uma produtora tem vários clientes"

    CUSTOMER ||--o{ PARTICIPANT : "um cliente pode ser participante de vários eventos"
    CUSTOMER ||--o{ TICKET : "um cliente tem vários ingressos"


    EVENT ||--o{ PARTICIPANT : "um evento tem vários participantes"
    EVENT ||--o{ TICKET_TYPE : "um evento tem vários tipos de ingresso"
    EVENT ||--o{ TICKET : "um evento tem vários ingressos vendidos"
    EVENT ||--o{ INTERACTION : "flechadas escopadas ao evento"
    EVENT ||--o{ MATCH : "matches escopados ao evento"

    PARTICIPANT ||--o{ INTERACTION : "envia flechadas"
    PARTICIPANT ||--o{ INTERACTION : "recebe flechadas"
    PARTICIPANT ||--o{ MATCH : "tem matches"

    TICKET ||--o| PARTICIPANT : "um ticket válido pode sustentar uma participação"

    TICKET_TYPE ||--o{ TICKET : "um tipo tem vários ingressos vendidos"
    
    MATCH ||--|{ INTERACTION : "originado por duas flechadas"
```

## Índices

### USER
- `{ email }` — unique, login e busca por email do usuário
- `{ cpf }` — unique, identificação fiscal do usuário

### PRODUCER
- `{ slug }` — unique, identificação da produtora na URL
- `{ cnpj }` — unique, identificação fiscal da produtora

### EVENT
- `{ producerId, startDate }` — listar eventos da produtora ordenados por data
- `{ status, startDate }` — listar próximos eventos públicos ordenados por data

### CUSTOMER
- `{ userId, producerId }` — unique, um cliente por produtora para cada usuário
- `{ producerId, lastEventDate }` — CRM: clientes da produtora ordenados por último evento
- `{ producerId, status, lastEventDate }` — CRM: listagem principal paginada da produtora, filtrando por status e ordenando por último evento
- `{ producerId, crmSegment }` — CRM: filtro por segmento da produtora
- `{ producerId, lastPurchaseAt }` — CRM: clientes da produtora sem compra recente / recência de compra
- `{ producerId, totalEvents }` — CRM: clientes da produtora com 3+ eventos
- `{ producerId, tags }` — CRM: filtro por tag da produtora (multikey index)
- `{ producerId, totalSpent }` — CRM: filtro por intervalo de gasto da produtora
- `{ producerId, status, tags, totalSpent, lastEventDate }` — CRM: listagem paginada com filtro por status, tag e intervalo de gasto, ordenada por último evento

### TICKET_TYPE
- `{ eventId }` — listar tipos de ingresso de um evento

### TICKET
- `{ userId, eventId }` — unique parcial, impedir mais de um ingresso em aberto ou válido por usuário no evento, sem perder histórico cancelado/reembolsado
- `{ token }` — unique, token do QR Code do ingresso
- `{ producerId, paymentStatus }` — relatório financeiro da produtora filtrando por status de pagamento
- `{ customerId }` — listar compras de um cliente para cálculo de totalSpent
- `{ eventId }` — listar compradores e ingressos de um evento

### PARTICIPANT
- `{ customerId, eventId }` — unique, impedir participante duplicado do mesmo cliente no evento
- `{ ticketId }` — unique, garantir que a participação referencie um único Ticket ativo
- `{ eventId, status }` — listar participantes de um evento filtrando por status
- `{ userId, status }` — "meus próximos eventos" do usuário, partindo de Participant e filtrando por status
- `{ producerId }` — isolamento multi-tenant, listando participantes da produtora sem lookup prévio em Event

### INTERACTION
- `{ eventId, fromParticipantId, toParticipantId }` — unique, impedir flechada duplicada no mesmo evento
- `{ eventId, toParticipantId }` — "quem me flechou" dentro do evento
- `{ eventId, fromParticipantId }` — "para quem eu flechei" dentro do evento

### MATCH
- `{ eventId, participantsPairKey }` — unique, impedir match duplicado no mesmo evento, independentemente da ordem do par
- `{ eventId, initiatorParticipantId }` — listar matches iniciados por um participante dentro do evento
- `{ eventId, reciprocalParticipantId }` — listar matches em que o participante completou a reciprocidade dentro do evento
