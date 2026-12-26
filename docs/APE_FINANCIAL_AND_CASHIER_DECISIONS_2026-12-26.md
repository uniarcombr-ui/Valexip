# APE — decisões funcionais de financeiro, resgates e maquininha

**Status:** decisões aprovadas pelo produto em 26/12/2026; implementação técnica pendente de execução e validação.  
**Escopo:** Pix Prêmio (lojas), carteira do lojista, APK/maquininha, expiração global e regras de Eventos e Sorteios.

Este documento consolida as decisões mais recentes do usuário e prevalece sobre implementações e textos anteriores que conflitem com elas, especialmente cobrança acumulada de taxas da loja, reivindicação de prêmio abandonado após 30 dias e pagamento direto ao lojista no resgate de mercadoria.

## 1. Rateio comercial

Mantém-se o rateio aprovado: 40% para prêmios, 40% para plataforma e 20% para loja no Pix Prêmio ou instituição/evento beneficiário em Eventos e Sorteios. Cálculos em centavos, half-up nas duas parcelas de 40%, resíduo para o beneficiário e soma exata. Taxas e custos financeiros são suportados pela parcela da plataforma.

## 2. Arrecadação do Pix Prêmio

Todo o dinheiro arrecadado nas vendas ingressa na plataforma. A loja não retém diretamente parte do pagamento da participação.

### 2.1 Consumidor paga via Pix
- Cada título vendido com pagamento Pix tem sua própria cobrança Pix, individual, criada no momento da venda.
- Não agrupar títulos Pix em cobrança posterior para a loja.
- O título/participação só é confirmado depois da confirmação canônica do pagamento pelo provedor (Asaas no fluxo atual), com vínculo inequívoco entre cobrança, intenção e título.
- Webhook, retorno do navegador ou estado informado pelo APK, isoladamente, não confirmam pagamento.
- Exigir idempotência, reconciliação e prevenção de dupla emissão.
- O valor integral da venda entra na plataforma; as parcelas do rateio são contabilizadas separadamente.

### 2.2 Consumidor paga em dinheiro na loja
- O operador registra a venda como recebida em espécie.
- O sistema acumula o montante bruto recebido em dinheiro por grupo.
- Ao finalizar/fechar o grupo, gera uma cobrança Pix ao dono da loja pelo montante bruto integral arrecadado em dinheiro naquele grupo.
- A cobrança não é somente a comissão da plataforma nem o saldo líquido após o rateio.
- O grupo e seus títulos ficam vinculados à cobrança e à prestação de contas; não pode haver cobrança duplicada para o mesmo grupo.
- A comissão da loja é contabilizada na carteira e não é abatida da cobrança do montante bruto.

### 2.3 Separação dos fluxos
Cobrança Pix individual de venda e cobrança Pix do fechamento de grupo são entradas para a plataforma. Saque da carteira é transferência de saída da plataforma para a chave Pix validada do lojista. O antigo StoreBilling acumulado de taxas não substitui nenhum desses dois fluxos.

## 3. Carteira digital do lojista

A carteira é vinculada à loja/conta autenticada, nunca ao aparelho. Deve usar ledger append-only em centavos, saldo derivado dos lançamentos e histórico auditável.

Créditos separados:
- **Comissão da loja:** parcela de 20% de cada título elegível do Pix Prêmio, respeitando confirmação financeira.
- **Mercadoria entregue:** valor correspondente ao prêmio em mercadoria quando o lojista confirma entrega/resgate pela maquininha.

Cada crédito registra origem, título/grupo, tipo, valor, instante, estado e referência idempotente. Não creditar apenas por abrir tela ou ler QR Code.

O lojista pode solicitar pela maquininha um saque Pix conjunto de todo o saldo disponível. O destino é exclusivamente a chave Pix previamente cadastrada e validada da carteira. Reservar saldo atomicamente; impedir concorrência e duplo saque; considerar pago somente após confirmação canônica do provedor. Falhas/estados incertos permanecem reconciliáveis. O histórico mostra créditos por origem, reservas, liberações, transferências pagas/falhas e saldo.

## 4. Prêmio em mercadoria no Pix Prêmio

1. Ganhador apresenta o título na loja de origem.
2. Operador autenticado lê o QR Code.
3. Servidor identifica o prêmio como mercadoria.
4. Maquininha apresenta a ação de resgate/entrega, sem saque em dinheiro ao ganhador.
5. Lojista confirma a operação e entrega a mercadoria correspondente.
6. Confirmação da entrega e crédito do valor correspondente na carteira são uma única operação lógica, transacional e idempotente. Não pode haver crédito sem entrega, duas entregas ou dois créditos para o mesmo título.
7. O valor não é transferido imediatamente para a conta bancária do lojista: entra na carteira e pode ser sacado depois junto com a comissão.
8. A maquininha imprime um único comprovante registrando a entrega ao ganhador e o crédito na carteira. Histórico preserva operação e identificadores.

A chave Pix da loja é usada no saque posterior da carteira, não em transferência automática no instante da entrega.

## 5. Prêmio em dinheiro via Pix

A leitura do QR Code na maquininha informa somente que o título contém prêmio em dinheiro e apresenta informações operacionais mínimas. A maquininha não inicia nem executa o saque do ganhador. O ganhador abre o QR Code no próprio celular, informa sua chave Pix e solicita o pagamento. Conclusão somente após confirmação canônica do provedor. Esse fluxo não se confunde com saque da carteira do lojista.

## 6. Interface do APK/maquininha

Tela operacional principal com somente dois botões:
- **Emitir via dinheiro**
- **Emitir via Pix**

Menu/área financeira com carteira digital, saldo de comissão, saldo de créditos de mercadorias entregues, histórico e ação para sacar o saldo disponível via Pix.

A leitura do QR Code varia conforme o prêmio:
- Monetário: informar que há prêmio em dinheiro e orientar o ganhador a usar o próprio celular.
- Mercadoria: apresentar ação de entrega/resgate, confirmar entrega, creditar carteira e imprimir um único comprovante.

A interface não substitui autorização e validação no servidor. Usuário e saldo pertencem à conta/loja, não ao hardware. A adequação deve remover opções redundantes sem expor funções administrativas fora do fluxo operacional.

## 7. Prêmios não resgatados: expiração global em sete dias

Todos os prêmios não resgatados de Pix Prêmio e Eventos e Sorteios expiram definitivamente após sete dias, conforme o marco temporal definido para cada prêmio/título. Após expiração, ganhador, loja e evento não podem solicitar, entregar, sacar ou reivindicar o prêmio. O valor é destinado à plataforma e gera lançamento rastreável no cofre/carteira APE. Revoga-se a regra antiga de 30 dias que permitia à loja reivindicar prêmio abandonado.

Preservar histórico de título, grupo/ocasião, ganhador e movimentos financeiros. Corridas entre resgate e expiração devem ser serializadas: solicitação válida dentro do prazo mantém estado e é reconciliada; nunca pagar duas vezes. Não declarar rotina automática ativa em produção sem comprovar agendamento real na infraestrutura.

## 8. Eventos e Sorteios

Os fluxos de Eventos permanecem separados da carteira do lojista:
- Prêmio monetário: ganhador lê QR individual, informa sua chave Pix e solicita pagamento.
- Prêmio físico: plataforma providencia entrega; Administrador Geral registra baixa com nome do ganhador, valor quando aplicável, data/hora e administrador autenticado.
- Sorteios gratuitos usam os mesmos fluxos de resgate conforme a natureza do prêmio.
- Parcela de 20%: plataforma paga externamente a instituição beneficiária; depois do pagamento externo, Administrador Geral registra baixa com nome de quem recebeu, valor, beneficiário/ocasião, data/hora e responsável.
- Não existe carteira de saque do organizador/evento.
- Parcela de 40% da plataforma permanece na plataforma.
- Prêmios abandonados seguem a expiração global de sete dias e passam ao cofre/carteira da plataforma.

## 9. Requisitos técnicos

- Valores em centavos inteiros; nunca usar ponto flutuante para cálculo financeiro.
- Ledger imutável com origem, chave idempotente, ator, timestamps e metadados de reconciliação.
- Transações/locks em confirmação de venda, fechamento de grupo, entrega, reserva de saque e expiração.
- Persistir tentativa antes da chamada externa; usar referência idempotente; reconciliar estados ambíguos; confirmar apenas por retorno canônico validado do provedor.
- Não marcar pagamento, entrega, crédito ou saque como concluído antes da confirmação correspondente.
- Migrations aditivas; preservar dados históricos e não reinterpretar cobranças já pagas.
- Testar idempotência, concorrência, expiração, reconciliação, centavos, vínculo título/grupo e isolamento por loja.
- APK é cliente; nunca fonte de verdade financeira.

## 10. Divergências técnicas já identificadas na branch consultada

Branch: feature/multiplos-grupos-filas-independentes-2026-12. Commit consultado: abdd0f8ab7ba1c59f99b70e461fa16be39d85790.

- create-store-billing.ts agrega platformFeeCents de vários cupons e gera cobrança acumulada por loja; precisa ser substituído pelos dois fluxos da seção 2.
- issue-coupon.ts emite título sem intenção de venda Pix individual e sem confirmação de pagamento do consumidor associada.
- /api/cashier/coupons aceita somente valor e idempotência; não distingue dinheiro de Pix.
- cashier-coupon-form.tsx tem uma única emissão, sem os dois modos.
- cashier-coupon-lookup.tsx informa que a maquininha não realiza resgate; não integra confirmação de entrega à carteira.
- start-coupon-pix-payout.ts ainda contém STORE_EXPIRED_CLAIM e transferência de prêmio de mercadoria diretamente para a chave Pix da loja; ambos conflitam com esta especificação.
- StoreBilling atual representa cobrança acumulada de taxas; não representa cobrança bruta de dinheiro por grupo nem cobrança individual Pix por título.
- Interface de loja ainda expõe cobrança acumulada e “Prêmios da loja”; deve ser reestruturada para carteira e saque conjunto.
- MainActivity.kt hospeda a aplicação web em WebView; a maior parte da interface operacional está nas telas web e nos contratos de API, não apenas no código Android nativo.

Esta lista é diagnóstico inicial, não declaração de implementação. Cada mudança exige migration, testes e validação ponta a ponta.


## 11. Modalidades de premiação pré-cadastradas por loja

A modalidade de prêmio do Pix Prêmio é definida previamente no cadastro/configuração da loja, e não escolhida aleatoriamente durante a emissão.

- A loja pode se cadastrar para operar **Prêmio Pix**, **Prêmio Mercadoria** ou ambas as modalidades.
- Quando a loja opera as duas modalidades, cada uma deve ser habilitada e mantida como configuração individual e explícita. O cadastro de uma não habilita implicitamente a outra.
- Uma loja que trabalha somente com mercadorias, por exemplo, deve estar habilitada somente para Prêmio Mercadoria; uma loja que também deseja oferecer prêmios em dinheiro deve possuir também a configuração específica de Prêmio Pix.
- A maquininha/APK deve apresentar ações separadas e inequívocas para **emitir Prêmio Pix** e **emitir Prêmio Mercadoria**. O operador escolhe a modalidade em cada emissão.
- Cada título deve persistir um snapshot da modalidade escolhida, ligado à loja e ao grupo/lote. O servidor valida que a loja está habilitada para aquela modalidade antes de emitir; não confiar apenas no botão ou nos dados enviados pelo APK.
- É proibido misturar as modalidades no mesmo fluxo de emissão, alternar automaticamente ou sortear a natureza do prêmio. A modalidade escolhida determina a regra de premiação e o respectivo fluxo de resgate.
- A interface futura deve manter uma única aplicação/maquininha, mas oferecer as duas modalidades separadamente, respeitando os cadastros e permissões da loja.
- Mudanças posteriores no cadastro da loja não podem alterar retroativamente a modalidade dos títulos já emitidos; esses títulos preservam o snapshot original.

Antes da implementação, auditar o cadastro atual da loja, o modelo de dados dos títulos/lotes e a emissão existente para identificar se essa separação já está parcialmente implementada. Reaproveitar o que estiver correto e criar apenas os campos, migrations, validações e telas que estiverem faltando, sem duplicar configurações nem quebrar lojas existentes.


## 12. Arquitetura definitiva de filas e grupos — Pix Prêmio e Eventos

Esta seção registra a decisão funcional consolidada em 26/12/2026 e prevalece sobre qualquer trecho anterior deste ou de outro documento que descreva filas ou grupos de forma incompatível. A plataforma está sendo criada do zero: não há títulos nem histórico legado a classificar ou preservar para esta modelagem.

### 12.1 Pix Prêmio: uma fila global e um único grupo ativo para todas as lojas

- Existe **uma única fila global de Pix Prêmio para toda a plataforma APE**, compartilhada por todas as lojas vinculadas, independentemente de haver uma, dez ou centenas de lojas cadastradas.
- Não existe fila individual por loja, fila por modalidade de prêmio ou fila separada por operador/aparelho.
- Todas as emissões elegíveis de todas as lojas alimentam a mesma fila e o mesmo grupo em formação.
- Existe **um único grupo ativo em formação por vez** em todo o Pix Prêmio. Nunca podem existir dois grupos de Pix Prêmio simultaneamente em formação.
- O grupo pode conter títulos das duas modalidades de prêmio: **Prêmio Pix** e **Prêmio Mercadoria**. A modalidade é atributo obrigatório e individual de cada título; ela não cria outra fila nem outro grupo.
- A loja só pode emitir modalidade previamente habilitada em seu cadastro. Se ambas estiverem habilitadas, a maquininha oferece escolhas explícitas e separadas para a emissão de cada modalidade. A escolha determina o tipo de prêmio do título, não a fila/grupo de destino.
- O servidor vincula cada título ao único grupo ativo, preservando loja de origem, operador, modalidade do prêmio e demais snapshots necessários. A modalidade de um título não pode ser alterada depois da emissão.
- Ao atingir a condição de fechamento configurada, o grupo é fechado e sorteado. Na mesma operação transacional e serializada, o sistema cria automaticamente o próximo grupo, que passa a receber as emissões de todas as lojas. O ciclo continua continuamente.
- A abertura do grupo seguinte não depende de qual loja emitiu o último título nem da modalidade do último título.
- A configuração de tamanho do grupo e quantidade de ganhadores é global para o Pix Prêmio, não individual por loja nem por modalidade de prêmio. Alterações de configuração respeitam o snapshot do grupo já em formação e passam a valer no grupo seguinte.
- A concorrência de emissão e fechamento deve garantir que cada título pertença a exatamente um grupo, que não haja perda ou duplicidade de posições e que nunca haja dois grupos ativos globais.

### 12.2 Eventos e Sorteios: grupos por evento e modalidade de prêmio

- Eventos e Sorteios não compartilha a fila global do Pix Prêmio.
- Cada evento possui operação independente dos demais eventos.
- Dentro de cada evento, existe um grupo próprio para cada modalidade de prêmio habilitada/configurada naquele evento: um grupo de **Prêmio Pix** e, quando habilitado, um grupo de **Prêmio Mercadoria**.
- As modalidades de prêmio de um mesmo evento não compartilham grupo entre si. Eventos diferentes também nunca compartilham fila ou grupo.
- A formação, fechamento, sorteio e abertura automática do próximo grupo são controlados independentemente para cada par evento/modalidade de prêmio, respeitando a configuração e o ciclo daquele evento.
- As regras de origem da participação (gratuita ou paga) continuam sendo uma dimensão distinta da modalidade do prêmio. Não confundir pagamento/entrada da participação com a natureza do prêmio. As regras já existentes de isolamento entre participações gratuitas e pagas permanecem aplicáveis, sem transformar o Pix Prêmio em filas por modalidade.
- Os fluxos financeiros e de resgate de Eventos continuam separados da carteira do lojista do Pix Prêmio.

### 12.3 Dimensões que não podem ser confundidas

1. **Forma de pagamento da participação:** dinheiro ou Pix. Define como a venda/entrada é recebida e conciliada.
2. **Modalidade do prêmio:** Prêmio Pix ou Prêmio Mercadoria. Define como o prêmio será resgatado/entregue.
3. **Origem da participação em Eventos:** gratuita ou paga. É uma dimensão própria do módulo Eventos e não equivale à modalidade do prêmio.

A modalidade do prêmio deve ser persistida no título e utilizada para autorizar o fluxo correto de premiação/resgate. No Pix Prêmio, ela jamais deve particionar a fila global ou criar grupos paralelos.

### 12.4 Requisitos de implementação e testes

- Remover do desenho de Pix Prêmio qualquer requisito de fila global por modalidade, fila por loja ou configuração de grupo por modalidade.
- Reaproveitar uma única identidade de fila global e um único grupo ativo global no Pix Prêmio; não criar identificadores como `global:PIX` e `global:GOODS`.
- Persistir a modalidade em cada título e validar no servidor a habilitação da loja antes da emissão.
- Garantir que o fechamento/sorteio/abertura do próximo grupo seja atômico e que todas as lojas continuem na mesma sequência global.
- Para Eventos, manter isolamento por evento e por modalidade de prêmio, sem compartilhar grupos entre eventos ou modalidades.
- Criar testes concorrentes que emitam títulos de lojas diferentes e modalidades diferentes no mesmo grupo global; testar fechamento e criação automática do próximo grupo; provar que nunca há dois grupos Pix Prêmio ativos.
- Criar testes de isolamento de Eventos provando que cada evento/modalidade opera em seu próprio grupo e que a origem gratuita/paga não é confundida com Prêmio Pix/Mercadoria.

