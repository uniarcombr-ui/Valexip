# Pix Prêmio — decisões funcionais e financeiras consolidadas

Status: decisões aprovadas pelo responsável do produto em 17/12/2026. Este documento orienta a implementação na branch `feature/multiplos-grupos-filas-independentes-2026-12`.

Este documento é um adendo normativo à documentação de eventos. Em caso de conflito com textos anteriores, prevalecem as decisões mais recentes registradas aqui. Não usar os nomes antigos como produtos separados: o nome unificado é **Pix Prêmio**.

## 1. Nome e conceito do produto

- O nome oficial unificado é **Pix Prêmio**.
- Pix Prêmio reúne as antigas modalidades Meu Vale Pix e Meu Vale Compras em uma única plataforma, uma única fila global e grupos compartilhados.
- Não criar dois produtos, filas ou grupos separados por modalidade.
- Cada participação e cada prêmio precisam, entretanto, carregar uma identificação explícita da modalidade de resgate para que o sistema aplique o fluxo correto.
- Os eventos independentes continuam sendo um módulo/contexto separado da fila global.

## 2. Modalidades de prêmio do Pix Prêmio

A loja poderá oferecer as duas modalidades. O dono da loja decide se deseja vender uma ou ambas; quando autorizadas, a maquininha apresenta as opções correspondentes.

### 2.1 Prêmio Pix

- O ganhador consulta o QR Code do prêmio, informa a própria chave Pix e solicita o recebimento.
- O pagamento é destinado diretamente ao ganhador.
- O resgate não depende da loja nem do lojista.
- A maquininha não pode realizar saque de Prêmio Pix.
- O servidor deve bloquear qualquer tentativa de saque de Prêmio Pix iniciada pela maquininha, mesmo que a interface seja contornada.

### 2.2 Prêmio em Mercadorias

- O ganhador resgata mercadorias na loja, conforme as condições do prêmio.
- O procedimento de resgate é realizado pelo lojista na maquininha.
- O valor correspondente é destinado ao dono da loja pela chave Pix cadastrada para a loja.
- O ganhador recebe mercadorias; não realiza saque em dinheiro.
- A maquininha não pode converter esse prêmio em saque direto ao ganhador.

### 2.3 Identificação e integridade

- Cada cupom/participação e prêmio deve identificar a modalidade: Prêmio Pix ou Prêmio em Mercadorias.
- O sorteio utiliza a fila e o grupo global compartilhados. A modalidade não cria fila ou grupo próprio.
- Após identificar o ganhador, o servidor direciona o resgate conforme a modalidade registrada e imutável do prêmio/participação.
- É proibido trocar a modalidade durante ou depois do sorteio para contornar as regras de resgate.
- A consulta pública, o QR Code, a maquininha e os registros administrativos devem apresentar a modalidade correta.

## 3. Fila global e grupos do Pix Prêmio

- Todas as participações Pix Prêmio, das duas modalidades, entram na mesma fila global e formam grupos globais sucessivos.
- Um grupo fechado realiza um sorteio conjunto; a modalidade do prêmio determina o procedimento de resgate do ganhador.
- A fila global permanece isolada das filas dos eventos independentes.
- Não alterar o funcionamento da fila global para adaptar o módulo de eventos.

## 4. Formas de pagamento para vender participações

Pix Prêmio terá duas formas de pagamento: Pix por QR Code e dinheiro em espécie.

### 4.1 Pagamento por Pix

1. O sistema gera a cobrança/QR Code Pix.
2. O cupom somente é confirmado e impresso como válido após confirmação financeira autêntica pelo fluxo de pagamento e webhook/consulta canônica.
3. A confirmação, a emissão e a contabilização devem ser idempotentes para impedir duplicidade.

### 4.2 Pagamento em dinheiro

1. O operador seleciona **Pagamento em dinheiro** na maquininha.
2. O sistema prepara a participação e gera o QR Code identificador do cupom.
3. O operador confirma expressamente que recebeu o dinheiro do cliente.
4. A confirmação autenticada registra a venda em dinheiro, torna a participação elegível e atualiza a fila de forma transacional.
5. A maquininha imprime o cupom com QR Code.
6. A operação gera lançamento de débito/valor a repassar à plataforma na carteira financeira vinculada ao usuário responsável.
7. O valor é considerado na formação do grupo e do prêmio, mas permanece identificado como dinheiro recebido em espécie e ainda não prestado contas.

Não emitir cupom elegível em dinheiro antes da confirmação expressa do operador. Não criar cobrança Asaas para venda em espécie. Uma venda não pode ser contada simultaneamente como Pix e dinheiro.

### 4.3 Reimpressão e prevenção de duplicidade

- Reimprimir deve reutilizar o mesmo cupom e QR Code; nunca criar nova participação.
- Requisições repetidas devem retornar a mesma operação por chave de idempotência.
- Cupom, lançamento financeiro e atualização da fila devem ser atômicos no fluxo de dinheiro.
- No Pix, a confirmação canônica, lançamento, cupom e eventual fechamento/sorteio devem integrar o mesmo fluxo idempotente.

## 5. Carteira de débito e prestação de contas

- Todo recebimento em dinheiro confirmado pelo operador gera obrigação de repasse à plataforma.
- A obrigação fica registrada na carteira de débito/contas a prestar do usuário responsável.
- Registrar valor, data/hora, loja ou evento, modalidade de participação, operador responsável, quantidade de cupons e referências dos lançamentos.
- A área do Administrador Geral deve mostrar valores recebidos em dinheiro, valores já acertados, saldo pendente e histórico.
- O acerto pode ser registrado pelo Administrador Geral após recebimento efetivo do dinheiro.
- Deve existir ação explícita **Confirmar recebimento do dinheiro**. A ação registra o valor recebido, o responsável pela confirmação, data/hora e referência/observação da baixa.
- A confirmação baixa o débito correspondente e libera o usuário quando não houver outras pendências que o mantenham bloqueado.
- A ação administrativa não deve apenas alterar uma flag visual: deve efetivar baixa financeira auditável, transacional e idempotente.
- Não apagar vendas originais para corrigir diferenças; usar ajustes/lançamentos compensatórios auditáveis.

## 6. Bloqueio financeiro vinculado ao usuário — nunca ao aparelho

O bloqueio por prestação de contas pendente incide exclusivamente sobre a identidade do usuário responsável. Não identificar nem cadastrar hardware físico para essa finalidade.

### 6.1 Pix Prêmio (lojas)

- Uma loja possui usuário de acesso.
- O mesmo usuário pode entrar em uma ou várias maquininhas físicas, conforme a necessidade do estabelecimento.
- Se houver débito de dinheiro não prestado contas, o usuário fica bloqueado para novas vendas em qualquer aparelho.
- Trocar de aparelho, sair e entrar novamente ou usar outra maquininha não contorna o bloqueio.
- O bloqueio não deve atingir usuários de outras lojas.

### 6.2 Eventos independentes

- Um evento pode ter vários operadores, cada um com seu próprio usuário/login individual.
- Cada operador pode usar seu login em uma ou mais maquininhas físicas; não há identificação física do aparelho.
- A prestação de contas e o bloqueio são individuais por usuário.
- Se quatro operadores trabalham no mesmo evento e apenas um não presta contas, somente esse operador fica bloqueado. Os outros três continuam trabalhando normalmente.
- O bloqueio acompanha o usuário em qualquer aparelho em que tente entrar.
- Um evento não bloqueia os operadores de outro evento. Eventos simultâneos (por exemplo, aniversário, jogo de futebol e reunião) mantêm seus próprios usuários, grupos, filas e contas.
- O Administrador Geral confirma o recebimento e libera o usuário responsável, após a baixa efetiva da pendência.

### 6.3 Validação no servidor

- Toda emissão deve verificar o estado financeiro do usuário autenticado no servidor.
- A interface não é mecanismo de segurança: APIs devem recusar novas vendas para usuário bloqueado.
- O bloqueio não pode impedir consulta de histórico ou prestação de contas, nem impedir o fechamento/sorteio de grupo já completado.
- Registrar trilha de auditoria de bloqueio, motivo, valor, usuário, evento/loja, confirmação de recebimento e desbloqueio.

## 7. Fechamento de grupo e sorteio não dependem da prestação de contas

A mesma regra se aplica à fila global Pix Prêmio e a todas as filas de eventos:

1. Quando um grupo atingir sua meta ou for fechado manualmente conforme as regras, o sistema fecha o grupo.
2. O sistema realiza o sorteio e registra o ganhador imediatamente, no fluxo transacional de fechamento.
3. A prestação de contas do dinheiro recebido é um processo financeiro separado.
4. A existência de dinheiro pendente do operador não adia, cancela nem impede o sorteio.
5. Após o fechamento/sorteio, se o usuário responsável tiver dinheiro pendente de prestação de contas, ele fica bloqueado para novas vendas até o acerto confirmado pelo Administrador Geral.
6. O bloqueio é por usuário, não por grupo, evento, loja inteira ou aparelho.

Fechamento e sorteio devem ser atômicos, protegidos contra concorrência e idempotentes: repetição não pode produzir um segundo sorteio ou outro ganhador.

## 8. Expiração de prêmios após sete dias

Regra única para toda a plataforma: prêmios não resgatados em até **sete dias corridos a partir da confirmação do sorteio** expiram automaticamente.

### 8.1 Abrangência

- Prêmio Pix da fila global.
- Prêmio em Mercadorias da fila global.
- Todos os prêmios de todos os eventos independentes, em suas respectivas filas e grupos.

### 8.2 Efeitos da expiração

- O prêmio recebe estado terminal **EXPIRED / EXPIRADO**.
- O ganhador perde definitivamente o direito ao resgate depois do prazo.
- O QR Code deixa de autorizar saque, pagamento ou entrega/resgate.
- A maquininha e as APIs devem recusar qualquer tentativa posterior.
- O valor correspondente fica destinado à plataforma, sem saque posterior pelo ganhador ou lojista.
- A expiração é automática, controlada pelo servidor e não depende de ação administrativa.
- O instante de sorteio confirmado é a origem do prazo; usar horário oficial do servidor e regra temporal consistente.
- Resgate e expiração devem ser concorrentes de forma segura: uma transação não pode confirmar resgate depois de o prêmio ter expirado, nem expirar prêmio cujo resgate já foi confirmado dentro do prazo.
- A expiração deve ser transacional, idempotente e auditável.
- Não apagar o registro do prêmio, do ganhador, do sorteio ou do histórico financeiro. “Extinto” significa sem direito de resgate, não exclusão física do banco.
- A destinação financeira do valor expirado deve ser lançada de forma rastreável na contabilidade/ledger da plataforma, sem duplicidade.

## 9. Eventos independentes — preservação do isolamento

- A hierarquia permanece **Evento → Prêmios → Filas → Grupos → Cupons**.
- Cada prêmio de evento possui sua fila exclusiva e grupos sucessivos.
- Eventos simultâneos não misturam cupons, grupos, resultados, usuários ou financeiro.
- A maquininha do evento apresenta os prêmios ativos e autorizados daquele evento; selecionar um prêmio determina sua fila no servidor.
- Cada operador de evento tem login próprio. O bloqueio por dinheiro pendente acompanha o usuário individual, sem bloquear outros operadores do mesmo evento.
- Pagamentos Pix e em dinheiro seguem as regras deste documento, respeitando o fluxo de pagamento próprio do domínio de eventos e o isolamento do banco de eventos.
- O sorteio acontece no fechamento do grupo sem aguardar prestação de contas.
- Todo prêmio de evento não resgatado em sete dias corridos após o sorteio expira, e o valor correspondente fica destinado à plataforma, com histórico preservado.

## 10. Regras técnicas transversais obrigatórias

- Identidade de modalidade de prêmio separada da modalidade de pagamento. Exemplo: tipo de prêmio (Prêmio Pix/Mercadorias) não é o mesmo campo que forma de pagamento (Pix/Dinheiro).
- Identificar o usuário operador em toda emissão, confirmação de dinheiro, lançamento, acerto, bloqueio e desbloqueio.
- Não criar ID de aparelho, cadastro de terminal físico ou dependência de hardware para autorização, prestação de contas ou bloqueio.
- Usar valores monetários em centavos inteiros.
- Aplicar transações, constraints, chaves únicas e idempotência para emissão, confirmação, fechamento, sorteio, resgate, expiração e baixa financeira.
- Validar permissões, modalidade, estado do prêmio, estado do grupo e estado financeiro do usuário no servidor em cada operação.
- Manter auditoria imutável e histórico financeiro consultável.
- Preservar isolamento entre a fila global Pix Prêmio e as filas dos eventos independentes.
- Não reutilizar ou reintroduzir conceitos antigos de Produto A/Produto B.
- Não criar código provisório, flags de interface como substituto de regras no servidor, remendos ou fluxos duplicados. Implementar serviços claros e centrais para cada operação.

## 11. Precedência sobre documentação anterior

Este documento registra as decisões mais recentes e prevalece sobre trechos anteriores incompatíveis, especialmente:

- qualquer texto que trate Meu Vale Pix e Meu Vale Compras como produtos, filas ou grupos separados;
- qualquer texto que permita à maquininha sacar Prêmio Pix;
- qualquer texto que permita ao ganhador sacar prêmio de Mercadorias como dinheiro;
- qualquer texto que vincule prestação de contas ao aparelho físico ou bloqueie todo o evento/loja por dívida de um operador;
- qualquer texto que condicione o sorteio ao acerto de dinheiro;
- qualquer texto que deixe de expirar prêmios não resgatados em sete dias;
- qualquer texto que permita resgatar prêmio depois da expiração.

As regras antigas de eventos que não conflitem com este adendo continuam válidas: banco e autenticação independentes, filas exclusivas por prêmio, grupos independentes, isolamento entre eventos, um APK, configuração pelo servidor, auditoria e integridade transacional.

## 12. Sequência de implementação e validação

Implementar na branch já escolhida, sem trocar de branch, sem merge na main, sem deploy e sem migrations em produção sem autorização.

Ordem recomendada:
1. Atualizar o documento e reconciliar os trechos contraditórios da documentação antiga.
2. Auditar os schemas e serviços existentes da fila global e do domínio de eventos.
3. Modelar a identificação de modalidade de prêmio e modalidade de pagamento sem confundi-las.
4. Implementar ledger/conta a prestar por usuário e bloqueio/desbloqueio financeiro por usuário no servidor.
5. Implementar pagamento em dinheiro transacional, mantendo Pix confirmado pelo provedor.
6. Garantir que fechamento/sorteio não dependa da prestação de contas.
7. Implementar resgate exclusivo por modalidade e expiração automática de sete dias para fila global e eventos.
8. Atualizar a experiência da maquininha e os comprovantes/QR Codes para exibir modalidade e estado corretos.
9. Criar testes unitários, de rotas, integração PostgreSQL e concorrência para isolamento, usuários, dinheiro, Pix, bloqueio, liberação, sorteio, resgate e expiração.
10. Executar novamente o workflow completo de qualidade e Android; corrigir falhas reais antes de avançar.

Nenhuma dessas decisões autoriza alterar a branch de trabalho, realizar deploy, aplicar migrations em produção ou modificar a branch `main`.
