# CampusFlow 360

MVP dinâmico para abertura, acompanhamento e análise básica de chamados acadêmicos, administrativos e de infraestrutura.

## Arquitetura do MVP

- Frontend responsivo em página única.
- Backend local em Node.js puro, sem dependências externas.
- API REST para cadastrar, listar, atualizar status, limpar e restaurar chamados.
- Persistência dinâmica em arquivo JSON criado em `data/tickets.json`.
- Interface com formulário, lista de chamados, filtros, busca, indicadores e status da API.

```mermaid
flowchart LR
    A[Aluno ou Professor] --> B[Portal Web Responsivo]
    C[Técnico] --> B
    D[Gestor] --> B
    B --> E[API REST Node.js]
    E --> F[(Arquivo JSON)]
    B --> G[Dashboard Gerencial]
```

## Arquitetura futura

```mermaid
flowchart TB
    U[Usuários: alunos, professores, técnicos e gestores] --> WEB[Frontend Web/App]
    WEB --> API[API REST]
    API --> AUTH[Autenticação e Perfis]
    API --> CH[Serviço de Chamados]
    API --> CAD[Serviço de Cadastros]
    API --> NOTIF[Notificações]
    API --> BI[Dashboard e Indicadores]
    CH --> DB[(Banco de Dados)]
    CAD --> DB
    BI --> DB
    CH --> IA[Classificação Inteligente futura]
```

## Modelo de dados mínimo

```mermaid
erDiagram
    USUARIO ||--o{ CHAMADO : abre
    SALA ||--o{ CHAMADO : localiza
    EQUIPAMENTO ||--o{ CHAMADO : relacionado
    TECNICO ||--o{ CHAMADO : atende

    USUARIO {
        int id
        string nome
        string perfil
        string email
    }

    CHAMADO {
        int id
        string titulo
        string descricao
        string categoria
        string prioridade
        string status
        datetime criadoEm
        datetime resolvidoEm
    }

    SALA {
        int id
        string nome
        string tipo
    }

    EQUIPAMENTO {
        int id
        string nome
        string patrimonio
        string situacao
    }

    TECNICO {
        int id
        string nome
        string setor
    }
```

## Requisitos implementados

- RF01: cadastrar chamado com título, descrição, categoria, local e prioridade.
- RF02: listar chamados cadastrados pela API.
- RF03: alterar status entre Aberto, Em atendimento e Resolvido.
- RF04: classificar chamados por prioridade baixa, média ou alta.
- RF05: exibir quantidade total de chamados.
- RF06: exibir quantidade de chamados por status.
- RF07: exibir chamados mais recentes primeiro.
- RF08: identificar solicitante e perfil de usuário.
- RF09: associar chamado a sala, laboratório, setor ou equipamento.
- RF10: carregar e restaurar dados simulados no servidor.
- RNF01: executar com Node.js sem instalar bibliotecas.
- RNF02: manter layout responsivo para desktop e celular.
- RNF03: persistir dados em arquivo JSON.
- RNF04: separar frontend, estilo, lógica de tela e lógica de servidor.
- RNF05: validar campos obrigatórios no frontend e na API.

## Rotas da API

- `GET /api/health`: verifica se a API está online.
- `GET /api/tickets`: lista chamados.
- `POST /api/tickets`: cadastra chamado.
- `PATCH /api/tickets/:id/status`: atualiza status.
- `POST /api/tickets/reset`: restaura dados simulados.
- `DELETE /api/tickets`: limpa chamados.
- `POST /api/login`: autentica usuário de demonstração.
- `GET /api/users/demo`: lista usuários de demonstração sem senha.
- `GET /api/analytics`: consolida métricas gerenciais, SLA, recorrências, equipamentos com defeito e previsão de demanda.

## Relatório

O CampusFlow 360 transforma registros dispersos de chamados em um sistema digital integrado, rastreável e orientado por dados. A instituição deixa de depender de WhatsApp, e-mail, pedidos verbais e planilhas manuais para organizar solicitações acadêmicas, administrativas e de infraestrutura.

Os atores principais são alunos, professores, colaboradores, técnicos e gestores. Alunos e professores registram problemas em salas, laboratórios, internet, projetores e equipamentos. Técnicos acompanham a fila e atualizam o status. Gestores analisam indicadores para priorizar manutenção, infraestrutura e recursos.

No sistema, dados são registros brutos como descrição, prioridade, data e local. Informação é a organização desses dados por status, categoria ou recorrência. Conhecimento surge quando a instituição identifica padrões, como laboratórios com falhas frequentes. Decisão ocorre quando a gestão usa os indicadores para priorizar compras, manutenção ou alocação de equipe.

O módulo escolhido para o protótipo foi abertura e acompanhamento de chamados com painel gerencial simples. Nesta versão dinâmica, o navegador consome uma API local e os dados ficam persistidos no servidor em arquivo JSON.

## Como executar

```bash
npm start
```

Depois, acesse:

```text
http://localhost:3000
```

## Resoluções implementadas no protótipo expandido

O MVP foi expandido para demonstrar como os principais problemas do cenário são tratados na prática:

- Chamados sem prioridade definida: todo chamado exige prioridade baixa, média ou alta.
- Demora no atendimento: o painel calcula SLA por prioridade e mostra chamados vencidos.
- Falta de controle de equipamentos: chamados ativos com equipamento informado aparecem no painel de equipamentos com defeito.
- Falta de indicadores de atendimento: o dashboard exibe tempo médio de resolução e distribuição por status.
- Falta de visão consolidada: o painel mostra categoria crítica, local recorrente e problemas mais repetidos.
- Retrabalho e baixa rastreabilidade: cada chamado mantém solicitante, perfil, local, equipamento, data, status e histórico de resolução.
- Ausência de previsão de demanda: a API calcula uma previsão simples para os próximos 7 dias com base nos chamados recentes.

## Acessos de demonstração

O protótipo possui tela de login e interfaces separadas por perfil:

| Perfil | E-mail | Senha | Interface |
|---|---|---|---|
| Aluno | aluno@campusflow.com | 123456 | Abre chamados e acompanha os próprios chamados. |
| Professor | professor@campusflow.com | 123456 | Abre chamados e acompanha os próprios chamados. |
| ADM | admin@campusflow.com | admin123 | Visualiza dashboard completo, recorrências, SLA, equipamentos e altera status. |

## Deploy na nuvem (Render)

O projeto está preparado para publicação como Web Service Node.js no Render.

Configuração recomendada:

- Repositório: `valdemar100/aps-topicos`
- Branch: `main`
- Runtime/Language: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Porta: definida automaticamente por `process.env.PORT`

O arquivo `render.yaml` também permite criar o serviço usando Blueprint no Render. Como o MVP usa arquivo JSON/localStorage simulado, os dados gravados no servidor podem reiniciar em novos deploys; para produção, a evolução indicada é usar banco de dados.
