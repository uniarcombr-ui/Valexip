# Caderno de ideias — Plataforma de benefícios

> Documento de registro de decisões e ideias em discussão. Não é, por si só, uma autorização para implementar. As regras registradas devem ser revisadas e aprovadas antes de qualquer alteração no sistema.

## 1. Objetivo geral da plataforma

Criar uma plataforma de promoções para estabelecimentos comerciais. A loja registra o valor de cada compra e emite um cupom individual com QR Code para o consumidor.

O valor informado da compra serve como base para calcular o percentual devido à plataforma e também fica associado ao cupom como valor do prêmio correspondente. Não haverá apostas por dezenas, centenas ou outras faixas numéricas.

## 2. Hierarquia de usuários e áreas do sistema

A plataforma terá áreas separadas, com funções e permissões distintas.

### 2.1 Administrador geral da plataforma

- O administrador geral possui controle administrativo global da plataforma.
- É responsabilidade do administrador geral cadastrar as lojas e criar/vincular o usuário administrador de cada estabelecimento. O administrador da loja não cria a própria conta nem cadastra outras lojas.
- O administrador geral pode ativar, editar, suspender e administrar lojas e seus administradores, além de controlar configurações e parâmetros gerais da plataforma.
- O administrador geral também terá uma área funcional de **Parâmetros econômicos e regras do sorteio**, na qual poderá administrar o percentual destinado à plataforma por loja e selecionar a quantidade de cupons por lote e a quantidade de ganhadores por lote. Esses controles são instrumentos para ajustar a sustentabilidade econômica da operação, não ferramentas de experimentação em produção. Só poderão ser ativadas combinações previamente simuladas, avaliadas e aprovadas em ambiente externo, com registro da versão aprovada e de seus resultados. A tela deverá aceitar apenas configurações aprovadas, validar os valores no servidor, registrar auditoria/histórico e integrar a regra ao sequenciador global. A regra de sorteio nova só vale a partir do próximo lote iniciado; lotes em andamento e resultados concluídos preservam a regra original.
- No cadastro de cada loja/administrador, o administrador geral deve definir livremente o percentual que aquela loja pagará à plataforma. Não existe faixa fixa obrigatória de 3% a 5%; essa faixa foi apenas uma referência inicial de desenvolvimento. Cada loja pode ter um percentual diferente, e o administrador geral poderá alterá-lo ao longo do tempo.
- No mesmo cadastro ou nas configurações da loja, o administrador geral define o limite de cupons por ciclo de cobrança que libera novas emissões. A referência inicial é de **100 cupons por ciclo**, podendo o limite ser controlado pela plataforma.
- **O administrador geral não cadastra nem cria maquininhas ou acessos operacionais.** Essa responsabilidade pertence exclusivamente ao administrador de cada loja.
- O administrador geral acompanha centralmente o movimento de toda a plataforma, com indicadores globais de cupons emitidos, cupons premiados, prêmios pendentes, prêmios resgatados e expirados, lojas e valores financeiros.
- Os principais indicadores devem ficar destacados no topo do painel, fora dos menus, sempre visíveis ao entrar na área administrativa.
- O painel geral deve aproveitar como referência visual e estrutural o painel administrativo legado já existente, mantendo sua organização familiar e substituindo os indicadores antigos de jogos pelos indicadores correspondentes de cupons/vales. O conteúdo e os fluxos devem refletir a nova plataforma, sem manter funções antigas de jogo.
- O administrador geral pode consultar os cupons ganhadores e seus estados, inclusive os que estão próximos de atingir 20 dias sem resgate e os que expiraram aos 30 dias.
- A plataforma não coleta nem mantém dados de contato dos consumidores/ganhadores. O administrador geral consulta os registros e estados dos cupons, sem contato ativo com ganhadores.
- O administrador geral não precisa visualizar senhas de administradores ou de maquininhas. Deve poder administrar contas por procedimentos seguros de redefinição de acesso.
- Um administrador de loja não pode acessar a administração geral nem os dados administrativos de outras lojas.

### 2.2 Administrador da loja

- Cada loja possui uma área administrativa própria, denominada simplesmente **Loja**, acessível pelo administrador do estabelecimento em celular ou outro dispositivo autorizado.
- O administrador da loja **não cria a própria conta**. O administrador geral cadastra a loja e cria/vincula o usuário administrador responsável por ela.
- O administrador da loja acompanha somente os dados e a operação do próprio estabelecimento.
- A área deve ser simples e objetiva, concentrada no acompanhamento em tempo real das maquininhas, na administração dos acessos operacionais e na transparência dos cupons e resultados.
- O administrador da loja pode cadastrar e administrar as maquininhas/caixas vinculados ao estabelecimento, criando os acessos que serão usados pelos funcionários diretamente nas maquininhas.
- O administrador da loja acompanha a quantidade de cupons emitidos por cada maquininha, o movimento do dia e os totais acumulados, com atualização em tempo real ou tão próxima disso quanto a arquitetura permitir.
- O administrador da loja consulta os cupons emitidos pelo estabelecimento, os cupons que participaram de lotes/sorteios gerais, os resultados dos cupons da loja e os prêmios pagos/resgatados.
- O administrador acompanha os valores devidos à plataforma, cobranças e pagamentos, sem poder alterar regras globais ou interferir nos sorteios.
- A área **Loja** deve exibir um contador de cupons do ciclo de cobrança atual, com o progresso até o limite liberado (por exemplo, 0/100, 65/100 e 100/100).
- O administrador da loja pode gerar uma cobrança Pix a qualquer momento, inclusive após emitir apenas um cupom. A cobrança inclui exatamente os cupons pendentes vinculados a ela e soma os valores devidos desses cupons.
- Ao atingir o limite de cupons ainda não quitados (100 como referência), novas emissões daquela loja ficam bloqueadas até que uma cobrança seja paga e confirmada pelo webhook do provedor Pix. O painel deve mostrar os cupons pendentes, o valor, o QR Code e a situação do pagamento.
- Após a confirmação válida do webhook, somente os cupons vinculados àquela cobrança são considerados quitados. A loja pode gerar uma nova cobrança para os cupons pendentes seguintes; o contador financeiro considera apenas cupons ainda não quitados.
- O bloqueio é por loja: não impede outras lojas de emitir cupons e não bloqueia leitura ou resgate de cupons já emitidos.
- A área administrativa da loja não é a interface usada no caixa para registrar compras, emitir cupons ou resgatar prêmios. Essas tarefas pertencem à área operacional da maquininha (APK).
- O administrador da loja não acessa dados de outros estabelecimentos nem a administração geral.

### 2.3 APK, maquininhas e acessos operacionais

- O APK é livre e não fica permanentemente vinculado a uma loja ou a um equipamento específico. Pode ser instalado nas maquininhas compatíveis e permanecer pronto para uso por diferentes estabelecimentos.
- Uma maquininha pode ser deslocada de uma loja para outra. Para começar a operar no novo estabelecimento, basta sair da sessão anterior e entrar com um acesso operacional criado pelo administrador da nova loja.
- O administrador da loja cria, pelo seu painel **Loja**, acessível pelo próprio celular (iPhone ou Android) ou outro dispositivo, os acessos operacionais que serão utilizados nas maquininhas do estabelecimento.
- O administrador geral cria a loja e seu administrador, mas não cria maquininhas nem seus usuários operacionais.
- Cada loja pode criar a quantidade de acessos/maquininhas permitida pelo limite liberado pela plataforma. O sistema deve informar e aplicar esse limite; a quantidade máxima e a forma de sua configuração comercial/administrativa ainda serão definidas.
- As maquininhas recebem o APK previamente instalado. No estabelecimento, o funcionário só precisa entrar no APK com um dos acessos operacionais criados pelo administrador da loja para começar a trabalhar.
- Ao autenticar, o servidor identifica a loja à qual aquele acesso pertence e carrega as permissões e os recursos correspondentes. Ao sair da conta, o APK fica disponível para autenticação com outro acesso, inclusive de outra loja.
- A maquininha física não deve ficar presa a uma loja. O vínculo da operação é determinado pela conta autenticada, e não por uma associação permanente entre aparelho e estabelecimento.
- Mesmo com o APK livre, cada sessão e cada operação devem ser identificadas com segurança: loja, acesso operacional/funcionário, equipamento quando tecnicamente identificável, data/hora e ação realizada. Isso preserva a auditoria sem impedir a transferência do equipamento entre lojas.
- Cada emissão e cada resgate ficam associados à loja da conta autenticada e ao contexto operacional que realizou a ação.
- O administrador da loja pode administrar seus próprios acessos operacionais, inclusive desativá-los e redefinir suas senhas. Senhas não devem ser armazenadas em texto aberto nem disponibilizadas para leitura; deve existir redefinição segura.
- O acesso administrativo do dono da loja e os acessos operacionais usados no APK são distintos. O dono pode usar o próprio acesso operacional quando também trabalhar no caixa.
- As funções administrativas e as funções de emissão/resgate não devem ser misturadas em uma única área.

## 3. Registro de compras, percentual e emissão de cupons

- No momento da venda, o funcionário ou responsável informa na maquininha o valor da compra realizada pelo consumidor.
- O valor informado representa o valor integral da compra e fica associado ao cupom.
- A plataforma calcula o valor devido aplicando ao valor da compra o percentual individual configurado pelo administrador geral para a loja emissora.
- O percentual é um parâmetro econômico controlado pelo administrador geral, mas não pode ser alterado livremente para qualquer número em produção. A plataforma deve oferecer somente percentuais que tenham passado por simulações externas e aprovação. No cenário-base atual, 2% é o piso de referência; qualquer proposta abaixo desse valor exige nova análise documentada de sustentabilidade antes de poder ser ativada.
- Cada loja pode ter um percentual diferente. O administrador geral poderá alterar o percentual de uma loja ao longo do tempo.
- Cada cupom deve guardar uma cópia histórica do percentual efetivamente aplicado no momento da emissão, junto ao valor calculado devido. Alterações posteriores na configuração da loja só valem para cupons emitidos depois da alteração e nunca recalculam cupons anteriores ou cobranças já apuradas.
- Exemplo: compra de **R$ 100,00** com percentual configurado de **5%** gera **R$ 5,00** de valor devido pela loja à plataforma.
- Antes de emitir o cupom, a interface registra exclusivamente o valor da compra. Não solicita nome, telefone, WhatsApp nem qualquer dado de contato do consumidor.
- A maquininha emite um cupom individual com QR Code para o consumidor.
- O cupom registra, entre outros dados, o valor integral da compra, a loja, a maquininha/caixa, o funcionário responsável, a data/hora e um identificador único.
- O valor devido à plataforma não reduz o valor do prêmio. No exemplo, se o cupom for sorteado, o valor de referência do prêmio será **R$ 100,00**, e não R$ 5,00.
- **REGISTRO HISTÓRICO SUPERADO — não faz parte da regra vigente.** A decisão antiga abaixo mencionava multiplicador fixo em 1. Ela foi substituída pela média aritmética do lote, sem multiplicador ou fator adicional. Mantida somente para preservar o histórico de decisões.
- **O multiplicador do prêmio é fixo em 1 (um) para todos os sorteios.** O prêmio corresponde a 100% do valor integral da compra registrado no cupom. O percentual da plataforma é uma comissão separada, calculada sobre a compra, e nunca é descontado do prêmio. Exemplo: compra de R$ 50,00 com comissão de 2% gera R$ 1,00 devido à plataforma e prêmio de R$ 50,00; com comissão de 5%, gera R$ 2,50 para a plataforma e o mesmo prêmio de R$ 50,00. Alterar a comissão da loja não altera o multiplicador nem o valor do prêmio.
- O prêmio terá exatamente duas opções na maquininha após a leitura de um QR Code premiado e válido: **Saque para a loja**, com transferência Pix automática para a chave pré-cadastrada da loja e registro de que o consumidor recebeu mercadoria; ou **Transferência Pix para o cliente**, com chave informada na maquininha e pagamento direto ao consumidor pela plataforma. As opções são mutuamente exclusivas. Não haverá uma terceira opção nem escolha administrativa prévia da modalidade.
- Cada cupom deve ser individual e não pode ser duplicado.
- Nenhum telefone, WhatsApp ou contato do consumidor será coletado, armazenado ou utilizado pela plataforma.

## 3.1. Estrutura persistente dos cupons e lotes

- O cupom promocional terá registro próprio, separado das entidades antigas de apostas, compras numéricas e rodadas.
- Cada cupom terá identificador interno, código público único para o QR Code, loja emissora, usuário operacional responsável, lote global, valor integral da compra, percentual histórico aplicado, valor devido à plataforma, datas de emissão/sorteio/resgate e prazo de resgate.
- O percentual aplicado será copiado da configuração da loja no instante da emissão. Alterações futuras no cadastro da loja não poderão recalcular o valor devido de cupons já emitidos.
- O valor devido será calculado em centavos, com arredondamento monetário definido no serviço de emissão e validado por testes.
- O lote global terá sequência única e estado próprio. O modelo persistente registra os cupons associados e o cupom vencedor; a regra de completar exatamente 100 cupons e sortear uma única vez deverá ser garantida por transação no servidor, com controle de concorrência e testes antes de liberar a emissão.
- Estados iniciais do cupom: ativo, premiado, resgatado e expirado. Estados do lote: aberto e sorteado.
- A criação destas entidades é apenas a fundação de dados. Ainda não implementa emissão, fechamento de lote, sorteio, consulta pública, impressão ou resgate.
- Cupons e lotes novos não devem utilizar as entidades Purchase, Round ou NumericParticipationLine do sistema antigo. O histórico antigo permanece preservado e isolado.

### 3.2 Idempotência da emissão

- Cada solicitação de emissão deverá apresentar uma chave de idempotência única, gerada pelo cliente operacional para aquela tentativa de compra.
- O banco garante unicidade dessa chave em `Coupon`. Repetir uma solicitação por falha de rede ou reenvio não poderá criar um segundo cupom nem inserir uma segunda participação na fila global.
- A chave deve ser persistida junto com o cupom na mesma transação da emissão. Em uma repetição com a mesma chave, o serviço deverá recuperar e devolver o cupom já criado, sem recalcular sua comissão, alterar seu lote ou disparar outro sorteio.
- A chave deve ser vinculada ao contexto autenticado da loja/operador; não poderá ser usada para consultar ou recuperar cupom de outra loja.
- Registros antigos, se existirem antes da ativação da emissão, recebem uma chave técnica de legado durante a migração. Novas emissões devem sempre fornecer uma chave própria.
- A unicidade no banco é a última barreira contra duplicidade; validações apenas na interface ou na aplicação não são suficientes.

## 4. Regra global de sorteio configurável

- Haverá uma fila única e geral de cupons, compartilhada por todos os estabelecimentos participantes.
- A regra do sorteio será configurável pelo administrador geral, em uma área administrativa própria e funcional. A configuração terá, no mínimo, dois parâmetros: **quantidade de cupons por lote** e **quantidade de ganhadores por lote**.
- Exemplos de configurações permitidas: 1 ganhador a cada 100 cupons; 2 ganhadores a cada 100; 3 ganhadores a cada 100; 1 ganhador a cada 300; ou 1 ganhador a cada 50. Os valores são exemplos, não limites técnicos já aprovados.
- Ao completar o número de cupons definido para um lote, o servidor fecha o lote automaticamente e seleciona a quantidade configurada de ganhadores distintos, sem repetição do mesmo cupom dentro do lote.
- A fila permanece global: um lote pode reunir cupons de lojas diferentes. O vínculo permanente de cada cupom com a loja emissora é preservado.
- A configuração deve ser validada no servidor. A quantidade de ganhadores precisa ser um inteiro positivo e não pode ser maior que a quantidade de cupons do lote. Os limites máximos de cupons e ganhadores deverão ser definidos com base em testes de carga, custo operacional e revisão de segurança. **A área administrativa de produção não será um ambiente de testes:** não permitirá experimentar combinações novas ou ainda não comprovadas. Cada combinação de percentual da plataforma, tamanho do lote e quantidade de ganhadores deverá ser simulada previamente em ambiente externo/isolado, com cenários de volume, distribuição de prêmios, receitas, custos, tarifas, inadimplência e margens. Somente configurações aprovadas e identificadas por versão poderão ser cadastradas como opções ativáveis em produção.
- Cada lote deve guardar uma cópia imutável da regra aplicada: tamanho do lote, número de ganhadores, versão/identificador da configuração, data de ativação e resultado. Alterar a configuração não recalcula lotes fechados nem altera lotes que já começaram.
- **Toda alteração passa a valer somente a partir do próximo lote iniciado depois da alteração.** Se um lote estiver em andamento, ele termina com a regra que recebeu quando foi aberto. A configuração nova é aplicada ao lote seguinte. Isso evita misturar, por exemplo, os primeiros 37 cupons de uma regra de 100 com uma regra nova de 50.
- O administrador geral deve visualizar os parâmetros vigentes, o histórico de alterações, quem alterou, quando alterou, os valores anteriores e novos, a versão da simulação que aprovou a combinação e a partir de qual lote a nova regra passa a valer. A alteração exige confirmação explícita e registro de auditoria. O painel deve distinguir claramente parâmetros apenas simulados, aprovados e efetivamente ativos.
- O sistema deve impedir configurações inválidas, atualizações concorrentes perdidas e aplicação parcial de uma regra. A atualização da configuração e a definição da próxima regra de lote precisam ser transacionais e consistentes com o sequenciador global.
- A mudança de regra não pode apagar histórico, reabrir lotes, alterar ganhadores já definidos, reiniciar a sequência global ou interferir em cobranças e limites financeiros individuais das lojas.
- A quantidade de cupons por lote e a quantidade de ganhadores são regras do sorteio global. Não devem ser confundidas com o limite de cupons não pagos de cada loja, que pertence ao controle financeiro e continua sendo uma configuração separada.
- O sistema deve registrar exatamente uma conclusão por lote e exatamente a quantidade de ganhadores configurada. Se a seleção aleatória de múltiplos ganhadores ocorrer, os cupons vencedores devem ser distintos e selecionados sem reposição.
- O sorteio ocorre automaticamente no servidor, sem ação manual do administrador e sem depender do pagamento das lojas.
- A implementação deverá incluir testes de lotes de tamanhos diferentes, um e vários ganhadores, cupons de lojas diferentes, alterações de regra durante lote aberto, concorrência na ativação, falhas/retentativas, idempotência e ausência de ganhadores duplicados. Esses testes técnicos não substituem as simulações econômicas externas: aprovação de código e aprovação de sustentabilidade são etapas distintas, e ambas são obrigatórias antes da ativação.
- A configuração inicial da plataforma será **100 cupons por lote e 1 ganhador**, até que o administrador geral faça uma alteração válida.

### 4.1. Simulação externa, aprovação econômica e ativação controlada

- A configuração de produção não será usada para descobrir se uma regra funciona. É proibido testar sustentabilidade, experimentar percentuais ou validar combinações novas com o sistema real em operação.
- Antes de qualquer ativação, cada combinação proposta de percentual destinado à plataforma, quantidade de cupons por lote e quantidade de ganhadores deverá passar por simulações externas, em ambiente isolado e sem afetar consumidores, lojas, cupons ou pagamentos reais.
- As simulações devem avaliar, no mínimo, receita gerada, valor total dos prêmios, frequência e distribuição de ganhadores, tarifas de pagamento/transferência, custos operacionais, cenários de volume, variações de compras médias e margem resultante. Também devem testar cenários desfavoráveis, não apenas a média esperada.
- O cenário-base atualmente considerado pelo projeto parte de percentual mínimo de 2%. Abaixo de 2%, a configuração é considerada não sustentável segundo as contas discutidas até aqui. Esse piso só poderá ser revisto mediante nova simulação documentada que demonstre a viabilidade; não deve existir um campo livre em produção que permita contornar essa validação.
- A simulação aprovada deve gerar um registro versionado com os parâmetros exatos, premissas, metodologia, resultados, limites de operação, data e responsável pela aprovação. Uma alteração em qualquer um dos três parâmetros exige nova simulação da combinação resultante; não basta aprovar cada parâmetro isoladamente, pois eles afetam conjuntamente a economia do sistema.
- A produção só poderá ativar uma combinação que conste no catálogo de configurações aprovadas. A interface administrativa deve permitir selecionar/aplicar essas configurações aprovadas, e não editar números arbitrários para testar.
- A ativação deve ser explícita, auditada e reversível apenas por outra configuração previamente aprovada. A mudança do percentual deve respeitar a cópia histórica gravada em cada cupom: cupons já emitidos e cobranças existentes nunca serão recalculados.
- A mudança da regra de lote segue também a regra de vigência: lotes já abertos terminam com a configuração que receberam; a nova configuração de sorteio passa a valer no próximo lote iniciado. O percentual novo aplica-se somente às emissões posteriores à sua vigência.
- Testes automatizados, testes de carga e testes de concorrência no ambiente técnico continuam obrigatórios, mas não substituem a simulação econômica externa nem autorizam por si só a ativação em produção.

### 4.2. Refatoração necessária para suportar regras configuráveis

- A implementação atual foi construída com tamanho de lote fixo em 100 e um único campo de ganhador no modelo de lote. Isso não atende à nova necessidade de múltiplos ganhadores nem à edição segura do tamanho do lote.
- A fila global deverá ler a regra efetiva do lote em vez de comparar o contador com o número fixo 100.
- Cada lote deverá persistir seu tamanho, quantidade de ganhadores e versão da regra, para que o resultado seja auditável e imutável.
- O modelo de dados deverá representar uma relação de um lote para vários cupons ganhadores, com unicidade que impeça o mesmo cupom de ganhar duas vezes no mesmo lote. O campo atual de ganhador único deverá ser substituído ou migrado de forma compatível, preservando todos os resultados existentes.
- A linha de estado da fila global deverá carregar ou referenciar a regra do lote atualmente aberto e a configuração vigente para o próximo lote. A rotação entre lotes deve aplicar a regra nova atomicamente.
- A tela de administração geral não pode apenas salvar dois números em uma configuração genérica: deve acionar um fluxo de domínio validado, versionado, auditável e integrado ao sequenciador que realmente emite e fecha os lotes.
- A alteração deve manter a ordem global dos cupons e a consistência transacional. O ponto de serialização global continua existindo enquanto a regra comercial exigir uma fila única ordenada.
- Não alterar silenciosamente a regra de cobrança por loja. O limite financeiro por loja permanece independente e pode continuar usando 100 como valor próprio, até decisão comercial específica.
- A migração deve preservar lotes e ganhadores existentes. O histórico antigo deve ser representado como lotes de 100 cupons e um ganhador, com versão de regra legada identificável.
- A configuração deve ter histórico append-only ou equivalente auditável; não basta sobrescrever o valor atual e perder a regra anterior.
- Antes de liberar a funcionalidade, executar testes de concorrência no PostgreSQL e testes de integração da API administrativa e do sequenciador com alterações de regra enquanto há lotes abertos.

## 5. Apuração financeira e pagamento devido por cada loja

- A emissão dos cupons e a participação dos consumidores na fila geral não dependem de pagamento prévio da loja.
- Para cada cupom emitido, a plataforma calcula e registra o valor devido pela loja emissora, aplicando o percentual comercial configurado ao valor integral da compra.
- A obrigação financeira permanece individualizada por estabelecimento, mesmo que os cupons de várias lojas sejam misturados nos mesmos lotes e sorteios.
- O sistema deve manter um extrato financeiro por loja, com quantidade de cupons emitidos, valores de compra associados, percentual aplicado, total devido, pagamentos recebidos, saldo em aberto e histórico.
- O painel da loja deve apresentar de forma clara o valor acumulado e devido à plataforma, com detalhamento e período de referência.
- O painel geral deve consolidar os mesmos dados de todas as lojas, permitindo identificar valores vencidos, pendentes e pagos.
- A plataforma deverá permitir gerar uma cobrança Pix com QR Code para que a loja pague os valores devidos.
- A cobrança do ciclo financeiro é individual por loja e soma os valores devidos dos cupons daquele ciclo. A loja pode gerar e pagar a cobrança antecipadamente, mesmo antes de completar 100 cupons. Ao atingir 100 cupons ainda não quitados, novas emissões daquela loja são bloqueadas até a confirmação do pagamento. Esse controle financeiro é independente da fila global e dos lotes de sorteio; não condiciona a entrada de cupons na fila, a formação dos lotes ou os sorteios.
- O sistema deve registrar cada cobrança com identificador próprio, loja devedora, valor, período ou cupons de referência, data de criação, vencimento quando definido e situação.
- A confirmação de pagamento poderá ser registrada por integração e webhook do provedor Pix. O webhook atualiza a situação financeira e a conciliação da loja, mas **não dispara sorteio nem libera lote**, pois os sorteios já acontecem automaticamente pela fila geral.
- Neste modelo, o webhook também é responsável por confirmar a quitação do ciclo de cobrança da loja e liberar novas emissões. Essa liberação é independente do mecanismo de sorteio: o webhook não inicia, pausa, repete ou altera sorteios; apenas atualiza o financeiro e o estado de bloqueio/liberação de novas emissões da loja.
- A loja não poderá continuar acumulando emissões indefinidamente sem pagar: ao atingir 100 cupons não quitados no controle financeiro individual, novas emissões serão bloqueadas até a confirmação do pagamento. A loja pode, porém, gerar a cobrança e quitá-la antes desse limite. Cupons já emitidos permanecem válidos e participam dos sorteios gerais.
- A cobrança e o acompanhamento de inadimplência serão uma atividade administrativa e comercial conduzida pelo responsável pela plataforma, fora da lógica automática de sorteios. O aplicativo fornece os dados, cálculos, extratos, cobranças e indicadores necessários para apoiar essa administração.

### 5.1 Separação obrigatória entre lotes de sorteio e lotes de cobrança

Existem **dois controles independentes**, que não podem compartilhar a mesma contagem, composição, identificador de lote, estado ou regra de fechamento:

**A. Lotes de sorteio — fila global da plataforma**
- Existe uma única fila global, compartilhada por todas as lojas.
- Cada cupom válido entra imediatamente na fila global quando é emitido, sem depender de pagamento da loja.
- A cada 100 cupons da fila global, o servidor fecha um lote de sorteio e realiza automaticamente um sorteio individual, com exatamente um ganhador.
- Um lote de sorteio pode conter cupons de várias lojas. Não existe exigência de 100 cupons da mesma loja.
- O pagamento, a cobrança, a inadimplência ou o bloqueio de uma loja não podem iniciar, adiar, cancelar, alterar ou impedir qualquer sorteio. Cupons já emitidos continuam participando normalmente.

**B. Lotes/ciclos de cobrança — controle individual de cada loja**
- Cada loja possui sua própria contagem financeira de cupons emitidos. Essa contagem não é a fila global e não corresponde aos lotes de sorteio.
- Para cada cupom emitido pela loja, o sistema registra o valor devido à plataforma com base no percentual daquela loja e no snapshot gravado no cupom.
- A loja pode solicitar e pagar uma cobrança Pix a qualquer momento, inclusive depois de emitir apenas um cupom. O painel deve permitir gerar o QR Code de pagamento antes de chegar a 100 cupons.
- Quando a loja completa 100 cupons ainda não quitados nesse controle financeiro, fecha-se um ciclo de cobrança daquela loja, calculado pela soma dos valores devidos dos cupons que o compõem.
- Ao atingir 100 cupons sem quitação, a emissão de novos cupons fica bloqueada **somente para aquela loja** até a confirmação do pagamento devido. O bloqueio não afeta outras lojas, cupons já emitidos, consultas, resgates, a fila global nem os sorteios.
- Após a confirmação autêntica do pagamento, o sistema registra a quitação e libera novas emissões para a loja. A contagem financeira inicia o próximo ciclo, sem alterar ou reabrir lotes de sorteio.
- A cobrança pode ser gerada antes do limite; o limite de 100 é a trava máxima de emissão sem quitação, não uma condição para permitir o pagamento.
- Cada cobrança deve ter referência própria e vínculo explícito à loja e aos cupons/valores quitados. Evitar cobranças duplicadas para os mesmos valores.
- A baixa de pagamento via webhook/consulta/reconciliação atualiza exclusivamente o financeiro e a permissão de emissão da loja. **Nunca dispara nem condiciona sorteio.**

**Regra de implementação:** os lotes globais de sorteio e os ciclos/lotes financeiros por loja devem ser entidades ou controles logicamente separados. Não reutilizar o mesmo contador ou registro para representar os dois processos. A conclusão de um lote de sorteio não fecha a cobrança de uma loja; a conclusão ou quitação de uma cobrança não fecha nem libera um lote de sorteio.

---

## 6. Formação automática dos lotes e processamento dos sorteios

- O evento que dispara a formação e o sorteio de um lote é a entrada do centésimo cupom válido na fila geral, e não um pagamento Pix.
- Ao completar 100 cupons, o servidor deve registrar o lote, congelar sua composição e executar automaticamente o sorteio correspondente.
- O sistema deve manter a ordem de entrada dos cupons e garantir que cada cupom seja atribuído uma única vez a um único lote.
- O sorteio deve ser independente para cada lote de 100 cupons, mesmo quando os participantes forem originários de várias lojas.
- O processamento deve ser confiável e idempotente: falhas, repetições de eventos ou reinicializações não podem gerar dois resultados para o mesmo lote nem deixar um lote completo sem processamento.
- Cada lote deve guardar os 100 cupons participantes, a loja de origem de cada um, o resultado, a data/hora, a versão do procedimento de sorteio e os registros técnicos necessários para auditoria.
- O pagamento de uma loja, a geração de uma cobrança Pix ou a confirmação de um webhook não inicia, interrompe, altera ou repete um sorteio.
- A inadimplência de qualquer estabelecimento não pode impedir o sorteio de um lote completo nem alterar a participação de um consumidor.
- **Regra separada de limite de emissão e cobrança:** além dos lotes gerais de sorteio de 100 cupons, cada loja possui seu próprio controle financeiro, contado individualmente pelos cupons ainda não quitados. O administrador pode gerar uma cobrança Pix a qualquer momento; ao completar o limite configurado (100 cupons como referência) sem quitação, novas emissões daquela loja são bloqueadas até a confirmação do pagamento pelo webhook.
- Esse limite por loja não cria lote de sorteio exclusivo, não altera a fila geral e não condiciona sorteios ao pagamento. Os cupons já emitidos continuam participando normalmente dos lotes gerais, e os sorteios continuam automáticos mesmo enquanto a loja aguarda pagar a cobrança.

## 7. Separação operacional e financeira por estabelecimento

- A fila de participação e os lotes de sorteio são gerais e compartilhados por todos os estabelecimentos.
- Embora os cupons de lojas diferentes possam participar do mesmo lote, cada cupom mantém sua identificação de origem: loja, maquininha/caixa, funcionário, compra, valor e data/hora.
- Os dados administrativos e financeiros continuam separados por estabelecimento. Cada loja só pode consultar seus próprios cupons, vendas, valores devidos, cobranças, pagamentos e indicadores.
- O administrador geral pode consultar a fila global, a composição de cada lote, os sorteios e os dados financeiros individualizados de todas as lojas.
- O valor devido por uma loja continua sendo responsabilidade daquela loja, ainda que seus cupons tenham sido sorteados em lotes compartilhados com cupons de outros estabelecimentos.
- A situação de pagamento de uma loja não pode bloquear, retirar ou prejudicar cupons já emitidos, nem impedir que eles sejam sorteados na fila geral.
- Eventual bloqueio por inadimplência pode impedir novas emissões pela loja, conforme política comercial e administrativa a ser definida, mas não altera cupons já emitidos nem resultados já produzidos.

## 8. Painel do administrador da loja

O administrador da loja deve conseguir consultar:

- Total de compras registradas pela loja.
- Quantidade de cupons emitidos pela loja e sua situação na fila geral (aguardando completar lote, já sorteados ou premiados).
- Histórico de compras e cupons, identificando a maquininha/caixa e o funcionário responsável.
- Valores acumulados e percentual devido à plataforma.
- Histórico das cobranças e pagamentos da loja, com valores, datas e identificadores.
- Histórico dos sorteios gerais dos quais participaram cupons emitidos pela loja, incluindo o resultado do próprio cupom.
- Cadastro, situação e acessos das maquininhas/caixas vinculados à loja.
- Opção para consultar valores devidos e gerar QR Code Pix para pagamento.
- Contador do ciclo de cobrança atual, com quantidade de cupons emitidos em relação ao limite liberado para a loja.
- Cobrança Pix/QR Code gerada automaticamente quando o ciclo atinge o limite, com valor calculado pelo percentual individual da loja aplicado aos valores das compras daquele ciclo.
- Situação do pagamento e do bloqueio de novas emissões; após confirmação do webhook, indicação de que um novo ciclo foi liberado.

## 9. Painel do administrador geral

O painel do administrador geral deve manter como referência o painel administrativo atual da módulo numérico legado, com organização visual familiar e bem acabada. A adaptação deve substituir os indicadores de jogos pelos indicadores da nova plataforma: cupons/vales emitidos, cupons premiados e demais situações relevantes. Não deve conservar telas ou funções de acompanhamento de rodadas e números sorteados, pois o novo produto funciona por cupons premiados.

### 9.1 Indicadores principais no topo

- Os indicadores mais importantes devem ficar em uma faixa de destaque no topo da página, fora dos menus, visíveis assim que o administrador entrar no painel.
- Mostrar, no mínimo, quantidade total de cupons/vales emitidos, quantidade de cupons premiados, quantidade de prêmios aguardando resgate, quantidade de prêmios resgatados e quantidade de prêmios expirados.
- Apresentar também o total de lojas cadastradas/ativas e os indicadores financeiros globais relevantes.
- Os números devem refletir o movimento geral da plataforma, com atualização em tempo real ou na menor latência tecnicamente viável.
- A interface deve ser organizada, clara e visualmente agradável, sem excesso de menus ou informações pouco úteis.

### 9.2 Administração das lojas e visão geral

- O administrador geral pode criar lojas e criar/vincular o respectivo administrador.
- Pode consultar, editar, ativar ou suspender lojas e administradores, conforme as permissões administrativas.
- Pode consultar o número de acessos/maquininhas criados por cada loja e o limite liberado para aquele estabelecimento, mas não criar esses acessos em nome da loja.
- Pode abrir o detalhe de cada estabelecimento para consultar cupons emitidos, cupons premiados, prêmios resgatados/expirados e situação financeira.
- Os dados devem permitir filtros por loja e período, mantendo também os totais globais.

### 9.3 Lista de cupons premiados e acompanhamento de ganhadores

- Os cupons premiados devem ficar disponíveis em uma área própria para consulta, sem exigir acompanhamento de números ou rodadas.
- A lista deve mostrar as informações necessárias para identificar o prêmio, como cupom, valor, loja de origem, data do sorteio, prazo final e situação atual.
- O administrador geral pode consultar os prêmios ainda não resgatados e seus prazos, sem dados pessoais do consumidor e sem opção de contato.
- O prêmio fica disponível para resgate pelo consumidor durante **30 dias corridos** desde o sorteio.
- Durante esse prazo, o painel acompanha o estado e a contagem regressiva, sem tentar localizar o ganhador.
- Ao completar **30 dias corridos** sem resgate, o sistema retira o direito de resgate do consumidor e muda automaticamente o prêmio para **DISPONÍVEL PARA A LOJA**, liberando o saque exclusivamente ao administrador da loja emissora.
- O administrador geral não pode estender o prazo, cancelar o prêmio, sacar ou dar baixa nele.

### 9.4 Simplicidade do painel

- Não haverá necessidade de painel para acompanhar rodadas, números sorteados ou etapas manuais de sorteio. O administrador apenas consulta os cupons premiados e seus estados.
- O painel deve concentrar a operação em indicadores globais, gestão de lojas/administradores, visão financeira e acompanhamento dos prêmios, sem ferramentas desnecessárias.
- O administrador geral não cria maquininhas nem acessos operacionais; essa função pertence ao administrador de cada loja, na área **Loja**.

## 10. Consulta do QR Code, comunicação e prazo do prêmio

- A leitura do QR Code por um celular comum ou navegador serve **somente para consultar o resultado**: informa se o cupom foi premiado ou não e, se foi, apresenta o valor do prêmio e a orientação para resgatá-lo em um estabelecimento credenciado.
- Na consulta pública do QR Code não haverá botão para iniciar resgate, confirmar recebimento, solicitar saque ou executar qualquer outra ação.
- A mensagem para o ganhador deve orientar: **“Dirija-se preferencialmente à loja onde você recebeu este cupom para resgatar seu prêmio.”** A orientação favorece o estabelecimento que emitiu o cupom, mas não restringe o resgate a ele.
- O prêmio só poderá ser resgatado na loja emissora do cupom. A maquininha que realiza o resgate deve estar autenticada em um acesso operacional vinculado à mesma loja emissora.
- A consulta pública não deve exibir telefone nem outros dados pessoais do consumidor.
- A plataforma não coleta dados de contato do consumidor e não realiza comunicação ativa com ganhadores.
- O prazo para resgatar começa no momento em que o sorteio é realizado. O prêmio fica disponível por **30 dias corridos**.
- Ao completar 30 dias sem resgate, o prêmio muda automaticamente para **expirado**. A expiração ocorre exclusivamente por regra automática do sistema, sem ação ou autorização manual de qualquer administrador.
- Ao completar **20 dias corridos** desde o sorteio sem resgate, o prêmio deve ser movido automaticamente para a área de **Urgência / Contato** do administrador geral. Ele permanece válido até completar 30 dias.
- Ao completar **30 dias corridos** sem resgate, o prêmio expira automaticamente, mesmo que nenhuma tentativa de contato tenha sido realizada ou que o ganhador não tenha respondido.
- Na consulta pública de um QR Code expirado, deve aparecer uma mensagem clara informando que o prêmio ficou disponível por 30 dias para retirada e que o prazo terminou. A mensagem poderá informar que a plataforma tentou contato sem sucesso somente quando houver registro real de tentativa(s) de contato sem resposta; o sistema não deve afirmar uma tentativa que não aconteceu.
- Um prêmio expirado não pode ser resgatado pela leitura do QR Code original nem por uma segunda via.
- Quando o prêmio estiver se aproximando do fim do prazo e continuar sem resgate, a plataforma deverá entrar em contato com o ganhador para avisá-lo e orientá-lo sobre como resgatar. A antecedência exata da mensagem ainda será definida.
- O procedimento de contato e recuperação para quem perdeu o cupom está descrito na seção 11.4.

## 11. Resgate do prêmio exclusivamente pela maquininha credenciada

**Regra central: somente o aplicativo (APK) autorizado de uma maquininha vinculada a estabelecimento credenciado pode executar o resgate e dar baixa no prêmio. A consulta por celular comum é apenas informativa.**

### 11.1 Leitura informativa pelo consumidor

- O consumidor pode ler o QR Code com a câmera do celular ou abrir o endereço de consulta em um navegador.
- A página apresenta apenas o resultado do cupom: não premiado ou premiado, o valor correspondente e a orientação para procurar um estabelecimento credenciado.
- A página não oferece botões de iniciar resgate, confirmar recebimento, dar baixa ou sacar.
- O QR Code de consulta não concede ao consumidor permissão para concluir a operação de resgate.

### 11.2 Leitura e resgate pelo aplicativo da loja

- A leitura do QR Code pelo APK da maquininha foi **testada e confirmada pelo usuário nos equipamentos utilizados no projeto**. As maquininhas possuem Android 11 instalado por ROM modificada, câmera integrada e impressora térmica.
- O APK possui a função de escanear o QR Code usando a câmera integrada da maquininha.
- A câmera de alguns equipamentos tem qualidade limitada e pode apresentar dificuldade para ler o QR Code diretamente no papel. Quando isso acontecer, o consumidor poderá apresentar uma imagem/print do QR Code ampliada na tela do celular para facilitar a leitura.
- O ganhador apresenta o QR Code original impresso ou sua representação digital na tela do celular.
- Um funcionário ou responsável da loja usa o APK da maquininha credenciada para ler o QR Code.
- Após a leitura, o APK consulta o servidor e apresenta a situação do prêmio e sua validade. Se estiver premiado, válido e ainda não pago, apresenta exatamente as duas opções da seção 11.3: **Saque para a loja** ou **Transferência Pix para o cliente**.
- **A leitura do QR Code impresso e a leitura da segunda via digital levam ao mesmo fluxo de resgate**, sem diferença de permissões ou de valor.
- **Somente uma maquininha autenticada na loja emissora poderá concluir o resgate do cupom**, e o servidor deverá conferir esse vínculo antes de aceitar a operação.
- Não haverá mensagens ou contato ativo da plataforma com o ganhador. Durante os 30 dias, o consumidor pode resgatar presencialmente somente na loja emissora; após esse prazo, somente o administrador dessa mesma loja pode sacar o prêmio liberado por Pix automático para a chave cadastrada da loja.
- O servidor deve validar automaticamente se o prêmio está ativo, dentro do prazo e ainda não resgatado. Não haverá necessidade de autorização em tempo real do administrador geral ou do dono da loja.
- A operação fica vinculada à loja emissora (que obrigatoriamente também é a loja que realiza o resgate), à maquininha, ao funcionário, ao prêmio, à modalidade e ao valor.

### 11.3 Duas opções de pagamento após a leitura do QR Code premiado

Depois de validar que o cupom está premiado, dentro do prazo e ainda não foi resgatado, o APK deve apresentar o valor do prêmio e **exatamente duas opções**:

1. **Saque para a loja**
   - O sistema transfere automaticamente o valor do prêmio para a chave Pix da própria loja, previamente cadastrada e validada.
   - O operador não digita a chave da loja. A tela mostra o valor e os dados de destino mascarados; o operador apenas pressiona **Confirmar**.
   - Essa opção representa que o consumidor recebeu mercadorias da loja. O sistema registra a modalidade como **mercadoria**, embora a liquidação financeira da plataforma seja uma transferência Pix para a loja.
   - O pagamento não deve ser descrito como Pix ao consumidor: o destino da transferência é a loja.

2. **Transferência Pix para o cliente**
   - O operador informa na maquininha a chave Pix do consumidor e o tipo da chave (CPF/CNPJ, telefone, e-mail ou aleatória).
   - Antes da confirmação, o APK mostra o valor do prêmio e os dados de destino mascarados para conferência.
   - Após a confirmação, a plataforma executa a transferência diretamente para a chave Pix informada. O dinheiro não passa pela conta da loja.
   - Essa opção representa pagamento em dinheiro ao consumidor e deve ser registrada como **Pix direto ao cliente**.

As opções são mutuamente exclusivas. Não existe uma opção separada para o operador marcar “mercadoria” ou “dinheiro”, nem uma escolha prévia do administrador da loja. A opção escolhida no APK define o destino do Pix e a classificação do resgate.

O servidor deve validar o cupom, prazo, loja emissora, operador, permissões e estado financeiro. A baixa definitiva só ocorre depois da confirmação confiável do provedor Pix. Para ambas as modalidades, registrar tentativa persistente e idempotente antes de chamar o provedor; tratar timeouts e estados ambíguos por consulta e conciliação; e nunca repetir uma transferência incerta sem verificar a anterior. O mesmo prêmio não pode ser liquidado pelas duas opções nem gerar transferências duplicadas.

A auditoria registra modalidade, cupom/prêmio, valor, loja emissora, operador, maquininha, horário, destino mascarado, provedor e identificador externo da transferência. A chave Pix completa e segredos não podem aparecer em telas de auditoria ou logs.

Se o operador cancelar antes de confirmar, nenhuma transferência é solicitada e o prêmio permanece disponível. Se a transferência ficar pendente ou ambígua, o prêmio permanece em processamento até conciliação. Depois da confirmação do pagamento e da baixa, uma nova leitura informa que o prêmio já foi pago e não oferece novamente as opções.

A origem dos recursos, tarifas, limites, saldo/garantia e conciliação dos dois tipos de transferência devem ser definidos na integração financeira. A existência de API de cobrança Pix não comprova que a transferência de saída esteja disponível.

### 11.4 Prazo de 30 dias e transferência do direito de resgate à loja de origem

- A emissão do cupom não solicita nem armazena telefone, WhatsApp, nome ou qualquer outro contato do consumidor. Não haverá contato ativo com ganhadores, mensagens, links de recuperação ou segunda via digital enviada pela plataforma.
- O prazo de resgate pelo consumidor é de **30 dias corridos**, contado a partir da data e hora em que o sorteio daquele cupom for concluído e o prêmio for registrado.
- Durante esses 30 dias, o consumidor só poderá resgatar o prêmio na própria loja que emitiu o cupom vencedor, apresentando o cupom/QR Code e comparecendo presencialmente. Nenhuma outra loja credenciada poderá consultar para pagamento, autorizar, entregar ou liquidar esse prêmio.
- Se o consumidor não resgatar dentro do prazo, o prêmio deixa de estar disponível para ele. O sistema deverá alterar automaticamente o estado para **DISPONÍVEL PARA A LOJA**, sem apagar o histórico nem o registro do ganhador.
- A partir dessa mudança, somente o administrador autenticado da **loja que emitiu o cupom vencedor** poderá solicitar o saque do valor para a própria loja, por uma opção específica na área administrativa da loja.
- O administrador geral não poderá sacar, cancelar, transferir, editar o ganhador ou dar baixa nesse prêmio. A área geral poderá apenas consultar o histórico e o estado, sem ação de saque ou cancelamento.
- O direito da loja de origem só é liberado depois de completados os 30 dias. Antes disso, a loja não pode sacar nem reservar o prêmio em nome próprio.
- Cada loja deverá manter uma chave Pix de recebimento cadastrada e validada em seu próprio cadastro financeiro. A chave e os dados do titular devem ser armazenados de forma protegida; telas e logs devem exibir apenas dados mascarados quando possível. Alterações da chave exigem autenticação reforçada, validação e trilha de auditoria.
- O saque da loja será automático via Pix, usando a mesma integração de transferência Pix já adotada pelo fluxo de saque/pagamento de prêmios da plataforma, adaptada para identificar a loja como beneficiária. Não será uma solicitação para pagamento manual.
- O saque deve usar uma referência/idempotency key única e estável por cupom/prêmio, registrar a tentativa antes de chamar o provedor, consultar/reconciliar estados ambíguos e nunca repetir uma transferência sem verificar a anterior. O provedor deve confirmar a liquidação antes de marcar o prêmio como pago.
- O registro financeiro e a auditoria devem identificar o cupom vencedor, lote global, loja emissora/beneficiária, valor integral do prêmio, chave Pix mascarada, titular validado, administrador solicitante, horário, provedor, identificador da transferência, estado/resposta do provedor e resultado final. Não registrar chave Pix completa nem segredos em logs.
- Uma repetição da solicitação, webhook ou rotina de conciliação não poderá gerar um segundo pagamento. Se o resultado da transferência for incerto, o prêmio permanece em processamento até reconciliação; não se cria uma nova transferência automaticamente sem confirmação de que a anterior não foi executada.
- Depois que a loja concluir o saque, o prêmio passa para **RESGATADO PELA LOJA** e não poderá ser novamente resgatado pelo consumidor ou por qualquer outra loja.
- O sistema deve executar a mudança de estado mesmo que ninguém esteja acessando o painel. A rotina de vencimento precisa ser confiável, repetível e protegida contra concorrência, sem depender de ação manual do administrador geral.


### 11.6 Regra definitiva de propriedade e liquidação por loja

- **O cupom pertence à loja que o emitiu.** Esse vínculo é permanente e acompanha o cupom desde a emissão, passando pela fila/lote global, sorteio, consulta, resgate do consumidor, eventual expiração e saque pela loja.
- O sorteio é global: cupons de lojas diferentes podem integrar o mesmo lote de 100. Isso não cria uma carteira ou responsabilidade compartilhada entre as lojas. Cada cupom vencedor continua sendo obrigação operacional e financeira exclusiva da loja que o emitiu.
- O consumidor deve resolver o recebimento exclusivamente com a loja emissora. Durante os 30 dias, só essa loja pode validar o QR Code e operar uma das duas opções definidas na seção 11.3: transferência Pix para a chave pré-cadastrada da loja (registrada como mercadoria entregue ao consumidor) ou transferência Pix direta para a chave informada pelo consumidor. Outra loja credenciada não pode concluir a operação.
- A consulta pública do QR Code pode informar o estado do cupom e identificar a loja emissora, mas não permite que outra loja execute o pagamento. As APIs devem validar no servidor a correspondência entre o cupom e a loja autenticada, não confiar em identificadores enviados pela interface.
- Após 30 dias corridos do sorteio concluído, se o consumidor não tiver resgatado, somente o administrador autenticado da loja emissora pode acionar **Sacar prêmio** no painel Loja. O pagamento será automático por Pix para a chave cadastrada e validada daquela loja.
- A chave Pix de recebimento é dado financeiro da loja, não do cupom nem do funcionário. Deve ser cadastrada/alterada pelo administrador autorizado, protegida em repouso, mascarada nas telas e logs e sujeita a validação do titular. O saque usa a chave vigente e validada no momento da solicitação; a auditoria preserva a identificação segura do destino efetivo.
- O saque automático exige registro persistente da transferência, chave de idempotência única por prêmio, estados de processamento/falha/pago, referência do provedor, webhook e rotina de conciliação. A baixa definitiva só ocorre após confirmação confiável de pagamento pelo provedor.
- A operação registra a procedência completa: cupom, lote, compra/valor, loja emissora, loja beneficiária, administrador solicitante, chave mascarada/tipo, valor transferido, provedor, identificador externo, horários, tentativas e resultado. O administrador geral pode consultar e auditar, mas não pode iniciar, substituir, cancelar ou receber esse saque.
- Não existe resgate em qualquer loja da rede. A regra anterior de permitir que o consumidor recebesse em qualquer estabelecimento credenciado fica revogada e deve ser removida de telas, APIs, permissões, documentação, testes e textos destinados ao consumidor.
- Nenhum operador de outra loja, administrador geral ou funcionário pode transferir o vínculo do cupom ou reivindicar o prêmio. Exceções operacionais não podem ser resolvidas alterando o dono do cupom; devem seguir procedimento de suporte/auditoria sem pagamento por terceiro.

### 11.5 Baixa automática pela operação de resgate

- A baixa do prêmio acontece no servidor como consequência da operação válida concluída pelo APK da maquininha.
- Não haverá botão ou permissão para o administrador geral cancelar, sacar ou dar baixa manualmente em prêmios.
- O resgate do consumidor dentro dos 30 dias ocorre presencialmente, com apresentação do QR Code e entrega do prêmio exclusivamente pela loja emissora.
- Depois dos 30 dias, o saque fica disponível exclusivamente ao administrador da loja de origem, pela área administrativa dessa loja. O administrador geral não participa dessa operação.
- O saque da loja e a baixa definitiva devem ocorrer de forma atômica e idempotente, com auditoria e proteção contra solicitações simultâneas.
- A conclusão da operação deve invalidar imediatamente novas tentativas de resgate daquele prêmio em qualquer outra loja ou maquininha.
- O servidor deve impedir resgates simultâneos ou duplicados, mesmo se duas maquininhas tentarem processar o mesmo QR Code ao mesmo tempo.
- Cada operação deve gerar trilha de auditoria com data/hora, identificador do prêmio, estabelecimento que resgatou, maquininha, responsável, modalidade, valor, identificação da transferência e resultado.

## 12. Modalidades de liquidação e responsabilidades financeiras

- Durante os 30 dias de prazo do consumidor, a maquininha apresenta exatamente as duas opções descritas na seção 11.3:
  - **Saque para a loja:** a plataforma transfere o valor para a chave Pix pré-cadastrada da loja emissora. Essa operação é classificada no sistema como **mercadoria**, pois representa que o consumidor recebeu mercadorias da loja.
  - **Transferência Pix para o cliente:** a plataforma transfere o valor diretamente para a chave Pix informada pelo consumidor na maquininha. Essa operação é classificada como **dinheiro**.
- A escolha é feita no momento da leitura/resgate pela maquininha, não por configuração prévia do administrador da loja.
- As duas modalidades são exclusivas por prêmio. A confirmação de uma transferência impede a execução da outra.
- Na modalidade **Saque para a loja**, a chave de destino é a chave cadastrada e validada da loja; o operador não a informa novamente. Na modalidade **Transferência Pix para o cliente**, o operador informa a chave e o tipo de chave do consumidor, que são validados no servidor.
- O Pix direto ao cliente não passa pela conta da loja. O Pix para a loja não é um Pix ao consumidor: é a liquidação destinada à loja, classificada como mercadoria entregue.
- Após os 30 dias sem resgate pelo consumidor, somente o administrador da loja emissora poderá sacar o prêmio expirado para a chave Pix cadastrada da própria loja, conforme a seção 11.4. Esse é um fluxo administrativo distinto das duas opções de resgate apresentadas na maquininha.
- A integração financeira deve definir a origem dos recursos, tarifas, limites, validação de titularidade, saldo/garantia, conciliação e tratamento de transferências pendentes, falhas ou ambíguas. A disponibilidade de API de cobrança não comprova disponibilidade de API de transferência.
- Os termos da promoção devem explicar ao consumidor que a opção classificada como mercadoria é liquidada por Pix à loja, enquanto a opção classificada como dinheiro é paga por Pix diretamente ao consumidor.

## 13. Regras essenciais de segurança e auditoria

1. Os dados financeiros, operacionais e os prêmios são segregados por loja; cada estabelecimento só acessa, resgata e recebe pagamentos dos cupons que ele próprio emitiu, embora a fila e os lotes de sorteio sejam globais.
2. Cada maquininha/caixa possui credenciais próprias e só pode emitir cupons para a loja à qual está vinculada.
3. Cada cupom deve estar vinculado de forma permanente a uma única loja emissora, compra, maquininha/caixa e operador; depois, deve ser atribuído uma única vez a um lote geral. O vínculo à loja nunca muda, mesmo quando o lote mistura cupons de vários estabelecimentos.
4. A entrada do centésimo cupom válido na fila geral fecha o lote e dispara o sorteio automático no servidor, sem depender de pagamento.
5. A confirmação Pix por webhook atualiza somente o financeiro da loja e não pode liberar, iniciar, interromper ou repetir sorteios.
6. O processamento da fila e dos sorteios deve ser idempotente: eventos repetidos não podem duplicar lotes ou resultados.
7. Cada lote deve conter a quantidade de cupons definida na versão de regra aplicada àquele lote e gerar a quantidade de ganhadores distintos configurada nessa mesma versão.
8. Deve existir trilha de auditoria para emissões, entrada na fila, composição dos lotes, sorteios, cobranças, pagamentos, bloqueios e resgates.
9. O administrador de uma loja não pode acessar dados de outra loja nem executar ações na administração geral.
10. No prazo de resgate, a maquininha apresenta exatamente duas opções mutuamente exclusivas: **Saque para a loja**, com Pix para a chave pré-cadastrada da loja e classificação do prêmio como mercadoria entregue ao consumidor; ou **Transferência Pix para o cliente**, com Pix direto para a chave informada pelo consumidor e classificação como dinheiro.
11. No Pix direto ao cliente, a chave e seu tipo são informados na maquininha, validados no servidor e usados em uma transferência de saída da plataforma. A auditoria registra a modalidade, loja emissora, maquininha, operador, valor, horário e referência do provedor, sem expor a chave completa.
12. O mesmo prêmio não pode ser liquidado por mais de uma modalidade. Transferências Pix pendentes ou de resultado ambíguo permanecem em conciliação e não podem ser repetidas sem consulta ao provedor.

## 14. Exemplo ilustrativo do fluxo

1. Um supermercado possui cinco caixas, cada um com uma maquininha e credenciais próprias.
2. Em cada caixa, o funcionário registra o valor da compra e emite o cupom com QR Code.
3. O cupom entra imediatamente na fila geral, junto com os cupons das demais lojas.
4. Quando a fila geral completa a quantidade de cupons definida na regra vigente daquele lote, o servidor fecha o lote e seleciona automaticamente a quantidade configurada de ganhadores distintos.
5. A plataforma calcula e registra separadamente o valor devido pelo supermercado e disponibiliza a cobrança Pix.
6. Quando o supermercado paga, o webhook atualiza seu extrato financeiro, sem interferir no sorteio já realizado ou nos próximos.
7. Se a loja ficar inadimplente, poderá ser bloqueada para novas emissões conforme política definida, mas os cupons já emitidos continuam participando normalmente.

## 16. Área operacional da maquininha (APK)

A maquininha terá uma área operacional própria para registrar compras, emitir cupons, consultar QR Codes e resgatar prêmios. Essa área deverá ser construída a partir da inspeção e adaptação da atual área do cambista, especialmente dos objetos e recursos que já funcionam, como a leitura/escaneamento de QR Code. O reaproveitamento deverá seguir a diretriz de refatoração limpa da seção 4.1: não manter código incompatível nem criar remendos.

### 16.1 Registro da compra e emissão do cupom

- A tela de registro da maquininha terá **um único campo de entrada: Valor da compra**, obrigatório.
- Não haverá campo de nome, telefone, WhatsApp ou qualquer dado de contato do consumidor.
- O campo de valor deverá aceitar reais e centavos, com formatação monetária correta e validação para impedir valores inválidos ou vazios.
- A interface deverá ser projetada para a tela comprida da maquininha: valor em destaque na parte superior e teclado numérico grande na parte inferior, com distância e espaçamento suficientes para que o teclado não cubra o valor digitado.
- A disposição deve facilitar a leitura e reduzir erros de digitação. O valor deverá permanecer claramente visível durante a digitação.
- Depois de informar o valor, o operador usa o botão **Confirmar**. A tela apresenta o valor da compra em tamanho grande para conferência antes da impressão.
- Após a conferência, o operador usa o botão **Imprimir**. O sistema gera o QR Code individual, apresenta o cupom/QR Code na tela da própria maquininha e envia o mesmo cupom para a impressora térmica.
- A versão exibida na tela e a versão impressa devem ser espelhos uma da outra, conforme a especificação visual dos dois recibos registrada separadamente no projeto.
- A emissão deve manter o identificador interno único do cupom, mesmo que esse número não apareça visualmente no recibo.
- A operação registra somente o valor da compra, loja, maquininha, funcionário e data/hora, e insere o cupom na fila geral de sorteio conforme as regras da seção 4.

### 16.2 Leitura do QR Code e consulta do resultado

- A área operacional terá um botão visível para **Ler QR Code** ou **Escanear QR Code**.
- O recurso de leitura existente na atual área do cambista deverá ser inspecionado e, se tecnicamente adequado, migrado/adaptado para a área da maquininha, preservando sua capacidade comprovada de leitura.
- Após a leitura, o APK consulta o servidor e apresenta o resultado do cupom, indicando claramente se está premiado, não premiado, expirado ou já resgatado.
- Quando o cupom estiver premiado, válido e ainda não pago, a tela apresenta o valor do prêmio e exatamente duas opções: **Saque para a loja** e **Transferência Pix para o cliente**.
- Se o cupom não estiver premiado, estiver expirado, já resgatado ou em processamento de pagamento, as opções de pagamento não devem ser exibidas.

### 16.3 Resgate e baixa do prêmio

- Após a leitura de um cupom premiado e válido, o APK apresenta exatamente duas opções: **Saque para a loja** e **Transferência Pix para o cliente**.
- **Saque para a loja:** o destino é a chave Pix da loja emissora, previamente cadastrada e validada. O operador não digita essa chave; confere o valor e o destino mascarado e pressiona **Confirmar**. A transferência Pix para a loja é classificada no sistema como **mercadoria**, representando que o consumidor recebeu mercadorias da loja.
- **Transferência Pix para o cliente:** o operador informa a chave Pix do consumidor e o tipo da chave (CPF/CNPJ, telefone, e-mail ou aleatória). O APK mostra o valor e o destino mascarado para conferência; após confirmação, a plataforma transfere diretamente ao cliente. Essa modalidade é classificada como **dinheiro**.
- As opções são mutuamente exclusivas. Não deve haver opções adicionais de “pagar em mercadoria” ou “pagar em dinheiro”, nem seleção administrativa prévia que substitua a escolha na maquininha.
- A chave de destino, a titularidade, o valor e as permissões devem ser validados pelo servidor. Não confiar em valores, titularidade ou resultados informados apenas pelo APK.
- Ambas as opções são transferências Pix de saída. Cada tentativa deve ser persistida antes da chamada ao provedor, usar idempotência estável por prêmio e modalidade e ter conciliação para estados pendentes ou ambíguos. Não repetir uma transferência incerta sem consultar o provedor.
- A baixa definitiva só ocorre após confirmação confiável da transferência pelo provedor. Uma escolha na interface ou o toque em **Confirmar** não provam que o pagamento foi concluído.
- A auditoria registra a modalidade efetiva, valor, cupom/prêmio, loja emissora, maquininha, operador, data/hora, destino mascarado, provedor e identificador externo. A chave Pix completa e segredos não aparecem em logs ou telas de auditoria.
- Uma nova leitura do mesmo QR Code deve informar que o prêmio já foi pago ou que o pagamento está em processamento, sem oferecer uma segunda transferência.
- O servidor deve impedir pagamentos simultâneos/duplicados do mesmo prêmio e rejeitar qualquer tentativa feita por loja diferente da loja emissora.
- O fluxo deve respeitar a propriedade do cupom e as regras de expiração da seção 11.6. O saque administrativo da loja após 30 dias é separado dessas duas opções de pagamento ao consumidor.

### 16.4 Reaproveitamento da área atual do cambista

- A área atual do cambista é a principal referência para construir a área operacional da maquininha, pois já contém objetos e recursos usados pelo sistema, incluindo o mecanismo de escaneamento do QR Code.
- Antes de implementar, deve-se mapear quais componentes, telas, serviços e permissões do cambista são realmente reutilizáveis.
- Os elementos compatíveis devem ser migrados ou refatorados para a nova área operacional, com nomes, responsabilidades e fluxo coerentes com a função de maquininha.
- Elementos exclusivos do antigo fluxo de cambista que não tenham função na promoção devem ser removidos do novo fluxo e, quando deixarem de ser usados em todo o sistema, eliminados com segurança.
- Não se deve simplesmente renomear a área antiga nem manter funcionalidades de cambista escondidas. A área final deve representar claramente as tarefas da maquininha: registrar compra, emitir/imprimir cupom, ler QR Code e resgatar prêmio.

## 17. Área administrativa da loja

A área administrativa do estabelecimento será identificada simplesmente como **Loja**. Ela será uma área enxuta, voltada ao acompanhamento do funcionamento das maquininhas e à gestão dos acessos operacionais.

### 17.1 Criação e acesso do administrador da loja

- O administrador geral é quem cadastra o estabelecimento e cria/vincula seu usuário administrador.
- O administrador da loja recebe as credenciais de acesso à área **Loja** e administra somente o próprio estabelecimento.
- O administrador da loja não pode criar outra loja nem promover a própria conta a administrador geral.

### 17.2 Painel de movimento das maquininhas

- A tela principal deve apresentar um painel simples com o movimento das maquininhas vinculadas à loja.
- Deve mostrar cada maquininha individualmente, sua identificação, situação operacional e quantidade de cupons emitidos no dia.
- Deve apresentar totais da loja, como quantidade total de cupons emitidos no dia e acumulado do período selecionado.
- Os indicadores devem atualizar em tempo real ou com a menor latência tecnicamente viável, para que o administrador acompanhe o movimento enquanto as maquininhas trabalham.
- O administrador deve conseguir consultar o histórico de produção por maquininha e comparar o movimento entre os equipamentos.
- A interface deve deixar claro de qual maquininha veio cada cupom, evitando apresentar apenas totais sem origem.

### 17.3 Cadastro e administração de maquininhas

- A área **Loja** terá uma opção/menu para cadastrar uma nova maquininha ou caixa.
- Ao cadastrar, o administrador cria um acesso operacional com login e senha para uso no APK instalado naquele equipamento.
- O cadastro deve permitir identificar cada equipamento de forma simples, por exemplo: **Maquininha 1**, **Maquininha 2**, **Maquininha 3**, ou por um nome/identificação escolhido pela loja.
- O administrador poderá consultar a lista de maquininhas, identificar quais estão ativas, editar sua identificação, desativar um acesso e redefinir a senha quando necessário.
- A criação de acessos deve ser simples e adequada à rotina de funcionários de loja.
- A decisão técnica entre credencial individual por equipamento ou credencial compartilhada ficará para a etapa de arquitetura. A recomendação funcional é manter uma identidade por maquininha, para que a produção e as operações possam ser auditadas por equipamento.
- Senhas não devem ser armazenadas em texto aberto. O administrador poderá redefinir/gerar uma nova senha e repassá-la ao funcionário, em vez de consultar a senha antiga em texto legível.

### 17.4 Menus de cupons, sorteios e prêmios

A área **Loja** terá menus simples para dar transparência ao movimento do estabelecimento:

- **Cupons emitidos:** lista dos cupons gerados pela loja, com data/hora, valor da compra, maquininha de origem e situação.
- **Sorteios:** lista dos lotes gerais dos quais participaram cupons da loja, com identificação do lote, data do sorteio e resultado relevante para os cupons emitidos pelo estabelecimento.
- **Cupons premiados:** relação dos cupons da loja que foram sorteados como ganhadores, com valor do prêmio, situação e prazo de resgate pelo consumidor.
- **Prêmios liberados para saque da loja:** lista dos prêmios de cupons emitidos pela própria loja cujo prazo de 30 dias terminou sem resgate pelo consumidor. Cada item deverá mostrar valor, cupom, data de liberação e botão **Sacar prêmio**, disponível exclusivamente ao administrador daquela loja.
- **Prêmios resgatados/pagos:** histórico separado dos prêmios pagos ao consumidor e dos prêmios sacados pela loja após o prazo, com modalidade, valor, data e identificação do responsável pela operação.
- **Financeiro:** resumo do percentual devido à plataforma, valores acumulados, cobranças e pagamentos da própria loja, incluindo os valores de prêmios liberados e sacados pela loja.

### 17.5 Limites e simplicidade da área

- O administrador da loja não precisa de ferramentas para controlar a fila geral, formar lotes ou iniciar sorteios. Essas operações são automáticas no servidor.
- O administrador da loja não pode alterar resultados, escolher ganhadores, cancelar prêmios nem sacar prêmios antes do fim dos 30 dias. Depois do prazo, só pode sacar os prêmios liberados que pertencem à própria loja, pelo fluxo específico e auditado; não pode acessar dados de outros estabelecimentos.
- A área não deve acumular ferramentas administrativas desnecessárias. O foco é acompanhar as maquininhas, administrar seus acessos e consultar os registros da própria loja.
- A construção deverá priorizar a adaptação/refatoração de componentes existentes que sejam compatíveis, sem manter funcionalidades antigas sem uso ou criar remendos. A arquitetura final deve seguir a diretriz de código limpo registrada na seção 4.1.

## 15. Pontos que ainda precisam ser definidos

- Como será apresentada no painel a edição do percentual individual da loja e a data de início de vigência de cada alteração.
- Prazos de vencimento, periodicidade de apuração e condições de pagamento das lojas.
- Regras comerciais e contratuais de cobrança, garantias e consequências para inadimplência.
- Critérios objetivos para alertas, suspensão temporária e bloqueio de novas emissões por loja inadimplente, incluindo quem pode aplicar e retirar o bloqueio.
- Como registrar pagamentos parciais, acordos, renegociações, estornos e divergências nos valores devidos.
- Qual provedor Pix será utilizado e como ocorrerá a conciliação automática por webhook. O webhook não terá função de disparar sorteios.
- Como garantir financeiramente a entrega dos prêmios sorteados quando a loja emissora ainda não tiver pago à plataforma, sem transferir a obrigação de resgate ou pagamento para outro estabelecimento.
- Como será feito o procedimento técnico do sorteio, a geração de aleatoriedade verificável e a comprovação do resultado.
- Definir o provedor e a fonte de recursos para o Pix direto ao cliente executado pela plataforma na maquininha, incluindo tarifas, limites, validação de titularidade, conciliação, estornos e tratamento de transferências pendentes/ambíguas.
- Definir o procedimento de contestação sem permitir cancelamento ou saque administrativo indevido, mantendo o direito de saque do consumidor no prazo e da loja de origem após 30 dias.
- Revisão jurídica do modelo de promoção, da fila compartilhada, dos compromissos com consumidores e dos acordos comerciais com os estabelecimentos.

---

**Observação de escopo:** este documento registra as regras e decisões discutidas para orientar o manual e a futura especificação. Não altera o banco de dados, as telas, os pagamentos ou o funcionamento do sistema. A implementação só deverá começar depois da revisão e aprovação da documentação.


## 18. Registro de implementação — 27/11/2026

Esta seção registra o que já foi codificado na branch de desenvolvimento. Ela não substitui as regras funcionais acima e não significa que o fluxo esteja liberado para produção.

### 18.1 Primeira etapa: emissão e fila global de cupons

- Criado o serviço `src/modules/benefits/issue-coupon.ts` para registrar um cupom a partir do valor da compra informado em centavos.
- Criado o endpoint autenticado `POST /api/cashier/coupons`, destinado ao acesso operacional da maquininha.
- A emissão valida o usuário operacional, a loja vinculada e a situação ativa da loja.
- O cupom registra a loja emissora, o operador, o valor integral da compra, o percentual configurado na loja e o valor devido à plataforma calculado em centavos.
- A chave de idempotência é persistida no cupom. Uma repetição com a mesma chave e mesmo operador/loja recupera o cupom existente, sem criar nova participação.
- A alocação na fila geral usa o estado persistente `CouponQueueState`, atualizado atomicamente em uma transação curta. Isso mantém uma única ordem global e impede duas emissões de ocupar a mesma posição ou fechar o mesmo lote.
- Ao registrar o centésimo cupom, o servidor seleciona um único ganhador, marca o lote como sorteado e grava o prazo de resgate de 30 dias.
- O sorteio não consulta o estado de cobrança ou pagamento da loja.
- A emissão não faz mais uma contagem histórica de cupons: reserva atomicamente uma unidade em `Store.outstandingCouponCount`, limitada por `Store.couponLimit` (100 por padrão). A reserva é revertida automaticamente se a transação falhar. Essa verificação não altera a fila global nem o sorteio.
- Criados testes unitários para o cálculo monetário do percentual, incluindo arredondamento, percentual superior a 100% e limite do inteiro persistido.

### 18.2 Limitações e validações ainda pendentes

- Os testes ainda precisam ser executados no ambiente de integração; a criação dos arquivos de teste não equivale a aprovação.
- As migrações `20261127090000_store_billing_coupon_links` e `20261127100000_coupon_queue_and_store_counter` precisam ser aplicadas no banco antes de ativar os novos fluxos. O contador financeiro é inicializado por backfill dos cupons já existentes.
- O fluxo ainda não está integrado à tela operacional do APK nem à impressão do recibo com QR Code.
- Ainda faltam testes de carga e concorrência PostgreSQL com 100, 500, 1.000 e 5.000 emissões simultâneas, incluindo várias lojas, repetição de chaves de idempotência, rollback e fechamento único de lotes.
- Ainda faltam consulta pública do cupom, apresentação do resultado e integração completa do resgate.
- Foi criada a gestão básica de maquininhas na área Loja: o administrador da loja pode listar e criar acessos operacionais individuais, com usuário, senha inicial armazenada como hash e troca obrigatória no primeiro acesso. Edição, bloqueio e redefinição de senha ainda não foram implementados.
- Implementados a geração antecipada da cobrança Pix, o vínculo persistente e exclusivo entre cada cupom e sua cobrança, a consulta do saldo pendente no painel da loja e a conciliação existente por webhook/reconciliação Asaas. A quitação só remove do saldo pendente os cupons associados à cobrança paga; não altera a fila global nem o sorteio.
- Adicionado `Store.outstandingCouponCount`, contador financeiro atualizado por incremento/decremento atômico. O painel usa esse contador para exibir a quantidade pendente sem contar linhas de cupons.
- O webhook e a rotina de reconciliação baixam o contador na mesma transação em que a cobrança muda para `PAID`, usando a quantidade de vínculos da cobrança. A operação é condicional e falha fechada em caso de divergência para impedir contador negativo.
- A cobrança congela seu conjunto de cupons com bloqueio de linha exclusivo da loja, compartilhado com a reserva do contador na emissão. Lojas diferentes não disputam esse bloqueio financeiro.
- A alocação global dos lotes deixou de executar consultas de busca/contagem sob um advisory lock amplo. Agora uma única atualização atômica de `CouponQueueState` atribui a posição; a inserção, o fechamento do lote e a rotação para o próximo lote são confirmados na mesma transação. A ordem global continua sendo um ponto de serialização intencional para preservar lotes globais exatos de 100 cupons.
- Adicionados testes unitários para a baixa exata do contador e para a proteção contra divergência/underflow. Esses testes ainda precisam ser executados.
- Adicionado teste de integração PostgreSQL opt-in que dispara 1.000 emissões concorrentes distribuídas entre 20 lojas, verifica unicidade, contadores, lotes completos e repetição idempotente. Ele exige banco local `meuvalepix_test` e `RUN_POSTGRES_INTEGRATION=1`; ainda não foi executado.
- Nenhuma credencial real do Asaas foi configurada ou utilizada nesta etapa.

**Status:** otimização de emissão e contagem financeira codificada na branch; ainda não validada por execução, testes PostgreSQL ou teste de carga, e não liberada para produção.

---

## 19. Arquitetura, escala e crescimento

> Direção arquitetural para preparar o produto para milhares de maquininhas e grandes picos de emissão. Este documento não declara capacidade já comprovada nem autoriza produção.

### 1. Objetivo

A plataforma deve atender centenas e milhares de maquininhas autenticadas e operando simultaneamente. Deve ser possível aumentar API, workers e banco de dados sem reconstruir as regras de negócio.

"Maquininha conectada" não é o mesmo que "requisições por segundo". O dimensionamento precisa medir sessões simultâneas, emissões por segundo e rajadas, consultas de QR Code, resgates, pagamentos, sincronizações do APK, volume diário e retenção.

A meta não é prometer ausência absoluta de falhas. É absorver picos, preservar operações financeiras e sorteios, recuperar trabalho automaticamente e permitir que outra equipe opere o sistema com documentação.

### 2. Princípios obrigatórios

1. Aplicação stateless: qualquer réplica da API atende qualquer maquininha; estado de sessão não depende da memória local.
2. Escala horizontal: aumentar réplicas da API e workers independentemente.
3. Banco protegido: pool de conexões limitado, consultas indexadas, transações curtas e limites de concorrência.
4. Trabalho assíncrono durável: filas persistentes, retentativas com backoff, dead-letter e idempotência.
5. Consistência financeira: cobrança, saldo, baixa, resgate e pagamento com transações, auditoria e reconciliação.
6. Sorteio verificável: concorrência não pode duplicar posição, lote, ganhador ou resultado.
7. Falha isolada: indisponibilidade de um provedor ou worker não deve derrubar operações que possam ser aceitas com segurança.
8. Operação simples: deploy, migração, restauração, monitoramento e recuperação documentados e automatizados.
9. Evolução incremental: começar com monólito modular bem separado e extrair serviços quando métricas justificarem. Microserviços prematuros aumentam custo e não garantem escala.

### 3. Leitura da implementação atual

A branch já tem bases úteis: Next.js em container, PostgreSQL/Prisma, sessão persistida, idempotência, contador financeiro por loja, estado persistente da fila de cupons, índices, testes PostgreSQL opt-in e pipeline de qualidade.

Ainda há gargalos que precisam ser tratados antes de declarar o sistema preparado para milhares de equipamentos.

#### 3.1 Coordenador global de lotes

O serviço issueCoupon atualiza uma única linha CouponQueueState para atribuir cada posição. Isso preserva a ordem global e lotes exatos de 100, mas serializa as emissões nesse registro. Ao chegar ao centésimo cupom, a transação também consulta os membros, sorteia, fecha o lote e cria o próximo.

Esse é um ponto de contenção conhecido. O teste de 1.000 emissões concorrentes é uma primeira medição, não uma prova de capacidade ilimitada.

Direção: retirar processamento pesado do caminho HTTP e criar um sequenciador dedicado, com fila durável, processamento controlado, métricas de atraso e recuperação. A regra de lote global de 100 deve ser preservada até decisão formal em contrário. Um único fluxo global estritamente ordenado exige coordenação; adicionar réplicas web, sozinho, não remove essa restrição.

Comparar opções com teste de carga e prova de correção:
- PostgreSQL como fila inicial, com outbox e FOR UPDATE SKIP LOCKED;
- broker durável, como Kafka/Redpanda ou serviço gerenciado equivalente, quando o volume justificar;
- particionamento por campanha somente se a regra comercial permitir sorteios independentes. Particionar por loja mudaria a regra global e não pode ocorrer silenciosamente.

#### 3.2 Worker acoplado ao processo web

O start-production inicia Next.js e um worker interno no mesmo container. Ao escalar réplicas web, cada réplica pode iniciar seu próprio scheduler, multiplicando rotinas periódicas.

Direção: separar os processos:
- web: API e interface stateless, várias réplicas;
- worker: consumidores de filas, escaláveis independentemente;
- scheduler: agendador lógico único, com lease distribuído e jobs idempotentes;
- draw-sequencer: consumidor responsável pela ordem global;
- reconciliation: workers para pagamentos e transferências.

Nenhuma rotina pode depender da suposição implícita de que existe apenas uma réplica.

#### 3.3 Conexões e banco

Cada processo cria seu próprio Prisma Client. Multiplicar réplicas sem orçamento de conexões pode ultrapassar a capacidade do PostgreSQL.

Direção:
- pooler PostgreSQL compatível com o modo de conexão do Prisma;
- limites de pool por processo e orçamento total;
- orçamento separado para API, workers e tarefas administrativas;
- medir queries lentas, locks, deadlocks, cache hit, IOPS, CPU, memória e conexões;
- réplicas de leitura apenas para consultas que aceitem consistência eventual;
- escritas financeiras e decisões de sorteio no primário;
- particionar tabelas de alto crescimento somente com evidência e plano de retenção.

Não adicionar réplicas web sem calcular o total de conexões que cada uma abre.

### 4. Arquitetura-alvo

#### 4.1 Caminho de emissão

1. Maquininha envia emissão autenticada com chave de idempotência estável.
2. API valida identidade, loja, limites e formato; grava intenção e evento de outbox em transação curta.
3. API responde com estado explícito: recebido/em processamento ou emitido. Não afirmar que o cupom foi sorteado antes da confirmação do sequenciador.
4. Worker consome eventos com lease, idempotência e retentativa.
5. Sequenciador global atribui posição e lote de forma ordenada e durável.
6. Ao atingir 100, um único processamento fecha o lote e grava o resultado atomicamente.
7. Maquininha consulta o estado por identificador e repete a solicitação sem duplicar cupom.

O APK deve lidar com perda de conexão, timeout e repetição: a mesma chave de idempotência é reutilizada até receber resultado definitivo. Gerar uma chave nova a cada tentativa pode duplicar a operação.

#### 4.2 Filas e eventos

Criar camada de eventos/outbox com identificador único, tipo e versão, entidade e loja, payload mínimo validado, instante de criação, tentativas, próximo retry, lease, estado, erro resumido e dead-letter.

Consumidores devem ser idempotentes. Mensagens podem ser entregues mais de uma vez. A garantia prática é entrega pelo menos uma vez com processamento idempotente, não presumir entrega exatamente uma vez em toda a infraestrutura.

#### 4.3 Separação dos domínios

Manter módulos claros para identidade e autorização; lojas e maquininhas; emissão e consulta de cupons; sequenciamento e sorteios; cobranças e conciliação; resgate e pagamentos; auditoria e relatórios.

A separação lógica vem antes da separação física em serviços.

#### 4.4 Cache e leitura

- CDN para assets estáticos.
- Cache distribuído para dados públicos e pouco mutáveis, com TTL e invalidação explícitos.
- Cache nunca será fonte de verdade para saldo, limite financeiro, status de pagamento ou resultado.
- Consultas com paginação por cursor, limites e índices; nunca retornar histórico ilimitado.
- Evitar polling agressivo do APK; usar backoff, jitter e atualização incremental. Avaliar push quando necessário.

### 5. Resiliência e operação

- Health checks separados para liveness e readiness.
- Timeouts em chamadas externas e no banco.
- Retry com backoff exponencial e jitter, limite de tentativas e dead-letter.
- Circuit breaker para provedores externos.
- Graceful shutdown: parar de aceitar trabalho, terminar ou liberar leases e encerrar conexões.
- Limites por IP, usuário, maquininha e loja com mecanismo compartilhado, nunca memória local de uma réplica.
- Backpressure: fila absorve picos, mas precisa de limite e política clara quando a capacidade for excedida.
- Webhooks autenticados, deduplicados e reconciliados por rotina independente.
- Backup automático, recuperação point-in-time quando disponível e testes periódicos de restauração.
- Migrações compatíveis com deploy gradual, usando expand/contract.

### 6. Observabilidade e governança

Painéis operacionais devem mostrar:
- requisições por segundo, latência p50/p95/p99 e taxa de erro;
- sessões e maquininhas ativas;
- emissões recebidas, concluídas e pendentes;
- tamanho e idade da fila, taxa de consumo e dead-letter;
- espera do sequenciador e contenção no estado global;
- conexões, CPU, memória, locks, queries lentas e I/O;
- sucesso e atraso de webhooks, conciliações e pagamentos;
- erros por versão do APK e da API.

Adicionar logs estruturados com correlation ID, loja, maquininha/usuário e chave de idempotência, sem segredos ou dados sensíveis, além de tracing distribuído e alertas com runbooks.

Documentar como diagnosticar fila parada, banco saturado, provedor indisponível, emissão duplicada, cobrança divergente e restauração de backup.

### 7. Plano de validação de capacidade

Não declarar "suporta milhares" sem testes reproduzíveis em ambiente isolado, com dados realistas.

Matriz inicial:
- 100, 500, 1.000 e 2.000 maquininhas virtuais autenticadas;
- rajadas e taxas sustentadas de emissão em níveis crescentes;
- consultas públicas de QR Code simultâneas;
- repetição de requisições e perda simulada de rede;
- várias lojas atingindo limite financeiro simultaneamente;
- webhook duplicado, atrasado e fora de ordem;
- indisponibilidade temporária do provedor;
- worker reiniciado no meio de um lote;
- banco com latência e conexões limitadas;
- teste prolongado (soak) para detectar vazamento, crescimento de memória e acúmulo de filas.

Cada rodada registra RPS oferecido/concluído, p50/p95/p99, erros, timeouts, duplicidades, fila máxima e tempo de drenagem, CPU, memória, conexões, locks e I/O, e consistência dos contadores, lotes e ganhadores.

Definir SLOs após medir linha de base e custo operacional. Metas provisórias para discussão: aceite de emissão p95 abaixo de 300 ms; processamento assíncrono p95 abaixo de 2 s em carga normal; disponibilidade mensal de 99,9%. Não são garantias até que sejam testadas.

### 8. Fases de implementação

#### Fase 1 — Fundação e segurança operacional
- concluir auditoria dos caminhos críticos;
- corrigir testes, tipos e migrações;
- separar web, scheduler e worker;
- estabelecer orçamento de conexões e pooler;
- health checks, logs, métricas e alertas;
- idempotência de ponta a ponta.

#### Fase 2 — Emissão desacoplada
- introduzir outbox persistente;
- retirar sorteio e processamento pesado do request HTTP;
- implementar sequenciador durável;
- garantir recuperação, retentativa, dead-letter e auditoria;
- migrar sem perder ou duplicar cupons.

#### Fase 3 — Escala horizontal
- API stateless em múltiplas réplicas;
- workers com concorrência configurável;
- scheduler com lease;
- CDN e cache apenas em leituras apropriadas;
- pooler e limites de conexões;
- testes com 1.000 e 2.000 maquininhas virtuais.

#### Fase 4 — Crescimento elevado
- avaliar broker gerenciado e particionamento permitido pelas regras;
- réplicas de leitura para relatórios;
- particionamento/arquivamento de tabelas de grande volume;
- autoscaling baseado em métricas de fila e saturação;
- testes de falha, recuperação e capacidade acima do pico esperado.

### 9. Critérios para considerar pronta para grande escala

A plataforma só será considerada pronta quando:
- múltiplas réplicas web atendem a mesma base sem estado local;
- múltiplos workers processam filas sem duplicar efeitos;
- scheduler não executa jobs duplicados por réplica;
- sequenciador fecha lotes exatos e auditáveis sob concorrência;
- banco permanece dentro do orçamento de conexões e latência;
- testes de carga e soak passam com margem definida;
- falhas de rede, provedor, worker e deploy são recuperáveis;
- backups foram restaurados em ensaio;
- runbooks permitem que outra equipe opere o produto sem depender do autor original.

### 10. Regra global de sorteio

A fila continua global e compartilhada entre todas as lojas, mas o tamanho do lote e a quantidade de ganhadores passam a ser parâmetros configuráveis pelo administrador geral, com versão imutável por lote. Isso mantém a ordem global e o ponto de coordenação. Qualquer proposta de dividir o sorteio por loja ou campanha muda a regra do produto e exige aprovação explícita.

**Conclusão:** a plataforma deve crescer por capacidade horizontal e processamento assíncrono, mas sua capacidade só será comprovada por medições. O objetivo é evitar reconstrução futura, não prometer que nenhum sistema jamais precisará de ajustes, atualizações ou manutenção.

---

## 20. Registro de implementação — 28/11/2026

Esta seção registra alterações feitas na branch de desenvolvimento após a revisão do documento funcional. Ela não altera as regras das seções anteriores e não representa liberação para produção.

### 20.1 Fluxo operacional da maquininha

- A página `/cashier` deixou de carregar o formulário de apostas numéricas e os painéis antigos de rodadas, resultados, premiações e acertos.
- A página operacional agora utiliza o componente `src/components/cashier/cashier-coupon-form.tsx`, que informa somente o valor integral da compra e chama `POST /api/cashier/coupons`.
- A chave de idempotência permanece a mesma quando há falha de rede e nova tentativa na mesma operação, para evitar a criação de cupons duplicados.
- Após a emissão, a interface apresenta o código público, valor da compra, lote e QR Code para abrir a consulta pública em `/cupom/[publicCode]`. A impressão utiliza a função de impressão do navegador.
- A consulta pública permanece somente informativa; a interface não oferece ação de resgate ao consumidor.
- A área Loja agora permite bloquear e reativar acessos operacionais e redefinir a senha temporária. O bloqueio e a redefinição encerram sessões existentes; após redefinir, o operador precisa trocar a senha no próximo acesso. As ações ficam registradas em auditoria e são limitadas aos acessos da própria loja.\n- O fluxo de resgate pela maquininha ainda não foi implementado nesta etapa. A emissão e a impressão do QR Code não significam que o ciclo operacional completo esteja concluído.

### 20.2 Identidade do produto e acesso do consumidor

- Cabeçalho, marca textual, metadados da aplicação, manifesto PWA e nome do pacote foram alinhados para Meu Vale Pix — Plataforma de Benefícios.
- A página de login deixou de oferecer cadastro público de jogador. A rota antiga `/cadastro` agora redireciona para a página inicial, pois o consumidor consulta o cupom pelo QR Code e não precisa de conta de jogador neste produto.
- Os arquivos de imagem e módulos antigos ainda existentes no repositório não foram apagados nesta etapa; permanecem como legado até uma auditoria de dependências e referências que permita removê-los sem quebrar recursos necessários.

### 20.3 Proteções administrativas

- A criação e edição do percentual por loja validam no servidor e na interface o piso de referência de 2%, conforme as seções 3 e 4.1 deste documento.
- A área de parâmetros de sorteio foi alterada para consulta da configuração ativa e do lote atual. O endpoint não permite ativar números arbitrários: enquanto não existir catálogo persistente de combinações simuladas e aprovadas, uma combinação diferente é recusada sem alterar a produção.
- O simulador econômico foi retirado do painel de produção. A simulação e a aprovação devem ocorrer em ambiente externo/isolado, e os resultados precisam ser registrados antes de criar o catálogo de configurações aprovadas.

### 20.4 Validação ainda pendente

- Não foi executado `npm run typecheck`, `npm run lint`, `npm test` ou `npm run build` nesta sessão. A consulta ao GitHub não apresentou execuções de workflow para esta branch.
- O fluxo da maquininha precisa ser validado em navegador Android e nos equipamentos físicos, inclusive câmera, leitura do QR Code, impressão térmica, repetição após timeout e retomada de sessão.
- Ainda precisam ser implementados e validados o resgate exclusivo na maquininha, as duas modalidades de liquidação previstas na seção 11.3, o saque da loja após 30 dias, o painel de prêmios e os filtros por loja/período.
- A visão geral administrativa também apresenta a quantidade de lojas ativas, além do total de lojas cadastradas.
- A configuração de sorteio permanece somente leitura até que o catálogo de aprovações econômicas, a auditoria versionada e a ativação transacional descritos nas seções 4 e 4.1 estejam implementados.
- As alterações feitas nesta branch não foram mescladas na branch principal nem liberadas em produção.

**Status:** primeira interface operacional de emissão de cupons conectada ao endpoint existente; identidade básica da aplicação alinhada ao novo produto; validação automatizada e ciclo de resgate ainda pendentes.

### 20.5 Consulta operacional do QR Code e preparação do resgate

- Foi criado `GET /api/cashier/coupons/[publicCode]` para a maquininha consultar um cupom após a leitura do QR Code.
- A área da maquininha recebeu um leitor de QR Code com alternativa de digitação manual do código. O leitor consulta o endpoint operacional e apresenta situação, valor, lote, prazo e estado de eventual pagamento.
- A consulta exige sessão operacional ativa e restringe a busca à loja vinculada ao operador. Um cupom de outro estabelecimento não é revelado por esse endpoint.
- A resposta informa situação, lote, prazo de resgate e eventual operação de pagamento já registrada, sem retornar a chave Pix completa.
- A resposta informa se a chave Pix da loja emissora já possui validação de titularidade; enquanto não validada, a opção de transferência para a loja não pode ser iniciada.
- Foi corrigida a marcação JSX do prazo de resgate no comprovante e a classe de impressão para ocultar os controles de tela na via impressa.
- **Limite desta etapa:** o endpoint é somente de consulta. A confirmação das duas modalidades, a reserva transacional do prêmio, a integração de transferência e a conciliação antes da baixa definitiva ainda precisam ser implementadas e testadas. A chave Pix da loja continua sem validação automática de titularidade; não se deve habilitar a modalidade de mercadoria/transferência para a loja até existir essa validação.

### 20.6 Duas modalidades de resgate na maquininha

- A consulta do cupom passou a oferecer exatamente as duas modalidades previstas na seção 11.3: **Saque para a loja** (classificado como mercadoria) e **Transferência Pix para o cliente**.
- O resgate por mercadoria usa a chave Pix cadastrada e previamente validada da loja emissora. A maquininha mostra o destino mascarado e exige confirmação explícita. Sem validação da titularidade, a opção permanece bloqueada.
- O Pix direto exige que o operador informe o tipo e a chave Pix do consumidor. A tela mostra o valor e exige confirmação antes de solicitar a transferência.
- Foi criado `POST /api/cashier/coupons/[publicCode]/payout`. A rota exige origem da mesma aplicação, sessão de maquininha ativa e consulta o cupom restrito à loja vinculada ao operador.
- A reserva financeira é persistida antes da chamada ao Asaas, com referência e chave idempotentes por cupom. A modalidade é gravada separadamente do destino financeiro: mercadoria transfere para a loja, enquanto Pix direto transfere para o consumidor.
- Foi acrescentado teste de rota para autorização, isolamento por loja, proteção de origem e os dois formatos de solicitação.
- Foi acrescentado teste de integração PostgreSQL para confirmar que a modalidade mercadoria usa a chave Pix validada da loja emissora, enquanto a modalidade Pix direto usa a chave informada pelo consumidor.
- A resposta da solicitação é sempre de processamento. A interface não marca o cupom como pago; a baixa definitiva continua condicionada ao webhook/reconciliador, que consulta o estado canônico do Asaas e confere valor, referência e chave de destino antes de concluir.
- **Limites e validações pendentes:** a validação de titularidade da chave Pix da loja ainda não possui fluxo de prova/consulta cadastral implementado; portanto, mercadoria e saque expirado permanecem bloqueados enquanto `validatedAt` não estiver comprovado por processo confiável. Também faltam executar lint, typecheck, testes unitários e integração PostgreSQL nesta branch e validar a operação em sandbox do Asaas antes de produção.

### 20.7 Expiração do prazo do consumidor e saque pela loja emissora

- O scheduler protegido já existente agora procura cupons vencedores cujo prazo de 30 dias terminou e que ainda não possuem operação de pagamento. Esses cupons passam para `STORE_CLAIMABLE` em transação e recebem evento de auditoria; a rotina é idempotente e não altera cupons com pagamento já reservado.
- Foi criada a área de prêmios liberados na administração da loja. Ela lista apenas cupons da própria loja com estado `STORE_CLAIMABLE`, mostra valor, lote, prazo e eventual solicitação, sem expor chave Pix completa.
- Foi criado `GET/POST /api/store/coupon-claims`. Somente o administrador ativo da loja emissora pode consultar e solicitar o saque. A rota confirma vínculo com a loja e exige origem da mesma aplicação para a ação de saque.
- O saque usa a chave Pix da própria loja e exige `validatedAt`; o administrador confirma explicitamente o valor e o destino mascarado. A baixa para `STORE_REDEEMED` continua condicionada à confirmação canônica do Asaas no webhook/reconciliador.
- Foram acrescentados testes de rota para isolamento da loja, perfil autorizado, proteção de origem e cupom não liberado.
- **Limite mantido:** o fluxo de validação de titularidade da chave Pix da loja ainda precisa ser implementado. Enquanto não houver prova confiável, os saques da loja e a modalidade de mercadoria ficam bloqueados. O scheduler e os testes ainda precisam ser executados em ambiente de integração antes da liberação.

### 20.8 Decisão funcional consolidada — destinos Pix e separação dos resgates

Esta seção registra a decisão mais recente do produto e prevalece sobre qualquer redação anterior que possa misturar o resgate em mercadoria na maquininha com o saque de prêmio abandonado pelo administrador da loja.

**Chave Pix da loja**
- A chave Pix de destino da loja é cadastrada pelo Administrador Geral no cadastro da loja.
- A chave é pré-cadastrada para que as operações autorizadas usem o destino armazenado, sem redigitação na maquininha ou no painel da loja.
- A chave completa deve permanecer protegida/criptografada no armazenamento. As interfaces exibem somente a versão mascarada.
- O administrador da loja, funcionários e usuários da maquininha não podem cadastrar, substituir ou editar essa chave.
- Uma alteração futura só pode ser realizada pelo Administrador Geral, na administração/cadastro da loja, mediante solicitação e conferência. A alteração deve gerar auditoria com autor, data e valores anterior/novo, sem registrar o segredo completo em logs.
- A transferência para a loja só pode ser liberada quando a chave estiver devidamente validada conforme o processo de segurança adotado pela plataforma.

**Fluxo A — cliente escolhe receber mercadoria (maquininha)**
- Este fluxo acontece no atendimento, quando o consumidor decide receber mercadoria da loja no valor integral do prêmio, em vez de receber dinheiro diretamente.
- A ação fica exclusivamente na maquininha, após a leitura e validação do cupom premiado.
- O operador seleciona a opção de resgate em mercadoria/pagamento à loja e confirma a operação. A maquininha não solicita nem redigita a chave Pix da loja: o sistema utiliza a chave pré-cadastrada e validada da loja emissora.
- O pagamento Pix é feito para a loja como liquidação da mercadoria entregue ao consumidor. O registro deve identificar a modalidade como resgate em mercadoria, e não como saque de prêmio abandonado.
- A alternativa de transferência Pix para o cliente continua separada: nesse caso, o operador digita manualmente na maquininha o tipo e a chave Pix informados pelo consumidor, confere o destino mascarado e confirma a transferência.
- As duas alternativas são mutuamente exclusivas para aquele resgate. A escolha por mercadoria não deve solicitar chave Pix do consumidor; a escolha por Pix ao consumidor não usa a chave da loja.

**Fluxo B — consumidor não retira o prêmio em 30 dias (painel da loja)**
- Este fluxo é distinto do resgate em mercadoria e não é uma ação da maquininha.
- Quando o prazo de 30 dias termina sem que o consumidor tenha resgatado o prêmio, o cupom elegível deve aparecer no painel administrativo da própria loja emissora, na área Loja, acessível pelo celular do administrador/dono.
- O painel lista todos os prêmios abandonados elegíveis daquela loja, com informações suficientes para identificar o cupom, valor, lote, data de vencimento e estado do pagamento. Deve permitir consultar histórico e distinguir disponível, solicitado/em processamento, pago e eventual falha.
- O administrador da loja seleciona um prêmio elegível e aciona o botão de saque/transferência para a loja. O sistema utiliza automaticamente a chave Pix pré-cadastrada e validada da loja; não solicita nova digitação da chave.
- Somente o administrador autenticado da própria loja emissora pode iniciar esse saque. Funcionários/maquininhas, administradores de outras lojas e o Administrador Geral não devem iniciar esse saque em nome da loja pelo fluxo operacional comum.
- Cada prêmio só pode ser sacado uma vez. A reserva financeira e a solicitação devem ser idempotentes; o estado final de pago só é registrado após confirmação do provedor Pix/webhook/reconciliador, nunca apenas porque o botão foi pressionado.
- O painel deve manter o histórico dos prêmios abandonados, inclusive os já pagos, para transparência e auditoria.

**Separação obrigatória**
- Maquininha = resgate escolhido pelo consumidor no atendimento: mercadoria paga à loja pela chave Pix pré-cadastrada OU Pix direto ao consumidor pela chave digitada manualmente.
- Painel do administrador da loja = saque, pela loja, de prêmio que o consumidor abandonou e não retirou dentro de 30 dias.
- Não apresentar o saque de prêmio abandonado na maquininha, não misturar as duas operações em um mesmo botão e não classificar mercadoria entregue ao consumidor como prêmio abandonado.
- Toda implementação, teste, documentação, relatório e interface futura deve preservar essa separação. Em caso de divergência com descrições antigas deste caderno, esta decisão consolidada é a referência funcional vigente.

**Status de implementação**
- A chave Pix da loja e seu controle pelo Administrador Geral foram adicionados à branch de desenvolvimento; a edição pela área da loja foi bloqueada.
- O endpoint de saque de prêmio abandonado foi removido do fluxo da maquininha e o serviço de domínio restringe essa modalidade ao perfil Administrador da Loja.
- A área de prêmios da loja e a rota própria de solicitações são a localização funcional correta para o saque após 30 dias.
- Essas alterações ainda dependem de validação automatizada e de integração/sandbox do provedor Pix antes de qualquer liberação em produção. A confirmação de titularidade da chave precisa corresponder a uma validação efetiva e confiável, não apenas a uma declaração visual.

### 20.9 Decisão funcional — recibo obrigatório após confirmação de pagamento Pix

Esta regra complementa as seções 20.6, 20.7 e 20.8. Todo pagamento/saque de prêmio deve produzir comprovante, mas **recibo de pagamento concluído só pode ser emitido depois da confirmação de sucesso do Pix pelo provedor e pela conciliação/webhook da plataforma**.

**Operações que exigem recibo**
- **Pix direto ao consumidor:** depois que o Pix for confirmado como pago para a chave informada pelo consumidor na maquininha, emitir recibo para o consumidor e uma via para a loja, comprovando o pagamento do prêmio.
- **Resgate em mercadoria:** depois que o Pix para a chave pré-cadastrada da loja for confirmado como pago, emitir recibo para o consumidor e uma via para a loja. O recibo identifica que o prêmio foi resgatado em mercadoria, que a mercadoria foi entregue ao consumidor e que o pagamento correspondente foi transferido à loja.
- **Saque de prêmio abandonado após 30 dias:** depois que o Pix solicitado pelo administrador da loja para a chave pré-cadastrada da própria loja for confirmado como pago, gerar e guardar um comprovante exclusivamente digital, disponível para consulta no painel administrativo pelo celular. Esse comprovante registra o saque do prêmio abandonado pela loja; não deve afirmar que houve entrega de mercadoria ou recebimento pelo consumidor, pois esse é um fluxo diferente e o prazo do consumidor já terminou.

**Momento e condição de emissão**
- A emissão do recibo é automática e vinculada ao evento definitivo de pagamento confirmado pelo webhook/reconciliador, nunca ao clique no botão, à criação da solicitação, à reserva financeira ou a um estado apenas "em processamento".
- Pagamento pendente, recusado, cancelado, expirado ou com falha não gera recibo de pagamento concluído. A interface deve informar o estado real e permitir consultar/emitir comprovante de falha ou de tentativa somente se isso for definido separadamente, sem confundi-lo com recibo de pagamento.
- O processamento do evento de confirmação e a criação do recibo devem ser idempotentes: notificações repetidas do provedor não podem gerar recibos duplicados nem múltiplas baixas do mesmo prêmio.
- O recibo deve estar disponível para impressão assim que o pagamento for confirmado. Na maquininha, deve acionar a impressão na impressora térmica compatível e oferecer alternativa de reimpressão/visualização caso a impressão física falhe. No painel da loja, o comprovante do saque abandonado deve poder ser visualizado e consultado pelo administrador no celular, sem opção de impressão física.
- A impressão física aplica-se somente às operações de resgate realizadas na maquininha/APK, que dispõe de impressora térmica: Pix direto ao consumidor e resgate em mercadoria. Nessas operações, o recibo deve ser impresso automaticamente após a confirmação do Pix e deve existir alternativa de visualização/reimpressão na própria maquininha caso a impressão falhe.
- No saque de prêmio abandonado realizado pelo administrador da loja no painel web/mobile, o comprovante é somente digital. Não deve existir botão, comando, fluxo ou opção de impressão física nesse painel. O comprovante permanece salvo para consulta no histórico da operação.
- A impressão não pode ser condição para marcar o Pix como pago: se a impressora da maquininha estiver sem papel, desconectada ou falhar, o pagamento continua registrado como pago e o recibo permanece disponível para visualização/reimpressão na maquininha. A falha de impressão deve ser registrada separadamente.
- Prever duas vias claramente identificadas — **via do cliente** e **via da loja** — ou um comprovante com cópias equivalentes, para que o consumidor receba sua prova e a loja mantenha seu próprio registro. Para saque de prêmio abandonado, disponibilizar a via/comprovante da loja no painel.

**Conteúdo mínimo do recibo**
- Identificação e nome da loja, sem expor dados sensíveis desnecessários.
- Identificador do recibo e código do cupom/prêmio relacionado.
- Valor integral do prêmio e modalidade: Pix ao consumidor, resgate em mercadoria com Pix à loja, ou saque de prêmio abandonado pela loja.
- Destino do Pix de forma mascarada, tipo da chave e identificação do favorecido somente quando confirmada pelo provedor e apropriada à exibição.
- Identificador da transação/referência do provedor, data e hora da confirmação do pagamento e estado final confirmado.
- No resgate em mercadoria, declaração de recebimento da mercadoria pelo consumidor e identificação da operação como prêmio entregue em mercadoria, sem sugerir que o consumidor recebeu dinheiro.
- No Pix direto, declaração de que o valor do prêmio foi transferido ao consumidor.
- No saque de prêmio abandonado, declaração de que a loja realizou o saque do prêmio não resgatado no prazo de 30 dias, sem declaração de entrega de mercadoria ao consumidor. Esse comprovante é exclusivamente digital e fica no painel da loja, sem opção de impressão.
- Orientação para guardar o comprovante e um meio de consulta/autenticidade do recibo, quando disponível.

**Integridade, segurança e auditoria**
- O recibo deve refletir os dados imutáveis da operação confirmada; não pode ser editável pelo operador ou administrador da loja.
- Guardar registro persistente do recibo, versão do modelo, data de criação, operação de pagamento vinculada e histórico de impressões/reimpressões, sem armazenar a chave Pix completa no papel ou nos logs.
- A consulta e reimpressão devem respeitar as permissões: maquininha/loja acessam somente operações da própria loja; a via do consumidor é entregue no atendimento; o saque abandonado fica no painel do administrador da loja.
- Se houver estorno ou reversão posterior reconhecida pelo provedor, preservar o recibo original e emitir registro complementar de estorno/reversão, sem apagar ou reescrever o comprovante histórico.
- Os recibos das operações da maquininha devem ter layout legível em impressoras térmicas do APK.
- O comprovante do saque de prêmio abandonado deve ter apresentação digital legível em celular no painel administrativo; não implementar impressão física ou botão de imprimir nesse painel.

**Separação obrigatória dos três comprovantes e dos meios de entrega**
- Pix ao consumidor: operação feita na maquininha/APK; comprova que o cliente recebeu o dinheiro e gera recibo físico na impressora térmica, com via para o cliente e registro para a loja.
- Mercadoria: operação feita na maquininha/APK; comprova que a loja recebeu o Pix correspondente e que o cliente recebeu a mercadoria do prêmio; gera recibo físico na impressora térmica, com via para o cliente e registro para a loja.
- Prêmio abandonado: operação feita exclusivamente no painel mobile do administrador da loja; comprova que a loja sacou o valor após o prazo de 30 dias; é comprovante exclusivamente digital, salvo no painel para consulta e histórico, sem opção de impressão física. Não é recibo de entrega de mercadoria nem recibo de pagamento ao consumidor.

**Status da implementação na branch de desenvolvimento:**
- Foi criado o modelo `CouponPayoutReceipt`, com código único, versão e snapshot JSON do comprovante, vinculado de forma única ao pagamento e à loja.
- O webhook do Asaas cria o snapshot do recibo na mesma transação que confirma o Pix como pago; a chave única por operação e o `upsert` protegem contra duplicidade de notificações.
- O painel do Administrador da Loja passou a consultar também cupons `STORE_REDEEMED`, preservando o histórico dos saques concluídos, e exibe o comprovante digital quando disponível. O painel não oferece impressão física.
- Saques antigos que foram concluídos antes da criação desse modelo podem não possuir comprovante persistido; a interface identifica esse caso sem inventar um recibo retroativo.
- O endpoint autenticado da maquininha disponibiliza o snapshot do comprovante apenas para o cupom da própria loja e a operação paga.
- A tela operacional exibe os dados do comprovante confirmado. Após uma solicitação iniciada no APK, consulta automaticamente o estado do pagamento até a confirmação; quando o Pix fica pago e o recibo está disponível, aciona a impressão térmica.
- O APK imprime duas vias identificadas — **via do cliente** e **via da loja** — em papel térmico de 58 mm. A maquininha mantém a ação de imprimir/reimprimir para recibos já confirmados.
- A impressão usa o snapshot do recibo, sem capturar tela ou imprimir dados arbitrários da página. O gerador térmico distingue Pix ao consumidor de resgate em mercadoria e imprime declarações diferentes para cada modalidade.
- Foram adicionados eventos persistentes SENT (dados enviados à impressora) e FAILED, registrados em rota exclusiva da maquininha, com validação de operador, loja, cupom, recibo e pagamento confirmado. O evento de impressão não altera o estado do Pix.
- O endpoint de eventos rejeita comprovantes digitalOnly e só aceita operações CUSTOMER_REDEMPTION; portanto, o saque abandonado não pode ser impresso pela maquininha.
- Saques antigos que foram concluídos antes da criação desse modelo podem não possuir comprovante persistido; a interface identifica esse caso sem inventar um recibo retroativo.
- **Ainda pendente de validação:** execução de CI completa (schema Prisma, TypeScript, testes, lint, migração e build); compilação e teste em equipamento Android real com impressora térmica 58 mm; teste de impressão parcial/falha de conexão e reimpressão; validação dos layouts e legibilidade; testes de webhook repetido, concorrência, isolamento entre lojas e reversão/estorno.

Essas alterações estão em desenvolvimento na branch. A impressão automática depende da confirmação efetiva do provedor Pix e da consulta do estado confirmado pelo APK; falha de impressão não altera o pagamento. Não considerar a funcionalidade concluída nem liberada em produção até a aprovação dos testes automatizados, teste físico do APK e validação da integração/sandbox do provedor Pix.


## 10. Decisão de produto em discussão — sorteios independentes por loja e múltiplas maquininhas

> **Esta seção registra a decisão mais recente e prevalece sobre qualquer trecho anterior deste documento que descreva fila global, lote misturando lojas ou sorteio compartilhado entre estabelecimentos.** A fila global descrita nas seções 3.1, 4, 4.2 e 5.1 deixa de ser a regra desejada para o novo fluxo promocional. O controle financeiro/cobrança por loja continua separado do controle de sorteios.

### 10.1. Isolamento por estabelecimento

- Cada loja terá sua própria sequência de cupons, seus próprios grupos/lotes de sorteio e seus próprios resultados.
- **Uma loja nunca compartilhará um lote de sorteio com outra loja.** Cupons de lojas diferentes não podem ser misturados, mesmo que sejam emitidos no mesmo intervalo de tempo.
- O servidor continua sendo centralizado e pode receber emissões de todas as lojas pela mesma API/fila técnica de entrada. A separação é lógica e obrigatória no processamento: cada cupom deve ser encaminhado à fila identificada pelo `storeId` autenticado.
- O isolamento é por loja, não por maquininha. Todas as maquininhas/caixas vinculados a uma mesma loja alimentam a mesma fila e os mesmos grupos daquela loja.
- Exemplo: se uma loja tiver 5 maquininhas e a regra ativa for de 10 compras por grupo, as compras das cinco maquininhas somam juntas até completar 10. Não são necessários 10 cupons em cada maquininha.
- Uma loja não precisa aguardar que outras lojas atinjam seus limites. Ao completar seu próprio grupo, o servidor fecha e sorteia aquele grupo imediatamente, sem depender do movimento dos demais estabelecimentos.
- O contador e a sequência de grupos são independentes para cada loja. A Loja A pode estar no grupo 8 enquanto a Loja B ainda está no grupo 2.

### 10.2. Lojas e maquininhas

- Cada estabelecimento poderá ter várias maquininhas/equipamentos operacionais ativos simultaneamente.
- O administrador da loja administra os acessos operacionais e as maquininhas vinculadas ao próprio estabelecimento, respeitando os limites de quantidade definidos pela plataforma.
- Cada emissão deve registrar, no mínimo: loja, maquininha/equipamento ou sessão identificável, usuário/funcionário autenticado, cupom, valor da compra, data/hora e chave de idempotência.
- A loja é determinada no servidor pela identidade autenticada do acesso operacional. O APK não pode escolher livremente um `storeId` enviado pelo cliente nem emitir em nome de outra loja.
- Se o equipamento físico puder ser transferido entre estabelecimentos, a troca de loja exige encerramento da sessão anterior e autenticação com acesso autorizado da nova loja. A associação operacional da emissão será sempre a loja da sessão válida no momento da operação.
- Todas as maquininhas de uma loja compartilham o contador do grupo atual daquela loja. Uma compra emitida por qualquer maquininha avança esse contador uma única vez, depois de validada e confirmada pelo servidor.
- Reenvios, falhas de rede ou repetição da mesma solicitação não podem inserir o cupom duas vezes nem avançar o contador mais de uma vez.

### 10.3. Formação e fechamento de grupos independentes

- Cada loja terá um grupo aberto por vez, salvo se uma evolução futura aprovada definir explicitamente outro comportamento.
- O tamanho do grupo será um parâmetro configurável pelo administrador geral. O valor ainda **não está decidido** e não deve ser fixado em 10, 50, 100 ou qualquer outro número no código.
- Quando a quantidade de compras/cupons válidos e confirmados daquele grupo atingir exatamente o limite configurado para a loja, o servidor fecha o grupo e executa o sorteio automaticamente.
- O servidor deve criar o grupo seguinte para aquela mesma loja, usando a regra vigente para o próximo grupo.
- O fechamento deve ser atômico e idempotente. Emissões simultâneas de várias maquininhas da mesma loja não podem ultrapassar o limite, deixar cupons de fora, criar dois sorteios para o mesmo grupo ou incluir um cupom em dois grupos.
- Cupons pendentes, cancelados, estornados ou não confirmados não podem ser tratados como compras válidas para completar o grupo. A definição exata do evento de confirmação deve seguir o fluxo financeiro real do produto.
- Cada grupo deve preservar uma fotografia imutável dos parâmetros aplicados: loja, sequência local, quantidade de compras, soma dos valores, quantidade de ganhadores, percentual de arrecadação/repasse, regra de divisão financeira, versão da configuração, datas de abertura/fechamento e resultado.
- Alterações administrativas não modificam grupos já abertos ou concluídos. A nova configuração passa a valer no próximo grupo iniciado de cada loja, conforme regra de vigência registrada no servidor.

### 10.4. Valor médio das compras e referência do prêmio

- Como as compras terão valores diferentes, o prêmio não deve ser calculado a partir do valor de uma compra escolhida isoladamente nem presumir que todos compraram o mesmo valor.
- No fechamento do grupo, o servidor soma os valores integrais de todas as compras válidas que compõem aquele grupo e calcula a média aritmética:
  - `totalCompras = soma dos valores integrais de todas as compras válidas do grupo`
  - `quantidadeCompras = quantidade de compras válidas do grupo`
  - `valorMedio = totalCompras / quantidadeCompras`
- O valor médio será a referência econômica do prêmio individual. A intenção discutida é que cada ganhador receba um prêmio correspondente ao valor médio de uma compra daquele grupo, mesmo que os valores individuais tenham sido diferentes.
- Se houver mais de um ganhador, cada ganhador terá como referência o mesmo valor médio calculado para o grupo; portanto, o total de prêmios será o valor médio multiplicado pela quantidade de ganhadores. A quantidade de ganhadores ainda será definida pelo administrador geral e não está fixada nesta decisão.
- O cálculo monetário deve usar centavos inteiros. Se a divisão produzir fração de centavo, o sistema deverá aplicar uma regra de arredondamento documentada e consistente, registrando o total original, o valor médio arredondado e eventual diferença de arredondamento.
- O valor da compra, a média do grupo e o prêmio calculado devem permanecer auditáveis. O resultado não pode mudar por causa de compras posteriores, alterações de parâmetros ou reprocessamentos.
- **A média é do grupo daquela loja**, nunca uma média combinada com compras de outras lojas.
- O prêmio não deve ser confundido com o percentual de repasse/comissão devido pela loja. São valores e finalidades distintos.

### 10.5. Parâmetros sob controle do administrador geral

A área do administrador geral deverá permitir configurar e acompanhar, no mínimo, os seguintes parâmetros para a regra de sorteio por loja:

1. Quantidade de compras/cupons válidos que formam cada grupo.
2. Quantidade de ganhadores por grupo.
3. Percentual de arrecadação/repasse aplicado sobre a soma das compras da loja, conforme política comercial aprovada.
4. Percentual ou critério de divisão do repasse entre verba de premiação e receita da plataforma, caso seja mantida a divisão econômica discutida.
5. Regra de arredondamento monetário para o cálculo da média e dos prêmios.

- Esses parâmetros ainda não estão definidos em definitivo. **Não codificar números de referência da conversa como valores finais ou constantes de produção.**
- O administrador geral deverá poder aplicar uma configuração geral como padrão e, se a política comercial permitir, atribuir parâmetros específicos a uma loja. A configuração efetivamente aplicada a cada grupo deve ser explícita, versionada e registrada.
- O administrador geral controla os parâmetros; o administrador da loja não pode alterar tamanho de grupo, quantidade de ganhadores, percentuais de repasse ou regras de premiação.
- Toda configuração deve ser validada no servidor, ter histórico de alterações e registrar quem alterou, quando, valores anteriores/novos e a partir de qual grupo passa a valer.
- A tela de produção não deve servir como ambiente de experimentação. Combinações econômicas precisam ser simuladas e aprovadas antes da ativação, incluindo cenários de compras baixas/altas, média, quantidade de ganhadores, custos, tarifas e margem.
- O sistema não deve iniciar grupo com parâmetros incompletos, inválidos ou não aprovados.

### 10.6. Separação entre sorteio, comissão e cobrança da loja

- O sorteio independente por loja não elimina o controle financeiro individual de cada estabelecimento.
- O valor devido pela loja à plataforma continua sendo apurado por compra e associado à loja emissora, com cópia histórica do percentual aplicado no momento da emissão.
- O controle de cobrança/Pix da loja permanece separado da fila e dos grupos de sorteio. Pagar uma cobrança não cria, fecha, altera nem sorteia um grupo.
- A inadimplência ou bloqueio de novas emissões de uma loja não pode alterar resultados já concluídos, mudar a composição de grupos fechados ou afetar os sorteios das demais lojas.
- A regra de quando uma compra entra no grupo deve ser baseada no estado válido/confirmado definido pelo domínio, e não no simples recebimento de uma requisição de emissão.
- Relatórios do administrador geral devem permitir consultar resultados e valores por loja e também totais consolidados da plataforma, sem misturar a composição dos grupos.

### 10.7. Impacto técnico identificado na branch

Na branch `work/nova-plataforma-beneficios`, o schema atual ainda representa o modelo antigo de fila global:
- `CouponQueueState` mantém um único estado de fila, sem chave de loja.
- `CouponBatch.sequenceNumber` é globalmente único e o lote não possui `storeId`.
- `CouponDrawConfig` representa uma configuração única.
- `Coupon` já possui `storeId`, `issuedById` e `batchId`, mas não há vínculo explícito de equipamento/maquininha no registro do cupom.

A implementação futura deverá revisar esse desenho para suportar:
- estado/contador de fila por loja, com unicidade por `storeId`;
- lotes/grupos pertencentes a uma única loja, com sequência local e restrição que impeça membros de outra loja;
- configuração geral e/ou configuração individual por loja, com versionamento e snapshot no grupo;
- múltiplos ganhadores relacionados ao mesmo grupo, com unicidade por grupo e por cupom;
- identificação auditável da maquininha/equipamento ou sessão operacional que emitiu cada cupom;
- transações e bloqueios no banco que serializem corretamente emissões concorrentes da mesma loja, sem serializar desnecessariamente lojas diferentes;
- migração compatível que preserve cupons, lotes e resultados antigos. O histórico global existente não pode ser silenciosamente repartido, refeito ou sorteado novamente; deve permanecer consultável como histórico legado.
- testes de integração e concorrência para várias maquininhas da mesma loja, lojas diferentes ao mesmo tempo, fechamento simultâneo, idempotência, falhas/retentativas, configuração alterada com grupo aberto e preservação do histórico.

**Status:** decisão de produto registrada para orientar a próxima etapa de análise e implementação. Esta atualização é documentação; não altera ainda o schema, as rotas, o APK nem o comportamento em produção.


### 10.8. Implementação inicial na branch de desenvolvimento

A primeira etapa da mudança foi implementada na branch `work/nova-plataforma-beneficios`:

- O schema agora permite estado de fila identificado por loja, lotes com sequência local por estabelecimento e snapshot da soma/média de compras.
- A emissão bloqueia concorrência por linha da própria loja, não por uma linha global compartilhada. Assim, várias maquininhas da mesma loja disputam o mesmo contador, enquanto lojas diferentes podem avançar em paralelo.
- A primeira emissão válida de uma loja cria seu primeiro grupo usando a configuração geral vigente. Os grupos seguintes dessa loja preservam a regra recebida quando foram criados.
- O fechamento verifica que o grupo contém exatamente a quantidade configurada de cupons daquela loja, escolhe ganhadores distintos e grava soma e média em centavos.
- O serviço de pagamento do prêmio usa a média gravada no grupo para novos grupos por loja. Cupons históricos de lotes globais, sem média registrada, mantêm o valor histórico individual como fallback.
- A API administrativa e o painel geral passaram a mostrar o progresso do grupo aberto de cada loja.
- A migração mantém os lotes e a fila globais antigos com `storeId = NULL`; eles não são repartidos nem sorteados novamente. Novas emissões passam a usar filas por loja.

**Limites desta etapa:** os parâmetros ainda usam a configuração geral já existente como padrão e a tela continua somente de consulta, pois o catálogo de aprovações econômicas ainda não foi construído. Os valores atuais não devem ser tratados como decisão comercial definitiva. Também não foi feito deploy nem aplicado qualquer migration em banco de produção. Antes de liberar, é obrigatório validar o schema, aplicar a migration em ambiente de teste, executar testes unitários e de integração PostgreSQL, revisar as telas que exibem o valor do prêmio e validar concorrência com várias maquininhas por loja.

### 16.5. Comprovante físico de pagamento do prêmio na maquininha

- O comprovante físico automático emitido pela impressora térmica da maquininha é o comprovante do pagamento do prêmio ao consumidor, seja pela modalidade de transferência Pix ao cliente, seja pela modalidade de saque para a loja com entrega de mercadoria.
- A maquininha só pode imprimir esse comprovante depois que o servidor receber e validar a confirmação definitiva do Pix pelo provedor. A escolha da modalidade, o toque em Confirmar, a criação da solicitação, o envio ao provedor ou um estado pendente/ambíguo não autorizam a impressão.
- Se o provedor ainda não confirmou o pagamento, a operação permanece em processamento e nenhum comprovante de pagamento pode ser impresso. A interface deve informar que o pagamento ainda não foi confirmado.
- Depois da confirmação, o servidor disponibiliza um único trabalho de impressão automática vinculado à operação paga. A idempotência deve impedir que reenvios, atualizações de tela ou repetição de webhook criem comprovantes automáticos duplicados.
- O comprovante deve identificar a operação, o cupom/prêmio, a modalidade efetivamente concluída, o valor, a loja, a maquininha/operador quando disponíveis e a data/hora da confirmação, sem expor a chave Pix completa nem dados sigilosos.
- Falha da impressora não desfaz nem reabre o pagamento. O estado da impressão deve ser auditável e permitir tratamento operacional sem realizar uma segunda transferência Pix.

### 16.6. Prêmio não resgatado após 30 dias: procedimento exclusivo do administrador

- Ao completar o prazo de 30 dias sem resgate pelo consumidor, o prêmio passa a poder ser tratado pelo administrador da loja emissora, conforme a regra de expiração já definida.
- Esse procedimento é realizado exclusivamente no painel administrativo da loja, acessível pelo celular do administrador. Não deve aparecer como opção de resgate na maquininha nem ser executado pelo operador de caixa.
- Quando o administrador efetivar o recebimento/saque do prêmio expirado, o sistema gera um comprovante digital da operação no próprio painel, com valor, cupom, loja, administrador responsável, data/hora e identificador da transação.
- Esse comprovante é digital e serve para consulta e auditoria. Não deve criar trabalho de impressão, não deve ser enviado à impressora da maquininha e não depende de impressora física.
- O procedimento administrativo deve ser idempotente, auditável e separado do fluxo de pagamento ao consumidor. A expiração, por si só, não comprova que o administrador recebeu o valor; a baixa deve seguir a confirmação confiável da operação financeira aplicável.

### 10.9. Configuração econômica e de lotes individual por loja

A administração geral pode editar as regras de cada estabelecimento individualmente, inclusive depois de sua criação e mesmo que já tenha emitido cupons. A configuração não é apenas visual: é persistida no registro da loja, auditada e lida pelo servidor no fluxo real de emissão.

Parâmetros configuráveis por loja:

- Percentual devido à plataforma, aplicado às próximas compras/cuponagens conforme o valor configurado.
- Valor mínimo de compra que permite emitir cupom.
- Quantidade de compras/cuponagens que fecha cada lote, por exemplo 50 ou 100.
- Quantidade de prêmios/ganhadores do lote, limitada a um número igual ou inferior ao tamanho do lote.

Exemplos válidos: lote de 100 compras com 2 ganhadores; lote de 50 compras com 2 ganhadores. Os números são parâmetros por loja, não constantes fixas da lógica de sorteio.

**Aplicação no servidor e imutabilidade dos grupos:**

- O administrador geral altera os parâmetros na edição da loja. A API valida os valores, persiste no banco e grava evento de auditoria com valores anteriores/novos e administrador responsável.
- O serviço de emissão lê a configuração da própria loja sob bloqueio transacional da linha da loja. Assim, várias maquininhas do mesmo estabelecimento compartilham a mesma regra e o contador, sem misturar lojas diferentes.
- O lote já aberto mantém o tamanho e a quantidade de ganhadores registrados nele quando foi criado. Uma alteração não muda retroativamente esse grupo nem recalcula cupons já emitidos.
- Quando o lote atual fecha, o servidor cria o próximo lote usando a configuração mais recente da loja e grava sua versão. O percentual e o valor mínimo novos passam a ser aplicados às próximas emissões; cada cupom conserva o percentual e o mínimo que foram usados quando foi emitido.
- A validação do valor mínimo ocorre no servidor. Não basta ocultar ou desabilitar campos na interface da maquininha.
- Os registros históricos e as regras de outras lojas permanecem inalterados. O administrador geral pode configurar uma loja sem alterar as demais.

**Implementação inicial nesta branch:** campos individuais na tabela Store, migration de banco com herança inicial da regra global vigente para lojas existentes, leitura das regras no serviço de emissão, edição pela API administrativa de loja e auditoria da alteração. A tela de administração exibe lote, prêmios e versão por estabelecimento.

### 16.7. Configuração comercial e de sorteio individual por loja

- O administrador geral pode cadastrar e editar as regras de cada loja individualmente, inclusive depois de a loja estar ativa.
- O percentual negociado com a loja é próprio daquela loja, não é herdado dinamicamente de uma taxa global. A tela administrativa permite editar e salvar o percentual; o servidor valida e persiste o valor em pontos-base, registra auditoria antes/depois e utiliza o percentual daquela loja ao calcular a parcela da plataforma em cada novo cupom.
- O percentual configurável fica entre 0,01% e 100%, com até duas casas decimais. A validação ocorre tanto na interface quanto na API; a API é a autoridade final.
- O administrador geral também configura, por loja, o valor mínimo de cada compra que pode gerar cupom, o número de compras que fecha um lote e o número de ganhadores daquele lote.
- O servidor lê as regras da loja dentro da transação de emissão, sob bloqueio da linha da loja. Todas as maquininhas da mesma loja compartilham a fila e as regras; lojas diferentes não compartilham configuração nem lote.
- Cada lote guarda seu próprio tamanho, quantidade de ganhadores e versão da regra. Alterações realizadas durante um lote não alteram retroativamente o lote aberto; passam a valer no próximo lote da loja.
- O percentual e o valor mínimo são registrados em cada cupom emitido, preservando o cálculo aplicado naquela compra. Alterações posteriores não recalculam cupons anteriores.
- Toda alteração administrativa é registrada em auditoria com os valores anteriores e posteriores e o administrador responsável.
