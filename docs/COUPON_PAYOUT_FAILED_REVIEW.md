# Revisão e reprocessamento seguro de prêmios Pix com falha

Status: histórico por tentativa, webhook/conciliação por tentativa e endpoint de retry ADMIN implementados nesta branch; validação automatizada concluída com sucesso no workflow 46414866826  
Branch: work/benefits-platform-cleanup  
Escopo: transferências Pix de prêmios de cupons pela integração Asaas.

## 1. Comportamento existente confirmado na branch

- A solicitação de prêmio é criada antes da chamada ao Asaas, com estado `PROCESSING`, referência externa e chave de idempotência.
- O webhook não confia no estado informado no corpo da notificação: consulta a transferência diretamente no Asaas.
- Antes de confirmar `PAID`, valida identificador, referência externa, modalidade Pix, valor e chave de destino.
- O estado `DONE` confirma o pagamento; `FAILED` ou `CANCELLED` registra falha e o motivo informado pelo provedor.
- A conciliação automática procura somente solicitações `PROCESSING` e `UNKNOWN`. Ela recupera transferências incertas por referência externa e não cria novas transferências.
- A consulta administrativa de cupons já exibe estado, valor, motivo de falha e datas da solicitação/pagamento.
- `CouponPayout` continua sendo o agregado único por cupom. `CouponPayoutTransferAttempt` guarda cada envio, com chave interna própria, ID de transferência, snapshot do destino e autorização ADMIN.
- O início da transferência cria a tentativa 1 antes de chamar o Asaas. Webhook e conciliação localizam e atualizam a tentativa pelo `providerTransferId`; não usam a referência compartilhada para decidir qual tentativa atualizar.
- A rota `POST /api/admin/coupon-payouts/:payoutId/retry` exige ADMIN ativo, motivo, tentativa anterior `FAILED`, ID de transferência e nova consulta canônica ao Asaas confirmando `FAILED` ou `CANCELLED`, valor, referência e destino.
- O painel global de cupons exibe as tentativas e oferece ação de autorização quando a última tentativa está em falha terminal registrada. O servidor revalida tudo, independentemente da interface.

## 2. Regra de segurança

**Nunca iniciar uma segunda transferência apenas porque a interface mostra `FAILED`, porque houve timeout, ou porque o usuário não recebeu o Pix.**

Uma nova tentativa só poderá ser autorizada quando:
1. A transferência anterior tiver sido localizada no Asaas pela referência exata ou pelo ID já persistido.
2. A consulta canônica do Asaas confirmar estado terminal `FAILED` ou `CANCELLED`.
3. Não houver outra transferência correspondente, resultado ambíguo, ou solicitação ainda em processamento.
4. O ADMIN conferir o cupom, valor, destino Pix mascarado e motivo da falha.
5. O ADMIN confirmar explicitamente a nova tentativa. A confirmação não poderá alterar a transferência antiga nem apagar seu histórico.

Estados incertos, ausência de resultado na busca, múltiplas correspondências ou indisponibilidade do Asaas devem permanecer bloqueados para reenvio e seguir para revisão manual.

## 3. Modelo de tentativas implementado

Não reutilizar o mesmo ID de transferência nem sobrescrever os dados da tentativa anterior.

A tabela `CouponPayoutTransferAttempt` associada a `CouponPayout` contém:
- número sequencial por solicitação;
- chave interna de idempotência exclusiva por tentativa e referência externa estável compartilhada com o prêmio;
- provedor, ID da transferência, estado canônico e motivo de falha;
- valor e snapshot do destino Pix (chave cifrada e máscara, seguindo o padrão atual);
- datas de criação, envio, última conciliação e conclusão;
- ADMIN que autorizou a nova tentativa e data/hora;
- autorização ADMIN e motivo obrigatório registrados na própria tentativa e em auditoria.

A solicitação `CouponPayout` permanece como registro agregado do prêmio. A migration cria a tentativa 1 para cada pagamento já existente, preservando seus campos. O estado da tentativa é atualizado apenas pela resposta do provedor, webhook ou conciliação; os dados de autorização e o snapshot do destino não são sobrescritos. O bloqueio transacional por solicitação impede duas autorizações simultâneas.

A identidade estável da intenção de negócio deve ser o ID de `CouponPayout`, preservado em todas as tentativas. Cada tentativa possui seu próprio ID interno e sua própria chave interna de idempotência. A documentação oficial atual do Asaas recomenda manter a mesma `externalReference` para todas as tentativas da mesma intenção de negócio; portanto, a referência externa permanece estável no nível de `CouponPayout` e é copiada para cada tentativa. Ela serve para correlação, não como garantia de idempotência nem como identificador exclusivo de uma tentativa. A conciliação deve priorizar o `providerTransferId` já associado à tentativa. Se precisar recuperar uma criação de resposta incerta pela referência compartilhada e encontrar mais de uma transferência candidata, o resultado é ambíguo e deve permanecer bloqueado para reenvio até revisão segura. A chave interna de idempotência é única por tentativa, mas não substitui a consulta do resultado anterior nem o bloqueio de concorrência. A restrição de uma única solicitação por cupom permanece.

## 4. Fluxo administrativo implementado

1. O ADMIN abre o prêmio com falha e vê o histórico completo das tentativas.
2. O sistema consulta o Asaas e apresenta o estado canônico mais recente; a interface não pode aceitar um estado digitado pelo operador.
3. Se a tentativa anterior não estiver comprovadamente terminal, a ação de reenvio fica indisponível.
4. Se houver falha terminal confirmada, o ADMIN pode solicitar uma nova tentativa após conferir valor e destino.
5. O servidor revalida permissões, bloqueia a solicitação em transação, verifica a tentativa anterior e registra ator, motivo e nova tentativa.
6. O envio ao Asaas usa uma nova chave interna de idempotência e a mesma `externalReference` estável do prêmio.
7. Webhook e conciliação atualizam somente a tentativa correspondente; o prêmio agregado só passa a `PAID` após confirmação canônica `DONE` e validação do destino. Eventos de falha de tentativas antigas não rebaixam o estado de uma tentativa mais nova.
8. Se duas ações administrativas concorrerem, somente uma poderá criar a próxima tentativa.

A tela deve distinguir claramente:
- `Falha confirmada pelo Asaas`;
- `Aguardando conciliação`;
- `Resultado inconclusivo — não reenviar`;
- `Nova tentativa autorizada`;
- `Prêmio pago`.

## 5. Testes obrigatórios antes de liberar o recurso

- `FAILED` canônico permite preparar uma nova tentativa somente após autorização ADMIN.
- `CANCELLED` canônico segue a mesma revisão explícita.
- `PENDING`, `IN_BANK_PROCESSING`, `UNKNOWN`, timeout e falha de consulta nunca permitem nova tentativa.
- Busca com zero ou múltiplas correspondências nunca libera reenvio automaticamente.
- Referências externas e chaves de idempotência são distintas em tentativas diferentes.
- Webhook atrasado da tentativa anterior não altera a tentativa nova nem rebaixa prêmio já pago.
- Apenas o ADMIN autorizado pode solicitar reprocessamento; CASHIER e STORE_ADMIN não podem.
- Duas requisições administrativas simultâneas criam no máximo uma tentativa seguinte.
- Valor e destino da nova tentativa correspondem ao snapshot aprovado; nenhuma chave Pix é trocada silenciosamente.
- A confirmação `DONE` exige correspondência de valor e destino e gera um único recibo.
- Histórico e auditoria preservam todas as tentativas, falhas e autorizações.
- Testes de integração PostgreSQL cobrem locks, unicidade e concorrência.

## 6. Limites e pendências

- O histórico por tentativa, a autorização ADMIN, a conciliação por tentativa, a proteção contra webhooks atrasados e a interface de retry estão implementados nesta branch.
- O workflow 46414866826 concluiu com sucesso as verificações automatizadas da branch, incluindo TypeScript, testes, lint, migrations em PostgreSQL limpo, integração PostgreSQL, build de produção e compilação Kotlin Android (sem empacotar APK).
- A aprovação automatizada não substitui testes ponta a ponta com Asaas Sandbox nem validação operacional em ambiente controlado.
- Nenhuma transferência Pix real foi disparada durante o desenvolvimento/testes.
- Não executar deploy, migration em produção, nem alterar secrets sem autorização explícita.


## 7. Verificação da documentação oficial do Asaas

Consulta realizada em 29/11/2026 à documentação oficial de transferências e de retries/idempotência:

- A criação de transferência Pix usa `POST /v3/transfers`; `externalReference` é documentada como vínculo entre a transferência e o identificador do sistema.
- O Asaas recomenda guardar o ID retornado e acompanhar a operação por webhooks. Os eventos de transferência podem chegar fora de uma sequência obrigatória e a entrega é pelo menos uma vez.
- A documentação de retries alerta que timeout ou falha de comunicação não provam que a operação não foi criada; antes de repetir, é necessário consultar o resultado anterior e impedir execuções concorrentes.
- A documentação recomenda reutilizar a mesma `externalReference` para tentativas da mesma intenção de negócio, mas não afirma que esse campo impeça a criação de transferências duplicadas.
- Como a referência externa é estável e pode aparecer em mais de uma transferência ao longo do histórico, ela não identifica uma tentativa isoladamente. O sistema deve manter um registro interno por tentativa e associar o ID retornado pelo Asaas à tentativa correta. Se uma busca por referência retornar múltiplas candidatas sem forma inequívoca de associação, o estado permanece inconclusivo e não pode liberar novo envio.

Fontes oficiais:
- https://docs.asaas.com/docs/transferencia-para-contas-de-outra-instituicao-pix-ted
- https://docs.asaas.com/docs/webhook-para-transferencias
- https://docs.asaas.com/docs/retries-and-idempotency

Essa distinção é obrigatória: uma referência rastreável ajuda a localizar uma transferência, mas não é, por si só, uma garantia de que o provedor rejeitará uma criação duplicada.
