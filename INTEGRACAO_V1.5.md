# Integração da V1.5 · Moodboards

Branch `codex/desenvolvimento-v1.5`, base `origin/desenvolvimento-v1.5` em `8da7e85cd45d71e5f82219bb00028c6321ce6a10`. O worktree da V1.3 permanece separado. Eventual PR deve ter destino **desenvolvimento-v1.5**, nunca main. Sem merge ou publicação nesta entrega.

## Arquivos e conflitos esperados

Novos: `src/moodboards/` (modelo, geometria, histórico, modelos iniciais, armazenamento, imagens, render, exportação, backups, autosave, interações, editor, biblioteca, integração e CSS); testes `moodboards.test.mjs`, `moodboards-browser.test.mjs`, `moodboards-browser-fixture.js`; `MOODBOARDS_SETUP.md` e este documento.

Existentes modificados:

| Arquivo | Mudança a preservar na integração |
| --- | --- |
| `src/app.js` | Import de `mountMoodboards`, navegação, rota e descarte do editor ao sair. |
| `src/content.js` | Entrada Moodboards na lista de ferramentas/portal. |
| `src/icons.js` | Ícone Moodboards, seguindo o traço existente. |
| `index.html` | Link do CSS isolado. |
| `README.md`, `PROGRESS.md`, `ROADMAP.md` | Documentação da entrega; histórico preservado. |

`src/data.js`, `src/backup.js`, todos os módulos `src/drive/`, workflow e build permanecem intactos. O build atual copia `src/` recursivamente e inclui os módulos/CSS no pré-cache versionado por conteúdo. Os testes, imagens de teste e documentos não são copiados para a distribuição.

## V1.2 · Acervo Inteligente

`registerAcervoSource({ select: async () => [{ blob, workId? }] })` em `src/moodboards/integration.js` é o ponto de extensão opcional. O botão **Importar do acervo** só aparece quando o provedor foi registrado antes de montar o editor. O provedor abre o seletor autorizado da V1.2 e entrega Blobs locais; o editor os valida/otimiza como cópias, sem alterar originais ou permissões.

A V1.5 não importa diretamente `auth.js`, `api.js`, `collection.js`, `images.js`, `view.js` ou `cache.js`. O integrador deve reutilizar a instância de sessão existente, verificações de privacidade e APIs públicas da V1.2; nunca fornecer URLs externas ou tokens ao documento. O `workId` do contrato pode ser associado a `links.workIds` pelo integrador; o importador atual não cria vínculo automaticamente. A otimização de referências do moodboard é independente do cache/miniaturas do acervo.

## V1.3 · Sincronização

Não há segundo motor ou operação remota nesta entrega. `exportSyncRecord(board)` fornece `{kind:'moodboard',schemaVersion:1,id,revision,updatedAt,document,assets}`. IDs de documentos são UUIDs; assets usam SHA-256 de conteúdo, permitindo transferência/deduplicação independente. `importSyncRecord(record, store, expectedRevision)` valida o envelope/documento e exige revisão local esperada; os assets já devem estar validados e disponíveis localmente. A revisão local de armazenamento é incrementada, não substituída arbitrariamente pela remota.

A V1.3 atual possui lista fechada de tipos e conteúdo: **não basta enviar este envelope ao motor existente**. A integração deve acrescentar um adaptador específico, esquema/validação, marcadores remotos, tratamento de conflitos, tombstones e vínculo de conta. Alterações podem ser identificadas pelo par `id/revision` e `updatedAt`, usando `store.list()` e snapshots; mudanças do estado de vista não incrementam a revisão do documento.

Estrutura remota prevista, ainda não criada:

```text
Ateliê ARTHEUS/
  Dados/
    Moodboards/
      ID-do-moodboard/
        board.json
        Referencias/
```

Planejar separadamente binários e JSON: enviar/confirmar recursos privados primeiro, publicar o documento somente quando todos estiverem disponíveis, preservar fila/retomada e verificar hashes no download. Pastas/arquivos precisam de IDs e appProperties; não localizar apenas pelo nome. Reutilizar a sessão e o escopo `drive.file`, sem novas permissões.

Os moodboards locais atuais não têm uma conta associada. Antes de sincronizá-los, solicitar prévia/consentimento e implementar partição por conta conforme o isolamento da V1.3. Não enviar automaticamente todos os moodboards ao primeiro usuário Google que conectar. Recebimentos remotos devem evitar ciclos de autosave; conflitos devem preservar versões e recursos referenciados. Exclusões físicas de Blobs não devem ocorrer enquanto qualquer documento, revisão, backup ou rascunho ainda os utilizar.

## V1.4 / V1.6

`links` aceita listas opcionais de IDs estáveis de obras, projetos, universos, personagens e fichas. São referências fracas: a ausência da ferramenta/entidade não impede abrir ou exportar. A interface para escolher vínculos, resolução de referências e regras de exclusão pertencem à futura integração. Nenhuma ferramenta V1.4/V1.6 foi implementada.

## Procedimento de integração

1. Exportar backups das ferramentas e dos moodboards, fechar/recarregar abas antigas e trabalhar em branch de integração aprovada.
2. Incorporar os módulos novos sem substituir arquivos completos do acervo. Resolver manualmente conflitos em `app.js`, `content.js`, `icons.js`, `index.html` e documentação, preservando imports, rotas e callbacks de limpeza das duas versões.
3. Manter o banco `artheus-moodboards-v1` independente dos bancos de cache/sincronização; não reaproveitar nomes ou incrementar esquemas alheios.
4. Registrar o provedor do acervo somente após confirmar suas interfaces de sessão/privacidade. Implementar a sincronização binária/documental em etapa própria, com migração por conta e testes de conflitos.
5. Preservar `GOOGLE_OAUTH_CLIENT_ID` e o workflow atual com build/deploy separados. Executar `node --test` e `node scripts/build.mjs`; conferir que o worker só precacheia recursos públicos.
6. Revisar a build integrada e validar em dispositivos reais antes de qualquer publicação autorizada. PR desta entrega: base desenvolvimento-v1.5.

## Testes a repetir

- Biblioteca: criar modelos/categoria própria, pesquisar, favoritar, duplicar, excluir, miniaturas e recuperação de rascunhos.
- Editor: mouse/trackpad, toque e caneta como apontador, pinça, alças, valores numéricos, camadas, bloqueio, múltipla seleção, alinhamento, desfazer/refazer e cancelamento de gestos.
- Imagens: seletor múltiplo, drop, colagem, PNG/JPEG/WebP, transparência, arquivos inválidos, orientação de fotos e limites de cota/memória.
- Exportação: cinco presets e personalizado; comparar posição/rotação/opacidade/texto/paletas e fundo; variar zoom; testar JPEG opaco e PNG transparente. Abrir a imagem no Procreate.
- Backup: importar em perfil vazio, verificar hashes/imagens/edição, rejeitar truncamento/corrupção e preservar documentos atuais. Forçar cota e revisar atomicidade/rascunhos.
- Integrações: repetir regressões das ferramentas originais, acervo V1.2, sessão e isolamento V1.3, offline/PWA HTTPS e múltiplas abas. Validar Safari/iPadOS e Apple Pencil físicos; os testes atuais são no Chromium.
