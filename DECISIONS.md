# Decisões tomadas

Esse documento busca explicar as decisões de modelagem tomadas para resolver o desafio proposto pela vaga de desenvolvedor fullstack da Nittio.

## Decisões obrigatórias:

### 1) Como o conceito de Cliente foi modelado e por quê (coleção própria? embutido? derivado?)?
Modelado como coleção própria. Essa abordagem facilita a manipulação dos dados de um cliente (pois acessamos uma collection separada, o que isola o contexto do usuário em si) e reforça o isolamento lógico fundamental da aplicação. Por exemplo, em uma listagem, torna-se simples de buscar as informações de CRM dos clientes da própria produtora, principalmente por ter um índice por produtora. 

Descartei embed no `User` porque o array cresceria indefinidamente (um usuário pode ser cliente de M produtoras) e a produtora não teria como acessar seus clientes sem expor dados do `User`. Descartei derivado porque queries de CRM com 500 mil clientes seriam inviáveis sem dados desnormalizados como `totalEvents`, `totalSpent` e `lastEventDate`. 

O trade-off é: coleção própria significa mais uma collection para manter, necessidade de populate para trazer dados pessoais do `User`, e responsabilidade de manter os agregados (`totalEvents`, `totalSpent`) atualizados a cada compra ou cancelamento. Em troca, ganha-se isolamento multi-tenant nativo, queries de CRM diretas e independência entre os ciclos de vida do `User` e do `Customer`.

- Itens atendidos: 1, 7, 8, 9, 11, 14
- Complementa as obrigatórias: 3 (multi-tenant), 4 (desnormalização)

### 2) Quando e como o Cliente é criado/atualizado? ###
Na solução escolhida, o `Customer` é criado automaticamente no ato da primeira compra de ingresso confirmada em um evento da produtora. O `Ticket` até pode existir antes, enquanto o pagamento estiver em `pending`, mas nesse estado ele ainda não materializa `Customer` nem `Participant`. Na confirmação do pagamento, fazemos `upsert` de `{ userId, producerId }`: se o `Customer` ainda não existir, ele nasce nessa operação; se já existir, reaproveitamos o mesmo registro e apenas atualizamos seus agregados com a nova compra/participação.

**Fluxo técnico**

```
compra aberta
    |
    v
cria Ticket com status como pending e customerId vazio
    |
    v
compra confirmada
    |
    v
abre transaction no BD
    |
    v
busca Event -> obtém producerId e startDate
    |
    v
upsert Customer ({ userId, producerId }) 
    |
    v
atualiza Ticket para paid e preenche customerId
    |
    v
cria Participant
    |
    v
atualiza Customer
- totalEvents += 1
- firstEventDate = setOnInsert(startDate)
- lastEventDate = max(lastEventDate, startDate)
- lastPurchaseAt = now
- totalSpent += pricePaid
    |
    v
commit
```

Se o `upsert` criar o documento, `firstEventDate` nasce com o `startDate` do evento. Se o `Customer` já existir, `firstEventDate` é preservado e apenas os campos incrementais são atualizados, junto com as datas. Nessa modelagem, `totalEvents`, `firstEventDate` e `lastEventDate` representam participações válidas/confirmadas do cliente com a produtora, sem depender de `checkedInAt` do `Participant`, dessa forma a produtora pode se relacionar com o cliente antes mesmo do evento acontecer. Tickets que expiram ainda em `pending` permanecem apenas como histórico financeiro preliminar e não impactam os agregados do `Customer`. Os índices únicos em `Customer` e `Participant` ajudam a manter o fluxo idempotente em caso de retry ou concorrência.

Também considerei uma alternativa em que o `Customer` fosse criado já no ato da compra aberta, junto do `Ticket` em `pending`, e depois fosse atualizado quando o pagamento fosse confirmado. O ganho dessa abordagem seria permitir que a produtora já enxergasse no CRM o usuário que entrou no funil comercial, mesmo que a primeira tentativa de compra expirasse ou falhasse. Nesse desenho, o `Customer` deixaria de significar apenas um cliente convertido e passaria a representar também um lead da produtora.

O problema dessa alternativa é que ela exigiria refinar a semântica e os dados do `Customer`. Os agregados atuais (`totalEvents`, `firstEventDate`, `lastEventDate`, `lastPurchaseAt`, `totalSpent`) foram pensados para refletir apenas compras efetivadas e participações válidas. Se o `Customer` pudesse nascer antes do `paid`, seria recomendável introduzir campos adicionais de funil e contexto financeiro/comercial, como data da primeira tentativa de compra, data da última tentativa, quantidade de tentativas expiradas ou não convertidas, data de conversão e eventualmente contadores separados entre valor tentado e valor efetivamente pago. Sem esse refinamento, o CRM passaria a misturar cliente convertido com lead ainda não convertido, reduzindo a clareza da modelagem.

Por isso, no escopo deste desafio, preferi manter `Customer` como entidade materializada apenas na compra confirmada. O trade-off dessa escolha é concentrar mais complexidade no momento da conversão: o fluxo deixa de ser uma simples criação de registro e passa a exigir transaction, upsert idempotente e coordenação entre `Ticket`, `Customer` e `Participant` para preservar consistência em cenários de retry ou concorrência. Em contrapartida, o CRM mantém uma semântica mais limpa, porque o `Customer` representa apenas relacionamentos efetivamente convertidos, com agregados financeiros e de participação coerentes desde a origem.

- Itens atendidos: 4, 7, 8, 12
- Complementa as obrigatórias: 1 (modelagem do cliente), 4 (desnormalização)

### 3) Como você isola dados por produtora (multi-tenant)? ###
O ponto central é garantir que a produtora A nunca enxergue dados da produtora B: eventos, clientes, participantes, tickets. A solução escolhida foi o isolamento lógico através do identificador da produtora (`producerId`). Todos os dados que pertencem à produtora possuem um atributo de `producerId`. Isso torna a rotina simples e eficiente, em qualquer operação que envolva o contexto da produtora: basta filtrar ou inserir o `producerId`. Além disso, os índices compostos sempre começam com `producerId` como primeiro campo, garantindo que as queries sejam escopadas ao tenant.

Algumas entidades, como `Interaction`, `Match` e `TicketType`, não tiveram `producerId` desnormalizado porque seu escopo já é determinado indiretamente por `eventId`. Como todo `Event` pertence a exatamente uma produtora, essas coleções já permanecem contidas no contexto da produtora sem necessidade de duplicar esse dado.

Outra alternativa possível seria criar um database por tenant, o que de fato cria uma camada de isolamento físico total, mas a complexidade operacional fica alta. O trade-off de escolher isolamento lógico é ter disciplina em aplicar filtros em todas as queries, uma falta de atenção em uma query pode vazar dados e quebrar completamente o isolamento. Entretanto, a escalabilidade horizontal fica simples e o uso de índices por `producerId` tornam as buscas performáticas.

- Itens atendidos: 2, 3, 9, 14
- Complementa as obrigatórias: 1 (modelagem do cliente), 4 (desnormalização)

### 4) Como você lida com a desnormalização entre User ↔ Customer ↔ Participant? ###
Minha decisão foi desnormalizar `userId` em clientes e participantes, para não ter que fazer populates entre collections em uma operação trivial: "Saber quais os meus próximos eventos". Se `userId` estivesse apenas em `Customer` (que seria uma possível alternativa de modelagem), eu teria que ir de:

```
User --> Customer --> Participant --> Event.
```

Dessa maneira, estou indo de:

```
User --> Participant --> Event
```

É uma forma mais direta. Além da utilidade de algumas operações, essa desnormalização enriquece o contexto de cada entidade. É um ganho de consistência e performance. Em contrapartida, dados pessoais como nome e telefone não foram desnormalizados, ficam exclusivamente no `User`. Quando a produtora precisa desses dados (por exemplo: listar clientes no CRM, ver dados de um cliente específico), acessa via populate. Isso garante que uma atualização de nome ou telefone reflita automaticamente para todas as produtoras, sem job de sincronização. Em troca, temos que persistir `userId` em duas collections, mas mantém a consistência das informações do usuário para todas as produtoras que o têm como cliente.

- Itens atendidos: 1, 10, 15
- Complementa as obrigatórias: 1 (modelagem do cliente), 3 (multi-tenant)

### 5) Como você suportaria soft delete / LGPD? ###
Segundo a LGPD, o usuário pode pedir para ser esquecido, ou seja, os dados pessoais dele devem ser eliminados ou anonimizados. Contudo, os dados financeiros e quantitativos não podem simplesmente sumir. 

Por isso, optei por duas camadas de "deleção". A primeira é o usuário ser *desativado* com `deactivatedAt`, nesse contexto o usuário apenas quis desativar a conta. Os dados dele são mantidos de forma que seja possível recuperar a conta. Ele apenas fica excluído das operações que acontecerem envolvendo usuários ativos. 

Como segunda camada, é quando o usuário pede para *realmente ser esquecido* com `anonymizedAt`. Nesse caso, optei por anonimizar os dados do usuário. De forma concreta, os seus dados pessoais seriam substituídos por valores anônimos únicos ou hash irreversível (SHA256, por exemplo), caracterizando a anonimização conforme a LGPD.

Entretanto, os dados financeiros seriam mantidos (como o `totalSpent`, `totalEvents`, os tickets que pertenciam a ele, etc.), a legislação tributária obriga a retenção de documentos fiscais por 5 a 11 anos. Então o Ticket nunca é deletado. Como o Ticket não armazena dados pessoais diretamente (referencia o `User` via `userId`), ao anonimizar o `User` o registro fiscal perde o vínculo com a pessoa real mas preserva os dados contábeis. Isso permite que a anonimização seja bem feita e as produtoras não percam o rastreio de seus dados financeiros simplesmente porque um usuário quis sair de forma definitiva da plataforma. 

Nesse sentido, nas operações que fizermos que só valem para usuários ativos (uma listagem de clientes, uma compra de ticket, um match, etc.), serão aplicados os filtros de que `deactivatedAt` e `anonymizedAt` devem ser nulos.

As alternativas possíveis seriam o hard delete total, que traria limpeza no banco porém perderíamos completamente os históricos financeiros e sociais do usuário, o que é inviável. Outra possibilidade seria definir uma única camada de desativação, mas isso empobreceria o contexto de deleção e histórico. O trade-off da escolha é uma manutenção mais complexa de usuários inativos. Em operações que são apenas para usuários ativos, temos que filtrar `deactivatedAt` e `anonymizedAt` como nulos. Contudo, o histórico de usuários inativos fica bem mais rico e não perde informação financeira alguma.

- Itens atendidos: 16, 13
- Complementa as obrigatórias: 1 (modelagem do cliente), 2 (criação/atualização do cliente)

## Decisões não-óbvias:

### 1) Jornada de um reembolso ###
O problema era definir o que acontece com `Ticket`, `Participant` e `Customer` quando um ingresso é estornado. Em caso de reembolso/cancelamento que invalide a participação no evento, o `Ticket` continua existindo para fins financeiros e de auditoria, o `Participant` passa para `cancelled`, e o `Customer` continua existindo como vínculo histórico com a produtora. A escolha, então, é preservar o histórico bruto e recalcular apenas os agregados operacionais do `Customer`. Assim, `totalEvents`, `firstEventDate` e `lastEventDate` passam a considerar apenas participantes ativos, enquanto `totalSpent` e `lastPurchaseAt` passam a considerar apenas tickets pagos e não reembolsados.

Para o reembolso ser elegível, considerei três condições: o `Ticket` precisa estar com `paymentStatus = paid`, o `Participant` não pode ter `checkedInAt` preenchido, e o pedido precisa acontecer até `refundDeadlineAt`, definido no `Event`. Dessa forma, o modelo diferencia claramente ingresso não utilizado de ingresso fora da janela de reembolso.

```
pedido de reembolso/cancelamento
    |
    v
valida elegibilidade
-- Ticket.paymentStatus = paid
-- Participant.checkedInAt = null
-- now <= Event.refundDeadlineAt
    |
    v
abre transaction
    |
    v
atualiza Ticket
-- paymentStatus = refunded/cancelled
-- refundedAt / refundReason
    |
    v
atualiza Participant
-- status = cancelled
-- cancelledAt / cancellationReason
    |
    v
recalcula agregados do Customer
-- totalEvents / firstEventDate / lastEventDate
   usando apenas Participants ativos
-- totalSpent / lastPurchaseAt
   usando apenas Tickets pagos e não reembolsados
    |
    v
commit
```

Se, depois do reembolso, aquele usuário não tiver mais nenhum ingresso válido nem participação ativa com a produtora, o `Customer` continua existindo, mas seus agregados podem voltar para `0` ou `null`. Como o reembolso altera não só os contadores, mas também as informações de datas válidas daquele cliente com a produtora (como última compra e data do último evento), os agregados do `Customer` devem ser ajustados com base no histórico ainda válido. Isso preserva auditoria e mantém os campos de CRM corretos. Se o prazo de reembolso tiver expirado ou o participante já tiver feito check-in, o fluxo nem entra nessa transaction e o ingresso permanece apenas como histórico válido de compra/uso.

Se o usuário comprar novamente ingresso para o mesmo evento depois de um cancelamento ou reembolso, a modelagem reaproveita o mesmo `Participant`: ele volta para `active`, passa a referenciar o novo `ticketId` e limpa os campos de cancelamento. O histórico financeiro continua preservado nos `Tickets` anteriores, que permanecem armazenados com seu próprio estado e seguem vinculados ao usuário por `userId`. Assim, o `ticketId` do `Participant` passa a representar o ticket ativo atual da participação.

Essa escolha também conversa com o índice parcial do `Ticket`: como a unicidade só vale para ingressos `pending` ou `paid`, tickets `cancelled`, `refunded` ou `expired` podem permanecer no histórico sem violar a regra de unicidade. Isso preserva auditoria financeira e, ao mesmo tempo, permite uma nova compra válida no futuro caso o ingresso anterior tenha sido cancelado, estornado ou perdido por expiração do pagamento.

Outra alternativa seria apagar os dados de `Customer` (caso fosse sua primeira compra, ou recalcular os campos se não fosse), `Ticket` e `Participant`. Isso traria limpeza ao banco. Entretanto, isso causaria uma perda de informação e histórico. O trade-off da minha escolha é fazer os recálculos do `Customer` e manipular o `Participant` e `Ticket` de forma que persistam nesse estado de reembolso. O processo fica com mais etapas, mas o histórico financeiro permanece.

- Itens atendidos: 8, 12, 13
- Complementa as obrigatórias: 2 (criação/atualização do cliente), 5 (soft delete/LGPD)

### 2) Payment como campo no Ticket vs entidade separada ###
Mantive os dados de pagamento no `Ticket` porque, no escopo desta modelagem, o foco está na compra efetivada que gera `Customer` e `Participant`. Considerei separar `Payment` em uma coleção própria, mas essa alternativa faria mais sentido junto de um fluxo mais completo de `Order` ou `CheckoutAttempt`, capaz de registrar tentativas falhas, abandonos, retries e eventos do gateway. Como o desafio está centrado no relacionamento entre usuários, clientes, participantes e produtoras, optei por manter no `Ticket` apenas o estado e os dados essenciais de pagamento. Entretanto, há uma menor granularidade para auditoria financeira e análise de funil.

Também mantive no `Ticket` o status `expired`, para representar casos em que uma tentativa de compra ficou `pending` e perdeu a validade sem se converter em pagamento. Dessa forma, o ciclo financeiro continua concentrado no `Ticket` (`pending`, `paid`, `expired`, `refunded`, `cancelled`) sem misturar eventos operacionais do acesso físico ao evento, que pertencem ao contexto do `Participant`.

- Itens atendidos: 7
- Complementa as obrigatórias: 2 (criação/atualização do cliente)

### 3) Ticket separado do Participant ###
Optei por manter `Ticket` e `Participant` como entidades separadas porque eles representam fatos diferentes do domínio. `Ticket` pertence ao contexto comercial: registra compra, pagamento, estorno, método de pagamento e evidência financeira da transação.

`Participant` pertence ao contexto social e operacional do evento: indica que aquele usuário tem presença válida naquele evento e, portanto, pode acessar a camada social, acumular contadores, sofrer regras de cancelamento ou bloqueio específicas e registrar a presença física no evento por meio de `checkedInAt`. 

Considerei unificar tudo em uma única entidade, mas isso misturaria o ciclo de vida financeiro com o ciclo de vida da participação e tornaria mais confusos fluxos como reembolso, cancelamento, auditoria contábil e remoção do acesso social. 

Com a separação, o `Ticket` pode continuar existindo como histórico financeiro mesmo quando o `Participant` é cancelado. O trade-off aceito é manter consistência entre duas entidades relacionadas, o ganho é que cada uma preserva melhor o seu próprio contexto.

Também considerei uma modelagem em que o usuário pudesse comprar múltiplos ingressos no mesmo evento e depois atribuí-los a terceiros. Essa abordagem é válida no domínio de ticketing, mas exigiria separar comprador e portador do ingresso, aumentando a complexidade de `Ticket`, `Customer` e das regras de consistência com `Participant`. Como simplificação de escopo, assumi ingresso nominal. Por isso, o Ticket possui um índice único parcial em `{ userId, eventId }`, aplicável apenas a tickets com `paymentStatus` em `pending` ou `paid`, impedindo que o mesmo usuário mantenha mais de um ingresso em aberto ou válido no mesmo evento.

- Itens atendidos: 7, 13
- Complementa as obrigatórias: 5 (soft delete/LGPD)

### 4) Interaction + Match como duas entidades ###
O problema era determinar como seria a modelagem e o fluxo de interações e matches. Separei `Interaction` de `Match` porque representam fatos diferentes: `Interaction` registra uma interação individual, direcional e auditável. `Match` materializa um estado derivado, que só existe quando há reciprocidade no mesmo evento. 

O fluxo fica: 

```
A -> B no evento X
    |
    v
cria Interaction (A -> B) no evento X
    |
    v
existe Interaction reversa (B -> A) no evento X?
    |-- não --> encerra fluxo
    `-- sim --> cria Match (A <-> B) no evento X
```

Para tornar esse último passo idempotente sob concorrência, o `Match` guarda `participantsPairKey`, uma chave canônica derivada dos dois participantes ordenados, com índice único em `{ eventId, participantsPairKey }`. Dessa forma, A+B e B+A sempre tentam materializar o mesmo `Match`, e um request simultâneo que chegue depois apenas reencontra o registro já criado via upsert ou tratamento de duplicate key.

Considerei modelar apenas `Match`, descartando a `Interaction`, mas sem o registro individual de cada flechada não seria possível responder "quem me flechou" ou "para quem eu flechei", nem auditar a ordem das ações ou manter contadores por participante. Também considerei embutir o estado de reciprocidade na própria `Interaction` (um campo `matched: true`), mas isso duplicaria a informação de match em dois documentos distintos e dificultaria queries como "listar meus matches", que exigiria buscar `Interactions` onde `matched == true` e depois agrupar por par. O trade-off da separação é manter duas collections e precisar de um update extra nas duas `Interactions` ao criar o `Match`, em contrapartida as queries de leitura ficam diretas e cada entidade preserva seu próprio fato de domínio.

- Itens atendidos: 6

### 5) TicketType como coleção separada vs embed no Event ###
O problema era como lidar com diferentes tipos de ticket, que frequentemente existem em eventos. Optei por manter `TicketType` como coleção própria. Apesar dos tipos de ingresso sempre pertencerem a um evento, escolhi a coleção separada porque facilita a criação e gestão de categorias (Pista, VIP, Premium, Camarote) de forma independente, sem precisar manipular o documento do `Event` a cada alteração. Isso é especialmente relevante para a dinâmica de lotes: a produtora pode ajustar preços, desativar um lote esgotado ou criar um novo lote sem impactar o documento do evento. 

A alternativa seria embutir os tipos como array de subdocumentos no `Event`, mas o `soldQuantity` é atualizado com `$inc` a cada venda, e em subdocumento isso exigiria update posicional (`$[elem]`), mais complexo e menos performático sob concorrência. Além disso, o documento do `Event` cresceria a cada novo lote ou categoria criada. O trade-off é mais uma collection e a necessidade de lookup para montar a página do evento, mas em troca a gestão de lotes fica independente, com índices próprios e updates atômicos simples.

- Itens atendidos: sem item específico atendido, decisão estrutural complementar

### 6) producerId desnormalizado no Participant e Ticket ###
O problema era como permitir que a produtora consulte participantes e tickets dos seus eventos sem depender de dois saltos e como deixar o `Participant` e `Ticket` mais isolados para multi-tenancy. Essa desnormalização reforça o isolamento multi-tenant e torna mais simples para a produtora saber quem são os participantes de seus eventos e seus tickets vendidos. Sem o `producerId` direto, os fluxos seriam:

Consultar participantes:

```
Buscar Events da produtora --> Buscar Participants desses Events
```

Consultar tickets:

```
Buscar Events da produtora --> Buscar Tickets desses Events
```

Com o `producerId` desnormalizado, ambas as consultas se tornam diretas:

```
Participant.find({ producerId })
Ticket.find({ producerId })
```

A alternativa seria manter `producerId` apenas no `Event` e resolver via lookup ou queries encadeadas, como mostrado acima. O ponto que exige atenção é que o dado duplicado precisa ser consistente na criação do `Participant` e `Ticket`, o `producerId` deve ser copiado do `Event` dentro da mesma transaction. Se um evento hipoteticamente trocasse de produtora, seria necessário atualizar todos os Participants e Tickets associados. O benefício é que as consultas da produtora ficam diretas, sem saltos intermediários, e os índices compostos por `producerId` reforçam o isolamento multi-tenant.

- Itens atendidos: 2, 3, 9
- Complementa as obrigatórias: 3 (multi-tenant), 4 (desnormalização)

### 7) Agregados de CRM e contadores operacionais ###
A abordagem escolhida foi persistir agregados e contadores desnormalizados em vez de recalcular tudo sob demanda. No `Customer`, campos como `totalEvents`, `firstEventDate`, `lastEventDate`, `lastPurchaseAt` e `totalSpent` permitem ordenar, filtrar e segmentar grandes bases sem depender de agregações pesadas sobre `Ticket` e `Participant` a cada consulta.

Esses agregados do `Customer` representam participações válidas/confirmadas e são atualizados na compra confirmada, enquanto a presença física efetiva no evento permanece no `Participant`, através de `checkedInAt`.

No `Participant`, campos como `interactionsSentToday`, `interactionsSentDate` e `profileViews` ficam no contexto do evento porque são escopados àquele participante e atualizados com alta frequência durante o uso social. 

Para o cenário do CRM, dois índices compostos suportam as queries principais da produtora:

```js
// listagem paginada filtrando por status e ordenando por último evento
{ producerId: 1, status: 1, lastEventDate: -1 }

// listagem paginada com filtro por status, tag e intervalo de gasto, ordenada por último evento
{ producerId: 1, status: 1, tags: 1, totalSpent: 1, lastEventDate: -1 }
```

A alternativa seria calcular esses valores a partir do histórico bruto sempre que necessário, mas isso aumentaria o custo de leitura, pioraria paginação/ordenação no CRM e dificultaria aplicar limites por participante em tempo real. O trade-off aceito é a manutenção desses campos por escrita controlada, com updates atômicos ou transacionais para preservar consistência.

- Itens atendidos: 5, 8, 12, 14
- Complementa as obrigatórias: 1 (modelagem do cliente), 2 (criação/atualização), 4 (desnormalização)

### 8) lastPurchaseAt separado de lastEventDate ###
Mantive `lastPurchaseAt` separado de `lastEventDate` porque eles respondem perguntas diferentes. `lastPurchaseAt` representa a última compra efetivamente realizada pelo cliente com a produtora e é útil para análises comerciais, como identificar quem não compra há meses. 

`lastEventDate` representa a data do evento válido mais recente daquele cliente com a produtora, ou seja, o último evento em que ele teve participação confirmada. Ele não depende de `checkedInAt`, porque o objetivo desse campo é suportar leitura de CRM e relacionamento antes do evento acontecer.

Considerei manter apenas uma data “mais recente”, mas isso misturaria comportamento comercial com comportamento de participação. Um cliente pode ter comprado um ingresso recentemente para um evento futuro e já ter uma participação válida/confirmada com a produtora, sem que essa compra represente necessariamente o mesmo momento da última compra anterior. 

Por isso, `lastPurchaseAt` continua representando a última compra efetiva, enquanto `lastEventDate` representa a data do evento válido mais recente associado àquele cliente. Separar essas datas torna o CRM mais preciso. O trade-off é manter duas datas distintas, porém o CRM diferencia com precisão comportamento de compra e histórico de participação.

- Itens atendidos: 8, 14
- Complementa as obrigatórias: 1 (modelagem do cliente), 2 (criação/atualização)

### 9) matchId na Interaction em vez de referenciar Interactions no Match ###
Optei por guardar o `matchId` na `Interaction` (nullable) em vez de armazenar referências às `Interactions` dentro do `Match`. Essa direção permite queries diretas e úteis a partir da própria Interaction: “minhas flechadas que deram match” é um simples filtro `matchId != null`, e “flechadas pendentes” é `matchId == null`. Se a referência fosse inversa (`Match` guardando os IDs das duas `Interactions`), para saber se uma flechada deu match seria necessário buscar na coleção de `Match` por qualquer um dos dois campos, tornando a query mais complexa. Além disso, quando o `Match` é criado, atualizamos as duas `Interactions` envolvidas com o `matchId` na mesma transaction, mantendo o vínculo bidirecional rastreável. O trade-off é um update extra nas `Interactions` no momento do match, mas em troca as queries de leitura, que são muito mais frequentes, ficam mais simples e diretas.

- Itens atendidos: 6

### 10) Event como fonte de verdade para datas do evento ###
Considerei desnormalizar `startDate` no `Participant` para otimizar a listagem de “meus próximos eventos”, mas optei por manter `Event` como fonte única para as datas do evento. Em uma página da listagem dos próximos eventos do usuário, a aplicação não precisa apenas da data: ela também precisa do contexto completo do evento, como nome, local, status e demais informações para compor a UI. Nesse cenário, duplicar a data no `Participant` não eliminaria de fato a necessidade de consultar o `Event`, mas aumentaria o custo de manutenção e consistência, já que qualquer alteração de data exigiria sincronizar o campo no evento e em todos os seus participantes. O trade-off aceito é manter a leitura com lookup em `Event`, em troca de um modelo mais simples e sem duplicação desnecessária.

- Itens atendidos: 15
- Complementa as obrigatórias: 4 (desnormalização)

### 11) Tudo referência, nenhum embed ###
A questão central é decidir a estratégia geral de relacionamento entre entidades. Na abordagem que escolhi, todas as entidades da modelagem são coleções independentes relacionadas por referência (`ref`), sem nenhum subdocumento embutido. Essa foi uma decisão arquitetural consciente. Cada entidade tem ciclo de vida próprio, pode crescer indefinidamente e precisa de queries e índices diretos. 

Por exemplo, citando novamente o `TicketType`, ele poderia ser um array embutido no `Event`, mas o `soldQuantity` é atualizado com `$inc` a cada venda, em subdocumento embutido isso exigiria update posicional, mais complexo e menos performático sob concorrência. Da mesma forma, `Customer` poderia ser embutido no `User`, mas isso exporia dados de todas as produtoras num único documento, quebrando o isolamento multi-tenant. 

A regra geral aplicada foi: se a entidade precisa ser consultada, filtrada ou atualizada de forma independente do documento pai, ela é coleção própria. Em contrapartida, tem-se a responsabilidade de manter mais coleções e relações explícitas, em troca de isolamento, flexibilidade de modelagem e atualização independente de cada entidade.

- Itens atendidos: 1, 3, 9
- Complementa as obrigatórias: 1 (modelagem do cliente), 3 (multi-tenant)
