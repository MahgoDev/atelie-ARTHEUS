# Ateliê ARTHEUS

**Universos extraordinários. Sentimentos reais.**


Um grimório digital para criar, ler, refletir e organizar
projetos artísticos.

A versão em integração reúne três grandes atualizações:

- **V1.2 — Acervo Inteligente:** galerias privadas no Google Drive,
  cache persistente, carregamento progressivo, importação em lote
  e gerenciamento de tags.

- **V1.3 — Ateliê Conectado:** sincronização das ferramentas entre
  dispositivos, funcionamento offline, tratamento de conflitos
  e recuperação de registros.

- **V1.5 — Moodboards:** biblioteca de referências visuais,
  editor de composição, imagens, textos, paletas e exportação
  PNG/JPEG para o Procreate.

A versão integrada permanece em desenvolvimento e ainda
não foi publicada.


## Abrir no computador

Extraia o ZIP inteiro. No Windows com **Node.js 22 ou superior**, dê dois cliques em **Abrir-Atelie.cmd**. Abra o endereço indicado na janela e mantenha-a aberta durante o uso.

No macOS, Linux ou Windows, também é possível abrir um terminal na pasta que contém `package.json` e executar:

```sh
node scripts/serve.mjs --dev
```

Abra **http://127.0.0.1:4173/Atelie-ARTHEUS/** no navegador. O comando prepara a distribuição e inicia o servidor local. Para encerrar, use Ctrl+C. Depois de editar o código, salve os arquivos e execute o comando novamente.

O fluxo principal usa apenas o Node. Os atalhos `npm run dev`, `npm run build`, `npm run preview` e `npm test` também estão disponíveis. O projeto inclui uma configuração opcional do Vite com base `/Atelie-ARTHEUS/`. A distribuição entregue foi gerada por `node scripts/build.mjs`.

## Um primeiro percurso

Abra **Banco de Ideias**, escolha uma proposta e selecione **Transformar em ficha**. No editor, experimente uma cor, descreva a atmosfera ou deixe apenas o título. Volte ao **Portal** para retomar a ficha. Em **Configurações**, exporte uma cópia de segurança.

| Ferramenta | O que você pode fazer |
| --- | --- |
| Meu Grimório | Percorrer os capítulos do dossiê com índice, consultar o DNA visual e a jornada emocional, copiar trechos e princípios. |
| A Magia de Criar | Ler 13 páginas na sequência original, retomar a posição, favoritar, sortear mensagens e ativar a leitura focada. |
| Ficha de Criação | Criar, editar, duplicar, excluir e consultar fichas com salvamento automático, categorias livres, paleta HEX, acabamentos, Markdown e impressão. |
| Avaliação Artística | Refletir pelos cinco critérios com radar interativo ou escrever livremente. Salvar, editar e excluir avaliações. |
| Filtro Criativo | Revisitar cinco perguntas, escrever uma anotação, vincular a uma ficha e reiniciar a reflexão atual. |
| Banco de Ideias | Filtrar, sortear, favoritar, criar e editar sugestões próprias, excluir as próprias e transformar qualquer proposta em ficha. |
| Meu Acervo | Conectar o Drive, organizar galerias, escolher capas, importar múltiplas ilustrações, gerenciar tags, filtrar, mover e ampliar obras com carregamento otimizado. |
| Moodboards | Criar painéis de referências, organizar imagens, textos e paletas, editar composições, salvar projetos e exportar PNG/JPEG para o Procreate. |
| Sincronização | Conectar as ferramentas entre dispositivos, migrar registros locais, acompanhar operações pendentes, resolver conflitos e recuperar dados. |


As ideias de Prisma e Bloodlines são propostas de experimentação. Nesta edição há dois temas, navegação inferior no celular e configurações para backup e restauração.

## Dados e privacidade

As coleções de fichas, avaliações, ideias, reflexões e favoritos usam IndexedDB. Tema e posição de leitura ficam em localStorage. Os registros incluem identificador, versão do esquema e datas de criação e atualização. As fichas podem manter o identificador da ideia de origem e as reflexões podem apontar para uma ficha.

O navegador separa os dados por endereço, perfil e dispositivo. Use sempre o mesmo endereço para retomar o trabalho. Antes de limpar o navegador, mudar de aparelho ou migrar para o GitHub Pages, exporte o backup JSON em **Configurações**. A restauração valida o arquivo e pede confirmação antes de substituir os registros locais. Guarde o backup em um local privado.


### Armazenamento e sincronização

O Ateliê utiliza sistemas de armazenamento independentes
para preservar a integridade de cada ferramenta.

| Sistema | Armazenamento |
| --- | --- |
| Ferramentas originais | IndexedDB local |
| Acervo inteligente | Google Drive, IndexedDB e cache RAM |
| Sincronização das ferramentas | IndexedDB independente e Google Drive |
| Moodboards | IndexedDB independente |
| Tema e posição de leitura | localStorage |

A sincronização utiliza a sessão Google existente e preserva
os registros locais durante a migração.

Os moodboards permanecem armazenados localmente nesta versão.
A sincronização de seus documentos e imagens pelo Google Drive
será implementada em uma atualização futura.

Antes de limpar os dados do navegador ou trocar de dispositivo,
exporte os backups correspondentes às ferramentas utilizadas.

O backup tradicional das ferramentas não substitui
o backup editável dos moodboards.

**Revisão antes de qualquer publicação.** Em `src/editorial.js` estão o manifesto em primeira pessoa, mensagens pessoais, planos profissionais e de portfólio, proporções experimentais e menções a Prisma. Em `src/content.js` estão os nomes dos universos e as sugestões criativas. Leia esses dois arquivos como um leitor externo. Ao publicar o site, terceiros poderão ler o texto incluído na distribuição. PDFs e capturas originais de referência são privados e não acompanham o repositório. A pasta `capturas/` contém apenas imagens da aplicação pronta com dados de teste.

## Estrutura

| Caminho | Responsabilidade |
| --- | --- |
| `index.html`, `src/app.js`, `src/style.css` | Portal, navegação por hash, temas, componentes visuais e layout adaptável. |
| `src/editorial.js`, `src/reading.js`, `src/reading.css` | Textos do dossiê e do minibook, diagramas e leitor. |
| `src/sheets.js`, `src/reflection.js`, `src/ideas.js` | Fichas, avaliações, filtro e ideias. |
| `src/content.js`, `src/icons.js`, `src/ui.js` | Campos e textos iniciais, ícones e controles compartilhados. |
| `src/data.js`, `src/backup.js` | Acesso aos registros, validação, exportação e restauração. |
| `src/drive/` | Autenticação Google, API REST, galerias, cache persistente, miniaturas privadas, importação em lote e tags. |
| `src/sync/` | Sincronização das ferramentas, migração, fila persistente, conflitos, isolamento de contas e recuperação. |
| `src/moodboards/` | Biblioteca visual, editor Canvas, imagens, textos, paletas, histórico, armazenamento local e exportação. |
| `public/` | Ilustração vetorial original, ícones locais e manifest da PWA. |
| `scripts/`, `tests/` | Servidor local, distribuição estática, geração do cache e testes. |
| `.github/workflows/pages.yml` | Publicação manual da pasta `dist/` no GitHub Pages. |
| `AGENTS.md`, `ROADMAP.md`, `PROGRESS.md` | Convenções, versões planejadas e resultados da verificação. |

## GitHub Pages

O projeto utiliza o repositório `MahgoDev/atelie-ARTHEUS`
e publicação manual por GitHub Actions.

Endereço oficial:

https://mahgodev.github.io/atelie-ARTHEUS/

### Branches

| Branch | Responsabilidade |
| --- | --- |
| `main` | Versão pública estável |
| `desenvolvimento-v1.2` | Acervo Inteligente |
| `desenvolvimento-v1.3` | Ateliê Conectado |
| `desenvolvimento-v1.5` | Moodboards |
| `integracao-v1.2-v1.3-v1.5` | Integração das três atualizações |

A publicação será realizada somente após a validação
e aprovação da versão integrada.

Para configurar o Client ID público e publicar uma
revisão aprovada, consulte
[GOOGLE_DRIVE_SETUP.md](GOOGLE_DRIVE_SETUP.md).


## Verificação

```sh
node --test
node scripts/build.mjs
```

O relatório dos fluxos exercitados no Chrome, dos tamanhos de tela, das limitações e das próximas etapas está em `PROGRESS.md`. As capturas em desktop, tablet, celular, radar e tema de papel estão em `capturas/`.



---

## V1.2 · Acervo Inteligente

Atualização desenvolvida manualmente, com foco no desempenho,
na organização e na produtividade do acervo artístico.

- Cache persistente de miniaturas com IndexedDB.
- Miniaturas privadas no Google Drive.
- Cache limitado de imagens originais em RAM.
- Carregamento progressivo.
- Importação de múltiplas ilustrações.
- Drag & Drop.
- Pré-visualização dos arquivos.
- Edição individual de títulos.
- Sugestões e reutilização de tags.

O cadastro individual com tags inteligentes permanece
em desenvolvimento.

---

## V1.3 · Ateliê Conectado

Sincronização modular das ferramentas utilizando
a sessão Google existente.

- Migração segura de registros locais.
- Funcionamento offline.
- Fila persistente de sincronização.
- Sincronização incremental.
- Tratamento de conflitos.
- Isolamento entre contas.
- Backups e recuperação.
- Indicador de sincronização.

Documentação:

- [SYNC_SETUP.md](SYNC_SETUP.md)
- [INTEGRACAO_V1.2_V1.3.md](INTEGRACAO_V1.2_V1.3.md)

---

## V1.5 · Moodboards

Disponível em **Criação → Moodboards**.

Uma ferramenta dedicada ao desenvolvimento visual
e à organização de referências artísticas.

- Biblioteca de moodboards.
- Editor visual Canvas.
- Importação de múltiplas imagens.
- Transformações e organização de camadas.
- Textos e paletas.
- Conta-gotas.
- Modelos de composição.
- Salvamento automático.
- Recuperação de rascunhos.
- Backup editável.
- Exportação PNG/JPEG para o Procreate.

Documentação:

- [MOODBOARDS_SETUP.md](MOODBOARDS_SETUP.md)
- [INTEGRACAO_V1.5.md](INTEGRACAO_V1.5.md)

Os moodboards utilizam armazenamento local independente.
A sincronização pelo Google Drive permanece planejada.

---

## Estado da integração

A V1.2, a V1.3 e a V1.5 estão sendo reunidas
em uma única versão do Ateliê ARTHEUS.

A integração preserva a arquitetura modular,
a identidade visual e as funcionalidades existentes.

A publicação depende da conclusão dos testes
automatizados e das validações em dispositivos reais.

Consulte [PROGRESS.md](PROGRESS.md) para acompanhar
os resultados e as pendências.
