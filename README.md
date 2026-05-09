# Desafio Nittio - Modelagem de Banco de Dados

Este repositório contém a proposta de modelagem de dados para o desafio técnico da Nittio, considerando MongoDB com Mongoose, multi-tenancy por produtora, venda de ingressos e camada social escopada por evento.

## Objetivo

Modelar os principais conceitos do domínio:

- `User`
- `Producer`
- `Event`
- `Customer`
- `Participant`
- `Ticket`
- `TicketType`
- `Interaction`
- `Match`

A proposta busca equilibrar consistência, isolamento por produtora, leitura eficiente para CRM e suporte aos fluxos operacionais do evento.

## Estrutura do repositório

- [MODELAGEM.md](./MODELAGEM.md): diagrama ER em Mermaid, descrição das entidades e índices.
- [MODELAGEM.png](./MODELAGEM.png): versão visual do diagrama.
- [DECISIONS.md](./DECISIONS.md): decisões de modelagem, alternativas consideradas e trade-offs.
- [schemas/](./schemas): schemas Mongoose das coleções modeladas.
- [nittio_desafio_modelagem.pdf](./nittio_desafio_modelagem.pdf): enunciado do desafio.

## Premissas de escopo

- O ingresso foi tratado como nominal, sem modelar compra para terceiros ou transferência de titularidade.
- O foco da entrega está na modelagem de dados e nas decisões de domínio, não na implementação completa dos fluxos da aplicação.
- A plataforma foi modelada como multi-tenant, com isolamento lógico por produtora.

## Stack considerada

- Node.js
- MongoDB
- Mongoose

## Autor

Arthur Mallmann de Lima
