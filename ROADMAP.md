
# Caminho do Ateliê ARTHEUS

**Universos extraordinários. Sentimentos reais.**

## Roadmap de desenvolvimento

| Versão | Entrega | Estado |
| --- | --- | --- |
| V1.0 | O nascimento do Ateliê | Concluída |
| V1.1 | Acervo ARTHEUS | Concluída |
| V1.1.1 | Estabilidade e desempenho | Publicada |
| V1.2 | Acervo Inteligente | Em integração e finalização |
| V1.3 | Ateliê Conectado | Incorporada à branch de integração |
| V1.4 | Projetos Criativos | Planejada |
| V1.5 | Moodboards | Em integração |
| V1.5.1 | Refinamento Criativo | Validado com ressalvas |
| V1.5.2 | Refinamento de experiência | Implementação em validação |
| V1.6 | Personagens e Vínculos | Planejada |
| V1.7 | Identidade do Artista | Planejada |
| V1.8 | Referências Conectadas | Viabilidade a avaliar |
| V1.9 | Moodboards Conectados | Planejada |
| V3.0 | Oráculo Integrado | Planejamento futuro |

---

## V1.0 — O nascimento do Ateliê

Fundação da plataforma e da identidade artística.

- Portal do Ateliê.
- Grimório Noturno e Grimório de Papel.
- Dossiê artístico.
- Minibook A Magia de Criar.
- Ficha de criação.
- Avaliação artística.
- Filtro de decisões criativas.
- Banco de ideias.
- Persistência local.
- Backup e recuperação.
- Distribuição estática.
- Preparação PWA.

## V1.1 — Acervo ARTHEUS

Centralização das ilustrações e coleções artísticas.

- Autenticação Google.
- Galerias privadas no Google Drive.
- Upload original ou otimizado.
- Capas de galerias.
- Metadados por obra.
- Favoritos.
- Filtros e pesquisa.
- Ampliação de imagens.
- Acesso entre dispositivos autorizados.

## V1.1.1 — Estabilidade e desempenho

- Correção do carregamento de imagens privadas.
- Otimização das consultas ao Drive.
- Paralelização de operações.
- Cache de miniaturas em RAM.
- Persistência temporária da sessão.
- Ajustes visuais.
- Correção do workflow do GitHub Pages.

Esta é a versão pública de referência durante a integração.

---

## V1.2 — Acervo Inteligente

**Estado:** em integração e finalização.

### Implementado

- [x] Cache persistente IndexedDB.
- [x] Miniaturas privadas no Google Drive.
- [x] Migração automática de miniaturas.
- [x] Cache limitado de originais em RAM.
- [x] Carregamento progressivo.
- [x] Consultas otimizadas.
- [x] Cache de metadados.
- [x] Importação de múltiplas ilustrações.
- [x] Drag & Drop.
- [x] Pré-visualização dos arquivos.
- [x] Edição individual dos títulos.
- [x] Remoção de arquivos da fila.
- [x] Cadastro dinâmico de tags na importação.
- [x] Sugestões de tags existentes.
- [x] Reutilização da última combinação de tags.

### Pendente

- [x] Botão Adicionar obra unificado para uma ou várias imagens (6 verificações manuais aprovadas).
- [ ] Tags inteligentes na edição de obras.
- [ ] Validação específica do cache de metadados.
- [ ] Testes finais de desempenho.
- [ ] Validação entre dispositivos reais.

---

## V1.3 — Ateliê Conectado

**Estado:** incorporada à branch de integração.

Sincronização das ferramentas existentes utilizando
a sessão Google do Ateliê.

### Implementado

- [x] Sincronização das fichas.
- [x] Sincronização das avaliações.
- [x] Sincronização das ideias.
- [x] Sincronização das reflexões.
- [x] Sincronização dos favoritos.
- [x] Migração confirmada dos registros locais.
- [x] IndexedDB independente.
- [x] Fila persistente de sincronização.
- [x] Funcionamento offline.
- [x] Revisões imutáveis.
- [x] Sincronização incremental.
- [x] Resolução de conflitos.
- [x] Exclusões lógicas.
- [x] Backup e recuperação.
- [x] Isolamento entre contas.
- [x] Indicador de sincronização.
- [x] Integração inicial com V1.2.

### Pendente

- [ ] Validação com OAuth real.
- [ ] Testes entre computador, iPad e celular.
- [ ] Validação de conflitos entre aparelhos.
- [ ] Validação de recuperação de dados.
- [ ] Validação em Safari e PWA.
- [ ] Testes após integração com V1.5.

Tema e posição de leitura permanecem por dispositivo.

Documentação:

- [SYNC_SETUP.md](SYNC_SETUP.md)
- [INTEGRACAO_V1.2_V1.3.md](INTEGRACAO_V1.2_V1.3.md)

---

## V1.4 — Projetos Criativos

**Estado:** planejada, ainda não implementada.

Centralizar o desenvolvimento de projetos artísticos.

### Escopo planejado

- Central de projetos criativos.
- Ilustrações em andamento.
- Organização por projeto e universo.
- Vinculação de fichas de criação.
- Referências visuais.
- Etapas de produção.
- Anotações de desenvolvimento.
- Acompanhamento de progresso.
- Integração com o acervo.
- Vinculação futura de moodboards.

O escopo detalhado será definido antes da implementação.

---

## V1.5 — Moodboards

**Estado:** implementada isoladamente e em integração.

Ferramenta dedicada à composição de referências visuais.

### Implementado

- [x] Biblioteca de moodboards.
- [x] Categorias e pesquisa.
- [x] Favoritos.
- [x] Miniaturas.
- [x] Duplicação e exclusão.
- [x] Editor visual Canvas.
- [x] Importação múltipla de imagens.
- [x] Movimento de elementos.
- [x] Redimensionamento e rotação.
- [x] Organização de camadas.
- [x] Alinhamento de elementos.
- [x] Textos.
- [x] Paletas de cores.
- [x] Conta-gotas.
- [x] Modelos de composição.
- [x] Histórico de alterações.
- [x] Salvamento automático.
- [x] IndexedDB independente.
- [x] Recuperação de rascunhos.
- [x] Backup editável.
- [x] Exportação PNG.
- [x] Exportação JPEG.
- [x] Presets de exportação.

### Pendente

- [x] Integrar o código com V1.2 e V1.3; validação funcional pendente.
- [ ] Validar o editor integrado.
- [ ] Validar gestos no iPad.
- [ ] Validar Apple Pencil.
- [ ] Validar exportação para o Procreate.
- [ ] Validar funcionamento offline e PWA.

### Expansão futura

- Sincronização dos moodboards pelo Google Drive.
- Sincronização de imagens e recursos binários.
- Integração com projetos criativos da V1.4.
- Vinculação de obras do acervo.

Nesta etapa, os moodboards permanecem armazenados
localmente, sem autenticação Google paralela
ou escrita direta no Drive.

Documentação:

- [MOODBOARDS_SETUP.md](MOODBOARDS_SETUP.md)
- [INTEGRACAO_V1.5.md](INTEGRACAO_V1.5.md)

---

## V1.6 — Personagens e Vínculos

**Estado:** planejada.

Extensões voltadas ao desenvolvimento de personagens
e à organização de vínculos narrativos.

O escopo detalhado será definido em uma etapa própria.

---

## Expansão Criativa

**Estado:** planejamento futuro.

Possíveis ferramentas:

- Laboratório artístico.
- Estudos de anatomia.
- Estudos de perspectiva.
- Estudos de expressões.
- Estudos de pintura e iluminação.
- Planejamento de conteúdo.
- Construção de mundos.
- Organização de narrativas.
- Desenvolvimento de prompts criativos.

A numeração dessas entregas será definida posteriormente.

---

## V3.0 — Oráculo Integrado

**Estado:** planejamento futuro.

Avaliar integrações oficiais de inteligência artificial
para ampliar as possibilidades criativas do Ateliê.

- Assistência criativa contextual.
- Apoio ao desenvolvimento de personagens.
- Geração de referências visuais.
- Apoio à composição.
- Análise de ilustrações.
- Integração com ferramentas existentes.

A implementação deverá considerar:

- Segurança das credenciais.
- Privacidade das ilustrações.
- Consentimento para envio de conteúdo.
- Custos de utilização.
- Limites das APIs.
- Viabilidade técnica.

---

# Integração atual

Branch:

`integracao-v1.2-v1.3-v1.5`

## Etapas

- [x] Desenvolvimento manual da base V1.2.
- [x] Desenvolvimento isolado da V1.3.
- [x] Desenvolvimento isolado da V1.5.
- [x] Recuperação das versões pelo GitHub.
- [x] Criação da branch de integração.
- [x] Merge da V1.3.
- [x] Testes automatizados da V1.2 + V1.3.
- [x] Build da V1.2 + V1.3.
- [x] Commit da primeira integração.
- [x] Início do merge da V1.5.
- [x] Concluir resolução dos conflitos.
- [x] Executar testes das três versões (74 aprovados, 2 ignorados, antes dos refinamentos).
- [x] Executar build integrado (52 recursos, antes dos refinamentos).
- [ ] Finalizar funcionalidades pendentes da V1.2.
- [ ] Validar todas as ferramentas no navegador.
- [ ] Validar dispositivos físicos.
- [ ] Aprovar a versão integrada.
- [ ] Publicar no GitHub Pages.

## Princípios de integração

- Preservar a identidade artística do Ateliê.
- Preservar todas as funcionalidades existentes.
- Preservar os dados do artista.
- Manter arquitetura modular.
- Reutilizar a sessão Google existente.
- Evitar autenticações duplicadas.
- Manter armazenamento independente quando necessário.
- Não publicar sem revisão e autorização.

O histórico detalhado e os resultados dos testes
estão disponíveis em [PROGRESS.md](PROGRESS.md).


## V1.5.1 — Refinamento Criativo

- Seletor HEX, impressão temática e PNG da ficha.
- Biblioteca local compartilhada de paletas e extração de referência.
- Mesa expansível, exportação do quadro ou de todos os elementos.
- Propriedades contextuais e colagem de imagens.
- Validação funcional e testes após os refinamentos pendentes.

## V1.7 — Identidade do Artista

Perfil editável, foto, biografia, links Instagram, X/Twitter, ArtStation e outros. Eventual perfil público separado do conteúdo privado, mediante autorização.

## V1.8 — Referências Conectadas

Avaliar API oficial do Pinterest, autorização, leitura de pastas/Pins e importação de referências. Não armazenar segredos no cliente estático. Sincronização automática depende de viabilidade e permissões.

## V1.9 — Moodboards Conectados

Sincronização de documentos, imagens e paletas entre dispositivos pelo Drive, com migração, isolamento de contas, conflitos e backups. A biblioteca de paletas da V1.5.1 permanece local até esta integração.

## V1.5.2 — Refinamento de experiência

- Importações consecutivas, com diagnóstico individual de arquivos recusados.
- Consulta de fichas e salvamento com retorno à biblioteca.
- Página independente de paletas e carregamento por seleção.
- Moodboards: dimensões na criação, edição de texto no quadro, controles diretos, propriedades recolhíveis e download em um clique.
- Testes funcionais e publicação pendentes.
