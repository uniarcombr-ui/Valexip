# Especificação funcional — Pix Prêmio (documento legado atualizado)

> **Atenção:** este documento contém decisões históricas de 29/11/2026 e não é mais a fonte completa das regras financeiras atuais. Para as decisões aprovadas em 26/12/2026 sobre cobrança Pix individual por título, cobrança de dinheiro por grupo, carteira do lojista, resgate de mercadoria, saque conjunto e expiração, prevalece [APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md](APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md). Não implementar regras deste arquivo que contrariem o aditivo.

# Especificação funcional vigente — Meu Vale Pix

> **Documento operacional atual — 29/11/2026.** Esta especificação substitui decisões anteriores de fila única ou exclusivamente por loja. O texto anterior permanece em [arquivo histórico](archive/IDEIAS_PLATAFORMA_BENEFICIOS_HISTORICO.md).

## 1. Objetivo

O Meu Vale Pix é uma plataforma de benefícios promocionais. A loja informa o valor integral da compra, emite um cupom individual com QR Code e entrega o comprovante ao consumidor. O consumidor consulta o cupom publicamente, sem cadastro.

## 2. Áreas e responsabilidades

| Área | Perfil | Responsabilidades |
|---|---|---|
| Administrador Geral | ADMIN | Cadastrar e administrar lojas; escolher modalidade; configurar comissão por loja; configurar a regra global dos lotes compartilhados; definir regras dos lotes individuais; consultar e auditar a plataforma |
| Administrador da Loja | STORE_ADMIN | Administrar acessos operacionais, maquininhas, chave Pix, cobranças e histórico da própria loja |
| Maquininha | CASHIER | Registrar compras, emitir/imprimir cupons, ler QR Code e iniciar o resgate autorizado |
| Consumidor | Público | Consultar cupom e resultado pelo QR Code, sem conta |

## 3. Regras econômicas

O Administrador Geral pode alterar as configurações a qualquer momento, com validação no servidor e auditoria:

- Comissão da plataforma: percentual único por loja, de 0,01% a 100%, aplicado a todas as compras daquela loja a partir de R$ 1,00.
- Modalidade de sorteio da loja: individual ou compartilhada.
- Lote individual: tamanho e quantidade de ganhadores configurados por loja.
- Lote compartilhado: tamanho e quantidade de ganhadores definidos uma única vez em uma tela própria do Administrador Geral, para todas as lojas participantes.
- Limite de cupons com saldo positivo pendente de cobrança por ciclo, configurado por loja.

Não há valor mínimo configurável por loja nem limite máximo de compra. A comissão registrada em cada cupom compõe integralmente a base do rateio. Todo o total das comissões do lote é dividido em partes iguais entre a banca e os ganhadores sorteados. A parcela da plataforma nessa regra é zero. O valor de compra não é usado para calcular o prêmio.

### Quando as alterações passam a valer

- Comissão: somente cupons emitidos depois da alteração usam a nova taxa; cupons existentes preservam seu snapshot.
- Modalidade: somente novas emissões seguem a modalidade nova. Cupons já emitidos e lotes abertos não são movidos.
- Tamanho do lote e quantidade de ganhadores: a alteração vale para o próximo lote criado naquela fila. O lote aberto mantém seu snapshot imutável.
- A configuração compartilhada é global e afeta somente o próximo lote compartilhado; não existe tamanho de lote ou número de ganhadores compartilhados no cadastro individual da loja.
- Alterações são auditadas com valores anteriores e novos, autor e data.

## 4. Modalidades e formação dos lotes

No cadastro da loja, o Administrador Geral registra a escolha confirmada pelo proprietário:

### 4.1 Sorteio individual da loja

- Cada loja possui uma fila exclusiva.
- Somente cupons emitidos por aquela loja entram nos lotes dela.
- O tamanho do lote e a quantidade de ganhadores são definidos no cadastro/edição da própria loja pelo Administrador Geral.
- O Administrador Geral pode alterar essas duas configurações quando quiser; a mudança vale a partir do próximo lote daquela loja.

### 4.2 Sorteio geral compartilhado

- A loja participa exclusivamente da fila geral compartilhada.
- Seus cupons são misturados aos cupons de todas as outras lojas que escolheram a modalidade compartilhada.
- Não há fechamento de lote por loja e não se configuram tamanho ou ganhadores compartilhados no cadastro da loja.
- O tamanho do lote e a quantidade de ganhadores são definidos livremente pelo Administrador Geral em uma tela separada de configuração global. Esses valores não podem ficar fixados no código.
- A emissão compartilhada deve recuperar e adaptar a implementação histórica da fila global existente no commit `72afbe65510eed72a88dc60407cee1f696c45ca1`, preservando reserva atômica de vagas, fechamento, sorteio e criação do lote seguinte.
- Se a regra global ainda não tiver sido configurada pelo Administrador Geral, a emissão compartilhada deve ser recusada com mensagem operacional clara; o servidor não deve inventar ou assumir tamanho/ganhadores.

### 4.3 Regras comuns aos dois modelos

- Cupons individuais nunca entram em lotes compartilhados; cupons compartilhados nunca entram em lotes individuais.
- Cada cupom preserva a loja de origem, operador, valor de compra, comissão e grupo/modalidade no momento da emissão.
- Todas as maquininhas da mesma loja usam a modalidade atual da loja.
- A mudança de modalidade não move cupons emitidos nem altera lotes em andamento.
- O fechamento e o sorteio são transacionais e serializados por fila. Filas individuais independentes não devem bloquear umas às outras.
- O servidor escolhe a quantidade configurada de ganhadores, sem repetir cupom, e grava o resultado e o snapshot da regra.

## 5. Cálculo do prêmio — regra idêntica nos dois modelos

1. O sistema soma as comissões registradas nos cupons do lote, usando o valor já calculado e congelado em cada cupom.
2. Destina 100% desse total ao fundo de rateio, sem retenção prévia de uma parcela pela plataforma.
3. A banca é uma parcela reservada e garantida. Não é cupom, não concorre e nunca entra na lista do sorteio.
4. O fundo é dividido em partes iguais entre a banca e todos os ganhadores sorteados.
5. Cada ganhador recebe o mesmo valor em centavos inteiros. A banca recebe a mesma parcela-base e todos os centavos restantes da divisão.

`valorIndividual = floor(fundoPremiacao / (ganhadoresSorteados + 1))`

`reservaBanca = fundoPremiacao - (valorIndividual × ganhadoresSorteados)`

O `+1` representa a banca reservada, não um concorrente. A seleção aleatória continua escolhendo exclusivamente cupons válidos, sem repetição.

Exemplo: fundo de R$ 100,02 e dois ganhadores sorteados: cada ganhador recebe R$ 33,34; a banca recebe R$ 33,34. Qualquer resíduo de divisão inteira fica com a banca, sem alterar o valor pago aos ganhadores.

A parcela da plataforma nessa regra é zero. O lote grava um snapshot imutável do total de comissões, fundo integral, parcela zero da plataforma, reserva da banca, prêmio individual e versão da regra. A antiga média dos valores de compra e qualquer multiplicador deixam de participar do cálculo.

**Observação de caixa:** a comissão usada na fórmula é a comissão registrada nos cupons. Como a cobrança da loja ocorre em fluxo separado, esse valor pode ainda estar pendente de recebimento. A plataforma precisa manter liquidez para cumprir os prêmios enquanto houver cobranças pendentes; comissão contabilizada não deve ser confundida com dinheiro já conciliado.

Para fechar um lote, o fundo precisa comportar pelo menos R$ 0,01 para cada destinatário (banca + ganhadores sorteados). Se não atingir esse mínimo, a transação não fecha o lote nem emite o último cupom; o Administrador Geral deve revisar a configuração antes de uma nova tentativa. O sistema não cria ganhadores com prêmio zero.


## 6. Maquininha e resgate

- O consumidor comparece à loja de origem do cupom premiado.
- A maquininha autorizada daquela loja valida o cupom e inicia o fluxo de resgate.
- A loja é o ponto de atendimento e validação, não a pagadora do prêmio.
- As opções operacionais existentes são saque para a loja ou saque para o cliente, conforme o fluxo Pix autorizado.
- O saque só é considerado concluído após confirmação definitiva do provedor.
- A impressão do cupom e a impressão do comprovante de pagamento são operações distintas.

## 7. Administrador Geral

O painel geral deve oferecer:

- Cadastro, edição, ativação e bloqueio de lojas.
- Escolha da modalidade individual/compartilhada no cadastro e edição.
- Para lojas individuais: edição do tamanho do lote e da quantidade de ganhadores.
- Para a fila compartilhada: tela global separada para definir e alterar tamanho do lote e quantidade de ganhadores.
- Edição da comissão e do limite financeiro de cada loja.
- Consulta global de cupons, lotes, ganhadores, resgates, cobranças e pagamentos.
- Auditoria de toda alteração administrativa.

A configuração global compartilhada não deve ser replicada nem individualizada no cadastro das lojas participantes.

## 8. Cobranças e pagamentos

Cobrança da loja e pagamento de prêmio são fluxos financeiros separados. A comissão de cada cupom é cobrada da respectiva loja. O prêmio é custeado integralmente pela plataforma. Alterações de comissão não recalculam cupons existentes. Transferências Pix só são baixadas após confirmação confiável do provedor e não podem ser repetidas às cegas em estado incerto.

## 9. Prazo de resgate

O prazo de resgate é de 30 dias corridos após a conclusão do lote. O cliente procura a loja de origem, que valida o cupom pela maquininha. A plataforma continua responsável pelo custeio do prêmio. A expiração e qualquer destinação posterior devem ser auditáveis, sem transferir à loja a obrigação de financiar o prêmio.

## 10. Segurança e manutenção

- A emissão é idempotente.
- A concorrência é serializada por fila.
- APIs validam papel, sessão, loja, origem e propriedade dos registros.
- Snapshots de lote, valor de compra e comissão são imutáveis após emissão/abertura.
- Não executar deploy, migrações em produção, transferências reais ou geração de APK sem autorização expressa.
- Documentos do produto numérico anterior são históricos e não orientam funcionalidades atuais.


---

# Aditivo de decisões — fusão da plataforma APC (11/12/2026)

> **Este aditivo registra as decisões mais recentes e específicas para a plataforma unificada APC, que reunirá Meu Vale Pix e Meu Vale Compras.** Em caso de conflito entre este aditivo e regras anteriores deste documento, prevalecem as decisões deste aditivo para a arquitetura e o funcionamento da plataforma unificada. Os pontos numéricos ainda não decididos permanecem em aberto e não podem ser presumidos pela implementação.

## 11. Direção da fusão e arquitetura unificada

1. A APC será a plataforma central, com um único domínio, um único repositório/monorepo, uma aplicação principal de servidor e uma base de dados central.
2. Meu Vale Pix e Meu Vale Compras serão produtos/módulos da mesma plataforma. A unificação da infraestrutura não elimina as diferenças funcionais entre os produtos.
3. A formação de grupos, a fila de participação e o mecanismo de sorteio serão centralizados e compartilhados pela plataforma, conforme as regras globais definidas neste aditivo.
4. Os fluxos de premiação e resgate continuam separados por produto. O servidor deve identificar o produto associado ao cupom/QR Code e aplicar exclusivamente o fluxo autorizado para aquele produto.
5. A integração financeira com a Asaas será centralizada, reaproveitando a conta, a API, as credenciais, as variáveis de ambiente e os webhooks já utilizados pelo Meu Vale Pix. O Meu Vale Compras será adaptado para utilizar essa integração compartilhada. Não criar uma segunda configuração independente nem alterar as variáveis existentes do servidor sem necessidade e autorização.
6. A plataforma utilizará um único APK/maquininha, com identificação do produto pelo QR Code e validação obrigatória no servidor. A identificação visual ou o conteúdo do QR Code não substituem a autorização do servidor.

## 12. Fila global, cupons e formação dos grupos

1. Haverá uma sequência global e contínua de cupons/participações, sem filas independentes por estabelecimento e sem reinício ou saltos de sequência entre lojas.
2. Os cupons válidos emitidos pelas lojas participantes serão encaminhados à fila global para formação dos grupos e participação no sorteio, respeitando a identificação e a rastreabilidade da loja de origem.
3. Nenhum cupom emitido poderá ser apagado, duplicado, transferido para outro grupo, ignorado ou excluído do sorteio por conveniência operacional.
4. A quantidade configurada para o grupo é uma meta de fechamento. Não é um limite que autorize descartar, rejeitar ou deixar de considerar cupons emitidos.
5. A participação e o fechamento devem considerar a quantidade real de cupons efetivamente vinculados ao grupo no banco de dados, e não apenas um contador de fila, cache ou indicador visual.
6. O tamanho de um grupo já criado é imutável. Se o Administrador Geral alterar a quantidade configurada, a nova quantidade será aplicada somente ao próximo grupo criado. O grupo em andamento conserva a quantidade e as regras com as quais foi iniciado e será fechado conforme sua própria configuração.
7. A emissão concorrente deve reservar vagas e vincular cupons de forma segura, sem permitir que duas operações ocupem indevidamente a mesma posição ou provoquem perda/duplicidade de cupom.
8. O fechamento do grupo, a apuração do valor do prêmio conforme a regra financeira que vier a ser aprovada, a seleção e gravação dos ganhadores e a abertura do grupo seguinte devem ocorrer atomicamente na mesma transação. Se qualquer etapa falhar, a operação inteira deve ser revertida, sem grupo parcialmente fechado ou sequência inconsistente.
9. A seleção dos ganhadores deve usar os cupons válidos realmente vinculados ao grupo, sem repetição de cupom, com resultado persistido e auditável.
10. A fila deve suportar alterações futuras na quantidade configurada de cupons por grupo sem exigir congelamento do sistema ou perda de cupons. A mudança de configuração não altera retroativamente grupos já criados.

## 13. Emissão, cobrança e validade dos cupons

1. O cupom é gerado e impresso pela maquininha no momento do registro da operação, e sua validade e participação na fila/sorteio não dependem de a loja já ter quitado a cobrança correspondente.
2. Todo cupom emitido pela maquininha deve ser considerado válido e encaminhado à fila global para formação de grupo e sorteio, mesmo quando o pagamento da loja à plataforma ainda estiver pendente.
3. A dívida da loja decorrente dos cupons emitidos deve ser registrada separadamente e permanecer rastreável. O Administrador Geral poderá gerar a cobrança Pix correspondente à loja.
4. O limite de cupons com cobrança pendente será configurável individualmente por loja na área do Administrador Geral. A configuração poderá ser ajustada conforme a operação. Esse controle financeiro não pode invalidar cupons já emitidos nem retirar sua participação no sorteio.
5. O sistema deve distinguir claramente: emissão/validade do cupom, participação no grupo/sorteio, dívida ou cobrança da loja, comissão e liquidação financeira. Esses estados não podem ser tratados como se fossem a mesma coisa.
6. Webhooks e confirmações financeiras devem ser processados com idempotência e proteção contra duplicidade. Uma notificação repetida não pode duplicar cobrança, baixa, crédito ou resgate.

## 14. Identificação do produto e regras de resgate

O QR Code deve permitir ao servidor identificar se o cupom pertence ao Meu Vale Pix ou ao Meu Vale Compras. A autorização e o fluxo de resgate devem ser determinados no servidor, nunca apenas pela interface do APK.

### 14.1 Meu Vale Pix

- O ganhador consulta o resultado e realiza o recebimento do prêmio pelo próprio celular, utilizando sua chave Pix.
- A maquininha não deve executar o saque do prêmio do Meu Vale Pix.
- O fluxo deve respeitar as validações e confirmações de segurança do provedor antes de considerar a transferência concluída.

### 14.2 Meu Vale Compras

- O prêmio é um vale-compras, e não um saque Pix livre pelo ganhador.
- O ganhador apresenta o QR Code na loja participante.
- A maquininha autorizada da loja lê o QR Code e inicia o resgate do vale-compras, com crédito/transferência para a conta do estabelecimento conforme o fluxo financeiro aprovado.
- A loja entrega a mercadoria correspondente ao vale-compras. O servidor deve validar o prêmio, o estabelecimento autorizado, o valor e o estado do resgate, impedindo reutilização do mesmo prêmio ou resgate em loja não autorizada.
- Quando o fluxo envolver transferência Pix para a chave previamente cadastrada da loja, a conclusão deve depender das confirmações e dos comprovantes exigidos pelo processo, incluindo os dois comprovantes definidos para finalizar a entrega.

## 15. Segurança, auditoria e integridade

1. Toda emissão deve ser idempotente e possuir identificador único, vínculo com a loja, maquininha/operador, produto e grupo correspondente.
2. A API deve validar no servidor a origem, a loja, o produto, a autorização da maquininha, a propriedade do cupom e o estado atual do prêmio antes de permitir qualquer resgate.
3. Um QR Code não pode autorizar um fluxo de produto diferente daquele registrado para o cupom.
4. Cupons, grupos, resultados, cobranças, comissões e resgates devem manter trilha de auditoria. Não permitir exclusão ou alteração silenciosa de registros que comprometa a sequência ou a apuração.
5. Falhas, timeouts ou respostas incertas do provedor não podem gerar repetição cega de transferências. A operação deve ser reconciliada e confirmada antes de nova tentativa.

## 16. Parâmetros ainda não decididos — não presumir

Os seguintes parâmetros comerciais e numéricos **não foram definidos** e deverão ser decididos expressamente antes de serem fixados em regras, telas, cálculos ou código:

- Quantidade de participantes/cupons por grupo.
- Valor de participação ou valor cobrado por cupom.
- Percentuais, valores e forma definitiva de comissão/distribuição entre plataforma, loja e premiação.
- Qualquer valor final de prêmio ou fórmula financeira que dependa dos parâmetros acima.

Até que haja decisão expressa, esses itens devem permanecer configuráveis ou pendentes, sem valores padrão inventados, sem hardcode e sem reutilizar automaticamente percentuais, quantidades ou preços de regras antigas. As regras operacionais de fila, integridade, validade, agrupamento, identificação de produto e resgate deste aditivo já são decisões vigentes e não dependem da definição desses números.


---

# Aditivo de prevalência — fila global única e modalidade do prêmio (26/12/2026)

Este aditivo corrige e substitui, para a arquitetura vigente do Pix Prêmio, as descrições anteriores deste documento sobre filas individuais por loja e modalidades de sorteio individual/compartilhado. Este arquivo contém conteúdo histórico; em caso de conflito, prevalece a seção 12 de [APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md](APE_FINANCIAL_AND_CASHIER_DECISIONS_2026-12-26.md).

- Todas as lojas vinculadas à APE alimentam **uma única fila global do Pix Prêmio**.
- Existe somente **um grupo global ativo em formação por vez**, compartilhado por todas as lojas.
- O mesmo grupo pode conter títulos de Prêmio Pix e Prêmio Mercadoria. Cada título registra sua modalidade, mas a modalidade não cria fila nem grupo separado.
- Ao completar/fechar e sortear o grupo, o sistema cria automaticamente o próximo grupo global, que recebe as emissões de todas as lojas. Nunca existem dois grupos Pix Prêmio simultaneamente em formação.
- O cadastro da loja habilita Prêmio Pix, Prêmio Mercadoria ou ambos. A maquininha oferece a escolha explícita da modalidade habilitada, e o servidor valida e grava essa modalidade no título.
- Não existem filas individuais por loja nem filas/grupos separados por modalidade no Pix Prêmio.
- Eventos e Sorteios seguem regra distinta: cada evento possui grupo independente para cada modalidade de prêmio habilitada, sem compartilhamento entre eventos ou modalidades. Consultar o documento financeiro, seção 12, e o documento [EVENTS_PRIZES_INDEPENDENT_QUEUES_DESIGN.md](EVENTS_PRIZES_INDEPENDENT_QUEUES_DESIGN.md), seção 29.

Não implementar as seções históricas deste arquivo quando divergirem deste aditivo ou dos documentos vigentes de decisões da APE.
