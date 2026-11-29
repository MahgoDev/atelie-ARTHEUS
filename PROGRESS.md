# Continuidade • Ateliê ARTHEUS 1.0

## A — Fundação
Projeto independente na branch `desenvolvimento/v1`. O portal, a navegação por hash e os temas usam módulos ES nativos, HTML semântico e CSS local. A base relativa permite servir a mesma distribuição em /Atelie-ARTHEUS/. O servidor e o build principal utilizam apenas Node. As referências privadas ficam fora do projeto. Próxima etapa: conectar as leituras e as ferramentas.

Arquivos de fundação: `index.html`, `src/app.js`, `src/style.css`, `src/icons.js`, `public/art/portal.svg`. O portal tem sugestão de ideia, acesso à última ficha, seis ferramentas e mensagem de liberdade. A navegação mobile usa uma barra inferior e um menu complementar. A aparência foi inspecionada nas capturas.

## B — Identidade

Os textos das 26 páginas do dossiê e das 13 páginas do minibook foram consultados nas cópias avulsas disponibilizadas pelo artista. O material resultou em 24 capítulos navegáveis do Grimório e 13 páginas do minibook. Os diagramas usam SVG e a sequência de leitura preserva os símbolos. Arquivos principais: `src/editorial.js`, `src/reading.js` e `src/reading.css`. Testamos conteúdo, índice, avanço, retorno, sorteio, posição, favoritos, cópia de texto e modo focado. Etapa seguinte concluída: ferramentas de criação.

## C — Ferramentas

A ficha reúne os campos opcionais, paleta HEX, categorias livres, acabamentos, salvamento automático, duplicação, exclusão, Markdown e impressão do texto integral. A avaliação usa os cinco critérios e aceita reflexão livre. O filtro preserva as respostas e o vínculo opcional com ficha. O banco contém 12 sugestões em 10 categorias, ideias próprias, edição, exclusão, sorteio, favoritos e conversão em ficha. Arquivos em `src/sheets.js`, `src/reflection.js`, `src/ideas.js` e `src/content.js`. Etapa seguinte concluída: recuperação dos registros.

## D — Persistência e recuperação

`src/data.js` isola IndexedDB e preferências. Os contratos TypeScript estão em `types/records.d.ts`. O arquivo `src/backup.js` valida o esquema e os campos antes de qualquer substituição. Gravações são confirmadas ao término da transação. A exclusão de uma ficha remove sua associação no filtro. A exclusão de ideia própria remove seu favorito na mesma transação. Testamos exportação real de um JSON pela interface, rejeição de arquivo inválido e restauração das coleções e preferências. Etapa seguinte concluída: distribuição estática.

## E — Entrega e verificações

Node 24.22.1 gerou a distribuição em `dist/`. O build copia apenas a aplicação e os ativos locais e gera um service worker versionado por conteúdo. O workflow do Pages exige disparo manual. Foram preparados README, AGENTS, ROADMAP e o iniciador para Windows. O projeto utiliza JavaScript modular nativo e contratos TypeScript. Há uma configuração opcional do Vite; o build verificado usa o script Node.

| Verificação | Resultado |
| --- | --- |
| `node --test` | 10 testes aprovados. Incluem esquema de backup, registros malformados, leitor e ciclo de cache simulado. |
| Contratos de dados | Compilador TypeScript verificou `types/records.d.ts` com configuração estrita, sem diagnóstico. |
| Build de produção | 20 recursos essenciais locais listados para pré-cache, além do próprio service worker. |
| Fluxos reais em Chrome 157 | Navegação, menu móvel, dois temas, criação e edição de ideias, favoritos, conversão de ideia, ficha mínima, categoria personalizada, paleta, duplicação, exclusão e IndexedDB após recarga. |
| Reflexão e leitura no Chrome | Radar atualizado pelos controles, avaliação salva e reaberta em modo livre, exclusão, filtro marcado e vinculado, reinício, favorito e posição do livro, ativação e saída do modo focado. |
| Exportação | Conteúdo do Markdown e conteúdo enviado à impressão conferidos. A saída física em impressora depende do dispositivo. |
| Backup no Chrome | Exportação pela interface, validação negativa, confirmação e restauração. Registros e estado do filtro retomados. |
| Layout | Capturas revistas em 1440×1000, 820×1180, 390×844 e 1280×900. Conferida também largura de 1180×820. Sem transbordamento horizontal nos portais avaliados. |
| Execução no navegador | Recursos da distribuição servidos no caminho `/Atelie-ARTHEUS/` por interceptação local de requisições para o teste. Os cenários exercitados terminaram sem exceções JavaScript observadas. |

### Pendências e limites da verificação

- O ZIP original não pôde ser extraído neste ambiente. Os PDFs avulsos forneceram o conteúdo textual e as capturas avulsas forneceram os textos e a organização dos menus e diagramas. A inspeção visual direta das páginas originais dos PDFs ficou pendente. A referência externa Estudo-em-C também não pôde ser aberta.
- A rede do ambiente bloqueou o acesso direto do navegador de teste ao servidor HTTP local. A navegação funcional foi testada com os bytes da build e IndexedDB real. O ciclo de cache, a consulta offline e a substituição de versão foram testados com cache simulado.
- Conferir a instalação PWA e a reabertura em modo avião em hospedagem HTTPS aprovada. Conferir Safari/iPadOS e iOS em aparelhos físicos. A opção de build Vite e a execução remota do GitHub Actions não foram exercitadas.
- O aplicativo permanece em desenvolvimento local. O próximo passo para disponibilizá-lo por endereço público é a revisão autoral seguida da aprovação do artista. Depois, o README descreve a publicação.

### Ponto de retomada

Abrir a branch `desenvolvimento/v1`, executar `node --test` e `node scripts/serve.mjs --dev`. Para a versão 1.1, consultar o percurso de entrada de uma obra no ROADMAP e aguardar nova solicitação antes de implementar as galerias.


## V1.1 · A — Autorização e transporte
Branch desenvolvimento-v1.1. src/drive/config.js, auth.js e api.js implementam GIS sob demanda, escopo drive.file, token em memória, cancelamento por sessão, paginação, operações REST e envio retomável em blocos. O Client ID será configurável. Validação real do consentimento depende da conta de teste.

## V1.1 · B — Galerias e obras
collection.js identifica a árvore por IDs e appProperties, reutiliza pastas, verifica proprietário/compartilhamento, versões e vínculos. Metadados e movimentação são gravados na mesma obra. Galerias vazias são retiradas do acervo sem apagar arquivos invisíveis ao escopo. images.js valida formatos e prepara versões otimizadas e prévias temporárias.

## V1.1 · C — Interface e sincronização
Meu Acervo integra a navegação desktop e móvel. view.js e acervo.css implementam conexão, galerias, edição, pesquisa, favoritos, escolha de capa, prévia, ampliação, status e atualização manual/ao recuperar foco. Diálogos, miniaturas e referências privadas são descartados na saída ou troca de sessão.

## V1.1 · D — Testes e entrega

O build Node inclui 27 recursos locais no pré-cache e gera a versão do service worker a partir do conteúdo. Requisições com Authorization e endereços do Google ficam fora da interceptação. O workflow continua com disparo manual e aceita GOOGLE_OAUTH_CLIENT_ID como variável pública do repositório. O guia GOOGLE_DRIVE_SETUP.md cobre configuração, aplicação do patch, publicação e validação em dois aparelhos.

- Node: 20 testes aprovados. Autorização, expiração, 401, popup bloqueado, isolamento de sessão, estrutura duplicada, autenticação de requisições, paginação, upload por intervalos, versões, movimentação, exclusão e validação de arquivos foram exercitados com dados simulados. Os testes originais e a troca de versão do cache também passaram.
- Chrome: build exercitada com GIS e Drive simulados, imagem PNG de teste, upload otimizado, ampliação, edição de capa, movimento, filtros, desconexão, troca de conta e retorno às fichas. Layout do acervo conferido em 390×844, 820×1180 e 1440×900. Regressão dos fluxos da V1.0 aprovada no Chrome, incluindo fichas, radar, leitura e backup.
- Configuração: build conferida com Client ID público fictício e repetida sem valor. O pacote final usa o campo configurável. Os arquivos-base alterados foram conferidos contra os identificadores de conteúdo da main do projeto no GitHub.
- Pendente: OAuth real com a conta de teste, acesso às mesmas obras em dois aparelhos, quotas reais, bloqueio de popups e retorno do consentimento no Safari/PWA físico. O cache offline foi exercitado em simulação. A revisão local aguarda aprovação de envio e publicação.
## V1.1.1 - Estabilidade e desempenho

Melhorias implementadas:
- Correção do carregamento de imagens privadas do Google Drive.
- Centralização visual das obras, títulos e descrições.
- Paralelização de consultas ao Google Drive.
- Otimização da recuperação de galerias.
- Cache de miniaturas em memória RAM.
- Persistência temporária da sessão via sessionStorage.
- Preservação da sessão ao atualizar a página.
- Correção do workflow de publicação no GitHub Pages.

Validação:
- 20 testes automatizados aprovados.
- Build executado com sucesso.
- Persistência da sessão confirmada em ambiente local.
- Tempo de carregamento observado de aproximadamente 4 segundos.

Próximos desenvolvimentos:

V1.2 - Acervo Inteligente
- Cache persistente com IndexedDB.
- Miniaturas privadas armazenadas no Google Drive.
- Cache limitado de imagens completas em RAM.
- Carregamento progressivo.
- Sincronização do acervo em segundo plano.
- Upload de múltiplas ilustrações.
- Cadastro dinâmico de tags.
- Histórico de tags.
- Reutilização da última combinação de tags.

V1.3 - Ateliê Conectado
- Sincronização das ferramentas entre dispositivos.
- Migração segura dos registros locais.
- Funcionamento offline.
- Fila persistente de sincronização.
- Tratamento de conflitos.
- Backups e recuperação.

A V1.2 será desenvolvida manualmente.
A V1.3 será desenvolvida pelo Codex em uma branch
independente, para integração posterior.


## V1.3 · Ateliê Conectado — implementação isolada

Base: V1.1.1 `8da7e85cd45d71e5f82219bb00028c6321ce6a10`. Worktree `/workspace/atelie-ARTHEUS-v1.3`, branch `codex/desenvolvimento-v1.3`. Sem alterações na main, desenvolvimento-v1.2, arquivos do acervo ou workflow. Integração final com V1.2 pendente.

1. **Inspeção concluída:** cinco coleções locais, validação/backup esquema 1, sessão pública e markers do Drive mapeados. Laboratório, conteúdo e históricos anteriores não existem. Tema/posição permanecem por dispositivo.
2. **Modelo e persistência concluídos:** envelopes estritos, IDs preservados, IndexedDB independente e transação única para registros/fila. Originais locais preservados; contextos de conta capturados por tela.
3. **Transporte e motor concluídos:** mesma sessão GIS, identidade por permissionId, árvore privada sob Dados, revisões imutáveis, IDs de upload persistidos, debounce, retomada, Web Locks e payloads incrementais.
4. **Migração e conflitos concluídos:** prévia/confirmacão, backup local, idempotência, divergências, cópias, tombstones, recuperação e proteção de formulários antigos.
5. **Interface concluída:** área nas Configurações, estado por coleção, indicador, automático/manual, conflitos, backups e recuperação. Identidade visual existente preservada.
6. **Documentação concluída:** `SYNC_SETUP.md` e `INTEGRACAO_V1.2_V1.3.md`; README e roadmap atualizados. Testes e resultado final registrados abaixo.

Nenhum teste real de OAuth, conta Google ou aparelhos físicos foi declarado concluído. Permanecem pendentes Safari/iPadOS, PWA HTTPS e a matriz de integração com o acervo V1.2. Históricos não são compactados automaticamente; dados locais não são criptografados; a conta exige nova identificação online após expiração/desconexão/reabertura sem identidade verificável.

### Validação final da V1.3

- `node --test`: **45 testes aprovados**, zero falhas e zero ignorados; preservados os 20 testes anteriores. Inclui invariantes, migração/idempotência, fila, incremental, falhas/resposta perdida, concorrência, conflitos, exclusões/recuperação, isolamento, expiração e backup tradicional.
- Chromium com perfil temporário e **IndexedDB real**, Google simulado: migração via interface, edição/salvamento, fila offline, reconexão, expiração, contas A/B, gravação atrasada isolada, backup deduplicado e recuperação. Layout de configurações/sincronização inspecionado em 390×844; sem transbordamento horizontal no teste. O runner usa CDP após o modo `--dump-dom` não concluir neste ambiente.
- `node scripts/build.mjs`: **36 recursos locais**, incluindo todos os módulos e CSS da sincronização. Worker continua excluindo requisições autenticadas e externas.
- `git diff --check`: aprovado. Arquivos de `src/drive/`, build e workflow sem modificações.
- Alterações salvas no worktree isolado, sem commit, push, PR, merge ou publicação. Próximo passo: revisar os guias, integrar a V1.2 em branch apropriada e executar a matriz de testes reais descrita em `SYNC_SETUP.md`.

## V1.5 · Moodboards — desenvolvimento isolado

Base confirmada: `origin/desenvolvimento-v1.5`, commit `8da7e85cd45d71e5f82219bb00028c6321ce6a10`; branch de trabalho `codex/desenvolvimento-v1.5`. V1.2 e V1.3 permanecem independentes.

- Etapa 1: arquitetura/persistência existentes inspecionadas. Modelo de moodboard, geometria, histórico e IndexedDB independente implementados, com revisões e rascunhos para recuperação de gravações interrompidas/conflitantes.
- Etapa 2: processamento local de PNG/JPEG/WebP, validação de assinatura/dimensões, imagens otimizadas, cache limitado de prévias, renderizador compartilhado e exportação Canvas implementados. Backup editável binário versionado e interfaces de integração preparados, sem transporte Google.
- Etapa 3: biblioteca com busca/categorias/favoritos/miniaturas/duplicação/exclusão, editor Canvas com gestos/transformações/camadas/alinhamento, textos/paletas/conta-gotas, modelos e autosave integrados à navegação. Integrações no app limitadas a rota/menu/ícone/CSS.
- Etapa 4: testes de modelo, geometria, histórico, imagens, presets e backup aprovados. Chromium com IndexedDB real exercitou criação, seletor múltiplo, movimento/redimensionamento/rotação por Pointer Events simulados, pinça sem alterar documento, paletas, conflitos de abas/rascunhos e exportações reais nos cinco presets. Comparações de pixels verificaram posição, sobreposição, rotação, opacidade e transparência.
- Etapa 5: `MOODBOARDS_SETUP.md` e `INTEGRACAO_V1.5.md` criados; README e roadmap atualizados sem substituir o histórico. Testes reais em iPad, Apple Pencil e PWA HTTPS permanecem pendentes.

### Validação final da V1.5

- `node --test`: **45 testes aprovados**, zero falhas/ignorados; os 20 testes anteriores foram preservados. Inclui Chromium com IndexedDB real, importação múltipla pela interface, backup completo/corrompido, cota sem gravação parcial, recuperação de rascunho como cópia e exportações PNG/JPEG nos cinco presets.
- `node scripts/build.mjs`: aprovado, **42 recursos locais**, incluindo módulos e CSS de moodboards. `git diff --check`: aprovado.
- Interface inspecionada em 1440×1000 e 390×844; controles e composição mantêm o tema do Ateliê. Gestos de toque foram simulados, sem afirmar validação em hardware iPad/Apple Pencil.
- Módulos do acervo/autenticação, bancos existentes, workflow e script de build sem modificações. Main e os trabalhos V1.2/V1.3 preservados.
- Alterações salvas no workspace `/workspace/atelie-ARTHEUS`, branch `codex/desenvolvimento-v1.5`, sem commit, push, PR, merge ou publicação. Próximo passo: revisar a entrega, integrar pelos contratos documentados e validar Safari/iPadOS, Procreate, compartilhamento de arquivos e PWA HTTPS em dispositivos reais.



---

## V1.2 · Acervo Inteligente — desenvolvimento manual

Branch: `desenvolvimento-v1.2`.

### Funcionalidades implementadas

- Cache persistente de miniaturas utilizando IndexedDB.
- Miniaturas privadas armazenadas no Google Drive.
- Migração automática de miniaturas das obras existentes.
- Cache limitado de imagens originais em RAM.
- Carregamento progressivo das ilustrações.
- Persistência temporária da sessão Google.
- Cache de metadados e atualização em segundo plano.
- Upload de múltiplas ilustrações.
- Interface de importação com Drag & Drop.
- Pré-visualização das imagens selecionadas.
- Edição individual dos títulos.
- Remoção de imagens da fila.
- Acompanhamento do progresso de importação.
- Criação dinâmica de tags.
- Sugestões de tags existentes.
- Reutilização da última combinação de tags.
- Atualização da galeria após importação.

### Validação

As 12 verificações manuais da nova interface de importação
foram confirmadas pelo autor.

Permanecem pendentes:

- Tags inteligentes no cadastro individual e na edição.
- Validação específica do cache de metadados.
- Testes finais de desempenho e isolamento entre contas.
- Validação em dispositivos físicos.

---

## Integração V1.2 + V1.3 + V1.5

Data de início: 28/11/2026.

Branch de integração:

`integracao-v1.2-v1.3-v1.5`

### Versões de origem

| Versão | Branch | Commit |
| --- | --- | --- |
| V1.2 | desenvolvimento-v1.2 | d09b819 |
| V1.3 | desenvolvimento-v1.3 | 97f528c |
| V1.5 | desenvolvimento-v1.5 | 4262c36 |

As implementações da V1.3 e da V1.5 foram desenvolvidas
em ambientes isolados pelo Codex e posteriormente
enviadas ao GitHub.

A integração está sendo realizada manualmente,
preservando as branches originais e a versão publicada.

### Integração da V1.3

- Merge automático concluído sem conflitos.
- Arquivos do acervo V1.2 preservados.
- Módulos de sincronização incorporados.
- Banco IndexedDB independente preservado.
- Sessão Google compartilhada.
- Testes automatizados executados.
- Build executado com sucesso.

Resultados:

- 51 testes identificados.
- 50 testes aprovados.
- Zero falhas.
- Um teste de integração Chromium ignorado.
- Build aprovado com 37 recursos locais.

Commit de integração: `34fce22`.

### Integração da V1.5

Merge iniciado após a integração da V1.3.

Conflitos identificados:

- index.html
- src/app.js
- PROGRESS.md
- README.md
- ROADMAP.md

Estratégia de resolução:

- Preservar os estilos da sincronização e dos moodboards.
- Combinar os imports e controles de navegação.
- Preservar a inicialização da sincronização.
- Preservar o encerramento dos módulos ao navegar.
- Manter o indicador de sincronização.
- Incorporar a rota e o editor de moodboards.
- Preservar integralmente a documentação histórica.
- Manter os bancos IndexedDB independentes.
- Não alterar a autenticação Google existente.

### Validações pendentes

- [ ] Concluir a resolução dos cinco conflitos.
- [ ] Executar a suíte completa de testes.
- [ ] Executar o build integrado.
- [ ] Validar o portal e a navegação.
- [ ] Validar todas as ferramentas originais.
- [ ] Validar o acervo inteligente.
- [ ] Validar a importação em lote.
- [ ] Finalizar as tags inteligentes individuais.
- [ ] Validar a sincronização com OAuth real.
- [ ] Validar conflitos entre dispositivos.
- [ ] Validar backups e recuperação.
- [ ] Validar criação e edição de moodboards.
- [ ] Validar importação de referências.
- [ ] Validar exportação PNG e JPEG.
- [ ] Validar persistência dos moodboards.
- [ ] Validar utilização no Procreate.
- [ ] Testar computador, iPad e celular.
- [ ] Validar atualização e funcionamento do PWA.
- [ ] Revisar e aprovar a publicação.

### Limites da integração

Os moodboards permanecem com armazenamento local
independente nesta etapa.

A sincronização dos moodboards e de seus recursos
binários pelo Google Drive será desenvolvida
posteriormente.

A branch main permanece preservada.

Nenhuma publicação será realizada antes da
validação e aprovação do autor.
