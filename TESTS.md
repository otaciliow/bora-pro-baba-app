# Testes automatizados

## Estratégia

O projeto usa Vitest com dois projetos separados:

- **unitário**: ambiente Node, sem serviços externos.
- **integração**: ambiente Node, simulando a integração entre serviços e cliente Supabase.

Os testes não usam Docker, Supabase CLI, bancos remotos, variáveis reais ou acesso à internet.

## Tecnologia utilizada

- Vitest 5.
- Vite/Vitest com resolução de aliases configurada pelo `vite-tsconfig-paths`.
- Dados fictícios definidos diretamente nos cenários.
- Mocks encadeáveis da API usada pelo Supabase JS.

Nenhuma biblioteca adicional de renderização ou DOM foi instalada. Os componentes não são renderizados nos testes atuais; regras puras foram extraídas para módulos testáveis.

## Estrutura

```text
src/
├── lib/*.test.ts              Testes unitários próximos às regras testadas
tests/
├── integration/
│   ├── auth.test.ts           Fluxos simulados de autenticação
│   └── queries.test.ts        Operações simuladas de partidas e presenças
└── mocks/                     Diretório reservado para factories compartilhadas
```

## Unidade

Cobrem comportamentos reais e independentes:

- validação e construção de datas de partidas;
- limites mínimo, máximo e arredondamento;
- geração e codificação de convidados;
- formatação financeira;
- distribuição de goleiros e capacidade dos times.

O sorteio foi movido para `src/lib/team-draw.ts` e a formatação financeira para `src/lib/finance.ts`. Os componentes continuam usando essas mesmas implementações.

## Integração simulada

`src/lib/queries.ts` é testado contra um mock encadeável de `from()`, `select()`, `insert()`, `delete()`, `eq()`, `maybeSingle()`, `single()` e terminalização por `await`.

`src/lib/auth-actions.ts` centraliza a integração de autenticação usada pelo provedor. Os testes simulam:

- login bem-sucedido e malsucedido;
- logout;
- leitura da sessão;
- cadastro com onboarding;
- atualização de perfil;
- execução da RPC `complete_onboarding`;
- erros retornados pelo Supabase.

Os mocks retornam dados fictícios e podem configurar respostas por tabela/operação. Eles não verificam migrations, SQL ou policies RLS reais.

## Proteção contra serviços externos

Os testes não criam clientes Supabase reais. A execução deve permanecer sem credenciais e sem variáveis de ambiente. Não há fallback para `.env`, Docker ou Supabase Local.

Drizzle e `postgres` não são usados pelo fluxo da aplicação em tempo de execução e não possuem testes diretos neste momento.

## Scripts

```powershell
npm test
npm run test:unit
npm run test:integration
npm run test:watch
```

- `npm test`: todos os projetos uma vez.
- `npm run test:unit`: somente testes unitários.
- `npm run test:integration`: somente integração simulada.
- `npm run test:watch`: modo watch.

## Cobertura

Ainda não foi configurado um provider de cobertura nem foi adicionada a dependência `@vitest/coverage-v8`. O Vitest pode ser estendido para cobertura no futuro, mas não é requisito dos scripts atuais.

## GitHub Actions

O workflow em `.github/workflows/tests.yml` é executado em `push` e `pull_request`, usa Node.js 22 e `npm ci`, depois executa unitários e integração.

Não usa Docker, Supabase CLI, secrets ou rede externa além da instalação das dependências no runner.

## Limitações

Atuais limitações conhecidas:

- mocks não comprovam SQL, migrations ou RLS no PostgreSQL;
- não há testes reais de autenticação remota;
- componentes React não são renderizados;
- hooks dependentes de DOM não possuem testes automatizados;
- rotas, loaders, React Query e componentes de interface não possuem cobertura completa;
- não há testes de falha parcial em operações com múltiplas tabelas.

## Funcionalidades ainda sem cobertura

- aprovação e rejeição de membros;
- criação, edição e exclusão de partidas;
- aprovação e rejeição de pagamentos;
- configuração de PIX e mensalidade;
- gerenciamento real de convidados;
- confirmação/cancelamento com RLS real;
- navegação e interação de componentes React.
