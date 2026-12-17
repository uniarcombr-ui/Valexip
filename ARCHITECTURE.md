# Arquitetura — Meu Vale Pix: Plataforma de Benefícios

## Regra vigente do produto

As regras desta seção são as regras atuais e prevalecem sobre qualquer documentação, tela ou código legado que as contradiga. Quando o usuário definir uma nova regra, atualizar este documento e implementar a nova regra; não reutilizar regras antigas como padrão.

### Resgate do prêmio pelo ganhador
- Quando o cupom for premiado e estiver dentro do prazo de 30 dias, o ganhador realiza o resgate pelo próprio celular.
- O ganhador informa sua chave Pix e o tipo correspondente na página pública do cupom.
- O prêmio é transferido via Pix para a chave informada pelo ganhador, em qualquer lugar.
- O ganhador não precisa ir à loja, falar com atendente, usar maquininha ou apresentar QR Code na loja.
- A maquininha não participa do pagamento do prêmio ao ganhador. A página pública permite consultar o resultado e iniciar o pedido de Pix pelo próprio ganhador.

### Prêmio abandonado após 30 dias
- Se o ganhador não solicitar o prêmio dentro de 30 dias após o sorteio, o prêmio fica disponível para saque pelo administrador da loja de origem.
- O administrador da loja visualiza os prêmios liberados na área administrativa da própria loja e solicita o Pix para a chave Pix da loja, previamente validada.
- O saque é feito pelo painel web da loja; não usa maquininha, leitura de QR Code ou apresentação do cupom pelo administrador.
- A associação interna do prêmio ao cupom de origem pode ser mantida para auditoria, idempotência e prevenção de pagamento duplicado, mas o cupom/QR Code não é exigido do administrador para sacar.
- O pagamento só é considerado concluído após confirmação confiável do provedor Pix. Tentativas ambíguas permanecem em conciliação e não liberam novo pagamento.

### Separação dos fluxos
- O Pix do ganhador e o saque do prêmio abandonado pela loja são operações distintas.
- O primeiro usa a chave Pix informada pelo ganhador; o segundo usa a chave Pix validada da loja de origem.
- Cada prêmio só pode ser pago uma vez. Manter trilha de auditoria, idempotência e conciliação com o provedor.

## Produto e áreas

A aplicação é uma plataforma de cupons promocionais com QR Code.

| Área | Perfil | Responsabilidade |
|---|---|---|
| Administrador Geral | ADMIN | Gestão global das lojas, modalidades, comissões, regras de lotes e indicadores |
| Administrador da Loja | STORE_ADMIN | Gestão isolada da própria loja e saque dos prêmios abandonados |
| Maquininha | CASHIER | Emissão, impressão e consulta operacional de cupons; não paga prêmio ao ganhador |
| Consumidor | Público | Consulta do cupom e solicitação do próprio prêmio via Pix |

## Estrutura técnica

- `src/app`: páginas e rotas HTTP.
- `src/components/admin`: administração geral.
- `src/components/store`: administração da loja.
- `src/components/cashier`: interface operacional.
- `src/modules/benefits`: emissão, filas, lotes, apuração e regras.
- `src/modules/payments`: cobranças e transferências Pix.
- `android-app`: APK Kotlin nativo.
- `prisma/schema.prisma`: modelo PostgreSQL.
- `prisma/migrations`: histórico de alterações.

## Operação e pagamentos

A plataforma é responsável por executar e conciliar os pagamentos Pix. Cobranças de comissão das lojas e pagamentos de prêmios são fluxos financeiros independentes. Transferências Pix só são baixadas após confirmação confiável do provedor.

## Manutenção e limites

- Código, telas e documentos legados que contrariem a seção “Regra vigente do produto” devem ser atualizados; não são fonte de regra.
- Não executar deploy, alterações de infraestrutura, migrações em produção, transferências Pix reais ou geração de APK sem autorização expressa.
