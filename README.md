# Balcão

Central de chamados com API Express e Prisma, front React, Postgres e worker de triagem.

## Como rodar

Use Linux ou macOS com Git, Bash, Node.js LTS (22.12 ou posterior), npm e Docker com Compose v2. Mantenha o Docker em execução.

Na raiz do clone ou da worktree:

```sh
./scripts/up
./scripts/gates
./scripts/down
```

A subida instala as dependências versionadas, ativa o hook de pre-commit, aplica migrations e carrega a seed. Ela informa as URLs da API e do front, o nome do banco e o caminho absoluto dos anexos. Abra a URL do front que saiu no terminal. A IA usa o modo fake por padrão, sem chave. Uma segunda subida reutiliza os dados e as contas.

Para uma segunda cópia, execute a partir da primeira:

```sh
git worktree add ../balcao-segunda
cd ../balcao-segunda
./scripts/up
```

Rode `./scripts/down` dentro de cada cópia que quiser encerrar. A última descida para o Postgres compartilhado e conserva seu volume. Os anexos permanecem na worktree.

## Contas da seed

| Papel | E-mail | Senha |
| --- | --- | --- |
| Admin | admin@balcao.dev | Admin@123 |
| Atendente | agente@balcao.dev | Agente@123 |
| Cliente | cliente@balcao.dev | Cliente@123 |

## Gates

`./scripts/gates` roda todas as verificações e termina com as violações por regra e arquivo. Qualquer violação bloqueia o commit. A subida ativa o hook versionado em `.githooks/pre-commit`.

| Regra | Verificação | Ferramenta |
| --- | --- | --- |
| G1 | Tipos em API e front | TypeScript |
| G2 | Lint sem avisos, incluindo variável ou import sem uso e `any` explícito | ESLint e typescript-eslint |
| G3 | Testes unitários da API | Vitest |
| G4 | HTTP sem Prisma ou imports de repositórios | AST e resolvedor do TypeScript |
| G5 | Ambiente lido apenas nas pastas de configuração | AST do TypeScript |
| G6 | Serviços sem dependências de Express, Multer ou HTTP, incluindo tipos | AST e resolvedor do TypeScript |
| G7 | OpenAI importado apenas nas integrações da API | AST do TypeScript |
| G8 | Front sem imports de arquivos da API, incluindo tipos | AST e resolvedor do TypeScript |
| G9 | Sem ciclos de imports na API ou no front | Grafo de módulos resolvidos pelo TypeScript |
| G10 | Sem arquivos, exports, tipos exportados ou dependências sem uso | Knip |
| G11 | Sem diretivas de supressão TypeScript ou ESLint no código-fonte | Comentários da AST do TypeScript |
| G12 | Prisma importado apenas nos repositórios em `api/src` | AST do TypeScript |
| G13 | Camada HTTP sem imports diretos de `api/src/integrations` | AST e resolvedor do TypeScript |

G11 mantém as violações visíveis para o próximo agente. G12 impede que um novo worker ou serviço volte a acessar o Prisma diretamente. G13 mantém clientes externos e prompts encapsulados atrás dos serviços.

Para conferir as regras próprias, aplique cada exemplo em uma árvore limpa. Cada comando de gates deve incluir o ID correspondente (`G11`, `G12` e `G13`) e retornar um código de falha.

```sh
cp docs/violacoes/G11.ts.modelo api/src/services/exemplo-g11.ts
./scripts/gates
rm api/src/services/exemplo-g11.ts

cp docs/violacoes/G12.ts.modelo api/src/services/exemplo-g12.ts
./scripts/gates
rm api/src/services/exemplo-g12.ts

cp docs/violacoes/G13.ts.modelo api/src/http/routes/exemplo-g13.ts
./scripts/gates
rm api/src/http/routes/exemplo-g13.ts
```

Com as dependências instaladas e a árvore limpa, confira as regras obrigatórias:

```sh
bash kit-gates/verificar.sh . "./scripts/gates"
```

Para validar o contrato HTTP, use a suíte do [repositório base](https://github.com/devfullcycle/mba-ia-desafio-harness-legado). Dentro do diretório `blackbox` daquele clone, rode `npm ci` e execute `API_URL=<URL da API> npm test`, substituindo o placeholder pela URL impressa na subida. Repita com a URL da segunda cópia.

## Decisões

- As worktrees do mesmo clone compartilham um Postgres. Cada projeto Compose de aplicação tem seu banco, API, worker e front. O Docker escolhe as portas em loopback. O proxy do front encaminha as requisições para a API da mesma cópia.
- A seed usa uma transação e chaves estáveis. A descida preserva o volume do Postgres e a pasta de anexos de cada cópia.
- O ponto de entrada monta os serviços e os passa aos routers. Repositórios concentram acesso ao Prisma, a camada HTTP adapta os uploads sem importar integrações diretamente e as integrações concentram o uso do SDK de IA. A configuração de ambiente ganhou um ponto de entrada em cada aplicação.
- O [AGENTS.md](AGENTS.md) indexa os comandos e as regras de camada. O [CLAUDE.md](CLAUDE.md) aponta para ele, e este README concentra os detalhes de operação.

## Incidentes

Consulte o [registro de incidentes](docs/incidentes.md) para ver os erros observados e as correções adotadas no harness.
