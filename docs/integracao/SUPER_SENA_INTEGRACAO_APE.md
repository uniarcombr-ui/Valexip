# Integração do Super Sena à APE

**Status:** Fase 2 em andamento — núcleo numérico isolado implementado; bilhete único de R$ 5,00 e rateio fixo de cinco parcelas de R$ 1,00 especificados. Testes escritos, ainda sem execução confirmada.

## Registro de execução — 27/12/2026

Foi transportado para a APE, sob namespace próprio, o primeiro núcleo puro do Super Sena:
- regras e multiplicadores versionados;
- snapshot de regras;
- preço fixo de R$ 5,00 por bilhete;
- rateio fixo de 100 centavos para cada uma das cinco categorias, sem cálculo de sobra;
- multiplicadores padrão atualizados: Dezena 10×, Centena 100×, Milhar 1.000×, Quina 10.000× e Sena 100.000×;
- leitura compatível de snapshots v3 para preservar os multiplicadores históricos (20×, 200×, 2.000×, 20.000× e 200.000×);
- normalização de palpites de seis algarismos;
- sorteio criptograficamente seguro de seis algarismos;
- cálculo da premiação pela categoria de maior precisão, sem acumular faixas.

Arquivos implementados em `src/domain/super-sena/` e `src/modules/super-sena/`, acompanhados de testes unitários derivados dos testes de caracterização da origem.

**Limite de validação:** os testes foram adicionados ao repositório, mas não há execução de CI/ambiente local confirmada nesta etapa. Nenhuma migração, rota, tela, pagamento real, importação de dados ou deploy foi realizado.

**Ponto de atenção para a próxima etapa:** revisar o histórico de migrations numéricas da APE contra o schema Prisma atual. As migrations antigas de fundação registram formatos de cinco algarismos e colunas de rateio que não correspondem ao modelo atual de seis algarismos e cinco categorias. Não alterar banco até concluir essa reconciliação e definir estratégia segura de evolução.

**Status:** planejamento arquitetural e especificação de integração.  
**Produto de origem:** `loteriasupersena/Site-Super-Sena`, branch `main`.  
**Repositório de destino:** `uniarcombr-ui/Valexip`.  
**Branch de trabalho:** `feature/integracao-super-sena-documentacao`.

## 1. Objetivo e limites

Incorporar o Super Sena como terceiro produto da APE, ao lado de Pix Prêmio (incluindo Meu Vale Pix e Meu Vale Compra) e Eventos/Sorteios, mantendo os três produtos na experiência unificada da APE.

Esta documentação define como a integração deverá ser feita. Ela não autoriza uma reescrita do Super Sena, uma alteração imediata dos fluxos existentes da APE ou uma migração de dados de produção.

O repositório original do Super Sena é público e será tratado como fonte de leitura. Seu código, banco, produção e branch `main` não serão alterados por esta integração.

## 2. Princípios obrigatórios

1. **Preservar o comportamento do Super Sena:** regras de aposta, apuração, premiação, rodadas, recibos e operações de cambista devem ser transportadas com testes e snapshots compatíveis.
2. **Isolamento de domínio:** Super Sena não reutiliza fila de cupons, grupos, prêmios ou regras de rateio do Pix Prêmio/Eventos.
3. **Não misturar regras financeiras:** a distribuição 40/40/20 da APE não deve ser aplicada automaticamente às apostas do Super Sena. O modelo econômico do Super Sena precisa ser mapeado e aprovado separadamente.
4. **Integração progressiva:** primeiro integrar experiência, autenticação e fronteiras de serviço; depois decidir compartilhamento de dados e financeiro.
5. **Sem migração implícita:** não importar usuários, apostas, vendas, rodadas, resultados, prêmios, saldos ou comissões do banco do Super Sena. Qualquer migração futura exige plano, reconciliação e autorização próprios.
6. **Sem regressão:** não alterar comportamento dos módulos APE existentes para acomodar o novo produto.
7. **Uma única fonte por responsabilidade:** não criar scheduler, webhook, carteira, apurador ou máquina de estados duplicados dentro da APE sem provar que o serviço existente não atende ao domínio.
8. **Segredos e produção:** nenhuma credencial, banco de produção, webhook real, DNS ou deploy será alterado nesta etapa documental.

## 3. Produto Super Sena — regras aprovadas para a APE

### 3.1 Números e sorteio

- Cada palpite é uma sequência textual de exatamente seis algarismos, de `000000` a `999999`.
- Zeros à esquerda são significativos e devem ser preservados em banco, API, interface, recibo e apuração.
- O resultado da rodada é um único número de seis algarismos.
- O sorteio usa gerador criptograficamente seguro e distribuição uniforme.
- Rodada fechada é sorteada uma única vez; o resultado persistido é a fonte oficial e a operação é idempotente.

### 3.2 Unidade e categorias premiadas

A **Unidade não é uma categoria premiada**. Ela é o algarismo final do número e constitui a unidade posicional necessária para formar a Dezena. Não há prêmio por acertar somente o último algarismo.

As cinco categorias premiadas efetivas são:

| Categoria | Critério | Multiplicador padrão |
|---|---|---:|
| Dezena | últimos 2 algarismos | 10× |
| Centena | últimos 3 algarismos | 100× |
| Milhar | últimos 4 algarismos | 1.000× |
| Quina | últimos 5 algarismos | 10.000× |
| Sena | os 6 algarismos | 100.000× |

A aposta paga somente a categoria de maior precisão acertada; categorias inferiores não acumulam. Os multiplicadores efetivos devem ser lidos do snapshot imutável da regra gravado na aposta, e não presumidos a partir dos valores padrão acima.

### 3.3 Preço e rateio fixos

- Cada bilhete custa **exatamente R$ 5,00 (500 centavos)**.
- O QR Code da cobrança Pix deve representar **exatamente R$ 5,00**.
- O servidor deve validar que valor da compra, valor da cobrança e valor efetivamente recebido são todos iguais a 500 centavos.
- O rateio é fixo: **100 centavos para Dezena, 100 para Centena, 100 para Milhar, 100 para Quina e 100 para Sena**.
- A soma das cinco parcelas é exatamente 500 centavos. Não existe sobra, parcela residual ou rateio variável.
- Não são cinco apostas independentes: trata-se de um único bilhete, dividido contabilmente entre as cinco categorias.
- O usuário não pode aumentar nem diminuir o valor do bilhete.

### 3.4 Operação individual de venda

**Regra aprovada para a APE:** uma operação = um bilhete = R$ 5,00 = um número de seis algarismos = uma rodada.

- O número é gerado no servidor; jogador e cambista não digitam nem escolhem números.
- A interface deve apresentar o preço fixo e uma ação para gerar o número, seguida da confirmação individual da venda.
- Cada compra tem um único número, uma única rodada, uma única participação e seus próprios registros de pagamento, recibo e comissão.
- Não há repetição, quantidade de jogadas, carrinho, lote de bilhetes nem seleção de múltiplas rodadas na mesma operação.
- Para comprar outro bilhete, o usuário inicia outra operação independente.
- A geração do número deve ser projetada para não consumir participação/rodada nem criar venda definitiva se o usuário desistir antes da confirmação do pagamento.
- Para compra Pix, a participação e o recibo só são efetivados após confirmação canônica do pagamento e alocação transacional.
- CASH depende do registro do recebimento pelo cambista; WALLET depende do débito efetivo da carteira, caso esse meio seja mantido após a adaptação.
- Todas as operações devem ser idempotentes, inclusive em retries e concorrência.

### 3.5 Rodadas, apuração e prêmios

- A documentação de origem descreve uma janela móvel de até 48 rodadas futuras em intervalos de 30 minutos, mantida por scheduler; confirmar o comportamento no código transportado antes de ativar.
- A apuração considera somente compras e participações confirmadas.
- O cálculo usa a versão e o snapshot da regra persistidos na compra.
- Créditos em carteira de jogador devem ser transacionais e idempotentes.
- Prêmios de bilhetes anônimos vendidos por cambistas seguem fluxo de pagamento manual próprio; não devem ser confundidos com crédito automático de carteira.
- Distinguir prêmio calculado, prêmio creditado em carteira e pagamento externo/manual.

### 3.6 Comissão do cambista

- A comissão aprovada é de **30% da arrecadação bruta** atribuível às vendas do cambista.
- Para um bilhete de R$ 5,00 vendido por cambista, a comissão corresponde a **R$ 1,50 (150 centavos)**.
- A regra deve ser aplicada e registrada no servidor/ledger, não apenas exibida na interface.
- Não presumir que uma venda direta do jogador gera comissão de cambista.
- A margem matemática estimada não é garantia de resultado por rodada e não substitui conciliação de taxas, tributos e despesas.

## 4. Arquitetura de destino na APE

O Super Sena deverá ser um domínio/módulo próprio, com fronteiras explícitas, por exemplo:

- `src/modules/super-sena/`: casos de uso e serviços do produto;
- `src/domain/super-sena/`: regras puras de números, categorias, rateio da aposta e premiação;
- rotas e páginas próprias sob o espaço de navegação do produto, respeitando o roteamento já existente na APE;
- modelos/tabelas próprios ou namespace inequívoco no schema;
- eventos de auditoria identificados pelo produto e pela entidade de origem.

Os caminhos acima são proposta organizacional, não afirmação de que diretórios já foram criados.

### 4.1 Identidade, sessão e autorização

A auditoria deverá mapear os modelos atuais de usuário, sessão, papéis e permissões da APE contra os perfis do Super Sena (jogador, cambista e administrador).

Objetivo preferencial: experiência de login unificada, com autorização contextual por produto e papel. Não conceder privilégios de cambista ou administrador apenas porque o usuário possui conta na APE. A migração de contas não está incluída.

### 4.2 Banco de dados

O banco da APE é PostgreSQL/Prisma. Antes de compartilhar banco, inspecionar integralmente o schema do Super Sena, constraints, índices, migrations, enums, relações e dependências de transações.

O schema atual da APE ainda contém campos de intenção numérica capazes de representar várias rodadas/números. Isso precisa ser alinhado à regra de bilhete único com evolução compatível, preservando snapshots e histórico. Não alterar migrations já aplicadas; planejar migration aditiva após auditar a sequência completa.

### 4.3 Pagamentos

A origem usa Mercado Pago para Pix. A APE possui integração financeira estruturada em torno do Asaas. A substituição do provedor não é uma simples troca de SDK.

Antes de decidir, documentar criação de cobrança, validação canônica do status e valor, autenticidade de webhook, reconciliação, expiração, idempotência, devoluções e liquidação.

A integração deve escolher explicitamente entre manter Mercado Pago isolado para o Super Sena ou adaptar o domínio a um adaptador de pagamentos APE/Asaas. Não implementar ambas as opções em paralelo nem alterar o provedor sem aprovação e testes.

### 4.4 Carteira, comissão e economia

O Super Sena possui carteira, ledger, comissões, saques e operações de cambista. A carteira de lojistas da APE tem finalidade e regras próprias. Não compartilhar ledger nem aplicar automaticamente a comissão/rateio 40/40/20 da APE.

A comissão do cambista é 30% da arrecadação bruta da venda elegível: 150 centavos em cada bilhete de R$ 5,00 vendido por cambista. Implementar com lançamento rastreável e idempotente. Produzir matriz contábil por tipo de entrada e saída, identificando titular, origem, valor em centavos, estado e ator.

### 4.5 Scheduler, sorteio e apuração

O scheduler de rodadas do Super Sena é responsabilidade do próprio domínio. Não reutilizar scheduler de eventos ou filas de cupons. Verificar execução agendada, autenticação interna, timezone, locks, serialização, retentativas, observabilidade e idempotência.

### 4.6 Recibos e impressão

Preservar recibo digital, QR de verificação e impressão térmica. A origem inclui aplicativo Android de cambista e ponte de impressão Bluetooth; avaliar compatibilidade e necessidade de manter o APK como cliente separado. Não assumir que a impressão do Super Sena equivale ao título/QR de capitalização da APE.


### 4.7 Venda em espécie e acerto do cambista — regra aprovada

O Super Sena deve aceitar PIX e DINHEIRO (espécie), sem cartão.

**Venda em dinheiro:**
- O cliente paga R$ 5,00 em espécie ao cambista.
- No mesmo fluxo transacional em que a venda é confirmada, registrar um débito/obrigação de 500 centavos na carteira/ledger financeiro próprio do cambista do Super Sena.
- O lançamento deve apontar para a compra/bilhete individual, rodada, cambista e operação de venda; deve ter chave de idempotência única.
- Cada venda em espécie cria seu próprio lançamento de 500 centavos. Não acumular apenas em um contador sem rastreabilidade por bilhete.
- A comissão de 150 centavos do cambista é um crédito separado. O saldo líquido a acertar deve ser demonstrado sem compensações implícitas ou dupla contagem.
- Venda Pix não gera obrigação de repasse em espécie na carteira do cambista.
- A carteira deve distinguir valores pendentes de repasse, valores já baixados/recebidos pela plataforma e créditos de comissão.

**Acerto e baixa:**
- O acerto deve consultar as vendas em espécie ainda não liquidadas e somar o valor devido.
- A ação de baixa só pode ser registrada depois de a plataforma confirmar o recebimento do dinheiro do cambista.
- O registro deve guardar valor, cambista, administrador responsável, data/hora, referência/observação e quais débitos de venda foram liquidados.
- A baixa precisa ser atômica e idempotente; não pode liquidar o mesmo bilhete duas vezes.
- Não permitir baixa parcial se a regra operacional continuar sendo acerto integral. Se o usuário aprovar futuramente recebimentos parciais, eles devem ser lançamentos separados e não reduzir o saldo bloqueado/pendente até o acerto integral.
- O fechamento deve apresentar total de vendas em espécie, total Pix, comissão, repasse devido e total efetivamente baixado em campos separados.

**Auditoria do código existente:**
- O modelo `CashierSettlement` do schema APE registra um resumo de acerto (`cashSalesCents`, `pixSalesCents`, `totalSalesCents`, quantidade de vendas e comissão), mas não é, por si só, um ledger por venda nem prova que os débitos de cada bilhete foram baixados.
- A rota `GET /api/cashier/wallet` consultada é a carteira de mercadorias/loja (`StoreWalletLedgerEntry`), não a carteira de repasse do cambista do Super Sena. Não reutilizar essa carteira.
- O módulo `src/modules/events/operator-ledger.ts` possui um padrão de dívida por venda em espécie, acerto integral, idempotência e trilha de auditoria, mas pertence ao domínio de Eventos, usa `EventUser` e `eventsPrisma`. É uma referência de desenho, não deve ser importado nem compartilhado diretamente com o Super Sena.
- A tabela `CashierSettlement` foi criada pela migration `20261102020000_cashier_settlements` como resumo agregado. Ainda é necessário localizar e auditar o serviço/rota/UI que efetivamente cria esse resumo antes de decidir se será adaptado.
- Portanto, não criar ainda um botão de baixa ligado ao acerto existente: primeiro implementar/identificar o ledger próprio de obrigações de espécie do Super Sena e então conectar uma ação administrativa de baixa integral, se o fluxo atual não cobrir isso.

## 5. Fases de integração

### Fase 0 — auditoria e congelamento de referência
- Registrar SHA da origem e da branch APE usada.
- Inventariar páginas, APIs, módulos, schema, migrations, jobs, webhooks, testes, Android e variáveis de ambiente.
- Classificar cada componente como transportar sem alteração, adaptar, substituir por serviço APE ou manter externo.
- Registrar lacunas e divergências entre documentação e código.
- Nenhuma mudança de produção.

### Fase 1 — especificação de contratos
- Definir fronteiras de domínio e rotas.
- Definir identidade e papéis.
- Definir estratégia de banco e migrações.
- Definir estratégia de pagamentos, carteira, comissão e saques.
- Definir integração do scheduler e impressão.
- Aprovar matriz de dados e plano de rollback.

### Fase 2 — transporte isolado do motor
- Transportar regras puras e testes do jogo.
- Preservar snapshots/versionamento.
- Transportar serviços de rodadas, sorteio e apuração em namespace isolado.
- Validar resultados equivalentes com testes de caracterização.
- Não ativar vendas nem pagamentos reais.

### Fase 3 — experiência e identidade APE
- Integrar navegação e identidade visual APE.
- Integrar autenticação sem ampliar privilégios.
- Adaptar áreas pública, jogador, cambista e administração.
- Preservar consulta pública de recibos e impressão.

### Fase 4 — integração financeira controlada
- Implementar o provedor aprovado por adaptador.
- Validar cobranças Pix sempre no valor fixo de 500 centavos.
- Validar comissão de 150 centavos por bilhete elegível vendido por cambista.
- Executar testes PostgreSQL de concorrência e idempotência.
- Não misturar os saldos dos produtos.

### Fase 5 — homologação e ativação
- Testes funcionais, segurança, carga e regressão.
- Homologação isolada com dados sintéticos.
- Revisão de migrações, backups e rollback.
- Ativação somente com autorização expressa.

## 6. Critérios de aceite

- Cinco categorias premiadas e nenhuma premiação de Unidade.
- Zeros à esquerda preservados em todos os fluxos.
- Resultado uniforme, único e persistido.
- Snapshot de regra respeitado na liquidação.
- Bilhete sempre de 500 centavos e QR Pix no mesmo valor.
- Rateio invariável de 100 centavos em cada uma das cinco categorias.
- Uma operação cria no máximo um bilhete, uma rodada e uma participação.
- Número gerado e vinculado pelo servidor, sem entrada manual do apostador.
- Compra Pix só confirmada após pagamento válido; CASH/WALLET somente com recebimento/débito comprovado.
- Comissão de 150 centavos registrada em venda elegível por cambista.
- Nenhuma duplicação de participação, recibo, comissão ou crédito sob concorrência/retry.
- Isolamento de dados, papéis, carteiras e relatórios entre produtos.
- Pix Prêmio e Eventos passam por regressão sem alteração de comportamento.
- Migrações aplicáveis em banco descartável e CI aprovada.
- Plano de rollback testado antes de ativação.

## 7. Fontes e rastreabilidade

Repositório de origem: https://github.com/loteriasupersena/Site-Super-Sena

Documentos de origem consultados:
- `README.md`
- `ARCHITECTURE.md`
- `docs/PRODUCT_SPEC.md`
- `docs/PRODUCT_RULES.md`
- `docs/MANUAL_TECNICO.md`
- `docs/AUTHENTICATION_DESIGN.md`
- `docs/CASHIER_TICKET_PRIZE_PAYOUT_PLAN.md`

Código de origem usado para confirmar as regras numéricas:
- `src/domain/numeric-prize-rules.ts`
- `src/domain/allocate-number-stake.ts`
- `src/modules/numbers/calculate-number-prize.ts`
- `src/modules/numbers/draw-number.ts`
- `src/modules/rounds/draw-round-results.ts`
- `src/modules/rounds/settle-numeric-round-prizes.ts`

Esta especificação registra as decisões aprovadas para a integração APE. Em caso de divergência entre origem, documentação, código e decisões atuais, preservar os dados históricos e adaptar novos fluxos às regras aprovadas, com testes e migrations compatíveis.
