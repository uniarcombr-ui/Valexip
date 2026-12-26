# Plataforma APE — Eventos, prêmios e filas

Status: implementação incremental em andamento. Eventos e Sorteios é um módulo interno da plataforma APE, acessado pelo mesmo domínio público e pela mesma aplicação web dos demais módulos. Não constitui um segundo site e não exige outro domínio ou endereço de acesso. Seu modelo de dados e suas regras operacionais permanecem isolados para impedir interferência no módulo Pix Prêmio. A separação de `Event` e `EventOccurrence` passou por CI completo. A fila `EventQueue` já pertence estruturalmente ao snapshot `EventOccurrencePrize`: não possui mais `prizeId` nem relação direta com o cadastro reutilizável `EventPrize`. Cupons e pagamentos também possuem vínculo operacional obrigatório com `EventOccurrencePrize`; conservam `prizeId` opcional apenas como referência histórica/relatório ao cadastro de origem, conforme a migration `20261218330000_queue_occurrence_snapshot_ownership`. A auditoria deve continuar verificando se consultas, serviços e APIs usam o snapshot como fonte operacional e não dependem desse vínculo histórico. Checkout pago, confirmação canônica, remessa automática de dinheiro e impressão específica continuam pendentes.  
Branch: `feature/multiplos-grupos-filas-independentes-2026-12`  
O módulo inicia com banco de dados próprio e primeiro Administrador Geral próprio. Não importa usuários, histórico ou dados do sistema legado. Essa separação interna de dados não cria outro domínio público nem outro endereço para o usuário.


## 1. Decisão funcional

A hierarquia do módulo será:

`EVENTO → PRÊMIOS/SORTEIOS → FILAS → GRUPOS → CUPONS`

Um evento pode conter qualquer quantidade de prêmios. Cada prêmio operacional da ocasião pode possuir uma fila gratuita, uma fila paga ou ambas, conforme sua modalidade. Uma fila pertence a exatamente uma ocasião, um snapshot de prêmio e uma única origem de participação (`FREE` ou `PAID`). As filas gratuita e paga nunca compartilham grupos, títulos de capitalização, contadores ou resultados. A arquitetura não imporá limite funcional fixo de eventos, prêmios, filas ou maquininhas. Limites operacionais deverão decorrer de capacidade, cotas e proteção contra abuso da infraestrutura, não de enums ou arrays fixos no código.

A fila geral existente continua sendo um contexto separado e não será convertida em filas por estabelecimento. O módulo de eventos será adicional e isolado.

Toda configuração operacional que puder variar deverá ser administrável pela área do Administrador Geral, sem exigir alteração de código ou nova versão do APK. O painel será a interface central de criação, consulta, edição e controle dos eventos, prêmios e filas.

## 2. Usuários operadores e bloqueio por prestação de contas

- O controle operacional e financeiro é sempre vinculado ao usuário autenticado, nunca ao aparelho físico.
- Não cadastrar, identificar, inventariar ou vincular aparelhos físicos.
- No Pix Prêmio (lojas), cada loja possui seu usuário. O mesmo login pode ser usado em uma ou várias maquininhas. Uma pendência bloqueia esse usuário em todos os aparelhos; não bloqueia outras lojas.
- Nos eventos, cada operador possui seu próprio usuário/login. Um evento pode ter vários operadores; cada operador pode usar seu login em um ou mais aparelhos. A pendência de um operador bloqueia somente esse usuário, inclusive se tentar usar outro aparelho. Não bloqueia os demais operadores do mesmo evento nem usuários de outros eventos.
- Toda venda, emissão, recebimento em dinheiro, prestação de contas, bloqueio e desbloqueio registra o usuário responsável.
- O servidor valida a situação financeira do usuário em toda nova emissão. Ocultar botões na interface não substitui a validação na API.
- O usuário bloqueado continua podendo consultar histórico e realizar o acerto da pendência; fica impedido de realizar novas vendas até a baixa confirmada pelo Administrador Geral.
- Não existe fila por usuário ou por aparelho. A escolha do prêmio determina a fila correspondente no servidor.
- O catálogo de prêmios e permissões é obtido do servidor; o APK não é fonte de verdade.

## 3. Administração geral e configurações editáveis

O Administrador Geral deverá controlar o módulo inteiro por uma área administrativa própria. Não deixar valores operacionais importantes fixos no código quando forem parâmetros que possam ser configurados com segurança.

No mínimo, o painel deverá permitir:

### Evento
- Criar, visualizar, editar, duplicar como novo evento, pausar, reativar, encerrar e arquivar.
- Editar nome, descrição, identidade visual quando suportada, informações públicas, datas/período de funcionamento, status e demais metadados.
- Criar, editar, ativar, bloquear e redefinir credenciais de vários usuários operadores vinculados ao evento, um para cada maquininha lógica.
- Consultar todos os prêmios, filas, grupos, títulos de capitalização, resultados e indicadores vinculados ao evento.

### Prêmio e sorteio
- Criar quantos prêmios forem necessários dentro do evento, editar, ativar, pausar, encerrar e arquivar cada prêmio.
- Editar nome, descrição, imagem, tipo/natureza, valor declarado ou descrição do prêmio, instruções e condições de resgate/entrega.
- Configurar modalidade de participação: somente paga, somente gratuita ou ambas.
- Configurar valor/preço da participação paga, quando aplicável, e demais parâmetros financeiros autorizados.
- Configurar quantidade de ganhadores, critérios operacionais e parâmetros do sorteio que sejam permitidos pelas regras aplicáveis.
- Definir se o prêmio aceita novas participações e consultar seu histórico.

### Fila e grupos
- Editar tamanho-alvo do grupo, quantidade de ganhadores, modalidade permitida, preço aplicável e demais regras configuráveis da fila.
- Consultar grupo atual, progresso, quantidade real de títulos de capitalização elegíveis, próximos grupos, grupos fechados, resultados e histórico.
- Pausar/retomar a fila, encerrar sem abrir novos grupos e solicitar fechamento manual com confirmação e registro do administrador responsável.
- Configurar os parâmetros do próximo grupo sem alterar o snapshot do grupo que já estiver aberto.

### Regras gerais e segurança
- Configurar outros parâmetros operacionais que sejam legitimamente variáveis, com validação de limites, permissões e registro de auditoria.
- Exibir claramente quais alterações passam a valer imediatamente (por exemplo, metadados e controles administrativos) e quais só valem na abertura do próximo grupo (regras de participação, preço, tamanho-alvo e quantidade de ganhadores).
- Não permitir que o painel altere retroativamente títulos de capitalização emitidos, pagamentos confirmados, grupos fechados, resultados ou regras congeladas.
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

Cada título de capitalização registra se sua origem foi paga ou gratuita. Participação gratuita não cria pagamento, cobrança, receita ou comissão fictícia. Participação paga somente se torna elegível depois da confirmação financeira autêntica pelo mecanismo central existente, após auditoria de sua integração e estados. Webhook isolado não deve confirmar pagamento se o fluxo atual exige reconciliação/consulta direta ao provedor.

**Ponto de validação financeira:** o fluxo serviço interno legado `issueCoupon` emite o registro do título de capitalização diretamente e calcula taxa/comissão para cobrança posterior da loja; ele não representa, por si só, uma compra individual paga e confirmada pelo participante. A implementação de participação paga em eventos deverá integrar o fluxo financeiro correto e não poderá tratar cobrança da loja como pagamento do participante. Antes de ativar essa modalidade, mapear os serviços/rotas reais de pagamento e definir a relação entre intenção de participação, pagamento confirmado e emissão. Não simular confirmação.

## 5. Filas e grupos

- Cada fila pertence a exatamente um `EventOccurrencePrize` e uma `EventOccurrence`, e representa exclusivamente uma origem de participação: gratuita (`FREE`) ou paga (`PAID`).
- Para `FREE_ONLY`, existe somente a fila gratuita; para `PAID_ONLY`, somente a fila paga; para `PAID_AND_FREE`, existem duas filas independentes para o mesmo snapshot do prêmio.
- A modalidade do snapshot é configuração permitida, não autorização para misturar origens: `EventQueue` deve armazenar uma única origem concreta, nunca `PAID_AND_FREE`.
- Grupos sucessivos são exclusivos da fila. Um grupo contém títulos de capitalização de uma única origem, e a contagem, meta, fechamento, sorteio e sequência são independentes entre as filas gratuita e paga.
- Emissão gratuita localiza exclusivamente a fila `FREE`; confirmação financeira localiza exclusivamente a fila `PAID`. Nenhum título de capitalização com pagamento pendente entra em grupo ou contagem.
- O tamanho configurado é meta de fechamento, nunca teto que autorize descartar título de capitalização.
- O grupo captura um snapshot de preço, modalidade permitida, tamanho, ganhadores, versão de regra e demais parâmetros no momento de sua abertura.
- Alterações de regras do sorteio/participação — incluindo tamanho-alvo, preço, modalidade, quantidade de ganhadores e critérios — valem somente para o próximo grupo.
- O painel deve deixar explícito ao Administrador Geral quando uma alteração será aplicada. O grupo aberto conserva integralmente o snapshot com que foi criado.
- A contagem real de títulos de capitalização elegíveis no banco é a fonte de verdade; contador é projeção auxiliar e deve ser reconciliado/auditado.
- Ao atingir a meta, fechamento, apuração, sorteio, registro do resultado e criação do próximo grupo são atômicos na transação da fila.
- Fechamento manual exige confirmação explícita, bloqueia novas entradas naquela fila, apura todos os títulos de capitalização elegíveis efetivamente existentes e não cria títulos de capitalização artificiais. Se a fila continuar ativa, abre o próximo grupo na mesma transação.
- Pausar fila interrompe novas participações e preserva grupo e regras. Encerrar fila impede novas participações e não abre grupos seguintes. Arquivar preserva todo o histórico.
- Pausar/encerrar/arquivar um evento aplica controles coerentes às suas filas, sem afetar outros eventos ou a fila geral.
- Um grupo já sorteado nunca será sorteado novamente.

## 6. Integridade, identificadores e numeração

Identificadores persistentes separados:
- `event_id`
- `prize_id`
- `queue_id`
- `group_id`
- `capitalization_title_id`

Cada título de capitalização deve carregar referências imutáveis a evento, prêmio, fila e grupo, além do usuário operador responsável pela emissão, modalidade de participação, estado de elegibilidade e referência financeira quando aplicável. Não deve existir dependência de identificador de maquininha física.

A identificação global do título de capitalização permanece única e contínua na plataforma. Não criar uma sequência global por evento ou por maquininha. Sequência de grupos é própria da fila.

Proibir exclusão física, duplicação, transferência ou reassociação de título de capitalização. Usar chaves estrangeiras restritivas, índices únicos, constraints e transações. A chave de idempotência deve ser única globalmente e vinculada ao mesmo evento/prêmio/fila na repetição; não pode ser reutilizada para trocar o destino.

## 7. Modelo de dados proposto

A modelagem final deverá ser validada contra o schema Prisma completo e as migrations existentes. Entidades sugeridas:

### Event — cadastro-base reutilizável
- `id`, `name`, `description`, criador e timestamps.
- Não possui datas, modalidade nem status operacional. O estado e o período pertencem a `EventOccurrence`.

### EventOperator
- `eventId`, `userId`, identificação/nome operacional da maquininha, estado e timestamps.
- Permitir vários usuários operadores por evento; impedir duplicação do mesmo vínculo usuário-evento (unique composto `eventId + userId`).
- Cada usuário representa uma maquininha lógica e deve ter credenciais próprias. Não criar entidade de terminal físico nem exigir identificação do aparelho.

### EventPrize — modelo reutilizável
- `eventId`, nome padrão, descrição, imagem, natureza, valor/origem padrão e instruções de resgate.
- Não representa prêmio operacional de uma ocasião. A ativação, modalidade, preço, tamanho do grupo, quantidade de ganhadores e snapshot operacional pertencem a `EventOccurrencePrize`.
- Um cadastro-base pode ter vários modelos de prêmio; a seleção para cada ocasião cria snapshots independentes.

### EventQueue
- Deve pertencer à `EventOccurrence` e a exatamente um `EventOccurrencePrize`, nunca diretamente ao modelo reutilizável `EventPrize`.
- Deve possuir uma origem concreta e imutável (`FREE` ou `PAID`). A unicidade deve permitir até duas filas por snapshot, uma por origem, sem permitir duplicação da mesma origem.
- Estado, origem, preço, tamanho-alvo, ganhadores, versão da regra e próxima sequência são operacionais da ocasião.
- Constraints compostas devem garantir coerência entre ocasião e snapshot do prêmio.

### EventGroup
- `queueId`, sequência, estado, tamanho-alvo congelado, ganhadores congelados, preço/modalidades e versão/snapshot de regra, contagens e timestamps de abertura/fechamento.
- Unique `(queueId, sequence)`; somente um grupo aberto por fila via constraint parcial PostgreSQL ou lock transacional.
- Dados de apuração/fechamento manual e ator registrados.

### Título de Capitalização (modelo técnico atualmente `EventCoupon`)
- O registro representa o título individual entregue ao cliente e identificado pelo QR Code próprio; contém `eventId`, `prizeId`, `queueId`, `groupId`, `operatorUserId`, código público, chave idempotente global, modalidade paga/gratuita, estado e timestamps.
- A origem do título de capitalização deve coincidir com a origem concreta da fila por integridade referencial/constraint no banco, não apenas por validação de aplicação.
- Valores financeiros e identificadores do pagamento vinculados somente para modalidade paga.
- Unique global de código e idempotência; índices por grupo/estado, fila/data, evento/data e usuário operador/data.
- FKs restritivas e validação de consistência entre evento/prêmio/fila/grupo.

### EventDrawResult
- `groupId` único, resultado, quantidade elegível, ganhadores, instante, ator (automático/manual) e snapshot/auditoria.
- Um grupo só pode ter um resultado.

Os nomes e cardinalidades finais podem ser ajustados ao padrão do projeto, mantendo obrigatoriamente essas invariantes. Avaliar constraints compostas/SQL quando FK simples não for suficiente para garantir que evento, prêmio, fila, grupo e título de capitalização pertençam à mesma cadeia.

## 8. Transações e concorrência

- Toda emissão adquire lock da fila selecionada, não lock global de todos os eventos.
- Validação de autorização e estado ocorre no servidor dentro da transação ou com proteção contra mudança concorrente.
- Fechamento automático e manual usam o mesmo serviço de fechamento, com origem/ator diferentes.
- Fechamento bloqueia a fila, conta diretamente os títulos de capitalização elegíveis, cria o resultado único e o próximo grupo se aplicável, tudo atomicamente.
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
- Maquininha: o usuário autenticado lista os eventos aos quais está vinculado, consulta os prêmios ativos, cria a operação de subscrição/participação e emite/consulta o título de capitalização.
- Administração: finalizar grupo manualmente com confirmação e chave idempotente.
- Consulta pública: consultar título de capitalização e resultado, sem expor dados internos/financeiros indevidos.
  - Implementado nesta etapa: `GET /api/public/events/coupons/[publicCode]` e página pública de consulta atualmente em `/eventos/cupom/[publicCode]` (rota técnica legada; a nomenclatura exibida ao cliente é “Título de Capitalização”), com resposta limitada a evento, realização, prêmio, origem, grupo, estado do sorteio e resultado público. Títulos de capitalização pendentes, cancelados ou estornados não são apresentados como participações válidas.

Após o login, cada usuário/maquininha vê o evento ao qual está vinculado; ao entrar no evento, exibe todos os prêmios ativos e opera com sua própria identificação financeira. Ao selecionar prêmio, o servidor determina a fila e retorna o procedimento de participação. Um título de capitalização representa uma participação vinculada a um único prêmio/fila, conforme o produto e as condições aprovadas.
## 10. APK e impressão

Manter um único APK Kotlin existente. A seleção de evento/prêmio e sincronização de catálogo devem ocorrer pela aplicação web servida na WebView, com validação de autorização no servidor. Não criar APK por evento ou prêmio.

O DTO de impressão oficial deverá incluir nome do evento, nome do prêmio, número/código do título de capitalização, grupo, URL/QR de consulta e informações necessárias de validação. A URL pública de consulta do título de capitalização de evento deverá usar a nomenclatura `/eventos/titulo-de-capitalizacao/{publicCode}`; ela não substitui a validação autenticada de operações administrativas ou financeiras. Atualizar o gerador Kotlin de título de capitalização para renderizar os campos sem confiar em valores locais fornecidos pelo operador. Preservar o mecanismo de impressão existente e evitar impressão duplicada. A impressão não depende de identificar o aparelho físico.

### Auditoria do fluxo financeiro existente — resultado

A auditoria do código desta branch identificou:

- O schema já possui `Purchase` e `Payment`, incluindo valor em centavos, estado, referência do provedor, ID do QR Code Pix, copia-e-cola e imagem do QR.
- O módulo `src/modules/payments/asaas.ts` já cria QR Codes Pix estáticos e consulta pagamentos por referência externa ou por QR Code.
- O fluxo de `StoreBilling` é uma cobrança consolidada da loja, baseada em taxas de títulos de capitalização emitidos. Ele não representa a compra individual de uma participação pelo cliente.
- A rota atual `/api/payments/asaas/webhook` confirma exclusivamente `StoreBilling`; ela não confirma registros genéricos `Purchase/Payment` nem emite títulos de capitalização de eventos.
- Não foi encontrada uma rota geral ativa de checkout individual de participante que possa simplesmente ser chamada pelo módulo de eventos. Portanto, não presumir que a presença dos modelos `Purchase` e `Payment` signifique que exista um fluxo completo reutilizável.

Contrato técnico para a participação paga em eventos:

1. Criar um registro `EventPayment` próprio, vinculado a `Event`, `EventPrize`, `EventQueue` e ao usuário operador. Esse registro representa a intenção e o ciclo financeiro da participação no domínio de eventos; não deve ser vinculado a `Purchase` ou ao modelo genérico `Payment` do fluxo legado.
2. Persistir `EventPayment` como pendente com valor em centavos, chave de idempotência e referência externa únicas. Criar o QR Pix no Asaas fora da transação local e persistir no mesmo registro os identificadores e dados retornados pelo provedor.
3. Nenhum `EventCoupon` deve ser criado ou contabilizado no grupo enquanto a cobrança estiver pendente.
4. Webhook e consulta direta devem buscar o pagamento canônico no Asaas e validar ID, referência externa, tipo PIX, estado recebido/confirmado e valor exato em centavos.
5. Os dois caminhos devem chamar a mesma função idempotente de confirmação. Numa única transação PostgreSQL, ela bloqueia `EventPayment` e a fila na ordem definida, confirma o pagamento, cria o título de capitalização pago elegível, registra a distribuição 40% / 40% / 20% em `EventPaymentDistribution`, atualiza o grupo e sorteia/abre o próximo grupo se a meta for alcançada.
6. Se a transação falhar, nenhum estado local de confirmação, distribuição ou título de capitalização pode permanecer parcialmente gravado. A confirmação externa poderá ser reconciliada novamente pelo webhook ou consulta direta.
7. A cobrança consolidada de loja permanece intocada e não poderá confirmar participação individual. O modelo `Purchase` / `Payment` e os registros de `StoreBilling` não serão usados como atalho para pagamentos de eventos.

A integração não deve ser ativada até que o fluxo acima esteja implementado e coberto por testes de repetição, concorrência, valor incorreto, referência divergente, pagamento ainda pendente e confirmação simultânea por webhook e consulta direta.

## 11. Pagamentos e resgate

**Nomenclatura do documento e da experiência do cliente:** o identificador impresso e entregue ao cliente será denominado exclusivamente **Título de Capitalização**, com QR Code próprio para consulta/identificação. Não chamar esse documento de cupom, bilhete ou participação na interface, na impressão ou na comunicação ao cliente. O QR Code de identificação do título é distinto do QR Code Pix usado para cobrança ou pagamento. Os nomes internos legados `EventCoupon`/`eventCoupon` permanecem apenas como identificadores técnicos até a migração de dados e referências; não devem aparecer em textos, telas, comprovantes ou contratos apresentados ao cliente.

**Limite regulatório:** a troca de nomenclatura não transforma, por si só, a operação em título de capitalização nem autoriza sua comercialização. A estrutura jurídica deverá ser definida com sociedade de capitalização autorizada e produto/plano previamente aprovado pela SUSEP, com modalidade, condições gerais, subscrição, titularidade, cotas, resgate, sorteios, publicidade e distribuição compatíveis com a regulamentação. Até essa validação, o sistema deve tratar “Título de Capitalização” como nomenclatura de produto pretendida, sem declarar conformidade regulatória ou habilitar venda comercial.

Reutilizar o adaptador de integração com o Asaas e o endpoint/webhook existentes, após mapear exatamente os fluxos e estados. `EventPayment` é o registro financeiro próprio do domínio de eventos, não um segundo provedor, motor de pagamentos ou webhook. Não reutilizar `Purchase`, `Payment` ou `StoreBilling` para representar participação de evento.

Para participação paga:
- intenção idempotente;
- cobrança no provedor conforme o fluxo financeiro validado;
- webhook como sinal/reconciliação conforme contrato do provedor;
- consulta direta ao servidor/provedor quando exigida;
- somente confirmação final confiável torna a participação elegível e autoriza título de capitalização/impressão.

Para participação gratuita:
- registro operacional sem pagamento;
- não criar entidade/linha de pagamento fictícia;
- título de capitalização só se torna elegível após validações operacionais.

A consulta e o recebimento do prêmio devem preservar o fluxo Pix do Meu Vale Pix e respeitar a natureza do prêmio. Antes de habilitar prêmios não monetários, especificar o fluxo de entrega/resgate e os estados correspondentes; não presumir que um item físico possa ser transferido por Pix sem regra explícita.


### Decisão financeira aprovada para eventos com participação paga

A decisão do responsável pelo produto é:

- As transações financeiras das participações pagas serão realizadas pela conta da plataforma no Asaas.
- Sobre cada arrecadação efetivamente recebida e confirmada pelo Asaas, a distribuição econômica será: **40% para os prêmios**, **40% para a plataforma** e **20% integralmente para o evento**.
- A participação paga só será criada como título de capitalização elegível após a confirmação canônica do pagamento pelo Asaas, usando o fluxo comum de webhook e consulta direta já especificado.
- Os três componentes da distribuição devem ser registrados separadamente, em centavos, com vínculo ao pagamento, compra, evento, prêmio e participação correspondentes. Relatórios devem permitir conciliação por pagamento e consolidação por evento/período.
- A cobrança consolidada de StoreBilling continua separada e não participa dessa divisão.
- Taxas cobradas pelo Asaas devem ser registradas separadamente. A regra de contabilização dessas taxas (por exemplo, se serão custo da plataforma ou deduzidas de outra parcela) ainda não foi definida e não pode alterar silenciosamente os percentuais aprovados.
- Política determinística de centavos: calcular separadamente as parcelas de 40% para prêmios e 40% para plataforma com arredondamento half-up (metade para cima); atribuir à parcela de 20% do evento todo o resíduo, de modo que a soma feche exatamente com o valor-base. Esta política deverá ser aplicada no servidor e coberta por testes antes da ativação financeira.

A distribuição aprovada pelo responsável pelo produto passa a ser 40% para os prêmios, 40% para a plataforma e 20% integralmente para o evento, quando a operação for de evento. O evento não terá despesas operacionais ou taxas debitadas da sua parcela; os custos financeiros de transição bancária, Pix, saques e operação serão suportados pela parcela da plataforma, observados os limites do contrato e da regulamentação. Não usar a divisão anterior de 50% / 25% / 25%.

## 12. Pausa, encerramento, arquivo e reutilização

- `ACTIVE`: aceita novas participações conforme estado da fila/prêmio.
- `PAUSED`: interrompe novas participações, preserva grupos e dados e permite retomada.
- `CLOSED`: encerra operação e não abre grupos futuros.
- `ARCHIVED`: oculta da operação principal, mantendo consultas e histórico autorizado.
- Reutilização copia somente configurações e metadados selecionados para novos IDs. Nunca copia títulos de capitalização, grupos, resultados, pagamentos ou registros financeiros.

A política exata de encerramento de evento com grupo aberto deve preservar títulos de capitalização existentes: encerrar não pode descartar ou invalidar silenciosamente participações. Deve finalizar o grupo explicitamente ou mantê-lo em estado preservado, conforme ação administrativa auditada.

## 13. Compatibilidade e migração

A plataforma é nova e será implantada em banco novo, com primeiro Administrador Geral. Não há dependência de migração de usuários, grupos ou títulos de capitalização de produção antiga.

Mesmo assim:
- não apagar migrations existentes;
- preservar a fila geral atual e seus dados/modelos;
- introduzir novas tabelas e relações em migration aditiva;
- retirar gradualmente a limitação de duas modalidades sem remover abruptamente os campos legados necessários à fila geral;
- planejar convivência temporária do fluxo atual com o novo fluxo até os testes de regressão comprovarem compatibilidade.

## 14. Plano de implementação por etapas

1. **Documentação e inventário:** concluída em caráter incremental; o documento permanece como referência única e deve refletir as auditorias posteriores.
2. **Modelo de dados:** `Event`/`EventOccurrence` separados; `EventQueue` pertence obrigatoriamente a `EventOccurrencePrize` e `EventOccurrence`, sem relação direta ou `prizeId` com `EventPrize`; `EventCoupon` e `EventPayment` possuem vínculo obrigatório ao snapshot e à ocasião. `prizeId` opcional em título de capitalização/pagamento é referência histórica ao cadastro-base. Migrations `20261218230000`, `20261218240000` e `20261218330000` implementam a transição e constraints compostas. **Pendente:** concluir auditoria de todos os consumidores/relatórios e do fluxo financeiro.
3. **Serviços de domínio:** emissão gratuita, autorização, idempotência e filas independentes implementadas; auditoria adicional de isolamento por ocasião e de bloqueios financeiros ainda necessária.
4. **Motor de grupos:** fechamento automático e manual usam serviço transacional compartilhado, resultado único e abertura do próximo grupo; CI PostgreSQL aprovado.
5. **APIs administrativas e de maquininha:** APIs-base de evento, ocasião, prêmio e catálogo implementadas; revisar todos os contratos para exigir ocasião e snapshot operacional.
6. **Interface do Administrador Geral:** cadastro-base, edição da ocasião existente, prêmios-modelo e operadores implementados. **Implementado:** preparação idempotente de nova ocasião, seleção de modelos compatíveis, cópia para snapshots e histórico de ocasiões. **Pendente:** auditar estados e permissões da interface administrativa.
7. **Interface da maquininha:** catálogo por ocasião e emissão gratuita implementados; validar impressão, seleção de contexto e estados de bloqueio do operador.
8. **Pagamentos:** não habilitar participação paga; checkout, confirmação canônica e emissão transacional continuam pendentes.
9. **APK/impressão:** consulta pública de título de capitalização implementada; DTO de impressão, QR de consulta no comprovante e integração com impressora/APK continuam pendentes.
10. **Regressão e validação:** CI completo aprovado no commit `cdba85a` (typecheck, testes unitários/rotas, lint, schemas, migrations limpas, integração PostgreSQL e build web). O commit de atualização deste checklist deve passar por nova execução. Nenhum deploy, merge para `main` ou publicação sem autorização expressa.

## 15. Matriz mínima de testes

- Evento com um e vários prêmios.
- Administrador Geral consegue criar e editar evento, usuário operador, prêmios, valores, modalidades, tamanho-alvo, quantidade de ganhadores e demais configurações permitidas pelo painel.
- Alterações de parâmetros de sorteio não modificam grupo já aberto e são aplicadas no grupo seguinte.
- Toda alteração administrativa fica auditada com autor, data, valor anterior e novo valor.
- Vários usuários/maquininhas vinculados ao mesmo evento, cada um com login próprio.
- Vendas e títulos de capitalização atribuídos ao usuário/maquininha que realizou a operação.
- Usuário sem vínculo/permissão para o evento recusado no servidor.
- Ausência de cadastro ou identificação individual de hardware físico.
- Participação paga só elegível após confirmação financeira autêntica.
- Participação gratuita sem pagamento, receita ou comissão fictícia.
- Modalidade mista e registro correto da origem de cada título de capitalização.
- Formação automática de grupos e alteração de configuração só no próximo grupo.
- Finalização manual abaixo da meta usando todos os títulos de capitalização elegíveis.
- Abertura do próximo grupo na mesma fila.
- Eventos e filas concorrentes sem interferência.
- Isolamento total entre eventos e prêmios.
- Atualização de catálogo no APK sem novo cadastro local.
- Pausa, retomada, encerramento e arquivamento.
- Reutilização apenas de configurações com novos IDs.
- Idempotência de emissão e fechamento.
- Impossibilidade de excluir, duplicar ou mover título de capitalização.
- Integridade entre evento/prêmio/fila/grupo/título de capitalização.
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

- Modelos Prisma e migration aditiva para eventos, operador único por evento, prêmios, filas independentes, grupos com snapshot de regras, títulos de capitalização e resultados.
- Restrições relacionais e índices para impedir que um título de capitalização seja associado a uma cadeia incompatível de evento/prêmio/fila/grupo; código público e chave de idempotência são únicos.
- Conta de operador criada pelo Administrador Geral para cada evento, sem vínculo a uma loja e sem identidade de maquininha física.
- Cada maquininha lógica usa seu próprio login no fluxo de acesso da maquininha. Redefinir a senha pelo Administrador Geral revoga as sessões anteriores daquele usuário.
- Área do Administrador Geral com criação/edição de eventos, cadastro e gestão de vários usuários/maquininhas por evento, cadastro/edição de prêmios, modalidade, preço, valor declarado, tamanho-alvo, quantidade de ganhadores e estados operacionais.
- APIs administrativas com validação no servidor e auditoria das alterações. Alterações de regras são copiadas para a configuração vigente da fila e não reescrevem o snapshot de grupos existentes.
- Catálogo de eventos/prêmios autorizado ao operador e tela inicial própria para contas de operador sem loja.

**Ainda não habilitado nesta etapa:** emissão de títulos de capitalização de eventos, confirmação de participação paga, elegibilidade gratuita, motor transacional de fechamento/sorteio, finalização manual, abertura automática de grupos seguintes, impressão dos dados do evento/prêmio no APK e respectivos testes de integração. A tela do operador informa que a emissão será ligada somente depois da implementação desses fluxos. Não considerar o módulo pronto para operação até concluir e validar essas etapas.

A migration é apenas código versionado. Não foi aplicada em produção, não houve deploy, merge para `main` nem publicação de APK.
## 15. Estado real da implementação

Implementado na branch de desenvolvimento, sujeito à validação integral do CI:
- painel administrativo de eventos e prêmios, múltiplos usuários operadores (um por maquininha lógica) e catálogo dinâmico no caixa;
- schema e migration aditiva para eventos, prêmios, filas, grupos, títulos de capitalização e resultados;
- emissão gratuita idempotente com lock por fila, contagem real de títulos de capitalização elegíveis e auditoria de divergência;
- sorteio automático ao atingir a meta e fechamento manual, com resultado, atualização dos ganhadores e abertura do próximo grupo na mesma transação;
- testes de integração PostgreSQL para fechamento automático/manual, idempotência e independência entre filas;
- proteção de concorrência entre criação de prêmio/fila e mudança de estado do evento, com lock do evento antes dos locks de filas;
- compilação do APK Android de depuração aprovada no workflow observado.

Ainda não habilitado:
- cobrança Pix individual de participação paga e confirmação centralizada por webhook + consulta direta ao Asaas;
- emissão do título de capitalização pago dentro da mesma transação de confirmação financeira;
- fluxo de remessa automática do saldo do operador com QR Asaas e conciliação canônica;
- impressão térmica do comprovante específico de evento/prêmio/QR Code;
- remoção das relações legadas diretas entre `EventQueue` e `EventPrize`, e conclusão da preparação/navegação de novas ocasiões.

CI completo mais recente: commit `04cb4db062233de8132e9e5cb3057bb3ee140abc`, execução `50487662812`, conclusão `success`. TypeScript, testes unitários/rotas, lint, Prisma, migrations limpas, testes PostgreSQL de integração e build web passaram.

Nenhuma migration foi aplicada em produção, nenhum merge na `main` foi feito e nenhum APK foi publicado.


### CI — execução 1100 (commit 0241e983d6b1a88ed70a4bf67c9b16ebf6c0b2c5)

Histórico: execução 1100 falhou no lint e foi superada por correções posteriores. Não usar esse resultado como estado atual da branch. O estado atual é registrado na seção 18.



## 19. Decisões finais consolidadas — Pix Prêmio, pagamentos, sorteios, resgates e expiração

Esta seção registra as decisões mais recentes do responsável pelo produto e prevalece sobre qualquer trecho anterior incompatível deste documento. O nome unificado do produto é **Pix Prêmio**; não tratar Meu Vale Pix e Meu Vale Compras como produtos, filas ou grupos separados.

### 19.0 Regra global de Títulos de Capitalização e distribuição financeira

Esta regra é transversal e obrigatória para **toda a plataforma APE**, sem exceção de produto ou canal: Pix Prêmio (abrangendo as experiências anteriormente chamadas Meu Vale Pix e Meu Vale Compra) e Eventos e Sorteios. Aplica-se às APIs, serviços de domínio, persistência, relatórios, interfaces web, maquininha/APK, comprovantes, impressão, consulta pública, webhooks, conciliação e liquidação. Nenhum módulo pode manter percentuais ou nomenclatura divergentes.

- O documento/participação entregue ao cliente será denominado exclusivamente **Título de Capitalização**. O QR Code impresso no título é seu identificador individual para consulta e validação.
- O QR Code do Título de Capitalização **não é** o QR Code Pix de cobrança. São artefatos diferentes, com finalidades, payloads, validações e endpoints distintos. Um QR de pagamento nunca substitui nem identifica o título; um QR do título nunca comprova pagamento.
- Distribuição econômica padrão sobre a base de arrecadação definida no produto/contrato: **40% para o prêmio**, **40% para a plataforma APE** e **20% para o beneficiário aplicável**. A regra é igual em todos os módulos.
- No Pix Prêmio, os 20% pertencem integralmente ao dono da loja. Em Eventos e Sorteios, os 20% pertencem integralmente ao próprio evento. As parcelas não são divididas entre loja e evento. O beneficiário recebe sua parcela sem desconto de taxas financeiras ou despesas operacionais da plataforma.
- A parcela de 40% da plataforma suporta as despesas de operação financeira, incluindo tarifas de Pix, saques, transições bancárias e custos operacionais/financeiros previstos no contrato. Não lançar essas despesas como dedução da parcela de 20% do beneficiário nem reduzir silenciosamente a parcela de 40% destinada aos prêmios.
- A aplicação do percentual deve ocorrer no servidor, nunca depender de cálculo enviado pela interface ou APK. Toda API de criação/confirmação de pagamento, webhook, conciliação, emissão de título, estorno, relatório e liquidação deve usar a mesma regra de domínio e a mesma versão de política. Não permitir que cada produto recalcule ou configure percentuais independentes.
- A distribuição só é materializada sobre recebimento efetivamente confirmado por fonte canônica. QR criado, intenção, pagamento pendente, clique do operador ou impressão não constituem recebimento confirmado. Dinheiro em espécie exige confirmação expressa do recebimento pelo operador e gera a obrigação de repasse conforme a regra de prestação de contas.
- Cada distribuição deve ser registrada em centavos, com referência ao recebimento/título/produto/beneficiário, percentuais e valores calculados, versão da política, estado e chave idempotente. A soma das parcelas deve corresponder exatamente à base distribuída; arredondamento determinístico e taxas do provedor devem ser contabilizados sem criar ou perder centavos.
- O mecanismo funcional e as invariantes financeiras são comuns a todos os produtos, mas os vínculos operacionais podem permanecer nos respectivos domínios/bancos (Pix Prêmio e Eventos) quando necessário para isolamento. Essa separação técnica não autoriza regras econômicas diferentes.
- Nomes técnicos legados como `Coupon`, `EventCoupon`, `coupon` e rotas antigas podem permanecer temporariamente apenas como identificadores internos até migração segura. Eles não podem ser exibidos ao cliente nem contaminar novos contratos/DTOs públicos. A migração de nomes de API e banco deve ser planejada com compatibilidade, testes e remoção final dos aliases; não fazer substituição textual que quebre integrações.
- A troca de nomenclatura e a implementação de percentuais não comprovam autorização regulatória. Nenhuma modalidade poderá ser comercializada como Título de Capitalização antes de a operação estar estruturada com sociedade de capitalização autorizada e produto/plano aprovado pela SUSEP, com modalidade, contratos, subscrição, titularidade, resgate, sorteios, distribuição e publicidade compatíveis. Até lá, manter qualquer fluxo comercial sujeito ao bloqueio regulatório e não declarar conformidade.

**Obrigação de implementação:** antes de considerar esta regra concluída, auditar e ajustar todas as rotas/API e serviços dos três produtos, schema/migrations, impressão/QR, webhooks, estornos, ledger, conciliação, relatórios, testes unitários e integração. Criar uma política central reutilizável e retirar os cálculos divergentes existentes. A conclusão exige busca global por percentuais antigos e nomes exibidos ao cliente, testes que provem 40/40/20 em cada fluxo e CI verde no commit final. Esta seção prevalece sobre qualquer regra anterior de 50/25/25, 50/25/25, comissão configurável que conflite com os 20% do beneficiário, ou nomenclatura “cupom” apresentada ao cliente.

### 19.1 Nome e modalidades de prêmio do Pix Prêmio

- **Pix Prêmio** reúne as antigas modalidades Meu Vale Pix e Meu Vale Compras em uma única plataforma e uma única fila global compartilhada.
- A loja poderá oferecer as modalidades de prêmio autorizadas; o dono da loja decide se deseja oferecer uma ou ambas. A maquininha apresenta as opções autorizadas. A parcela econômica da loja permanece padronizada em 20%, conforme a seção 19.0.
- Cada participação/prêmio deve identificar a natureza do resgate, sem criar filas ou grupos separados por modalidade.

**Prêmio Pix**
- O ganhador consulta o QR Code, informa sua própria chave Pix e solicita o recebimento diretamente.
- O resgate não depende da loja nem do lojista.
- A maquininha não pode realizar saque de Prêmio Pix. O servidor deve bloquear tentativas iniciadas pela maquininha, mesmo se a interface for contornada.

**Prêmio em Mercadorias**
- O ganhador resgata mercadorias na loja, conforme as condições do prêmio.
- O procedimento é realizado pelo lojista na maquininha.
- O valor correspondente é destinado ao dono da loja por meio da chave Pix cadastrada para a loja.
- O ganhador recebe mercadorias, não saque em dinheiro.

A modalidade do prêmio é distinta da modalidade de pagamento da participação. Não confundir Prêmio Pix/Mercadorias com pagamento Pix/Dinheiro.

### 19.2 Fila global e eventos

- Todas as participações do Pix Prêmio entram na mesma fila global e formam grupos globais sucessivos, independentemente da modalidade de prêmio.
- O sorteio do grupo é conjunto; a modalidade registrada determina o fluxo de resgate do ganhador.
- As filas dos eventos independentes permanecem separadas da fila global e exclusivas por prêmio.
- Cada evento mantém vários prêmios, cada prêmio sua fila, e grupos sucessivos independentes.
- A maquininha de evento apresenta todos os prêmios ativos e autorizados daquele evento. A escolha do prêmio determina a fila no servidor.
- Não misturar participações, títulos de capitalização, grupos, resultados ou financeiro entre eventos, nem entre eventos e fila global.

### 19.3 Formas de pagamento do Pix Prêmio

As duas formas de pagamento abaixo alimentam a mesma política financeira global 40% / 40% / 20% da seção 19.0; a modalidade de pagamento não altera a distribuição.

O Pix Prêmio aceita duas formas de pagamento para a participação:

**Pix por QR Code**
- O sistema gera a cobrança/QR Code Pix.
- O título de capitalização só é confirmado e impresso como válido após confirmação financeira autêntica pelo fluxo de pagamento, com webhook e/ou consulta canônica ao provedor conforme a integração.
- Confirmação, emissão e contabilização são idempotentes.

**Dinheiro em espécie**
1. O operador seleciona **Pagamento em dinheiro** na maquininha.
2. O sistema prepara a subscrição/participação e gera o QR Code identificador do título de capitalização.
3. O operador confirma expressamente que recebeu o dinheiro.
4. A confirmação registra a venda em dinheiro, torna a participação elegível e atualiza a fila transacionalmente.
5. A maquininha imprime o título de capitalização com QR Code.
6. O valor gera lançamento de débito/valor a repassar à plataforma na carteira financeira do usuário responsável.

- O valor recebido em espécie integra a formação do grupo/prêmio, mas permanece identificado como pendente de prestação de contas até o acerto.
- Não emitir título de capitalização elegível em dinheiro antes da confirmação expressa do operador.
- Não criar cobrança Asaas para venda em espécie.
- Uma venda não pode ser contada simultaneamente como Pix e dinheiro.
- Reimpressão reutiliza o mesmo título de capitalização e QR Code; nunca cria nova participação.
- Título de capitalização, lançamento financeiro e atualização da fila são atômicos no fluxo de dinheiro. Repetições retornam a mesma operação por chave de idempotência.

### 19.4 Pagamento e recebimento em dinheiro nos eventos

A mesma política global 40% / 40% / 20% da seção 19.0 aplica-se aos eventos pagos, com os 20% destinados à instituição filantrópica beneficiária.

- As participações pagas dos eventos também podem ser recebidas por Pix (confirmado pelo provedor) ou dinheiro (confirmado expressamente pelo operador).
- A venda em dinheiro gera lançamento de caixa/débito vinculado ao evento, prêmio/fila, título de capitalização e usuário operador.
- A venda em dinheiro não cria cobrança Asaas.
- O fluxo Pix de eventos continua no domínio financeiro próprio de eventos, com confirmação canônica e idempotência.
- Eventos gratuitos não criam cobrança, receita ou débito fictício.

### 19.5 Prestação de contas e bloqueio individual por usuário

- Todo recebimento em dinheiro confirmado gera obrigação de repasse à plataforma vinculada ao usuário autenticado.
- O Administrador Geral visualiza valores recebidos, valores acertados, saldo pendente e histórico por usuário, loja/evento e período.
- Ao fechar o grupo, o sistema apura a obrigação integral daquele operador e gera uma única cobrança pelo valor total, com opção de pagamento via Pix e QR Code. A cobrança não admite pagamento parcial nem parcelamento.
- A cobrança de repasse é uma entidade financeira própria do operador, separada de `EventPayment` (que representa a compra de participação/título de capitalização) e de `StoreBilling` (domínio legado). Ela consolida o saldo global do usuário no momento da solicitação e possui referência externa, chave de idempotência e identificadores Asaas próprios.
- Deve existir no máximo uma cobrança de repasse em aberto por operador. O valor da cobrança é um snapshot em centavos do saldo integral apurado; recebimentos parciais informativos não reduzem esse saldo nem o valor da cobrança.
- O fechamento/sorteio nunca chama o Asaas dentro da transação. A apuração e a intenção persistente da cobrança devem ser gravadas de forma atômica com o fechamento; a criação externa do QR ocorre depois, por processamento recuperável. Falha ou timeout externo não pode gerar segunda cobrança por repetição.
- A confirmação de uma cobrança de repasse só pode criar lançamento `CASH_SETTLEMENT` quando a consulta canônica ao Asaas confirmar pagamento Pix com referência, identificador e valor exatos. Pagamento inferior ao valor integral não quita nem libera o operador e deve ser sinalizado para revisão.
- Na área do Administrador Geral existe ação **Confirmar recebimento integral em dinheiro**. A confirmação registra o valor total da cobrança, responsável, data/hora e referência/observação; deve ser transacional, idempotente e auditável.
- Não existe baixa parcial. A quitação só é aceita quando o valor informado corresponde exatamente ao saldo integral pendente.
- Se o operador entregar apenas parte do valor, o Administrador Geral pode registrar esse recebimento parcial em lançamento informativo separado. Esse lançamento não reduz a dívida, não quita a cobrança e não libera o operador; o saldo oficial permanece integralmente pendente.
- O usuário só é liberado após confirmação canônica do pagamento Pix integral ou confirmação administrativa do recebimento integral em dinheiro.
- O bloqueio é sempre do usuário, nunca do aparelho, da loja inteira ou do evento inteiro.
- No Pix Prêmio, o mesmo usuário da loja pode usar várias maquininhas. Se bloqueado, permanece bloqueado em qualquer aparelho; outros usuários de outras lojas não são afetados.
- Nos eventos, cada operador possui login próprio. Se um entre quatro operadores de um evento estiver inadimplente, somente ele fica bloqueado; os demais continuam trabalhando. O bloqueio acompanha o usuário em qualquer aparelho e não afeta outros eventos.
- Não cadastrar nem identificar hardware físico. Toda autorização e prestação de contas usa o usuário autenticado.
- A API deve recusar novas vendas de usuário bloqueado. Consulta de histórico e acerto da dívida continuam disponíveis.
- Toda emissão, recebimento, baixa, bloqueio e desbloqueio deve possuir trilha de auditoria.

### 19.6 Fechamento e sorteio independentes da prestação de contas

- Ao atingir a meta ou ocorrer fechamento manual válido, o grupo é fechado e o sorteio é realizado imediatamente.
- A regra vale para a fila global Pix Prêmio e para todas as filas dos eventos.
- A prestação de contas do dinheiro é processo financeiro separado: pendência do operador não adia, cancela nem impede fechamento ou sorteio.
- Depois do fechamento, o usuário responsável por dinheiro pendente fica bloqueado para novas vendas até a cobrança integral ser quitada por Pix ou o Administrador Geral confirmar o recebimento integral em dinheiro. O fechamento e o sorteio nunca aguardam a prestação de contas.
- Fechamento, apuração, sorteio, registro do resultado e abertura do próximo grupo, quando aplicável, são transacionais, concorrentes com segurança e idempotentes. Uma repetição não pode gerar outro sorteio ou ganhador.

### 19.7 Expiração de prêmios em sete dias

- Todo prêmio não resgatado em **sete dias corridos a partir da confirmação do sorteio** expira automaticamente.
- A regra abrange Prêmio Pix, Prêmio em Mercadorias e todos os prêmios de todos os eventos independentes.
- Após o prazo, o prêmio recebe estado terminal **EXPIRADO**; o ganhador perde definitivamente o direito ao resgate.
- O QR Code e todas as APIs devem recusar saque, pagamento ou entrega/resgate depois da expiração.
- O valor correspondente fica destinado à plataforma, sem saque posterior pelo ganhador ou lojista.
- O prazo é controlado pelo servidor, usando o instante oficial do sorteio confirmado. Não depende do relógio do celular ou da maquininha.
- Resgate e expiração devem ser protegidos contra concorrência: não permitir resgate após expiração nem expirar prêmio cujo resgate tenha sido confirmado dentro do prazo.
- A expiração é automática, transacional, idempotente e auditável.
- Preservar o registro do prêmio, ganhador, sorteio e histórico financeiro. “Extinto” significa sem direito de resgate, não exclusão física do banco.
- A destinação do valor expirado deve ser registrada no ledger/financeiro da plataforma sem duplicidade.

### 19.8 Regras técnicas transversais

- Usar valores monetários em centavos inteiros.
- Validar no servidor modalidade do prêmio, forma de pagamento, autorização do usuário, estado do grupo, resgate e expiração.
- Aplicar transações, constraints, chaves únicas e idempotência a emissão, confirmação, fechamento, sorteio, resgate, expiração e baixa financeira.
- Preservar auditoria e histórico; não apagar registros financeiros.
- Não criar Produto A/Produto B, filas por modalidade ou por aparelho, nem identificação física de maquininha.
- Não criar remendos ou fluxos duplicados: implementar serviços claros e centrais para cada operação.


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
- Depois da confirmação, o título de capitalização deverá apontar para o respectivo `EventPayment` por relação 1:1. A referência externa também permanece registrada no título de capitalização para rastreabilidade.
- `EventPaymentDistribution` registra, em uma única linha por pagamento confirmado, o valor recebido e as parcelas de prêmio, organizador e plataforma. A constraint do banco exige que as três parcelas somem exatamente o valor recebido.
- A distribuição econômica aprovada para o projeto é 40% para prêmios, 40% para a plataforma e 20% integralmente para o evento, calculada sobre a base financeira efetivamente definida no contrato do produto. A incidência sobre valor bruto/líquido e taxas deverá ser compatível com o contrato da sociedade de capitalização e com as condições aprovadas pela SUSEP. Para arredondamento, calcular as parcelas de prêmios e plataforma separadamente com half-up e atribuir todo resíduo de centavos à parcela do evento, garantindo soma exata. O algoritmo de distribuição deve ser versionado (versão 2 para o rateio 40/40/20 em Eventos).
- Taxas do Asaas não são deduzidas silenciosamente das parcelas. O tratamento/absorvedor da taxa permanece pendente de decisão específica e deverá ser registrado separadamente.
- A parcela de 20% do evento continua sendo liquidada fora do fluxo automático do Asaas e baixada pelo Administrador Geral somente após pagamento real. Não é comissão variável do operador.
- Esta etapa cria somente o modelo e a migration. Ainda não existe endpoint de checkout, emissão de QR de evento, confirmação por webhook/consulta, venda em dinheiro ou liquidação automática. Não simular confirmação nem habilitar evento pago em produção.


## 22. Isolamento obrigatório da plataforma de eventos

Eventos e Sorteios é um módulo interno da aplicação web única da APE. O módulo mantém isolamento de domínio de negócio, banco, tabelas de usuários, sessões e autenticação em relação ao Pix Prêmio; esse isolamento técnico não cria outro site, subdomínio ou domínio público. Todas as áreas são acessadas pelo mesmo host e pela mesma aplicação APE.

### Banco e schema

- O schema Prisma independente fica em `prisma/events/schema.prisma`.
- A configuração própria fica em `prisma/events/prisma.config.ts` e usa exclusivamente `EVENTS_DATABASE_URL`, apontando para um banco PostgreSQL distinto do `DATABASE_URL` legado (não apenas outro schema dentro do mesmo banco).
- As migrations próprias ficam em `prisma/events/migrations`; nunca aplicar migrations de eventos no banco legado.
- O cliente gerado é separado em `src/generated/events-prisma` e é acessado por `src/lib/events/prisma.ts`.
- A identidade usa `EventUser`, `EventSession`, `EventLoginAttemptBucket` e `EventAuditEvent`. Nenhuma relação de evento aponta para o modelo legado `User`.
- A derivação e verificação de senhas da plataforma ficam em `src/lib/events/password.ts`, com testes próprios; não importam o módulo de autenticação legado.
- O schema `prisma/schema.prisma` e a pasta `prisma/migrations` continuam pertencendo exclusivamente ao sistema legado. Não adicionar entidades de eventos nesses caminhos.
- O banco de eventos deve ser criado como banco PostgreSQL independente e vazio, com suas próprias migrations, sem cópia de usuários, sessões, compras, títulos de capitalização ou histórico legado. O CI cria `ape_events_test` separado de `meuvalepix_test` para comprovar essa separação.

### Acesso e identidade

- O primeiro Administrador Geral é criado exclusivamente no banco de eventos pelo comando `npm run events:admin:provision`.
- O provisionamento exige `EVENTS_DATABASE_URL`, `EVENTS_ADMIN_USERNAME`, `EVENTS_ADMIN_INITIAL_PASSWORD` e confirmação explícita `CONFIRM_EVENTS_ADMIN_PROVISIONING=CREATE_FIRST_EVENTS_ADMIN`.
- O comando é idempotente: se já existir Administrador Geral, não altera nem redefine nenhuma conta.
- O primeiro acesso exige troca da senha inicial.
- O login, sessão, limitação de tentativas e logout da plataforma usam serviços e cookie próprios, sem reutilizar a sessão do sistema antigo.
- As telas do módulo Eventos e Sorteios ficam nas rotas internas `/events/login`, `/events/admin` e `/events/operator`, sob o mesmo domínio público da APE. As rotas do Pix Prêmio (`/admin`, `/cashier` e `/login`) permanecem distintas dentro da mesma aplicação e do mesmo host.
- Operadores são registros `EventUser` com papel `OPERATOR`, credenciais individuais e vínculos explícitos por evento. Não há vínculo com hardware físico.

### Estado da implementação e bloqueios

- O schema, a configuração de datasource, a migration inicial, o cliente Prisma, a sessão e as rotas/páginas de acesso independente foram adicionados à branch. As relações compostas de fila, prêmio e grupo foram alinhadas para impedir vínculos cruzados entre eventos.
- As APIs de eventos e o serviço de filas passam a usar `eventsPrisma` e a identidade `EventUser`.
- O workflow de qualidade foi ampliado para validar/gerar o cliente isolado, aplicar as migrations de eventos no schema PostgreSQL separado e executar o teste de integração da fila contra esse banco.
- Antes de considerar esta separação concluída, é obrigatório obter execução verde desse workflow e revisar o SQL gerado/aplicado contra o schema isolado. As execuções observadas até agora falham antes de atribuir runner aos jobs (runner_id 0 e nenhum step registrado); isso impede validar o código e precisa ser resolvido no ambiente do GitHub Actions.
- Não configurar nem executar migrations em produção nesta etapa. Não fazer merge ou deploy sem autorização expressa.
- A modalidade paga continua desabilitada operacionalmente até checkout, consulta canônica ao Asaas, webhook idempotente, distribuição financeira e emissão de título de capitalização transacional estarem implementados e testados.

## 23. Diretriz de manutenção deste documento

Este arquivo é o documento único de referência funcional e técnica da plataforma. Novas decisões aprovadas devem ser incorporadas aqui, na seção pertinente, atualizando ou removendo o texto contraditório anterior. Não criar documentos paralelos de regras, auditorias ou decisões. Relatórios de CI podem permanecer como histórico datado, mas não devem ser confundidos com estado atual da implementação. A implementação deve seguir as regras vigentes deste documento.

## 24. Reutilização de cadastros de eventos e ocasiões independentes

Esta seção registra a regra mais recente para o ciclo de vida dos eventos e prevalece sobre trechos anteriores incompatíveis, especialmente qualquer regra que obrigue criar outro evento depois de encerrá-lo.

### 24.1 Cadastro reutilizável

- O cadastro principal do evento representa um modelo reutilizável, não uma única festa/ocasião.
- Exemplo: o cadastro "Aniversário do José" pode ser usado hoje e novamente em outra data, alterando nome, descrição, datas, prêmios, valores, regras e demais configurações permitidas.
- O Administrador Geral pode iniciar uma nova ocasião a partir do mesmo cadastro, sem precisar cadastrar outro evento.
- O encerramento de uma ocasião não encerra definitivamente nem arquiva o cadastro reutilizável.
- O cadastro e os usuários operadores vinculados permanecem disponíveis para reutilização.
- Os usuários operadores permanecem ativos, salvo bloqueio administrativo ou financeiro individual. Reutilizar o evento nunca apaga pendências financeiras, desbloqueia usuário inadimplente ou redefine credenciais/sessões.

### 24.2 Cada realização é uma ocasião operacional independente

- Separar tecnicamente o cadastro reutilizável do evento de cada realização/ocasião. A implementação deverá introduzir uma entidade própria de ocasião (por exemplo, EventOccurrence), vinculada ao cadastro principal.
- Prêmios, configurações financeiras daquela realização, filas, grupos, títulos de capitalização, pagamentos, sorteios, resgates, expirações, fechamentos e movimentações operacionais pertencem à ocasião, não diretamente ao cadastro reutilizável.
- Cada ocasião possui estado, período, configuração e histórico próprios.
- Ao iniciar uma nova ocasião, sua operação começa vazia: sem títulos de capitalização, participações, grupos, resultados, pagamentos ou movimentações herdadas da ocasião anterior.
- A nova ocasião pode copiar como configuração inicial os prêmios e parâmetros escolhidos pelo Administrador Geral, mas essa cópia é apenas configuração nova; não copia títulos de capitalização, grupos, pagamentos, ganhadores, resultados, resgates ou saldos da ocasião anterior.
- O Administrador Geral pode editar/adicionar/remover prêmios e alterar valores e regras antes de ativar a nova ocasião. As alterações da nova ocasião não modificam retroativamente ocasiões anteriores.
- A operação anterior permanece isolada para consulta histórica e auditoria. Não somar nem misturar indicadores, filas, grupos, participações ou financeiro entre ocasiões.
- O painel deve deixar claro qual ocasião está ativa e permitir consultar separadamente as ocasiões anteriores do mesmo cadastro.

### 24.3 Reutilização dos operadores

- Os usuários operadores são contas persistentes, não contas descartáveis de uma ocasião.
- Os mesmos usuários podem operar várias ocasiões do mesmo cadastro, sem recriação de login ou senha.
- O vínculo do operador com o cadastro reutilizável deve permitir sua participação nas novas ocasiões, respeitando o estado ACTIVE/BLOCKED da conta e a autorização explícita para o cadastro.
- Toda emissão e movimentação continua identificando o usuário autenticado e a ocasião correspondente.
- Pendências e bloqueios financeiros pertencem ao usuário e atravessam ocasiões; nunca são zerados ao iniciar uma nova realização.

### 24.4 Manter o cadastro e preparar uma nova ocasião

- A decisão padrão do produto é **não excluir eventos**. Os cadastros permanecem disponíveis para reutilização sempre que o Administrador Geral desejar.
- Não é necessário criar outro evento a cada festa, reunião ou ocasião. O mesmo cadastro pode ser reaproveitado muitas vezes.
- Disponibilizar uma ação clara, como **Preparar nova ocasião** ou **Limpar operação anterior**, dentro do cadastro do evento.
- Essa ação não apaga nem altera o cadastro-base, os logins, as senhas, os vínculos dos operadores, nem o histórico da ocasião anterior.
- A ação encerra a operação anterior, quando ainda estiver aberta de forma válida, e cria uma nova ocasião operacional vazia. Não deve simplesmente zerar contadores ou reutilizar as mesmas filas/grupos/títulos de capitalização.
- Antes de confirmar, mostrar claramente que será iniciada uma nova ocasião e que os registros da ocasião anterior continuarão preservados no histórico.
- Na nova ocasião, o Administrador Geral poderá alterar o nome/descrição e datas da realização, editar os prêmios, valores, preço de cada participação/título de capitalização, tamanho dos grupos, quantidade de ganhadores e demais configurações permitidas.
- Cada prêmio do cadastro pode ser ativado ou desativado para a nova ocasião. Exemplo: um evento-base possui cinco prêmios; em uma realização o administrador ativa três e deixa dois desativados. Na ocasião seguinte poderá escolher outra combinação.
- Também será possível adicionar novos prêmios à configuração reutilizável e selecionar quais estarão ativos em cada ocasião. A alteração de uma ocasião não modifica resultados nem configurações congeladas das ocasiões anteriores.
- Os usuários operadores permanecem cadastrados e com suas credenciais. Ao iniciar uma nova ocasião, os mesmos logins continuam disponíveis nas maquininhas; não exigir recriação de usuários ou troca de senha apenas por reutilização.
- Os vínculos dos operadores devem permitir reutilização nas ocasiões futuras do mesmo cadastro, respeitando autorização, status ACTIVE/BLOCKED e bloqueios financeiros individuais.
- A operação anterior permanece disponível em histórico separado para consulta e auditoria. Cupons, grupos, sorteios, pagamentos, resgates, expirações, prestações de contas e saldos anteriores não são apagados, reiniciados nem somados aos da nova ocasião.
- O botão de preparação deve ser protegido por confirmação administrativa, autorização no servidor, transação, concorrência segura, idempotência e auditoria.
- Não oferecer botão de exclusão como fluxo normal de gestão de eventos. O evento-base é um cadastro permanente reutilizável.

### 24.5 Requisitos de implementação e migração

- Refatorar o domínio para que Event represente o cadastro reutilizável e EventOccurrence represente cada ocasião operacional.
- Migrar de forma consistente as relações atuais de prêmios, filas, grupos, títulos de capitalização, pagamentos e resultados para a ocasião correspondente, preservando IDs, vínculos, snapshots e histórico existentes.
- As migrations devem ser aditivas e executadas somente no banco isolado de testes/desenvolvimento nesta etapa; nunca em produção.
- Todas as APIs, serviços, consultas, permissões, relatórios e testes devem receber/validar a ocasião correta e impedir mistura entre ocasiões.
- A criação de nova ocasião, ativação e encerramento devem ser transacionais, concorrentes com segurança, idempotentes e auditáveis.
- Não resolver reutilização reabrindo uma ocasião encerrada, zerando contadores ou apagando títulos de capitalização e resultados anteriores.
- Não duplicar usuários operadores nem redefinir senhas para cada ocasião.
- A implementação só será considerada concluída depois de testes que comprovem: reutilização do cadastro; persistência dos mesmos operadores; nova ocasião sem dados operacionais anteriores; isolamento total entre duas ocasiões simultâneas ou sucessivas; preservação de histórico e financeiro; e ausência de alteração nos dados da ocasião anterior.
- Não implementar exclusão lógica ou física de cadastro como parte deste fluxo. O ciclo normal é manter o cadastro reutilizável e criar/encerrar ocasiões; qualquer política excepcional de retenção deverá ser decidida separadamente, sem apagar histórico.

### 24.6 Diretriz técnica para separar modelo e operação

- `Event` permanece como cadastro-base reutilizável: identidade/nome padrão, descrição padrão, modo padrão e metadados permanentes. Seu status não deve representar o estado de uma ocasião específica.
- Introduzir `EventOccurrence`, com FK para `Event`, para guardar nome/descrição/datas efetivas da realização, modo efetivo, estado operacional e timestamps de abertura/encerramento. Cada ocasião tem identidade própria e não é reaberta depois de encerrada.
- `EventPrize` passa a representar o modelo reutilizável de prêmio associado ao cadastro-base. Ele guarda os dados padrão editáveis do prêmio, sem guardar estado operacional de uma ocasião.
- Introduzir `EventOccurrencePrize`, associado a uma ocasião e opcionalmente ao modelo `EventPrize`, contendo snapshot independente de nome, descrição, imagem, natureza, origem/valor do prêmio, instruções, ativação, modalidade de participação, preço, tamanho do grupo, quantidade de ganhadores e versão das regras. Prêmios adicionais criados durante uma ocasião podem existir sem modelo-base, mas devem permanecer isolados daquela ocasião até o administrador decidir incorporá-los ao catálogo reutilizável.
- `EventQueue` deve pertencer a `EventOccurrencePrize` e à `EventOccurrence`, nunca diretamente ao modelo `EventPrize`. A fila e os grupos são novos para cada ocasião, com sequência iniciando na primeira posição da nova operação.
- `EventGroup`, `EventCoupon`, `EventPayment`, `EventPaymentDistribution` e `EventDrawResult` devem referenciar a ocasião e a configuração de prêmio da ocasião. Títulos de capitalização e pagamentos devem manter também o vínculo ao cadastro-base quando necessário para relatórios, sem usar esse vínculo para misturar operações.
- A relação entre `EventOccurrencePrize` e `EventQueue` é um-para-muitos, com no máximo uma fila `FREE` e uma fila `PAID` por snapshot. `PAID_AND_FREE` no snapshot gera duas filas distintas; jamais uma fila mista.
- A origem da fila deve integrar as chaves compostas de `EventCoupon` e `EventPayment`, garantindo que título de capitalização gratuito só referencie fila gratuita e pagamento só referencie fila paga. `EventGroup` herda a origem exclusivamente por sua fila.
- `EventOperator` permanece associado ao cadastro-base `Event`; os operadores autorizados para esse cadastro podem entrar e operar a ocasião ativa correspondente sem recriar usuário/senha. O servidor deve validar que o operador pertence ao cadastro-base e que a ocasião está disponível. O status financeiro/bloqueio permanece na conta global `EventUser`, não na ocasião.
- O catálogo-base de prêmios e operadores não deve ser editado retroativamente por uma operação já iniciada. Ao preparar ocasião, copiar os modelos selecionados para `EventOccurrencePrize`; mudanças na ocasião ficam no snapshot dela. Se o administrador quiser atualizar o modelo para ocasiões futuras, isso deve ser uma ação separada e explícita.
- As APIs administrativas e do operador devem receber o identificador da ocasião nas operações, listar apenas ocasiões/prêmios ativos e verificar no servidor a relação entre cadastro, ocasião, prêmio, fila e usuário. O identificador do cadastro-base sozinho não pode resolver implicitamente uma fila.
- Para compatibilidade e preservação de dados, a migração inicial deve criar exatamente uma `EventOccurrence` para cada `Event` existente e uma `EventOccurrencePrize` para cada `EventPrize` existente, mantendo os IDs antigos como referências de origem e migrando filas/cupões/pagamentos/resultados para as novas relações sem recriar ou descartar registros. A migração deve validar contagens e integridade antes de permitir a troca definitiva das consultas.
- A implementação deve ser feita em etapas verificáveis: schema e migração aditiva; serviços/transações; APIs administrativas e de operação; interface administrativa e do operador; testes unitários, integração PostgreSQL e CI. Enquanto uma etapa não estiver completa, não habilitar rotas novas parcialmente nem misturar leitura antiga e escrita nova sem uma camada de compatibilidade explícita.
- A preparação de nova ocasião deve ser transacional e idempotente: validar o cadastro e sua situação, encerrar a ocasião ativa de acordo com as regras de fechamento, criar a nova ocasião, copiar somente os modelos de prêmios selecionados, criar novas filas/grupos iniciais conforme o estado definido, manter operadores existentes e gravar auditoria. Não zerar, reaproveitar ou modificar IDs de operações antigas.

## 27. Camada de integração com provedores Pix

A comunicação de criação de cobrança Pix deve ficar atrás do contrato interno `PixProvider`, em `src/modules/payments/provider-contract.ts`. Os módulos de negócio chamam `getPixProvider().createCharge(...)` e não importam diretamente o cliente HTTP de uma operadora. O adaptador Asaas implementa esse contrato em `src/modules/payments/asaas-provider.ts`; a seleção é centralizada em `src/modules/payments/provider.ts`, pela variável `PIX_PAYMENT_PROVIDER`. Para compatibilidade, a ausência da variável mantém Asaas como padrão. Qualquer provedor não implementado falha de forma explícita.

**Estado atual:** a criação de QR Pix do faturamento de lojas já usa o contrato neutro. O adaptador disponível continua sendo exclusivamente Asaas. A rota de webhook ainda é específica do Asaas e consulta o estado canônico diretamente no provedor; transferências Pix e demais operações Asaas também permanecem no cliente específico. Portanto, esta etapa é uma primeira extração de fronteira, não uma migração concluída nem uma autorização para configurar `EFI`.

**Migração futura para Efí:** somente depois da aprovação cadastral e da liberação das credenciais/documentação da conta, implementar adaptador próprio, autenticação, criação e consulta de cobranças, validação criptográfica/autenticação de webhook, mapeamento explícito de estados, idempotência e reconciliação direta. O novo webhook deverá confirmar o estado consultado na Efí e validar referência, valor e identidade da cobrança antes de liquidar qualquer registro interno. Não reutilizar tokens, IDs, estados ou payloads do Asaas como se fossem compatíveis com a Efí. Manter o adaptador Asaas até concluir testes de integração e uma transição controlada; não alterar dados históricos nem reprocessar cobranças existentes com outro provedor.

### 27.1. Registro e conciliação de webhooks independentes da operadora

O registro de idempotência de notificações foi generalizado no modelo `ProviderWebhookEvent`, com unicidade composta por `provider + providerEventId`. A migration `20261221170000_provider_webhook_event_ledger` preserva os identificadores e estados históricos da tabela `AsaasWebhookEvent` no novo ledger e, ao final da cópia, remove a tabela específica antiga e seu modelo do schema.

A regra de baixa de cobrança foi extraída para `src/modules/benefits/reconcile-store-billing-payment.ts`. O serviço recebe somente dados canônicos já consultados e validados pelo adaptador de cada operadora; valida referência, valor, provedor e identificador do pagamento; registra o evento idempotente; liquida a cobrança e libera o contador na mesma transação serializável. A rota Asaas agora atua como entrada específica: autentica o token, interpreta o evento, consulta o pagamento diretamente no Asaas e delega a alteração financeira ao serviço comum.

A rotina interna de conciliação de transferências autentica a chamada ao ingresso canônico usando a mesma variável `ASAAS_PIX_EXIT_WEBHOOK_TOKEN` configurada para o webhook de saída Pix; não deve depender de um token de webhook genérico diferente.

A consulta periódica interna de cobranças Asaas também delega a baixa ao mesmo serviço genérico, usando identificador determinístico por pagamento e consultando somente cobranças cujo provedor é `ASAAS`; ela não cria cobranças. A reconciliação periódica de transferências usa o ingresso canônico do webhook. Para eventos sintéticos gerados pelo polling, a idempotência é normalizada por transferência e estado canônico consultado, evitando registrar um evento novo em cada varredura sem impedir o processamento de uma mudança real de estado.

Cobranças abertas continuam vinculadas à operadora que as criou. A seleção de uma nova operadora não migra cobranças pendentes nem permite recriar QR de uma tentativa ambígua com outra instituição. O módulo bloqueia a tentativa de recuperação por provedor diferente. Cobranças antigas continuam sendo conciliadas pelo ingresso da operadora original.

**Limite atual:** somente o adaptador e o ingresso Asaas estão implementados. A Efí ainda exige adaptador de consulta canônica, autenticação/verificação do webhook e testes próprios antes de poder ser selecionada. Não configurar `PIX_PAYMENT_PROVIDER=EFI` enquanto esse trabalho não estiver concluído.


## 25. Fluxos oficiais de resgate de prêmios e liquidação da parcela do evento

Esta seção consolida as decisões explícitas do responsável pelo produto para o módulo Eventos e Sorteios. Ela complementa as seções 11, 19.7 e 21. Em caso de incompatibilidade, aplicar estas regras mais específicas aos prêmios e à parcela do evento, preservando as regras gerais de expiração, idempotência, auditoria e isolamento.

### 25.1 Prêmio monetário (Pix)

- O ganhador realiza o resgate por meio do QR Code público/individual do prêmio.
- Ao acessar o QR Code, o ganhador informa a própria chave Pix e solicita o saque do prêmio.
- O fluxo é eletrônico e não depende de baixa manual pelo Administrador Geral.
- A solicitação deve validar no servidor o ganhador, o resultado do sorteio, a natureza monetária do prêmio, o valor disponível, a chave Pix, o estado do resgate e o prazo de sete dias.
- A transferência deve utilizar o mecanismo de pagamento/transferência aprovado para a plataforma, com confirmação canônica, idempotência, reconciliação e auditoria. Não considerar a solicitação como pagamento concluído.
- Após a expiração, o QR Code e a API devem recusar novas solicitações de saque. Resgates iniciados dentro do prazo devem ter estado persistente e ser reconciliados com segurança, sem permitir saque duplicado.

### 25.2 Prêmio físico

- A entrega do prêmio físico é realizada externamente pelo Administrador Geral, fora da plataforma.
- Na área administrativa, cada prêmio físico pendente terá a ação **Confirmar entrega**.
- Para confirmar a entrega, o Administrador Geral informa somente o **nome da pessoa ganhadora** e confirma a baixa.
- Não exigir CPF, documento, assinatura, chave Pix, conta bancária, comprovante ou qualquer outro dado da pessoa ganhadora.
- O sistema registra automaticamente o prêmio/resultado relacionado, o nome informado, o valor declarado quando aplicável, a data/hora do servidor e o Administrador Geral autenticado que realizou a baixa.
- A baixa é única, transacional, idempotente e auditável. Não permitir confirmação duplicada nem entrega após expiração.

### 25.3 Pagamento externo da parcela do evento (20%)

- A parcela de 20% destinada exclusivamente ao evento é paga externamente, fora da plataforma. Não será feito saque automático nem transferência Pix iniciada pelo responsável do evento.
- O Administrador Geral controla os valores pendentes e registra a baixa somente depois de realizar o pagamento externo.
- A ação administrativa será **Registrar pagamento** e exigirá somente o **nome da pessoa que recebeu o dinheiro**. Não exigir chave Pix, conta bancária, CPF, documento, assinatura ou comprovante.
- O sistema registra automaticamente a ocasião/evento, valor liquidado, nome informado, data/hora do servidor e Administrador Geral autenticado que confirmou.
- A baixa deve ser transacional, idempotente e auditável, sem permitir liquidar duas vezes a mesma parcela.
- A liquidação da parcela da instituição filantrópica é independente do resgate do prêmio, da parcela de 40% destinada aos prêmios e dos 40% da plataforma e do ledger de prestação de contas dos operadores.
- O saldo do evento deve ser apurado a partir das distribuições efetivamente confirmadas, deduzindo somente baixas administrativas efetivamente registradas. Não misturar ocasiões diferentes.

### 25.4 Separação obrigatória dos três fluxos

- Prêmio monetário: ganhador solicita saque por QR Code e chave Pix; pagamento eletrônico confirmado pelo provedor.
- Prêmio físico: Administrador Geral registra a entrega externa por botão e informa o nome da pessoa ganhadora.
- Parcela de 20% do evento: Administrador Geral registra o pagamento externo por botão e informa o nome da pessoa que recebeu.
- Os três fluxos devem possuir estados, registros, serviços e trilhas de auditoria próprios. Uma baixa não pode alterar ou quitar outro fluxo.
- Os dados e operações pertencem exclusivamente ao banco e ao domínio independente de Eventos e Sorteios, conforme a seção 22.
- Nenhuma dessas funcionalidades deve ser considerada operacionalmente habilitada antes de schema, migrations, APIs, interface, segurança, concorrência, expiração e testes de integração estarem implementados e validados.


### 25.5 Expiração automática e reconciliação

- A rotina interna protegida de manutenção consulta o banco isolado de Eventos por meio de `EVENTS_DATABASE_URL`; não utiliza nem mistura a conexão do módulo de benefícios.
- A rotina seleciona em lotes limitados os prêmios cujo estado ainda é `PENDING` e cujo prazo de sete dias já terminou.
- Cada prêmio é bloqueado e atualizado condicionalmente dentro de transação serializável. A mudança para `EXPIRED` e o registro de auditoria são confirmados juntos; execuções repetidas não duplicam a baixa.
- Prêmios com resgate já solicitado (`REDEMPTION_REQUESTED`) não são expirados por essa rotina. Solicitações iniciadas dentro do prazo permanecem sujeitas à consulta canônica e reconciliação do provedor, sem permitir novo pedido ou pagamento duplicado.
- Falhas por registro são reportadas sem interromper o processamento dos demais itens do lote. O endpoint de manutenção continua exigindo o segredo interno.
- A existência da rotina não configura, por si só, sua frequência de execução: o agendamento da infraestrutura deve chamar o endpoint com `ROUND_SCHEDULER_SECRET`. Enquanto essa chamada periódica não estiver configurada e comprovada no ambiente, não declarar a expiração automática como ativa em produção.

## 28. Padronização dos títulos próprios da APE e separação de produtos revendidos

Esta seção registra as decisões aprovadas para a reformulação da apresentação dos produtos próprios da plataforma APE. Ela não altera por si só a natureza jurídica/regulatória de qualquer produto nem habilita fluxos financeiros que estejam desabilitados.

### 28.1 Escopo dos produtos próprios

- A nomenclatura e a apresentação de **Título de Capitalização** serão padronizadas nos produtos próprios da plataforma: Meu Vale Pix, Meu Vale Compra e Eventos e Sorteios.
- A adequação é de apresentação, identificação, consulta e impressão, preservando as regras operacionais e financeiras já definidas para cada módulo.
- A referência visual aprovada é o modelo compacto de impressão térmica definido pelo responsável do produto. A implementação deverá respeitar sua hierarquia visual, proporções, limpeza e legibilidade.
- O QR Code existente de identificação/consulta do título deve ser preservado e impresso com dimensão suficiente para leitura confiável. Ele não se confunde com QR Code Pix de cobrança ou pagamento.
- Não inserir número de portaria, processo, autorização ou referência regulatória até que o responsável forneça os dados corretos e aprove sua inclusão. Não gerar números fictícios.

### 28.2 Padrão do comprovante térmico

- A marca **APE** deve aparecer em tamanho proporcional ao título, com destaque equilibrado, sem dominar o cabeçalho.
- O cabeçalho deve apresentar **TÍTULO DE CAPITALIZAÇÃO PREMIÁVEL** em uma única linha. A expressão **COMPROVANTE DO TÍTULO** foi descartada por ser redundante; o rodapé **“Guarde este comprovante.”** já comunica essa função.
- A identificação operacional deve apresentar **Nº DO GRUPO** no lugar de Nº do título, conforme a decisão para o modelo de impressão aprovado.
- Não imprimir nome de pessoa como portador no modelo compacto; a impressão não deve acrescentar identificação pessoal que não faça parte do padrão aprovado.
- Exibir também o número da sorte quando aplicável ao fluxo e aos dados existentes.
- Manter QR Code grande, centralizado e com margem/silêncio adequados à leitura.
- Manter a orientação **“Guarde este comprovante.”** no rodapé.
- A impressão deve ser compacta, com comprimento de referência aproximado de 8 a 10 cm, condicionado à largura e às capacidades reais da impressora térmica (58 mm ou 80 mm). Evitar conteúdo que provoque linhas desnecessárias, quebras de título ou recibo excessivamente comprido.
- O layout de referência é visual; a impressão real deve usar o código/QR Code válido e os dados efetivos do título, grupo e sorteio. Não imprimir elementos ilustrativos ou valores fictícios.
- A ausência do nome do portador no comprovante é uma decisão de layout solicitada. A forma jurídica de titularidade/portabilidade deve seguir os documentos aplicáveis ao produto e não será declarada ou alterada apenas pelo layout.

### 28.3 Regras financeiras e operacionais preservadas nos produtos próprios

- A divisão comercial aprovada para os produtos próprios permanece: **40% para prêmios, 40% para a plataforma e 20% integralmente para a loja (Pix Prêmio) ou para o evento (Eventos e Sorteios)**.
- Os 20% da loja ou do evento e os 40% da plataforma permanecem regras internas dos produtos próprios da APE. Não são condições dos títulos de terceiros revendidos pela plataforma.
- A regra interna de expiração do direito ao prêmio após sete dias permanece nos produtos próprios, conforme as regras já documentadas para cada fluxo. Esta regra não deve ser aplicada aos títulos de terceiros.
- Esta padronização não autoriza ativar checkout, pagamentos, transferências, distribuição financeira ou emissão paga que ainda estejam desabilitados ou pendentes de implementação e testes.
- Não alterar filas, separação FREE/PAID, grupos, sorteios, regras de elegibilidade, liquidação ou APIs financeiras apenas para adequar a aparência do título. Alterações técnicas de nomenclatura devem preservar os contratos e a integridade existentes, salvo decisão específica posterior.

### 28.4 Revenda independente de títulos Bahia dá Sorte

- A plataforma poderá oferecer, como produto adicional, títulos do **Bahia dá Sorte** revendidos pelo responsável da plataforma após seu cadastro comercial como revendedor.
- Essa revenda é independente dos títulos próprios da APE. Os títulos Bahia dá Sorte conservam emissora, plano, identidade, condições gerais, regras de participação, prêmios, resgate e demais condições próprias do emissor.
- O rateio interno 50/20/30 e a expiração interna de sete dias dos produtos próprios da APE não se aplicam aos títulos Bahia dá Sorte.
- A referência ao Bahia dá Sorte nesta documentação serve apenas para registrar a existência de um produto externo revendível e a separação de seus fluxos. Não implica associação, parceria de emissão, vínculo institucional, autorização para uso de marca além do permitido ao revendedor ou adoção de seu regulamento pelos produtos próprios da APE.
- A integração comercial/técnica da revenda será tratada separadamente, conforme os recursos e condições efetivamente fornecidos ao revendedor, sem misturar registros, QR Codes, regras ou liquidações dos produtos próprios.

### 28.5 Abrangência da adequação

- A nomenclatura, o padrão visual e os textos de apresentação devem ser revisados em todas as interfaces relevantes dos produtos próprios: maquininha/APK, emissão, impressão térmica, consulta pública, telas administrativas, mensagens de API e materiais de suporte.
- A revisão deve identificar os nomes técnicos legados (por exemplo, `EventCoupon` e rotas antigas) e decidir, com análise de impacto e testes, quais precisam ser renomeados. Não realizar substituições textuais globais que alterem contratos, identificadores, estilos ou integrações sem validação.
- A API deve continuar sendo a fonte de verdade para dados e regras de cada produto. A apresentação do título não pode permitir mistura de produtos, filas, grupos, pagamentos, saldos ou resultados.
- Antes de considerar concluída a adequação, executar testes de emissão, idempotência, consulta pública, QR Code, impressão térmica, largura/comprimento, quebra de linhas e isolamento entre os produtos.
- Esta seção complementa as decisões anteriores e prevalece sobre nomenclaturas de interface incompatíveis. Não revoga nem substitui as condições contratuais ou regras específicas já existentes de cada módulo.

### 28.6 Integração de impressão do módulo Eventos e Sorteios no APK

- O APK operacional oferece entradas separadas para Meu Vale Pix e para Eventos e Sorteios. A autenticação de Eventos usa exclusivamente a sessão e os papéis do domínio `events`; o APK não deve conceder ao operador acesso às rotas administrativas.
- A emissão de participação de Eventos continua sendo realizada pela API autenticada e pelo serviço de filas. A impressão é iniciada somente após a resposta bem-sucedida da emissão, usando o código público retornado pelo servidor e o número real do grupo.
- O QR Code do título deve apontar para a rota pública `/eventos/cupom/{publicCode}`. Não reutilizar QR Code Pix, código de cobrança, identificador de pagamento ou QR Code de outro produto.
- O APK possui uma ponte nativa própria `AndroidPrinter.imprimirTituloEventoJson` e um renderizador isolado `EventTitleBitmapGenerator`. O fluxo de Eventos não deve reutilizar o conteúdo visual ou o DTO do cupom Meu Vale Pix nem o recibo de resgate.
- O transporte térmico atual é ESC/POS raster por Bluetooth Classic SPP e está limitado a 384 pontos (perfil de 58 mm). Não declarar suporte a 80 mm até implementar e validar esse perfil.
- A primeira integração técnica ainda é parcial: o renderizador atual usa a identificação textual APE e precisa incorporar o arquivo oficial da logomarca, com proporção e tamanho aprovados, antes de considerar o layout final concluído. A amostra deve ser conferida em papel real quanto a uma linha no cabeçalho, legibilidade do QR Code, comprimento e margens.
- A impressão física não é garantida pelo retorno do socket Bluetooth. O aplicativo deve informar o resultado de transporte sem afirmar que o papel foi efetivamente impresso; em falha durante envio, não repetir automaticamente para evitar duplicidade.
- A integração só será considerada concluída após TypeScript, lint, testes, compilação APK, autenticação real de operador, seleção de impressora, impressão física e leitura do QR Code serem validados. Não publicar APK nem alterar `main` sem autorização.


## 26. Aditivo financeiro e de resgate — decisões de 26/12/2026

As decisões financeiras e de resgate mais recentes estão consolidadas em [docs/APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md](APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md). Esse aditivo prevalece em caso de conflito com este documento.

Para Eventos e Sorteios, ficam reforçados: prêmio monetário resgatado pelo ganhador via QR individual e chave Pix; prêmio físico entregue pela plataforma com baixa do Administrador Geral; mesma regra de resgate para sorteios gratuitos; parcela de 20% paga externamente pela plataforma à instituição beneficiária e baixada administrativamente; parcela de 40% retida pela plataforma; sem carteira de saque do organizador; e expiração global de prêmios não resgatados após sete dias, com destinação à plataforma. Não misturar esses fluxos com a carteira de comissão/mercadoria do lojista do Pix Prêmio.


## 29. Regra definitiva de grupos por evento e modalidade de prêmio

Esta seção complementa a hierarquia e as regras anteriores e prevalece sobre qualquer interpretação incompatível. A modalidade aqui tratada é a **natureza do prêmio** (Prêmio Pix ou Prêmio Mercadoria), não a forma de pagamento da participação (gratuita ou paga).

- Cada evento mantém sua própria operação, sem compartilhar fila ou grupo com outro evento e sem compartilhar a fila global do Pix Prêmio.
- Para cada modalidade de prêmio habilitada no evento, existe um grupo próprio daquele evento/modalidade: um grupo de Prêmio Pix e, quando habilitado, um grupo de Prêmio Mercadoria.
- O grupo de Prêmio Pix de um evento não recebe títulos de Prêmio Mercadoria; o grupo de Prêmio Mercadoria não recebe títulos de Prêmio Pix.
- Cada evento/modalidade forma, fecha e sorteia seu grupo independentemente. Após o fechamento e sorteio, cria automaticamente o próximo grupo daquela mesma modalidade/evento para continuar recebendo títulos.
- Nenhum grupo ou título de um evento pode ser misturado com outro evento. A modalidade do prêmio é persistida no título e no snapshot operacional do grupo.
- A dimensão FREE/PAID continua representando a origem gratuita ou paga da participação. Quando ambas forem permitidas, os controles de isolamento entre participações gratuitas e pagas permanecem obrigatórios; isso não altera a separação de grupos por modalidade de prêmio descrita nesta seção.
- As configurações, contadores, fechamento, sorteio, resultados e histórico devem permanecer isolados por evento e modalidade de prêmio.

A regra do Pix Prêmio é diferente e não deve ser copiada para Eventos: no Pix Prêmio, todas as lojas alimentam uma única fila global e um único grupo ativo que pode conter títulos das duas modalidades de prêmio. A especificação global completa está em [APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md](APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md), seção 12.

