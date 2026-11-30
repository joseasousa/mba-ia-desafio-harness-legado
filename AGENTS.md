# Trabalhando no Balcão

Na raiz da worktree, com Docker ativo e Node.js LTS:

- `./scripts/up` instala o hook e sobe banco, API, worker e front.
- `./scripts/down` derruba a cópia e preserva dados e anexos.
- `./scripts/gates` roda os gates. Use depois da subida e antes do commit.

Use as URLs impressas pela sua worktree. Cada cópia tem banco, anexos
e worker próprios. A IA começa em modo fake, sem chave.

| Papel | E-mail | Senha |
| --- | --- | --- |
| Admin | admin@balcao.dev | Admin@123 |
| Atendente | agente@balcao.dev | Agente@123 |
| Cliente | cliente@balcao.dev | Cliente@123 |

## Camadas

- HTTP adapta requests e responses e recebe serviços. Prisma, repositórios e
  integrações ficam fora da camada HTTP.
- Serviços usam tipos de domínio e repositórios, sem Express, Multer ou HTTP.
- Em `api/src/`, Prisma fica nos repositórios e OpenAI nas integrações.
- A leitura do ambiente fica em `api/src/config/` e `web/src/config/`.
- O front tem seus próprios tipos e não importa a API.
- Preserve o contrato HTTP e mantenha os testes unitários junto do código.

O [README](README.md) detalha operação, gates e validação.
O [kit de gates](kit-gates/README.md) verifica as regras obrigatórias.
Registre erros reais e a mudança correspondente em [incidentes](docs/incidentes.md).
