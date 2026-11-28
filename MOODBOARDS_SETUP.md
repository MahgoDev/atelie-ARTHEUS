# Moodboards · Ateliê ARTHEUS V1.5

Implementação local em `codex/desenvolvimento-v1.5`, baseada em `origin/desenvolvimento-v1.5`, commit `8da7e85cd45d71e5f82219bb00028c6321ce6a10` (V1.1.1). Sem publicação ou integração automática com V1.2/V1.3.

## Abrir e criar

Execute `node scripts/serve.mjs --dev` e abra o endereço indicado pelo servidor. No menu **Criação → Moodboards**, crie uma composição, escolha título/descrição/categoria e um modelo opcional. A biblioteca oferece pesquisa por título, categoria livre, favoritos, miniaturas, duplicação, data da última alteração e exclusão confirmada.

Modelos: Moodboard livre, Design de personagem, Direção artística e MusicArt. São elementos comuns editáveis; não contêm imagens externas nem campos obrigatórios além do título identificador. As categorias não restringem o conteúdo.

## Editor

- Adicione imagens pelo seletor múltiplo, arrastando arquivos para a mesa ou colando com a mesa focada, quando a plataforma disponibilizar arquivos na área de transferência.
- Adicione título, texto, nota, cor, paleta ou forma. Selecione na mesa ou na lista de camadas. **Seleção múltipla** e as caixas das camadas permitem ações em conjunto sem teclado.
- Arraste para mover. A alça inferior direita redimensiona; a alça acima gira. Imagens mantêm proporção ao arrastar a alça, exceto com Alt. Ajustes numéricos permitem dimensões independentes com encaixe proporcional da imagem dentro da caixa.
- No inspetor, ajuste X/Y, tamanho, rotação, opacidade, texto, cor, fundo, estilo e alinhamento. Textos são desenhados como texto literal; não executam HTML. O conteúdo que exceder a caixa fica recortado: aumente a altura para exibi-lo inteiro.
- Duplique, exclua elementos desbloqueados, altere sobreposição e alinhe. Bloquear protege transformações e exclusão; desbloqueie para alterar a posição. A visibilidade determina se o elemento aparece na imagem exportada.
- **Mover mesa**, arraste em área vazia ou use o trackpad para deslocar. Botões +/−, Ctrl/Command + rolagem e pinça com dois dedos ajustam zoom. **Ajustar à tela** enquadra as dimensões do documento. Zoom e deslocamento não alteram as coordenadas salvas.
- Setas movem elementos (Shift: passo maior); Delete/Backspace excluem; Ctrl/Command+Z desfaz e Shift+Ctrl/Command+Z refaz. Todas essas operações têm controles visuais. Atalhos não interceptam campos de texto.
- Em **Composição e referências**, edite título, descrição, categoria, dimensões e fundo e pressione **Aplicar composição**. As configurações ainda não aplicadas não fazem parte do documento.

Pointer Events atendem mouse, toque, trackpad e caneta como apontador. `touch-action: none` fica restrito à mesa, preservando a rolagem da página fora dela. Toques cancelados descartam a transformação provisória. A segunda ponta de toque cancela o arraste provisório e inicia a pinça. Não há suporte implementado a pressão/inclinação da Apple Pencil.

## Cores

Amostras aceitam HEX de seis dígitos. Paletas podem ser nomeadas, duplicadas, editadas por seletor/HEX, reordenadas e ter de 1 a 24 amostras; cada código pode ser copiado. Há múltiplas paletas por documento.

Selecione uma imagem e ative **Conta-gotas na imagem**. Toque em um pixel visível: a cor é lida da referência local e inserida como amostra. A leitura considera posição, rotação e margens proporcionais da imagem. Pixels totalmente transparentes são recusados. **Extrair paleta** reduz a imagem para uma amostra 64×64, agrupa cores e retorna até seis predominantes. O resultado é uma sugestão editável, não análise colorimétrica. Não depende de `EyeDropper`.

## Arquitetura

Todos os módulos ficam em `src/moodboards/`; não há dependências adicionadas.

| Arquivo | Responsabilidade |
| --- | --- |
| `model.js`, `templates.js` | Esquema, validação, IDs, presets, categorias e modelos. |
| `geometry.js`, `history.js` | Coordenadas, transformações, alinhamento e desfazer/refazer. |
| `storage.js`, `autosave.js` | IndexedDB, revisão otimista, rascunhos e salvamento. |
| `images.js` | Assinaturas, decodificação, otimização, cache limitado, pixels e paletas. |
| `render.js`, `export.js` | Renderizador Canvas compartilhado, PNG/JPEG, download e compartilhamento. |
| `backup.js` | Arquivo editável com documento e Blobs, validação e importação. |
| `interactions.js`, `editor.js`, `view.js`, `moodboards.css` | Gestos, editor, biblioteca e apresentação. |
| `integration.js` | Contratos opcionais para acervo e sincronização futura, sem transporte remoto. |

O modelo versionado inclui ID, revisão numérica, título, descrição, categoria, favorito, datas, dimensões, fundo, elementos e vínculos opcionais. Cada elemento tem ID, tipo, X/Y, largura/altura, rotação, opacidade, camada, bloqueio e visibilidade. Referências usam IDs SHA-256 do Blob otimizado. Vínculos opcionais: `workIds`, `projectIds`, `universeIds`, `characterIds`, `sheetIds`; não presumem a existência das ferramentas futuras.

## Persistência e recuperação

Banco **`artheus-moodboards-v1`**, versão 1, com stores `boards`, `assets`, `thumbnails`, `preferences`, `drafts`. Nenhum esquema do acervo, das ferramentas originais ou da V1.3 é alterado. Imagens são Blobs no IndexedDB; não há Base64/localStorage, URLs externas ou envio Google.

Cada edição confirmada envia um rascunho ao IndexedDB imediatamente; o documento é consolidado depois de 500 ms sem novas alterações. Gestos são uma edição ao terminar, não uma gravação por movimento. Inputs de texto são agrupados no histórico; blobs não são regravados a cada edição. **Salvar agora** consolida imediatamente. Sair da ferramenta e ocultar a página também solicita a consolidação, mas não se depende desses eventos para recuperar o rascunho.

Na biblioteca, **Edições recuperáveis** apresenta rascunhos de interrupção/falha/outra aba. A recuperação cria uma cópia e preserva o documento atual. As gravações verificam a revisão dentro da transação; uma aba antiga não sobrescreve a nova. Se a cota impedir inclusive o rascunho, a interface avisa: mantenha a aba aberta e exporte o backup antes de sair. Nenhum navegador pode garantir a persistência de uma transação que não chegou a concluir antes de fechar/crash.

Excluir um moodboard remove seu documento, miniatura e rascunhos, após confirmação. **Os Blobs permanecem guardados**, protegendo cópias, outros documentos e históricos abertos. Não há coleta automática de imagens órfãs nesta versão; elas contam para o limite. Antes de limpar o armazenamento do site, exporte todos os backups necessários. O backup tradicional das fichas não inclui moodboards; use o botão específico do editor.

## Limites e memória

- Até 250 elementos e documento JSON limitado a 750 mil caracteres; textos individuais até 12 mil caracteres.
- PNG/JPEG/WebP: até 32 MB e 40 milhões de pixels de origem, com assinatura, dimensões e decodificação real verificadas. Um arquivo com extensão correta e conteúdo inválido é recusado. Arquivos animados são tratados como referência estática pelo decodificador do navegador.
- Novas referências: maior lado padrão de **1600 px**, configurável entre 800 e 4096 pela interface. O processamento é sequencial. PNG/WebP são gravados em PNG para preservar transparência; JPEG é otimizado em JPEG. Originais do usuário não são modificados.
- Cota lógica padrão de imagens: **256 MB**, configurável de 64 a 512 MB. O navegador pode impor limite menor. A importação trata falhas sem apagar documentos existentes.
- Cache de prévias: até **32 MiB de pixels decodificados**, maior lado até 1024 px. Exportação decodifica uma imagem original otimizada de cada vez, liberando-a depois de desenhar.
- Histórico: até 60 etapas, com orçamento aproximado de 8 MiB para snapshots anteriores. Não duplica Blobs e não persiste entre aberturas. URLs de miniaturas são revogadas ao sair/filtrar; URLs de download após 60 s.
- Canvas de exportação: lados de 64 a 8192 px e **até 20 milhões de pixels**. A3 ocupa aproximadamente 70 MB somente em pixels de saída; a codificação e as referências usam memória adicional. Uma dimensão aceita pode ainda falhar em um iPad com pouca memória; a mensagem orienta reduzir a resolução.

Dados locais são privados ao perfil/origem do navegador, mas não criptografados. Limpeza do site ou perda do dispositivo pode apagar tudo. Use backups externos. O service worker só armazena os arquivos públicos da aplicação, não moodboards nem imagens privadas.

## Exportação visual

**Exportar imagem → Preparar imagem → Baixar imagem** gera PNG ou JPEG. O botão de compartilhamento aparece habilitado quando `navigator.canShare` aceita o arquivo; o segundo toque mantém a ação explícita exigida pelo iPad. Cancelar o compartilhamento não apaga a imagem preparada.

Presets: iPad horizontal 3200×2400, vertical 2400×3200, quadrado 3000×3000, widescreen 3840×2160 e A3 vertical 3508×4961. Dimensões personalizadas seguem os limites acima. Fundo da composição, escuro, claro, personalizado ou transparente para PNG; JPEG converte transparência em fundo claro.

A composição é escalada uniformemente e centralizada. Se a proporção da saída diferir, adicionam-se margens; não há deformação nem corte adicional. Elementos fora das dimensões da composição já são recortados tanto no editor quanto na exportação. Controles, seleção, alças e grade ficam fora do renderizador do documento. A exportação aguarda fontes e imagens; utiliza somente Blobs locais para evitar canvas contaminado. Tipografia pode variar entre sistemas que tenham fontes diferentes, usando as mesmas famílias do Ateliê.

## Backup editável

Extensão **`.artheus-board`**. PNG/JPEG não substituem este arquivo.

Formato binário sem ZIP ou dependências: oito bytes UTF-8 `ARTHMB1\n`, uint32 little-endian com comprimento do cabeçalho, cabeçalho JSON UTF-8 e Blobs concatenados. Cabeçalho: aplicação, versão 1, documento e manifest `{id,mime,width,height,length}`. O ID SHA-256 verifica os bytes de cada imagem. Máximo: cabeçalho de 2 MiB e arquivo de 300 MiB.

A importação valida o documento, limites, IDs, assinaturas, MIME, dimensões, hashes e decodificação de **todos** os recursos antes de escrever. Não aceita recursos ausentes/duplicados, bytes extras ou referências de URL. Documento e recursos são importados na mesma transação, como um novo moodboard; nunca sobrescrevem os atuais. As referências iguais reutilizam o mesmo ID. O arquivo restaura o moodboard sem depender de object URLs da sessão anterior.

## Verificação e limitações

`node --test` e `node scripts/build.mjs`. Os testes incluem modelo, geometria, histórico, imagens, backup, isolamento e Chromium com IndexedDB real. O teste de navegador é explicitamente ignorado se Chromium não estiver disponível; use `CHROMIUM_PATH` para indicar o executável. `MOODBOARDS_SCREENSHOT_DIR` é opcional para capturas de revisão locais.

Foram exercitados toques **simulados no Chromium**, arquivos locais de teste e exportações reais nos cinco presets. Safari/iPadOS, Apple Pencil físico, permissões reais de colagem/compartilhamento e instalação PWA HTTPS continuam pendentes. Não há agrupamento persistente de elementos, edição colaborativa, pressão/inclinação, guias avançadas, sincronização remota nem integração pronta de projetos/personagens.
