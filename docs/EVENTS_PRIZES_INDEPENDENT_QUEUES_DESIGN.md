# Plataforma independente de eventos, prêmios e filas

Status: implementação incremental em andamento. A plataforma de eventos possui domínio, identidade e banco próprios em construção; checkout pago, confirmação canônica, ledger de dinheiro e impressão específica continuam pendentes.  
Branch: `feature/multiplos-grupos-filas-independentes-2026-12`  
A plataforma inicia com banco vazio e primeiro Administrador Geral próprio. Não importa usuários, histórico ou dados do sistema legado.

## 1. Decisão funcional

A hierarquia do módulo será:

`EVENTO → PRÊMIOS/SORTEIOS → FILAS → GRUPOS → CUPONS`

Um evento pode conter qualquer quantidade de prêmios. Cada prêmio possui uma única fila própria; uma fila pertence a um único prêmio e evento. A arquitetura não imporá limite funcional fixo de eventos, prêmios, filas ou maquininhas. Limites operacionais deverão decorrer de capacidade, cotas e proteção contra abuso da infraestrutura, não de enums ou arrays fixos no código.

A fila geral existente continua sendo um contexto separado e não será convertida em filas por estabelecimento. O módulo de eventos será adicional e isolado.

Toda configuração operacional que puder variar deverá ser administrável pela área do Administrador Geral, sem exigir alteração de código ou nova versão do APK. O painel será a interface central de criação, consulta, edição e controle dos eventos, prêmios e filas.

## 2. Usuário do evento e uso em várias maquininhas

- Cada evento poderá ter vários usuários operadores, criados e vinculados pelo Administrador Geral. Cada usuário representa uma identidade operacional lógica do evento, usada para atribuir emissões, recebimentos e auditoria.
- Cada maquininha lógica terá um usuário exclusivo, com credenciais próprias. Esse login pode ser utilizado em qualquer aparelho físico, pois não há identificação ou vínculo com o hardware; não compartilhar a mesma conta entre maquininhas lógicas distintas.
- Não haverá cadastro, identificação, ID, inventário ou vínculo individual do aparelho físico. O sistema não precisará reconhecer o hardware: a identificação operacional e financeira será o usuário autenticado.
- O acesso aos eventos e prêmios será autorizado pelo usuário autenticado e pelo vínculo desse usuário ao evento.
- Cada usuário/maquininha emitirá cupons e registrará recebimentos sob sua própria identidade. O painel poderá apurar quantidade de cupons, valores em dinheiro, valores Pix e prestação de contas por usuário/maquininha lógica.
- Não há fila por maquininha. A escolha do prêmio seleciona a fila compartilhada daquele prêmio.
- O servidor valida a sessão do usuário, o vínculo/permissão do usuário ao evento, o estado do evento/prêmio/fila e a configuração vigente em toda operação.
- A lista de prêmios é consultada no servidor e atualizada por sincronização/polling com cache privado de curta duração ou mecanismo de atualização já suportado pela aplicação. O APK não é fonte de verdade.
- Auditoria identifica o usuário operador e o evento, sem exigir identificação do aparelho físico.
- Cada maquininha lógica terá um usuário exclusivo; a autorização e a prestação de contas serão atribuídas ao usuário autenticado, sem identificação do hardware.

## 3. Administração geral e configurações editáveis

O Administrador Geral deverá controlar o módulo inteiro por uma área administrativa própria. Não deixar valores operacionais importantes fixos no código quando forem parâmetros que possam ser configurados com segurança.

No mínimo, o painel deverá permitir:

### Evento
- Criar, visualizar, editar, duplicar como novo evento, pausar, reativar, encerrar e arquivar.
- Editar nome, descrição, identidade visual quando suportada, informações públicas, datas/período de funcionamento, status e demais metadados.
- Criar, editar, ativar, bloquear e redefinir credenciais de vários usuários operadores vinculados ao evento, um para cada maquininha lógica.
- Consultar todos os prêmios, filas, grupos, cupons, resultados e indicadores vinculados ao evento.

### Prêmio e sorteio
- Criar quantos prêmios forem necessários dentro do evento, editar, ativar, pausar, encerrar e arquivar cada prêmio.
- Editar nome, descrição, imagem, tipo/natureza, valor declarado ou descrição do prêmio, instruções e condições de resgate/entrega.
- Configurar modalidade de participação: somente paga, somente gratuita ou ambas.
- Configurar valor/preço da participação paga, quando aplicável, e demais parâmetros financeiros autorizados.
- Configurar quantidade de ganhadores, critérios operacionais e parâmetros do sorteio que sejam permitidos pelas regras aplicáveis.
- Definir se o prêmio aceita novas participações e consultar seu histórico.

### Fila e grupos
- Editar tamanho-alvo do grupo, quantidade de ganhadores, modalidade permitida, preço aplicável e demais regras configuráveis da fila.
- Consultar grupo atual, progresso, quantidade real de cupons elegíveis, próximos grupos, grupos fechados, resultados e histórico.
- Pausar/retomar a fila, encerrar sem abrir novos grupos e solicitar fechamento manual com confirmação e registro do administrador responsável.
- Configurar os parâmetros do próximo grupo sem alterar o snapshot do grupo que já estiver aberto.

### Regras gerais e segurança
- Configurar outros parâmetros operacionais que sejam legitimamente variáveis, com validação de limites, permissões e registro de auditoria.
- Exibir claramente quais alterações passam a valer imediatamente (por exemplo, metadados e controles administrativos) e quais só valem na abertura do próximo grupo (regras de participação, preço, tamanho-alvo e quantidade de ganhadores).
- Não permitir que o painel altere retroativamente cupons emitidos, pagamentos confirmados, grupos fechados, resultados ou regras congeladas.
- Registrar quem alterou cada configuração, quando, valor anterior, valor novo e a partir de qual grupo/versão a mudança será aplicada.
- Não expor segredos, senhas em texto aberto ou credenciais do provedor no painel; oferecer apenas os controles seguros necessários.

A interface deve ser profissional, clara e responsiva. As configurações devem ser persistidas no banco e validadas no servidor; esconder ou desabilitar um campo na interface não substitui validação de autorização e integridade na API.

## 4. Prêmios e modalidades

Cada prêmio terá configuração independente:
- nome, descrição e identificação;
- tipo/natureza do prêmio e instruções de resgate;
- estado operacional;
- preço/valor de participação, quando aplicável;
- modalidade: `PAID_ONLY`, `FREE_ONLY` ou `PAID_AND_FREE`;
- tamanho-alvo do grupo e quantidade de ganhadores;
- versão e snapshot imutável das regras aplicadas ao grupo.

Cada cupom registra se sua origem foi paga ou gratuita. Participação gratuita não cria pagamento, cobrança, receita ou comissão fictícia. Participação paga somente se torna elegível depois da confirmação financeira autêntica pelo mecanismo central existente, após auditoria de sua integração e estados. Webhook isolado não deve confirmar pagamento se o fluxo atual exige reconciliação/consulta direta ao provedor.

**Ponto de validação financeira:** o fluxo atual `issueCoupon` emite cupom diretamente e calcula taxa/comissão para cobrança posterior da loja; ele não representa, por si só, uma compra individual paga e confirmada pelo participante. A implementação de participação paga em eventos deverá integrar o fluxo financeiro correto e não poderá tratar cobrança da loja como pagamento do participante. Antes de ativar essa modalidade, mapear os serviços/rotas reais de pagamento e definir a relação entre intenção de participação, pagamento confirmado e emissão. Não simular confirmação.

## 5. Filas e grupos

- Uma fila pertence a exatamente um prêmio e um evento.
- Grupos sucessivos são exclusivos da fila.
- O tamanho configurado é meta de fechamento, nunca teto que autorize descartar cupom.
- O grupo captura um snapshot de preço, modalidade permitida, tamanho, ganhadores, versão de regra e demais parâmetros no momento de sua abertura.
- Alterações de regras do sorteio/participação — incluindo tamanho-alvo, preço, modalidade, quantidade de ganhadores e critérios — valem somente para o próximo grupo.
- O painel deve deixar explícito ao Administrador Geral quando uma alteração será aplicada. O grupo aberto conserva integralmente o snapshot com que foi criado.
- A contagem real de cupons elegíveis no banco é a fonte de verdade; contador é projeção auxiliar e deve ser reconciliado/auditado.
- Ao atingir a meta, fechamento, apuração, sorteio, registro do resultado e criação do próximo grupo são atômicos na transação da fila.
- Fechamento manual exige confirmação explícita, bloqueia novas entradas naquela fila, apura todos os cupons elegíveis efetivamente existentes e não cria cupons artificiais. Se a fila continuar ativa, abre o próximo grupo na mesma transação.
- Pausar fila interrompe novas participações e preserva grupo e regras. Encerrar fila impede novas participações e não abre grupos seguintes. Arquivar preserva todo o histórico.
- Pausar/encerrar/arquivar um evento aplica controles coerentes às suas filas, sem afetar outros eventos ou a fila geral.
- Um grupo já sorteado nunca será sorteado novamente.

## 6. Integridade, identificadores e numeração

Identificadores persistentes separados:
- `event_id`
- `prize_id`
- `queue_id`
- `group_id`
- `coupon_id`

Cada cupom deve carregar referências imutáveis a evento, prêmio, fila e grupo, além do usuário operador responsável pela emissão, modalidade de participação, estado de elegibilidade e referência financeira quando aplicável. Não deve existir dependência de identificador de maquininha física.

A identificação global de cupom permanece única e contínua na plataforma. Não criar uma sequência global por evento ou por maquininha. Sequência de grupos é própria da fila.

Proibir exclusão física, duplicação, transferência ou reassociação de cupom. Usar chaves estrangeiras restritivas, índices únicos, constraints e transações. A chave de idempotência deve ser única globalmente e vinculada ao mesmo evento/prêmio/fila na repetição; não pode ser reutilizada para trocar o destino.

## 7. Modelo de dados proposto

A modelagem final deverá ser validada contra o schema Prisma completo e as migrations existentes. Entidades sugeridas:

### Event
- `id`, `name`, `description`, `location`
- `status`: `ACTIVE | PAUSED | CLOSED | ARCHIVED`
- timestamps, criador e auditoria.

### EventOperator
- `eventId`, `userId`, identificação/nome operacional da maquininha, estado e timestamps.
- Permitir vários usuários operadores por evento; impedir duplicação do mesmo vínculo usuário-evento (unique composto `eventId + userId`).
- Cada usuário representa uma maquininha lógica e deve ter credenciais próprias. Não criar entidade de terminal físico nem exigir identificação do aparelho.

### EventPrize
- `eventId`, nome, descrição, tipo, valor/descrição do prêmio, instruções de resgate e status.
- Um evento tem muitos prêmios; cada prêmio tem uma fila.

### EventQueue
- `eventId`, `prizeId`, estado, modalidade permitida, preço em centavos quando aplicável, tamanho-alvo, ganhadores, versão da regra, grupo atual e próxima sequência.
- Unique `prizeId`; unique composta que garanta coerência entre evento e prêmio.
- Configuração vigente e estado operacional separados do snapshot do grupo.

### EventGroup
- `queueId`, sequência, estado, tamanho-alvo congelado, ganhadores congelados, preço/modalidades e versão/snapshot de regra, contagens e timestamps de abertura/fechamento.
- Unique `(queueId, sequence)`; somente um grupo aberto por fila via constraint parcial PostgreSQL ou lock transacional.
- Dados de apuração/fechamento manual e ator registrados.

### EventCoupon
- `eventId`, `prizeId`, `queueId`, `groupId`, `operatorUserId`, código público, chave idempotente global, modalidade paga/gratuita, estado e timestamps.
- Valores financeiros e identificadores do pagamento vinculados somente para modalidade paga.
- Unique global de código e idempotência; índices por grupo/estado, fila/data, evento/data e usuário operador/data.
- FKs restritivas e validação de consistência entre evento/prêmio/fila/grupo.

### EventDrawResult
- `groupId` único, resultado, quantidade elegível, ganhadores, instante, ator (automático/manual) e snapshot/auditoria.
- Um grupo só pode ter um resultado.

Os nomes e cardinalidades finais podem ser ajustados ao padrão do projeto, mantendo obrigatoriamente essas invariantes. Avaliar constraints compostas/SQL quando FK simples não for suficiente para garantir que evento, prêmio, fila, grupo e cupom pertençam à mesma cadeia.

## 8. Transações e concorrência

- Toda emissão adquire lock da fila selecionada, não lock global de todos os eventos.
- Validação de autorização e estado ocorre no servidor dentro da transação ou com proteção contra mudança concorrente.
- Fechamento automático e manual usam o mesmo serviço de fechamento, com origem/ator diferentes.
- Fechamento bloqueia a fila, conta diretamente os cupons elegíveis, cria o resultado único e o próximo grupo se aplicável, tudo atomicamente.
- Requisições repetidas retornam o mesmo resultado idempotente.
- Requisições concorrentes para fechar o mesmo grupo não podem criar dois resultados.
- Uma fila não deve bloquear outras filas; evitar locks em tabelas globais ou em evento inteiro durante operações normais de emissão/sorteio.
- Definir isolamento, ordem dos locks, timeouts e política de retry para PostgreSQL; testar concorrência real em banco descartável.

### Ordem de locks para ciclo de vida do evento

- Operações administrativas que criam filas/prêmios ou alteram o estado do evento devem adquirir primeiro o lock da linha de `Event` e, quando necessário, depois os locks das linhas de `EventQueue` em ordem determinística.
- A criação de prêmio/fila deve reler o estado do evento dentro da mesma transação e sob o lock do evento; uma leitura anterior à transação não é suficiente para autorizar a criação.
- A alteração do estado do evento deve usar a mesma ordem (`Event` → `EventQueue`) para evitar corrida entre encerramento/arquivamento e criação de uma nova fila.
- Emissões e sorteios continuam bloqueando somente a fila selecionada; não devem adquirir lock global do evento, preservando independência entre filas.
- Esta ordem de locks é uma proteção de ciclo de vida e não muda a regra de que a configuração de um grupo aberto permanece congelada.

## 9. APIs e experiência

Rotas previstas (nomes indicativos; seguir padrões existentes após auditoria):
- Administração: CRUD de eventos, prêmios e filas/configurações; cadastro e gestão de vários usuários operadores (um por maquininha lógica) em cada evento; edição de todos os parâmetros operacionais permitidos; status, histórico, auditoria e reutilização por cópia de configuração.
- Maquininha: o usuário autenticado lista os eventos aos quais está vinculado, consulta os prêmios ativos, cria intenção/participação e emite/consulta cupom.
- Administração: finalizar grupo manualmente com confirmação e chave idempotente.
- Consulta pública: consultar cupom e resultado, sem expor dados internos/financeiros indevidos.

Após o login, cada usuário/maquininha vê o evento ao qual está vinculado; ao entrar no evento, exibe todos os prêmios ativos e opera com sua própria identificação financeira. Ao selecionar prêmio, o servidor determina a fila e retorna o procedimento de participação. Um cupom é uma participação em um único prêmio/fila.

## 10. APK e impressão

Manter um único APK Kotlin existente. A seleção de evento/prêmio e sincronização de catálogo devem ocorrer pela aplicação web servida na WebView, com validação de autorização no servidor. Não criar APK por evento ou prêmio.

O DTO de impressão oficial deverá incluir nome do evento, nome do prêmio, código do cupom, grupo, URL/QR de consulta e informações necessárias de validação. Atualizar o gerador Kotlin de cupom para renderizar os campos sem confiar em valores locais fornecidos pelo operador. Preservar o mecanismo de impressão existente e evitar impressão duplicada. A impressão não depende de identificar o aparelho físico.

### Auditoria do fluxo financeiro existente — resultado

A auditoria do código desta branch identificou:

- O schema já possui `Purchase` e `Payment`, incluindo valor em centavos, estado, referência do provedor, ID do QR Code Pix, copia-e-cola e imagem do QR.
- O módulo `src/modules/payments/asaas.ts` já cria QR Codes Pix estáticos e consulta pagamentos por referência externa ou por QR Code.
- O fluxo de `StoreBilling` é uma cobrança consolidada da loja, baseada em taxas de cupons emitidos. Ele não representa a compra individual de uma participação pelo cliente.
- A rota atual `/api/payments/asaas/webhook` confirma exclusivamente `StoreBilling`; ela não confirma registros genéricos `Purchase/Payment` nem emite cupons de eventos.
- Não foi encontrada uma rota geral ativa de checkout individual de participante que possa simplesmente ser chamada pelo módulo de eventos. Portanto, não presumir que a presença dos modelos `Purchase` e `Payment` signifique que exista um fluxo completo reutilizável.

Contrato técnico para a participação paga em eventos:

1. Criar um registro `EventPayment` próprio, vinculado a `Event`, `EventPrize`, `EventQueue` e ao usuário operador. Esse registro representa a intenção e o ciclo financeiro da participação no domínio de eventos; não deve ser vinculado a `Purchase` ou ao modelo genérico `Payment` do fluxo legado.
2. Persistir `EventPayment` como pendente com valor em centavos, chave de idempotência e referência externa únicas. Criar o QR Pix no Asaas fora da transação local e persistir no mesmo registro os identificadores e dados retornados pelo provedor.
3. Nenhum `EventCoupon` deve ser criado ou contabilizado no grupo enquanto a cobrança estiver pendente.
4. Webhook e consulta direta devem buscar o pagamento canônico no Asaas e validar ID, referência externa, tipo PIX, estado recebido/confirmado e valor exato em centavos.
5. Os dois caminhos devem chamar a mesma função idempotente de confirmação. Numa única transação PostgreSQL, ela bloqueia `EventPayment` e a fila na ordem definida, confirma o pagamento, cria o cupom pago elegível, registra a distribuição 50% / 25% / 25% em `EventPaymentDistribution`, atualiza o grupo e sorteia/abre o próximo grupo se a meta for alcançada.
6. Se a transação falhar, nenhum estado local de confirmação, distribuição ou cupom pode permanecer parcialmente gravado. A confirmação externa poderá ser reconciliada novamente pelo webhook ou consulta direta.
7. A cobrança consolidada de loja permanece intocada e não poderá confirmar participação individual. O modelo `Purchase` / `Payment` e os registros de `StoreBilling` não serão usados como atalho para pagamentos de eventos.

A integração não deve ser ativada até que o fluxo acima esteja implementado e coberto por testes de repetição, concorrência, valor incorreto, referência divergente, pagamento ainda pendente e confirmação simultânea por webhook e consulta direta.

## 11. Pagamentos e resgate

Reutilizar o adaptador de integração com o Asaas e o endpoint/webhook existentes, após mapear exatamente os fluxos e estados. `EventPayment` é o registro financeiro próprio do domínio de eventos, não um segundo provedor, motor de pagamentos ou webhook. Não reutilizar `Purchase`, `Payment` ou `StoreBilling` para representar participação de evento.

Para participação paga:
- intenção idempotente;
- cobrança no provedor conforme o fluxo financeiro validado;
- webhook como sinal/reconciliação conforme contrato do provedor;
- consulta direta ao servidor/provedor quando exigida;
- somente confirmação final confiável torna a participação elegível e autoriza cupom/impressão.

Para participação gratuita:
- registro operacional sem pagamento;
- não criar entidade/linha de pagamento fictícia;
- cupom só se torna elegível após validações operacionais.

A consulta e o recebimento do prêmio devem preservar o fluxo Pix do Meu Vale Pix e respeitar a natureza do prêmio. Antes de habilitar prêmios não monetários, especificar o fluxo de entrega/resgate e os estados correspondentes; não presumir que um item físico possa ser transferido por Pix sem regra explícita.


### Decisão financeira aprovada para eventos com participação paga

A decisão do responsável pelo produto é:

- As transações financeiras das participações pagas serão realizadas pela conta da plataforma no Asaas.
- Sobre cada arrecadação efetivamente recebida e confirmada pelo Asaas, a distribuição econômica será: **50% para o prêmio**, **25% para o evento** e **25% para a plataforma**.
- A participação paga só será criada como cupom elegível após a confirmação canônica do pagamento pelo Asaas, usando o fluxo comum de webhook e consulta direta já especificado.
- Os três componentes da distribuição devem ser registrados separadamente, em centavos, com vínculo ao pagamento, compra, evento, prêmio e participação correspondentes. Relatórios devem permitir conciliação por pagamento e consolidação por evento/período.
- A cobrança consolidada de StoreBilling continua separada e não participa dessa divisão.
- Taxas cobradas pelo Asaas devem ser registradas separadamente. A regra de contabilização dessas taxas (por exemplo, se serão custo da plataforma ou deduzidas de outra parcela) ainda não foi definida e não pode alterar silenciosamente os percentuais aprovados.
- O cálculo deve fechar exatamente com o valor-base em centavos, sem perda ou criação de centavos por arredondamento. A política determinística para distribuir eventual resíduo de arredondamento deverá ser definida e testada antes da ativação financeira.

A divisão de 50/25/25 está aprovada. Não usar percentuais antigos ou propostas anteriores de distribuição para eventos.

## 12. Pausa, encerramento, arquivo e reutilização

- `ACTIVE`: aceita novas participações conforme estado da fila/prêmio.
- `PAUSED`: interrompe novas participações, preserva grupos e dados e permite retomada.
- `CLOSED`: encerra operação e não abre grupos futuros.
- `ARCHIVED`: oculta da operação principal, mantendo consultas e histórico autorizado.
- Reutilização copia somente configurações e metadados selecionados para novos IDs. Nunca copia cupons, grupos, resultados, pagamentos ou registros financeiros.

A política exata de encerramento de evento com grupo aberto deve preservar cupons existentes: encerrar não pode descartar ou invalidar silenciosamente participações. Deve finalizar o grupo explicitamente ou mantê-lo em estado preservado, conforme ação administrativa auditada.

## 13. Compatibilidade e migração

A plataforma é nova e será implantada em banco novo, com primeiro Administrador Geral. Não há dependência de migração de usuários, grupos ou cupons de produção antiga.

Mesmo assim:
- não apagar migrations existentes;
- preservar a fila geral atual e seus dados/modelos;
- introduzir novas tabelas e relações em migration aditiva;
- retirar gradualmente a limitação de duas modalidades sem remover abruptamente os campos legados necessários à fila geral;
- planejar convivência temporária do fluxo atual com o novo fluxo até os testes de regressão comprovarem compatibilidade.

## 14. Plano de implementação por etapas

1. **Documentação e inventário:** registrar arquitetura atual, decisões, divergências e contratos. Nenhuma mudança funcional de código nesta etapa.
2. **Modelo de dados:** adicionar entidades, enums, constraints, índices e migration aditiva; validar Prisma e migration em PostgreSQL descartável.
3. **Serviços de domínio:** catálogo, autorização, emissão de participação, idempotência e fila independente por prêmio.
4. **Motor de grupos:** fechamento automático e manual compartilhando o mesmo serviço transacional, resultados únicos e próximo grupo.
5. **APIs administrativas e de maquininha:** eventos, prêmios, permissões, sincronização e status.
6. **Interface do Administrador Geral:** CRUD, monitoramento, vínculos, pausa/encerramento/arquivo, finalização manual, ganhadores e histórico.
7. **Interface da maquininha:** eventos autorizados, catálogo dinâmico de prêmios e emissão por prêmio.
8. **Pagamentos:** integração ao fluxo de confirmação existente, sem confirmar por webhook isolado quando a reconciliação for exigida; fluxo gratuito sem pagamento.
9. **APK/impressão:** incluir evento/prêmio/grupo no DTO e impressão térmica.
10. **Regressão e validação:** testes unitários, API, PostgreSQL concorrente, lint, typecheck, Prisma, build web e build APK. Nenhum deploy, merge para `main` ou publicação sem autorização expressa.

## 15. Matriz mínima de testes

- Evento com um e vários prêmios.
- Administrador Geral consegue criar e editar evento, usuário operador, prêmios, valores, modalidades, tamanho-alvo, quantidade de ganhadores e demais configurações permitidas pelo painel.
- Alterações de parâmetros de sorteio não modificam grupo já aberto e são aplicadas no grupo seguinte.
- Toda alteração administrativa fica auditada com autor, data, valor anterior e novo valor.
- Vários usuários/maquininhas vinculados ao mesmo evento, cada um com login próprio.
- Vendas e cupons atribuídos ao usuário/maquininha que realizou a operação.
- Usuário sem vínculo/permissão para o evento recusado no servidor.
- Ausência de cadastro ou identificação individual de hardware físico.
- Participação paga só elegível após confirmação financeira autêntica.
- Participação gratuita sem pagamento, receita ou comissão fictícia.
- Modalidade mista e registro correto da origem de cada cupom.
- Formação automática de grupos e alteração de configuração só no próximo grupo.
- Finalização manual abaixo da meta usando todos os cupons elegíveis.
- Abertura do próximo grupo na mesma fila.
- Eventos e filas concorrentes sem interferência.
- Isolamento total entre eventos e prêmios.
- Atualização de catálogo no APK sem novo cadastro local.
- Pausa, retomada, encerramento e arquivamento.
- Reutilização apenas de configurações com novos IDs.
- Idempotência de emissão e fechamento.
- Impossibilidade de excluir, duplicar ou mover cupom.
- Integridade entre evento/prêmio/fila/grupo/cupom.
- Impressão com os campos e QR corretos.
- Regressão integral da fila geral original.

## 16. Riscos e pontos de validação

1. **Pagamentos de participação:** o atual `issueCoupon` emite diretamente e calcula cobrança/taxa devida pela loja. Não é prova de pagamento individual do participante. A modalidade paga exige integração financeira específica, após mapear serviços e webhooks reais.
2. **Prêmios não monetários:** fogão, geladeira e televisão exigem regra explícita de entrega/resgate. O fluxo Pix atual cobre prêmios monetários e não deve ser presumido como suficiente para bens físicos.
3. **Identidade da maquininha lógica:** cada maquininha terá usuário próprio. Confirmar que a autenticação CASHIER permite vários usuários distintos vinculados ao mesmo evento; não será criada identidade de maquininha física.
4. **Sequência global:** definir e impor no banco a geração global única/contínua dos códigos públicos, mantendo a numeração de grupos por fila.
5. **Concorrência:** o lock atual da fila de produto é um ponto de partida, mas deverá ser substituído/estendido para locks por queueId, sem lock global.
6. **Fila geral:** o serviço atual e os modelos atuais estão acoplados aos dois produtos fixos. A transição deve preservar comportamento, regras financeiras e histórico da fila geral.
7. **CI atual:** o último workflow consultado para o commit `d4dbd1ca57ee246d9401498eea6a9648ffaa656e` terminou com falha; identificar e corrigir a causa antes de considerar a branch validada.

## 17. Limites operacionais

- Trabalhar somente em `feature/multiplos-grupos-filas-independentes-2026-12`.
- Não alterar `main`.
- Não alterar a branch `reformulacao/plataforma-unica-2026-12`.
- Não misturar com Meu Vale Compras.
- Não executar migration em produção, deploy, merge, pagamento real ou publicação de APK sem autorização expressa.
- A cada etapa, registrar arquivos alterados, migrations, testes executados, resultados e pendências.


## 18. Andamento da implementação na branch

Implementado nesta etapa, ainda sujeito à validação integral do CI:

- Modelos Prisma e migration aditiva para eventos, operador único por evento, prêmios, filas independentes, grupos com snapshot de regras, cupons e resultados.
- Restrições relacionais e índices para impedir que um cupom seja associado a uma cadeia incompatível de evento/prêmio/fila/grupo; código público e chave de idempotência são únicos.
- Conta de operador criada pelo Administrador Geral para cada evento, sem vínculo a uma loja e sem identidade de maquininha física.
- Cada maquininha lógica usa seu próprio login no fluxo de acesso da maquininha. Redefinir a senha pelo Administrador Geral revoga as sessões anteriores daquele usuário.
- Área do Administrador Geral com criação/edição de eventos, cadastro e gestão de vários usuários/maquininhas por evento, cadastro/edição de prêmios, modalidade, preço, valor declarado, tamanho-alvo, quantidade de ganhadores e estados operacionais.
- APIs administrativas com validação no servidor e auditoria das alterações. Alterações de regras são copiadas para a configuração vigente da fila e não reescrevem o snapshot de grupos existentes.
- Catálogo de eventos/prêmios autorizado ao operador e tela inicial própria para contas de operador sem loja.

**Ainda não habilitado nesta etapa:** emissão de cupons de eventos, confirmação de participação paga, elegibilidade gratuita, motor transacional de fechamento/sorteio, finalização manual, abertura automática de grupos seguintes, impressão dos dados do evento/prêmio no APK e respectivos testes de integração. A tela do operador informa que a emissão será ligada somente depois da implementação desses fluxos. Não considerar o módulo pronto para operação até concluir e validar essas etapas.

A migration é apenas código versionado. Não foi aplicada em produção, não houve deploy, merge para `main` nem publicação de APK.
## 15. Estado real da implementação

Implementado na branch de desenvolvimento, sujeito à validação integral do CI:
- painel administrativo de eventos e prêmios, múltiplos usuários operadores (um por maquininha lógica) e catálogo dinâmico no caixa;
- schema e migration aditiva para eventos, prêmios, filas, grupos, cupons e resultados;
- emissão gratuita idempotente com lock por fila, contagem real de cupons elegíveis e auditoria de divergência;
- sorteio automático ao atingir a meta e fechamento manual, com resultado, atualização dos ganhadores e abertura do próximo grupo na mesma transação;
- testes de integração PostgreSQL para fechamento automático/manual, idempotência e independência entre filas;
- proteção de concorrência entre criação de prêmio/fila e mudança de estado do evento, com lock do evento antes dos locks de filas;
- compilação do APK Android de depuração aprovada no workflow observado.

Ainda não habilitado:
- cobrança Pix individual de participação paga e confirmação centralizada por webhook + consulta direta ao Asaas;
- emissão do cupom pago dentro da mesma transação de confirmação financeira;
- impressão térmica do comprovante específico de evento/prêmio/QR Code;
- validação completa de TypeScript, testes, lint, migrations, testes PostgreSQL e build após as últimas correções. A última execução completa observada parou no TypeScript por referência incorreta ao relacionamento do operador; a referência foi corrigida, mas o resultado de uma nova execução ainda não foi confirmado.

Nenhuma migration foi aplicada em produção, nenhum merge na `main` foi feito e nenhum APK foi publicado.


### CI — execução 1100 (commit 0241e983d6b1a88ed70a4bf67c9b16ebf6c0b2c5)

- Prisma validate/generate: aprovado.
- TypeScript: aprovado.
- Testes unitários e de rotas: 123 aprovados, 19 ignorados; 23 arquivos aprovados e 4 ignorados.
- Build de depuração Android: aprovado.
- Lint: falhou por três erros react-hooks/set-state-in-effect, em dois efeitos de admin-event-manager.tsx e um efeito em event-operator-workspace.tsx. Há também avisos de lint menores.
- Por causa da falha no lint, as etapas seguintes de migration limpa, testes PostgreSQL de integração e build web foram ignoradas. Portanto, essas validações ainda não estão concluídas.


## Controle de recebimentos em dinheiro, impressão de cupons e acerto do evento

### Modalidades de recebimento

Cada participação paga de evento deverá aceitar duas modalidades distintas:

- **PIX (Asaas):** cobrança criada pela conta Asaas da plataforma. O cupom pago só se torna elegível após confirmação canônica do recebimento pelo Asaas, por webhook ou consulta direta, usando o mesmo serviço idempotente.
- **Dinheiro:** o operador registra que recebeu o valor em espécie na maquininha. A confirmação desse registro cria a participação/cupom elegível na mesma operação transacional que registra a venda em dinheiro e seu lançamento de caixa. Não criar cobrança Asaas para uma venda em dinheiro.

A modalidade de recebimento deve ser imutável após a confirmação. Uma venda não pode ser contada simultaneamente como PIX e dinheiro. Requisições repetidas devem ser idempotentes.

### Cupom e impressão

Após emissão/confirmacão da participação, a tela da maquininha deverá apresentar o cupom e disponibilizar a ação **Imprimir cupom**. O comprovante deve conter, no mínimo, identificação do evento, prêmio/sorteio, código público da participação, QR Code que consulta o cupom e modalidade de recebimento. A reimpressão deve reutilizar o mesmo cupom e código, nunca gerar uma nova participação. O fluxo deverá usar a ponte de impressão térmica já existente no APK, após auditoria da integração atual.

### Caixa em dinheiro por maquininha e por evento

Cada venda em dinheiro deve gerar um lançamento imutável de caixa vinculado a evento, prêmio/fila, cupom, usuário operador/maquininha lógica e valor recebido em centavos. Não registrar nem exigir identificador do aparelho físico. O sistema deve apresentar:

- total em dinheiro recebido por maquininha;
- quantidade de cupons pagos em dinheiro por maquininha;
- total em dinheiro recebido por evento;
- quantidade e total de participações pagas por PIX, separadamente;
- valores já entregues/prestados contas, valores pendentes e diferenças de caixa.

A soma dos lançamentos de dinheiro por maquininha deve reconciliar com o total do evento. O fechamento/entrega de caixa deve ser registrado como operação própria, com usuário responsável, horário, valor esperado, valor efetivamente entregue e eventual diferença justificada. Não alterar ou apagar vendas originais para corrigir diferenças; usar lançamentos compensatórios auditáveis.

A comissão de 25% do evento e a comissão de 25% da plataforma são distribuição econômica da arrecadação paga, não são o caixa físico recebido pelos operadores. Os 50% do prêmio, 25% do evento e 25% da plataforma continuam calculados sobre pagamentos efetivamente confirmados, com os valores em dinheiro reconhecidos quando o operador confirma o recebimento físico e os valores PIX reconhecidos na confirmação do Asaas. A liquidação do caixa em espécie não pode ser confundida com pagamento da comissão do organizador.

### Acerto e pagamento do organizador do evento

A comissão de 25% destinada ao organizador será acumulada no financeiro do evento como **valor a pagar**. Não haverá saque pelo operador na maquininha nem exigência de chave Pix cadastrada no sistema. O Administrador Geral terá visão de arrecadação, comissão do evento, pagamentos já realizados e saldo pendente. Após pagar o organizador por fora da plataforma — em mãos ou por transferência Pix para a chave informada pelo próprio organizador — o administrador registra a baixa com valor, data, responsável, método (DINHEIRO ou PIX EXTERNO) e comprovante/observação opcional. A baixa deve ser auditável, idempotente e não poderá exceder o saldo pendente sem uma justificativa de ajuste autorizada.

O botão de baixa registra que o pagamento ocorreu; ele não executa transferência pelo Asaas nem movimenta dinheiro automaticamente.

### Regras de segurança e integridade

- Dinheiro em espécie só é reconhecido após ação autenticada e explícita do operador; não pode ser confirmado por webhook.
- PIX só é reconhecido após confirmação do Asaas; a tela do participante ou operador não pode declarar PIX pago com base apenas em retorno visual do QR Code.
- O cupom, o lançamento financeiro e a atualização da fila devem ser atômicos para dinheiro; para PIX, a confirmação do pagamento, lançamento financeiro, cupom e eventual sorteio devem compartilhar a transação idempotente já especificada.
- Cada maquininha lógica é identificada pelo seu próprio usuário autenticado. Não usar identificador de instalação/aparelho físico para a prestação de contas.
- Todas as operações de caixa, reimpressão, prestação de contas, diferenças e baixas do organizador devem gerar trilha de auditoria.

### Decisão ainda necessária sobre identificação do funcionário

A regra anterior permitia que um único login de operador fosse compartilhado por várias maquininhas e dispensava o cadastro individual de aparelhos. A nova prestação de contas exige identificar cada maquininha e saber qual funcionário responde pelo dinheiro nela recebido. Portanto, antes de fechar a implementação, é necessário definir se cada funcionário terá login próprio (recomendado para atribuição pessoal) ou se o sistema identificará somente a maquininha, sem atribuição pessoal confiável. O identificador técnico por instalação pode ser criado automaticamente pelo APK, sem exigir cadastro manual do aparelho, mas não identifica por si só o funcionário que está usando a maquininha.


## 19. Decisão consolidada — usuários por maquininha e modalidades de evento

Esta seção registra a decisão mais recente do responsável pelo produto e prevalece sobre qualquer trecho anterior incompatível deste documento.

### Usuários/maquininhas por evento

- O Administrador Geral cria o evento e, dentro dele, cadastra quantos usuários operadores/maquininhas forem necessários.
- Cada maquininha lógica corresponde a um usuário exclusivo, com login e credenciais próprios. Não haverá login compartilhado entre maquininhas.
- Não será necessário identificar, cadastrar ou rastrear o aparelho físico. O sistema identifica a operação pelo usuário autenticado.
- Toda emissão de cupom, venda em dinheiro, recebimento Pix e prestação de contas registra o usuário responsável.
- O painel do Administrador Geral apresenta por usuário/maquininha: quantidade de cupons emitidos, quantidade por modalidade, valor em dinheiro recebido, valor Pix confirmado, total esperado para prestação de contas, valores já entregues e diferenças.
- Os usuários de um evento não podem operar outro evento sem vínculo e autorização explícitos.
- O mesmo modelo de usuário/maquininha vale para eventos pagos e gratuitos.

### Modalidades do evento

O evento deverá possuir uma modalidade operacional definida na criação/configuração:

**Evento pago**
- Permite participações pagas por Pix (Asaas) e dinheiro em espécie.
- Pix é confirmado pelo Asaas, por webhook e consulta direta usando o mesmo serviço idempotente.
- Dinheiro é confirmado pelo usuário/maquininha após recebimento físico.
- A participação paga confirmada em qualquer uma das modalidades gera cupom, QR Code, impressão, lançamento financeiro e entrada na fila de sorteio.
- Aplica-se a distribuição aprovada de 50% para o prêmio, 25% para o evento/organizador e 25% para a plataforma sobre a arrecadação paga efetivamente reconhecida.
- O controle de dinheiro físico e prestação de contas por usuário/maquininha permanece separado da distribuição econômica 50/25/25.

**Evento gratuito**
- Não oferece pagamento por Pix nem em dinheiro; não cria cobrança, checkout, transação, receita, comissão ou saldo financeiro fictício.
- Mantém o mesmo controle operacional: usuários/maquininhas, emissão de cupons, QR Code, impressão, quantidades, filas, grupos, sorteios, resultados, histórico e auditoria.
- A emissão gratuita gera cupom elegível conforme as regras da fila, sem depender de confirmação financeira.
- O prêmio deverá ser obrigatoriamente cadastrado pelo Administrador Geral antes de ativar o evento/prêmio para participação. O cadastro deve permitir indicar a natureza do prêmio (por exemplo: dinheiro, produto/bem físico, serviço ou outro), nome/título, descrição detalhada, valor declarado quando aplicável, quantidade/unidade, imagem opcional e instruções/condições de entrega ou resgate.
- Para prêmio em dinheiro, cadastrar valor e forma/condição de entrega. Para prêmio físico ou serviço, cadastrar descrição e como será entregue/prestado. A plataforma registra o prêmio; não presume transferência Pix nem cria pagamento automático.
- Não permitir iniciar sorteio/emitir cupons em evento gratuito sem prêmio válido cadastrado e ativo.

### Cadastro do prêmio em eventos pagos

- O evento pago poderá utilizar prêmio cujo custeio seja formado pela parcela de 50% da arrecadação destinada ao prêmio, conforme regras e divulgação do evento.
- Também poderá ser cadastrado um prêmio específico, em dinheiro ou não monetário, com descrição, valor declarado quando aplicável e condições de entrega/resgate.
- O cadastro deverá deixar claro se o prêmio é formado pela arrecadação, pré-cadastrado ou uma combinação explicitamente definida. Não contabilizar o mesmo valor duas vezes.
- A descrição do prêmio deve estar disponível no painel, na maquininha e na consulta pública do cupom/sorteio, respeitando dados privados.

### Regras de implementação obrigatórias

- O modo pago/gratuito é persistido no evento e validado no servidor; não basta esconder botões na interface.
- Em evento gratuito, qualquer tentativa de iniciar checkout Pix ou registrar venda em dinheiro deve ser recusada pela API.
- Em evento pago, o usuário poderá selecionar Pix ou dinheiro; não pode alterar a modalidade depois da confirmação.
- A emissão do cupom, registro da modalidade e atualização da fila devem ser idempotentes e transacionais.
- Reimpressão reutiliza o mesmo cupom e QR Code, sem emitir nova participação.
- Alterar modalidade do evento depois de existirem participações deve exigir regra administrativa explícita, auditoria e proteção contra mudança retroativa. O padrão recomendado é congelar a modalidade depois da primeira participação confirmada.
- A obrigatoriedade do prêmio cadastrado deve ser validada antes da ativação do prêmio e novamente no servidor nas operações de emissão.



## 20. Ativação segura do evento

- O Administrador Geral cria todo evento inicialmente em estado PAUSED, independentemente de ser pago ou gratuito. O padrão também é definido como PAUSED no schema e na migration do banco, inclusive para criações que não passem pela API administrativa.
- O evento só poderá ser ativado depois de existir pelo menos um usuário/maquininha vinculado e ativo e pelo menos um prêmio ativo com sua fila configurada.
- O sistema valida esses requisitos no servidor dentro da transação de alteração do status. Não basta ocultar ou desabilitar o botão na interface.
- Ao ativar o evento, as filas pausadas por causa do evento também são reativadas de acordo com as regras de status existentes.
- Isso impede que um evento comece a receber participações sem responsável operacional e sem prêmio cadastrado.


### Regra de ativação operacional

O evento nasce PAUSED. O Administrador Geral só pode ativá-lo depois de cadastrar pelo menos uma maquininha/usuário ativo e pelo menos um prêmio ativo com fila configurada. Essa validação ocorre no servidor, dentro da transação de mudança de status.

## 21. Estrutura inicial do pagamento Pix de eventos

- Pagamentos de eventos possuem entidade própria `EventPayment`; não reutilizar `Payment` do fluxo legado de compras nem `StoreBilling`.
- A intenção registra evento, prêmio, fila, operador, valor em centavos, chave idempotente, referência externa única e identificadores/estado do Asaas.
- A relação com a fila usa chave estrangeira composta para impedir que um pagamento associe evento, prêmio e fila incompatíveis.
- A criação da intenção/QR não confirma recebimento e não torna participação elegível. A elegibilidade só será concedida no fluxo transacional de confirmação canônica do Asaas.
- Depois da confirmação, o cupom deverá apontar para o respectivo `EventPayment` por relação 1:1. A referência externa também permanece registrada no cupom para rastreabilidade.
- `EventPaymentDistribution` registra, em uma única linha por pagamento confirmado, o valor recebido e as parcelas de prêmio, organizador e plataforma. A constraint do banco exige que as três parcelas somem exatamente o valor recebido.
- A distribuição 50% / 25% / 25% incide sobre o valor efetivamente recebido. A política determinística de arredondamento de centavos deverá ser definida e testada antes de ativar a liquidação; não se deve perder nem criar centavos.
- Taxas do Asaas não são deduzidas silenciosamente das parcelas. O tratamento/absorvedor da taxa permanece pendente de decisão específica e deverá ser registrado separadamente.
- A comissão do organizador continua sendo liquidada fora do fluxo automático do Asaas e baixada pelo Administrador Geral somente após pagamento real.
- Esta etapa cria somente o modelo e a migration. Ainda não existe endpoint de checkout, emissão de QR de evento, confirmação por webhook/consulta, venda em dinheiro ou liquidação automática. Não simular confirmação nem habilitar evento pago em produção.


## 22. Isolamento obrigatório da plataforma de eventos

A plataforma de eventos deve funcionar como aplicação/domínio independente dentro do repositório, sem compartilhar o banco, as tabelas de usuários, sessões ou autenticação do sistema legado.

### Banco e schema

- O schema Prisma independente fica em `prisma/events/schema.prisma`.
- A configuração própria fica em `prisma/events/prisma.config.ts` e usa exclusivamente `EVENTS_DATABASE_URL`, apontando para um banco PostgreSQL distinto do `DATABASE_URL` legado (não apenas outro schema dentro do mesmo banco).
- As migrations próprias ficam em `prisma/events/migrations`; nunca aplicar migrations de eventos no banco legado.
- O cliente gerado é separado em `src/generated/events-prisma` e é acessado por `src/lib/events/prisma.ts`.
- A identidade usa `EventUser`, `EventSession`, `EventLoginAttemptBucket` e `EventAuditEvent`. Nenhuma relação de evento aponta para o modelo legado `User`.
- A derivação e verificação de senhas da plataforma ficam em `src/lib/events/password.ts`, com testes próprios; não importam o módulo de autenticação legado.
- O schema `prisma/schema.prisma` e a pasta `prisma/migrations` continuam pertencendo exclusivamente ao sistema legado. Não adicionar entidades de eventos nesses caminhos.
- O banco de eventos deve ser criado como banco PostgreSQL independente e vazio, com suas próprias migrations, sem cópia de usuários, sessões, compras, cupons ou histórico legado. O CI cria `apc_events_test` separado de `meuvalepix_test` para comprovar essa separação.

### Acesso e identidade

- O primeiro Administrador Geral é criado exclusivamente no banco de eventos pelo comando `npm run events:admin:provision`.
- O provisionamento exige `EVENTS_DATABASE_URL`, `EVENTS_ADMIN_USERNAME`, `EVENTS_ADMIN_INITIAL_PASSWORD` e confirmação explícita `CONFIRM_EVENTS_ADMIN_PROVISIONING=CREATE_FIRST_EVENTS_ADMIN`.
- O comando é idempotente: se já existir Administrador Geral, não altera nem redefine nenhuma conta.
- O primeiro acesso exige troca da senha inicial.
- O login, sessão, limitação de tentativas e logout da plataforma usam serviços e cookie próprios, sem reutilizar a sessão do sistema antigo.
- As telas da nova plataforma ficam em `/events/login`, `/events/admin` e `/events/operator`. O acesso antigo em `/admin`, `/cashier` e `/login` permanece separado.
- Operadores são registros `EventUser` com papel `OPERATOR`, credenciais individuais e vínculos explícitos por evento. Não há vínculo com hardware físico.

### Estado da implementação e bloqueios

- O schema, a configuração de datasource, a migration inicial, o cliente Prisma, a sessão e as rotas/páginas de acesso independente foram adicionados à branch. As relações compostas de fila, prêmio e grupo foram alinhadas para impedir vínculos cruzados entre eventos.
- As APIs de eventos e o serviço de filas passam a usar `eventsPrisma` e a identidade `EventUser`.
- O workflow de qualidade foi ampliado para validar/gerar o cliente isolado, aplicar as migrations de eventos no schema PostgreSQL separado e executar o teste de integração da fila contra esse banco.
- Antes de considerar esta separação concluída, é obrigatório obter execução verde desse workflow e revisar o SQL gerado/aplicado contra o schema isolado. As execuções observadas até agora falham antes de atribuir runner aos jobs (runner_id 0 e nenhum step registrado); isso impede validar o código e precisa ser resolvido no ambiente do GitHub Actions.
- Não configurar nem executar migrations em produção nesta etapa. Não fazer merge ou deploy sem autorização expressa.
- A modalidade paga continua desabilitada operacionalmente até checkout, consulta canônica ao Asaas, webhook idempotente, distribuição financeira e emissão de cupom transacional estarem implementados e testados.
