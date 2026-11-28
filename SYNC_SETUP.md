# Sincronização do Ateliê · V1.3 em integração

Implementação na branch `codex/desenvolvimento-v1.3`, originada da V1.1.1 (`8da7e85cd45d71e5f82219bb00028c6321ce6a10`). Ainda depende da integração com a V1.2 e de testes reais de OAuth, Safari/PWA e dispositivos. Não foi publicada.

## Dados efetivamente existentes

| Ferramenta | Persistência sincronizada |
| --- | --- |
| Fichas | Todos os campos existentes, paleta, categoria, acabamento, ideia de origem, IDs e datas. O salvamento automático existente já representa o rascunho quando há título. Não existe coleção separada de rascunhos. |
| Avaliação | Título, data da avaliação, modo livre, cinco pontuações ou `null`, textos `worked`/`next`, IDs e datas. O radar usa essas pontuações. Não há vínculo persistido com obra do acervo. |
| Filtro | Registro `current`: cinco respostas booleanas, anotação e vínculo com ficha. Não há histórico anterior no modelo local. |
| Ideias | Ideias próprias: título, categoria e texto. Favoritos são registros independentes `idea-ID`; sugestões editoriais permanecem no código. Não existem estados ou anotações adicionais. |
| Leitura | Favoritos `book-N`. Tema e posição de leitura continuam específicos do dispositivo, em localStorage. |
| Laboratório / conteúdo | Não há ferramentas nem coleções persistidas nesta base. Nenhum recurso novo dessas áreas foi criado. |

IDs, esquema local 1 e formato do backup tradicional foram preservados. Não se inventam estados, campos nem histórico anterior à sincronização. As revisões produzidas pela V1.3 passam a compor um histórico de recuperação. Nenhuma preferência pessoal adicional existente precisa de coleção própria: favoritos já são sincronizados; tema, posição de leitura, Client ID, autorização e opção de sincronização automática permanecem locais.

## Arquitetura e persistência

- `records.js`: contratos estritos, conteúdo permitido por coleção, identidade estável e revisões.
- `storage.js`: IndexedDB **artheus-sync-v1**, versão 1, store `accounts`. Cada conta possui registros, fila, revisões remotas conhecidas, conflitos e backups locais. Registro e fila são confirmados na mesma transação. Operações relacionadas de ficha/reflexão e ideia/favorito são atômicas.
- `drive.js`: adaptador da sessão pública existente, identificação da conta, pastas e JSON privados.
- `engine.js`: ciclo exclusivo, consulta de versões, download incremental, envio da fila e confirmação.
- `migration.js`, `conflicts.js`: prévia, transferência confirmada, conflitos, cópias, exclusões e recuperação.
- `runtime.js`, `ui.js`, `sync.css`: integração com aplicação, eventos, configurações e indicador.

Na primeira execução da V1.3, as cinco coleções originais são copiadas para a área `local` do novo banco, junto de um backup do formato original. O banco **atelie-artheus-v1** permanece intacto como fonte de recuperação; depois dessa inicialização não recebe novas gravações nesta versão. A chave `initialized` impede reimportação/duplicação. Os bancos do acervo nunca são abertos, migrados ou apagados pela sincronização.

Ao atualizar da V1.1.1, feche ou recarregue todas as abas antigas antes de começar a editar: uma aba ainda executando a versão anterior grava no banco original e não participa da nova fila.

As ferramentas continuam usando `data.js`. `captureDB()` fixa o contexto da conta para cada tela: uma gravação atrasada permanece na conta em que a edição começou. Se uma versão mais recente chegar enquanto um formulário estiver aberto, salvar gera conflito e preserva a versão anterior. Atualizações recebidas pelo motor não passam pelo caminho de edição local, evitando ciclos.

O banco local mantém um agregado transacional por conta, apropriado ao volume de textos pessoais; não é um banco para imagens. O Drive usa arquivos independentes. Históricos grandes aumentam uso de disco e custo das transações; não existe compactação automática nem descarte de revisões nesta entrega.

## Google e isolamento

Reutiliza-se exclusivamente `session` de `src/drive/auth.js`, `session.request`, `session.signal`, `session.connected` e eventos `change`. O adaptador usa também `DriveApi`. Não há uma segunda sessão, novo escopo, Client Secret, Service Account ou refresh token. A configuração `GOOGLE_OAUTH_CLIENT_ID`, o workflow e a persistência temporária existente em sessionStorage permanecem intactos.

A conta é identificada pelo **`user.permissionId` retornado por `Drive about`** com a sessão autorizada. Client ID, e-mail e nome não são usados como chave da conta. A chave persistente é `google:permissionId`; a área sem conta usa `local`. Nenhuma fila de uma conta é enviada por outra sessão.

Ao desconectar, trocar de conta ou expirar a sessão, a interface volta à área local independente e abandona o transporte anterior. Registros e pendências da conta permanecem privados na sua partição, ocultos na interface até identificação online da mesma conta. O backup anterior à migração fica na partição da conta, não na área local compartilhada. Nenhum conteúdo de sincronização entra no cache do service worker ou no console.

**Limite de segurança:** IndexedDB não é criptografado nem constitui controle de acesso contra alguém com acesso ao perfil do navegador, DevTools ou código executado na mesma origem. O banco original preservado também permanece fisicamente no dispositivo. Use perfil pessoal protegido; encerrar a sessão Google não equivale a apagar o disco. Não há exclusão automática de bancos nem da fila. Backups baixados devem ser guardados em local privado.

## Estrutura no Drive

```text
Ateliê ARTHEUS/                 # marker existente artheus-acervo-1 / root
  Galerias/                    # não modificada
  Dados/                       # marker existente artheus-acervo-1 / data
    Sincronizacao/             # marker artheus-sync-1 / sync
      fichas/
      avaliacoes/
      ideias/
      decisoes/
      favoritos/
      Backups/
```

Pastas são localizadas por parent ID e `appProperties.atelier/role`, não por nome. A raiz e Dados existentes são reutilizados; se ainda não existirem, somente essas pastas necessárias são criadas após confirmação. Miniaturas e demais pastas da V1.2 são preservadas.

Cada arquivo de revisão tem `atelier`, `role=record`, `kind`, hash SHA-256 de `tipo:ID` e `revision` nas appProperties. Seu JSON contém ID original, tipo, esquema 1, criação, atualização, UUID de revisão, revisões antecedentes, dispositivo, exclusão lógica e conteúdo validado por lista de campos permitidos. Datas não escolhem vencedores. Arquivos com compartilhamento, proprietário incompatível, tipo ou parent incorreto são rejeitados. Não se criam permissões de compartilhamento.

## Migração em cada aparelho

1. Em **Meu Acervo**, conecte a mesma conta pelo cliente Google já configurado.
2. Abra **Configurações → Sincronização do Ateliê → Preparar prévia da migração**. Esta leitura não cria arquivos remotos. Confira a conta, quantidades locais/remotas e divergências.
3. Confirme a migração. A transação guarda o backup local antes de associar os registros à conta e remove esses registros da área local independente. O banco original permanece preservado.
4. O motor envia IDs ainda inexistentes, recebe registros remotos e apresenta conteúdos divergentes. Ausência local não implica exclusão remota. Repetir a migração já confirmada é inofensivo.
5. No iPad, repita a prévia e confirmação dos registros que já existiam naquele dispositivo. Mesmo ID com conteúdo diferente vira conflito. Registros com IDs diferentes são mantidos separadamente, mesmo quando têm título igual.

Se houver edição depois da prévia, a confirmação exige uma nova prévia. Mudanças remotas nesse intervalo são verificadas novamente pelo motor. Um novo conjunto de dados na área local independente não é enviado automaticamente para uma conta já configurada: exporte o backup local, reconecte a conta e restaure/reúna os registros conscientemente. O importador tradicional substitui os registros ativos após confirmação; não é um importador de mesclagem.

## Fila, rede e funcionamento offline

As ferramentas gravam sem esperar o Drive. O debounce de 1,6 s só adia a rede; a fila já está persistida com o registro. Fechar a página não depende de `beforeunload`, background sync ou execução contínua. A próxima conexão com a mesma conta retoma a fila.

Com automático habilitado, há sincronização ao conectar/recuperar sessão identificada, após edições, ao voltar online e ao voltar à tela após pelo menos 60 s. O botão manual permanece disponível. Falhas de transporte mantêm a fila e têm nova tentativa com intervalo crescente de 15 a 120 s. Desabilitar automático mantém apenas a operação manual. Nenhum timer consegue renovar autorização expirada.

Há um ciclo por instância e bloqueio **Web Locks por conta** para evitar ciclos concorrentes entre abas da mesma origem. Navegadores sem Web Locks continuam locais e recebem aviso ao tentar sincronizar. Dispositivos diferentes podem criar revisões concorrentes, tratadas como conflitos.

Offline, uma conta já identificada nesta abertura continua com seus registros e gravação local enquanto a sessão estiver válida. Se a autorização expirar ou o aplicativo reabrir sem poder identificar online a conta, somente a área local independente aparece. As pendências da conta são preservadas até reconectar; não se presume uma identidade pela última conta utilizada. Nenhuma imagem é disponibilizada por este módulo.

O incremental reutiliza JSON de revisões cujo ID/versão Drive não mudou. Novos conteúdos são baixados e somente registros pendentes são enviados. A lista de metadados e a estrutura são revalidadas; não é usado um cursor `changes`. O catálogo completo de metadados cresce com o histórico. Não há polling periódico sem atividade, exceto tentativas de uma falha pendente.

## Concorrência, conflitos e exclusões

Cada gravação remota é uma **nova revisão imutável**, com referências aos antecedentes. O motor verifica as revisões atuais antes de publicar; dois dispositivos ainda podem publicar simultaneamente. Ao reencontrar dois ramos, preserva ambos e apresenta conflito. Não se promete transação entre arquivos ou consistência instantânea entre aparelhos. Uma alteração feita offline ainda não existe no outro aparelho até a reconexão.

IDs Drive são pré-alocados e salvos na fila antes do upload multipart. Se a resposta se perder, o ID é reutilizado e o conteúdo confirmado antes de considerar o envio concluído. Uma edição que ocorra durante o envio permanece pendente. Duplicatas estruturais interrompem o ciclo; não são unificadas nem excluídas automaticamente. Alterar ou retirar externamente uma revisão já conhecida também interrompe o ciclo para revisão manual.

Em **Versões para escolher**, leia o conteúdo, baixe todas as versões e escolha qual manter. Fichas, ideias e avaliações também podem virar cópias com novo ID; o filtro `current` e favoritos mantêm sua semântica e podem ser exportados. A resolução cria uma nova revisão referenciando os ramos; alternativas ficam no Drive ou no histórico local de recuperação. Conflitos locais ainda não publicados são incluídos nos backups da sincronização.

Excluir pela ferramenta cria um tombstone; não apaga arquivos no Drive. Um aparelho antigo recebe a exclusão ou entra em conflito se tiver edição própria. Em **Recuperar registros excluídos**, escolha explicitamente uma revisão e confirme. A recuperação cria uma revisão posterior à exclusão com o mesmo ID. Relações dependentes desfeitas pela exclusão não são religadas automaticamente.

## Backups e recuperação

- **Exportar backup JSON** continua exportando as cinco coleções ativas no formato da V1. O importador existente valida e confirma substituição. Na conta sincronizada, essa substituição produz alterações/tombstones; exporte o estado atual antes de fazê-la.
- **Baixar backup anterior à migração** oferece a cópia local preservada da conta ativa.
- **Criar backup no Drive** cria JSON versionado independente com registros/tombstones, conflitos e histórico local de recuperação; não contém imagens nem credenciais. É uma ação manual, deduplicada pelo hash do conteúdo. O ID de envio também é persistido para repetição segura. Não há política automática de retenção/exclusão.
- **Consultar backups → Recuperar registros** reúne registros vivos com os atuais; nunca aplica exclusões do backup sobre dados atuais. Mesmo ID divergente gera conflito, inclusive contra tombstone atual. Uma cópia local pré-recuperação é preservada. O histórico e os tombstones do backup permanecem disponíveis no arquivo para inspeção; a recuperação automática importa somente os registros vivos principais.

O backup tradicional não representa fila, tombstones nem histórico completo. O backup de sincronização não substitui cópias externas periódicas. Não há garantia de backup definitivo contra perda de conta, limpeza do perfil ou falha de armazenamento. Não edite manualmente JSON de revisão no Drive; exporte o conteúdo desejado para recuperação controlada.

## Verificação

```sh
node --test
node scripts/build.mjs
```

Os testes Node usam Drive simulado para falhas, conflitos, concorrência, idempotência e isolamento. `tests/sync-browser.test.mjs` usa Chromium, perfil temporário, IndexedDB real e Google simulado; fica explicitamente ignorado se Chromium não estiver disponível (configurável com `CHROMIUM_PATH`). Nenhum teste solicita token real, publica ou acessa uma conta Google.

Antes da integração/publicação final:

1. Em dois perfis/aparelhos com a mesma conta real, criar dados locais diferentes e confirmar as duas migrações; conferir IDs, campos, favoritos, pontuações e backup.
2. Editar o mesmo registro offline nos dois, reconectar, escolher/copy/exportar versões e conferir convergência. Repetir edição contra exclusão e recuperação da exclusão.
3. Encerrar durante envio, reabrir, conferir fila e ausência de duplicação. Testar token expirado separadamente do modo avião.
4. Alternar contas A/B com pendências em A; verificar ocultação, ausência de envio para B e retomada somente em A. Testar abas simultâneas.
5. Criar backup no Drive, repeti-lo sem alterações, alterar registros e recuperar o backup. Confirmar conflitos e preservação dos atuais.
6. Conferir Safari/iPadOS/iOS, Web Locks, instalação PWA, recarga offline e layouts estreitos em HTTPS aprovado.
7. Repetir os fluxos do acervo da V1.2 e confirmar que Miniaturas, cache, tags, upload e imagens permaneceram intactos.
