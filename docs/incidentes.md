# Incidentes durante a instalação do harness

| Erro observado | Mudança no harness | Commit |
| --- | --- | --- |
| O Codex executou a sequência do README legado e tentou rodar a seed antes de confirmar a geração do cliente Prisma. O npm do ambiente pulou o script automático e a seed falhou com `@prisma/client did not initialize yet`. | A subida gera o cliente explicitamente para o host. A imagem da API também gera o cliente antes de executar migrations e seed. | `640c810` |
| O Codex repetiu a seed para verificar se ela era compatível com uma segunda subida. A criação do primeiro usuário falhou com `P2002` sobre `email`. | A seed usa uma transação com `upsert` para as contas e para chamados com IDs estáveis. | `640c810` |
| A primeira implementação de G3 tentou ler o relatório JSON do Vitest no stdout. O Vitest gravou o relatório em arquivo e a saída do gate indicou erro de parsing, mesmo com os testes passando. | G3 fornece um caminho temporário explícito ao reporter, lê o arquivo e remove o diretório após a verificação. | `27f14bb` |
| O Codex deixou o Knip analisar a raiz do clone. O gate chegou a classificar os testes caixa-preta e o próprio script de gates como arquivos sem uso. Filtrar apenas na saída ainda deixava o status incorreto. | G10 limita o Knip aos workspaces da API e do front e usa o relatório estruturado para decidir quais violações bloqueiam o comando. | `27f14bb` |
