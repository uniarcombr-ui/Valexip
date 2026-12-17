# Auditoria de adaptação — legado numérico para Plataforma de Benefícios

Data: 29/11/2026  
Branch de trabalho: work/benefits-platform-cleanup  
Escopo: autenticação, rotas, scheduler, páginas, administração, maquininha, impressão, domínio de cupons, documentação e preservação do banco.

## Contexto

A plataforma atual nasceu de uma estrutura anterior de jogo numérico. O reaproveitamento técnico é aceitável quando existe função real no produto novo; reaproveitar telas, permissões e rotas numéricas apenas por conveniência não é. A auditoria separa o que deve ser mantido como histórico do que deve ser retirado da operação.

## Mapeamento de áreas aprovado

| Área atual | Perfil | Destino |
|---|---|---|
| Administrador geral | ADMIN | Administração global, lojas, parâmetros econômicos e consulta global de cupons |
| Administrador da loja | STORE_ADMIN | Administração isolada do estabelecimento e dos acessos operacionais |
| Maquininha | CASHIER | Tela operacional de emissão, impressão, leitura de QR Code e saque |
| Consumidor | Público | Consulta de cupom por QR Code, sem cadastro |

Não existe perfil CAMPER/CAMPISTA no enum atual. O perfil CASHIER é o acesso operacional das maquininhas; STORE_ADMIN já é o perfil correto para o administrador da loja. PLAYER é legado do produto numérico e não deve ser reaproveitado como administrador de loja.

## Vestígios antigos encontrados e tratamento

### 1. Área do jogador e cadastro público

**Achado:** /player ainda apresentava aposta numérica, carteira, histórico e resultados. /api/auth/register ainda criava usuários PLAYER. O login aceitava esse perfil e sessões antigas podiam continuar sendo usadas.

**Correção aplicada nesta branch:**
- /player redireciona para /login.
- cadastro público retorna HTTP 410 e orienta o consumidor a consultar o cupom pelo QR Code.
- login rejeita o perfil PLAYER.
- getSessionUser não reconhece sessões de PLAYER como sessão ativa.

**Preservação:** registros User, enum PLAYER, compras, apostas, resultados e migrations antigas não foram apagados.

### 2. APIs do jogo numérico

**Achado:** APIs de jogador, compras numéricas, prêmios de cambista, rodadas, saques, impressão antiga e operações administrativas do jogo continuavam no repositório.

**Correção aplicada nesta branch:**
- src/proxy.ts mantém respostas HTTP 410 para prefixos legados, incluindo APIs de player, compras, prêmios, rodadas, saques, impressão e consulta de recibos numéricos.
- foram removidos 61 arquivos de rotas/testes numéricos antigos, mais os handlers/testes de integração Mercado Pago que pertenciam ao sistema anterior;
- a API global antiga de configuração de sorteio foi removida;
- a página /consulta, que procurava recibos SQ e resultados numéricos, foi redirecionada para a página inicial.

**Preservação:** os modelos, enums, tabelas, colunas e migrations do sistema anterior continuam preservados. O proxy mantém a resposta explícita 410 para os caminhos de API desativados.

### 3. Scheduler numérico

**Achado:** o worker de manutenção criava, abria, fechava e sorteava rodadas numéricas, alocava compras antigas e liquidava prêmios numéricos, apesar de o produto atual usar grupos independentes por loja.

**Correção aplicada nesta branch:**
- o endpoint interno foi simplificado para manter somente a expiração dos cupons promocionais após 30 dias, transferindo o direito de resgate à loja emissora quando não existe pagamento reservado.
- a rotina preserva transação serializável e evento de auditoria.

**Preservação:** rodadas, compras e prêmios históricos permanecem no banco. Também foram removidos os serviços de domínio e testes sem uso de números, compras, rodadas, saques, liquidação numérica e Mercado Pago. A implementação de cupons e a integração Asaas foram mantidas.

### 4. Regras econômicas e lotes

**Decisão vigente:** cada loja possui um único percentual de comissão, configurado individualmente pelo Administrador Geral. A taxa fica entre 0,01% e 100%, com até duas casas decimais, e vale para todas as compras a partir de R$ 1,00, sem limite máximo e sem faixas progressivas.

**Correções aplicadas nesta branch:**
- a emissão consulta somente `Store.commissionRateBasisPoints`; não existe configuração global de faixas;
- o cadastro e a edição de lojas exigem e validam o percentual individual;
- a taxa e o valor calculado são gravados no cupom no momento da emissão;
- cupons existentes preservam seu snapshot quando a taxa da loja muda;
- a tela e a API globais da antiga tabela progressiva foram removidas;
- testes unitários e de integração usam taxas específicas por loja;
- o cálculo não lê nem aplica valor mínimo configurável por loja; compras abaixo de R$ 1,00 são rejeitadas.

**Histórico:** a implementação intermediária de nove faixas foi retirada. Documentos e arquivos históricos arquivados permanecem apenas como registro de decisões anteriores e não devem orientar o código ativo.

### 5. Contagem de cupons com comissão arredondada para zero

**Achado:** a emissão incrementa o contador de cobrança somente quando existe valor efetivamente devido. Com comissão de 0,01% e compra muito pequena, a taxa pode arredondar para zero centavo.

**Conclusão da revisão:** esse comportamento é coerente com o conceito de cupons ainda não quitados: sem saldo devido, não existe cobrança pendente nem vaga financeira a reservar. A regra foi mantida, e foi acrescentado teste PostgreSQL para confirmar que cupons com taxa zero não consomem o limite, enquanto cupons com taxa positiva consomem e liberam a vaga somente após a cobrança ser paga.

**Correção adicional aplicada nesta branch:**
- teste de integração para várias maquininhas concorrendo pelas últimas vagas de cobrança do mesmo estabelecimento.

### 6. Consulta global de cupons

**Achado:** o painel mostrava indicadores agregados, mas não oferecia pesquisa individual completa por cupom e estado.

**Correção aplicada nesta branch:**
- criada API administrativa paginada para consultar cupons por código e situação;
- criado monitor global com loja, grupo, valor de compra, referência do prêmio, prazo, estado do pagamento e indicação de pagamentos com falha;
- prêmios com pagamento FAILED passam a compor a métrica de pendências;
- criada API e tela de histórico da loja com consulta paginada de cupons, grupos, resultados, operador, pagamentos e resgates.

**Atualização:** o histórico por tentativa, o endpoint de retry restrito a ADMIN, a consulta canônica ao Asaas, a proteção contra concorrência e a atualização por tentativa já foram implementados. A validação automatizada da branch foi concluída com sucesso no workflow 46414866826. Continua pendente o teste ponta a ponta no Asaas Sandbox.

### 7. Interface da maquininha e impressão

**Achado:** a tela da maquininha tinha formulários e explicações longas, e o botão de impressão do cupom chamava window.print(). A ponte Android existente imprimia comprovantes de pagamento, não o cupom QR recém-emitido.

**Correção aplicada nesta branch:**
- componentes antigos de aposta, carteira, histórico numérico, recibo de aposta, liquidação e painel de cambista foram removidos;
- criada área de trabalho de tela cheia para CASHIER, sem menu administrativo;
- teclado numérico de botões grandes, valor em destaque, OK para emitir e botão de leitura do QR Code;
- depois da leitura, as duas opções são apresentadas como “Saque para a loja” e “Saque para o cliente”;
- após confirmação do pagamento, a interface retorna à tela inicial;
- criada rotina Kotlin para renderizar o QR Code do cupom em bitmap térmico e método AndroidPrinter.imprimirCupomJson, separado da impressão dos comprovantes de pagamento;
- após impressão bem-sucedida do cupom no APK, a tela volta ao teclado de valor.

**Correção adicional:** o componente antigo de impressão de recibos de apostas, a tela de configuração Bluetooth ligada às rotas antigas e os módulos TypeScript de print-job numérico foram removidos. A impressão de comprovantes do cupom continua no fluxo Android nativo atual.

**Validação automatizada:** o workflow 46414866826 aprovou a compilação Kotlin Android sem empacotar APK. A validação física com câmera e impressora térmica continua pendente. Nenhum APK foi gerado nesta etapa.

### 8. Documentação antiga

**Achado:** README, ARCHITECTURE.md e BRANCH-STATUS.md descreviam o sistema numérico ou estavam desatualizados; o caderno funcional misturava regras globais antigas e regras atuais por loja.

**Correção aplicada nesta branch:**
- README e ARCHITECTURE.md reescritos para descrever as áreas atuais;
- BRANCH-STATUS.md atualizado;
- caderno funcional atualizado para refletir a comissão individual por loja; documentos arquivados permanecem identificados como histórico.

**Pendente:** concluir a classificação individual dos documentos restantes em current, historical ou obsolete e atualizar os links/avisos do índice. Os documentos técnicos antigos não devem ser apagados enquanto servirem de rastreabilidade das migrations e do comportamento histórico.

### 9. Perfis herdados e nomenclatura

**Achado:** a estrutura atual não possui perfil CAMPER/CAMPISTA. O enum possui PLAYER, CASHIER, ADMIN e STORE_ADMIN. A antiga tela de cambista foi substituída na operação por CASHIER/maquininha; STORE_ADMIN já é o perfil do administrador da loja.

**Correção aplicada:** o fluxo operacional novo usa CASHIER; o administrador da loja usa STORE_ADMIN; não foi criado um perfil novo de cambista nem reutilizado PLAYER para outro propósito. Os nomes de login foram ajustados para “maquininha” e “operação” em vez de “cambista”.

## Pontos que chamaram atenção e continuam exigindo correção

1. **Cobrança Pix da loja com resposta incerta:** os novos QR Codes estáticos não expiram após 30 minutos, e a conciliação procura pagamentos por referência externa. A documentação atual do Asaas descreve a criação do QR estático e a consulta dos pagamentos recebidos por `pixQrCodeId`, mas não documenta uma operação de leitura/listagem do QR estático por `externalReference`. Se o Asaas criou o QR e a resposta se perdeu antes de salvar o ID/payload, a aplicação não consegue reconstruir o QR não pago. A cobrança deve permanecer em estado incerto, bloquear uma nova cobrança para a mesma loja e exigir conciliação/manual com o provedor; não criar outro QR automaticamente. A confirmação de pagamento deve continuar sendo feita pelo webhook/consulta canônica do Asaas.
2. **Transferência de prêmio FAILED:** o webhook consulta o estado canônico no Asaas e registra FAILED/CANCELLED; a conciliação automática não reenvia transferências. O histórico separado por tentativa, a autorização ADMIN, a consulta canônica de falha terminal, o bloqueio de concorrência e a proteção contra webhooks atrasados estão implementados nesta branch. O desenho e o comportamento atual estão registrados em `docs/COUPON_PAYOUT_FAILED_REVIEW.md`. Ainda falta validar o fluxo ponta a ponta no Asaas Sandbox.
3. **Cobertura concorrente:** foram adicionados testes específicos de várias maquininhas da mesma loja disputando as últimas vagas. O workflow 46321162238 aprovou os testes PostgreSQL de integração, incluindo 40 solicitações simultâneas disputando 10 vagas e 1.000 emissões em 20 lojas.
4. **Validação física da impressão:** o Kotlin compilou, mas ainda é necessário testar câmera, Bluetooth, papel 58 mm, impressão do cupom e comprovante de saque em hardware real.
5. **Documentação histórica:** os documentos antigos foram identificados e sinalizados; alguns arquivos técnicos ainda devem ser classificados individualmente antes de qualquer exclusão.

## Limites desta etapa

- Nenhuma migration foi apagada ou executada em produção.
- Nenhum dado histórico foi removido.
- Nenhum deploy ou alteração de infraestrutura foi feito.
- Nenhum APK foi gerado.
- A branch ainda não foi integrada à main.
- O reprocessamento administrativo de prêmios Pix com falha está implementado nesta branch; a validação ponta a ponta com Asaas Sandbox continua pendente e está documentada em `docs/COUPON_PAYOUT_FAILED_REVIEW.md`.


## 10. Atualização funcional — filas individuais e compartilhadas

A decisão de produto foi atualizada em 29/11/2026 e substitui a descrição anterior de filas exclusivamente por loja:

- Cada loja passa a ter uma modalidade explícita: `INDIVIDUAL` ou `SHARED`.
- A fila individual continua isolada e mantém tamanho e ganhadores configurados por loja.
- A fila compartilhada reúne cupons de todas as lojas que optaram por ela. Seu tamanho e número de ganhadores são definidos em uma tela global separada do Administrador Geral, nunca no cadastro individual da loja nem por valores fixos no código.
- A implementação compartilhada recupera a base histórica da fila global do commit `72afbe65510eed72a88dc60407cee1f696c45ca1`.
- A configuração global começa sem valor operacional; enquanto o Administrador Geral não a definir, a emissão compartilhada é bloqueada com mensagem explícita.
- A regra de prêmio é idêntica nos dois modelos: 100% da soma das comissões registradas nos cupons forma o fundo de rateio; a parcela da plataforma nessa regra é zero.
- O fundo integral é dividido em partes iguais entre uma reserva garantida da banca e a quantidade configurada de ganhadores sorteados. A banca não é cupom, não concorre e nunca entra na seleção aleatória.
- Todos os ganhadores sorteados recebem o mesmo valor em centavos inteiros. A banca recebe a mesma parcela-base e todos os centavos restantes da divisão inteira.
- O lote grava snapshot imutável do total de comissões, fundo integral, parcela zero da plataforma, reserva da banca, valor individual e versão da regra. A comissão contabilizada pode ainda estar pendente de cobrança; a plataforma deve manter liquidez para honrar os prêmios.
- A plataforma custeia integralmente os prêmios em ambos os modelos; a loja de origem permanece como local de atendimento e validação.

As seções anteriores que descrevem exclusivamente filas por loja ou a remoção definitiva da configuração global devem ser lidas como registro da etapa intermediária, não como regra operacional vigente. A fonte de verdade atual é `docs/IDEIAS_PLATAFORMA_BENEFICIOS.md`.


## 11. Acesso operacional compartilhado por loja — atualização de 30/11/2026

- O projeto está em desenvolvimento; não há contas operacionais de lojas criadas ou utilizadas na prática e não há histórico real de maquininhas a migrar.
- Cada loja terá um único usuário operacional (`CASHIER`), criado pelo `STORE_ADMIN` no painel da própria loja.
- O mesmo login e senha poderão ser usados simultaneamente em todas as maquininhas da loja. Não haverá cadastro, aprovação, pareamento nem identidade individual de aparelho.
- O administrador da loja poderá alterar o login, a senha ou ambos diretamente no painel, sem aprovação externa. Se deixar a senha em branco na edição, a senha atual será mantida.
- As alterações feitas nesta etapa existem somente no código da branch; não foram testadas em operação real nem em aparelhos físicos. Não há migração de contas reais a executar.
- Permanecem as verificações básicas no servidor: senha armazenada com hash, conta ativa, vínculo com a loja e autorização por perfil.
