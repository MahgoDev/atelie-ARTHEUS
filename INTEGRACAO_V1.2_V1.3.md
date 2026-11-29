# Integração V1.2 + V1.3

Base desta entrega: V1.1.1, commit `8da7e85cd45d71e5f82219bb00028c6321ce6a10`. Branch local `codex/desenvolvimento-v1.3`, derivada de `origin/desenvolvimento-v1.3`. A V1.2 continua independente. Esta entrega não foi publicada; eventual PR deve apontar para **desenvolvimento-v1.3**, nunca main.

## Arquivos novos

- `src/sync/records.js`, `storage.js`, `drive.js`, `engine.js`, `migration.js`, `conflicts.js`, `runtime.js`, `ui.js`, `sync.css`.
- `tests/sync.test.mjs`, `sync-browser.test.mjs`, `sync-browser-fixture.js`.
- `SYNC_SETUP.md` e este guia.

## Arquivos existentes modificados

| Arquivo | Integração |
| --- | --- |
| `src/data.js` | Expõe `localDB`, `useBackend`, `captureDB`; mantém a API `db` e preferências. |
| `src/sheets.js`, `src/reflection.js`, `src/ideas.js` | Capturam o backend ao abrir a tela, protegendo salvamentos atrasados de troca de conta. |
| `src/backup.js` | Captura o backend ativo; formato, validação e confirmação do backup original preservados. |
| `src/app.js` | Inicialização, mudanças de contexto, configurações, indicador, captura no leitor e identificação visual de versão em desenvolvimento. Remove log de erros que poderia conter dados privados. |
| `index.html` | Uma folha de estilo adicional. |
| `PROGRESS.md`, `ROADMAP.md`, `README.md` | Estado da entrega e ponte para os guias. |

Nenhuma alteração em `src/drive/auth.js`, `api.js`, `collection.js`, `images.js`, `view.js` ou `acervo.css`. Build e workflow não foram alterados. `scripts/build.mjs` copia `src/` recursivamente e inclui os novos módulos/CSS no PWA pelo hash de conteúdo. Arquivos de teste e documentos não entram no build.

## Contratos compartilhados

- Importar a **mesma instância** `session` de `src/drive/auth.js`. Preservar `connected`, `signal`, evento `change` e `request(url, options, owner)`. A sessão deve cancelar a geração antiga e limpar credenciais ao desconectar/trocar/expirar. A sincronização não lê o token nem sessionStorage diretamente.
- `DriveApi(session)`: `list`, `get`, `create`, `json`; preservar campos `id`, `version`, `parents`, `appProperties`, `mimeType`, `ownedByMe`, `shared`, `size`. Requisições privadas não entram no worker.
- Raiz do acervo: marker `atelier=artheus-acervo-1, role=root`; Dados: mesmo atelier, `role=data`. A sincronização faz buscas por esses markers e IDs, usando seu próprio namespace abaixo de Dados.
- A V1.2 pode criar Miniaturas e outras pastas: a V1.3 não as lista como registros nem as modifica.
- Banco V1.3: `artheus-sync-v1`, versão 1. Nenhuma migração no IndexedDB da V1.2. O banco antigo das ferramentas permanece como recuperação, mas gravações novas usam o adaptador após inicialização.
- As telas de ferramentas devem chamar `captureDB()` ao abrir. O acervo continua usando sua API própria. Não redirecionar caches, imagens ou metadados do acervo para `db` das ferramentas.

## Passos de integração

1. Finalizar/revisar a V1.2 na branch correspondente. Exportar backups reais antes de experimentar qualquer build integrada; usar perfis de teste com dados descartáveis.
2. Criar uma branch de integração a partir da base aprovada para V1.3. Incorporar as alterações desta branch e da V1.2 com revisão de conflitos, sem substituir arquivos inteiros do acervo.
3. Resolver manualmente `app.js`, `index.html`, `data.js` (se alterado pela V1.2) e documentação. Manter a navegação, imports, estado e CSS novos do acervo e acrescentar somente os pontos descritos acima.
4. Confirmar que autenticação ainda exporta a mesma sessão e que os markers de raiz/Dados continuam iguais. Se algum contrato mudar na V1.2, adaptar `src/sync/drive.js`/`runtime.js`; não criar uma sessão paralela.
5. Preservar o workflow atual com build/deploy separados e `GOOGLE_OAUTH_CLIENT_ID`. Não usar documentação histórica como instrução para restaurar workflows antigos.
6. Executar `node --test` e `node scripts/build.mjs`, conferir PWA/worker e executar a matriz real abaixo. Revisar identidade da conta e autorização no navegador real: os mocks não comprovam o consentimento Google.
7. Somente após revisão autoral e aprovação separada preparar publicação. Esta tarefa não autoriza merge na main nem disparo do workflow.

## Testes a repetir

- Todos os testes existentes, novos testes de sincronização e teste Chromium quando disponível.
- V1.2: cache persistente, miniaturas privadas, RAM limitada, carregamento progressivo, upload múltiplo, tags, acervo offline e invalidação na troca de conta.
- V1.3: migração dos dois dispositivos com dados diferentes; revisões simultâneas; tombstones; escolha/cópia de conflitos; fila após fechamento/falha; backup/restauração; sessão recuperada/expirada; troca A/B; abas concorrentes.
- Ferramentas originais: fichas, radar, filtro, ideias, favoritos, exportação/importação JSON e leitura. Validar que views antigas não escrevem na nova conta.
- Safari/iPadOS/iOS físico, PWA HTTPS e ausência de dados privados no Cache Storage. Inspecionar layouts de configurações e conflitos nos tamanhos de telefone/tablet.

## Limites deliberados

Revisões imutáveis evitam sobrescrita concorrente; não oferecem transações entre dispositivos ou arquivos. Metadados são consultados integralmente; apenas JSON novo e registros pendentes trafegam incrementalmente. A história não é compactada automaticamente. Uma conta exige identificação online ao reabrir antes de liberar seus dados; pendências ficam guardadas. IndexedDB não é criptografado. Consulte `SYNC_SETUP.md` para recuperação, partição local e limites dos backups.
