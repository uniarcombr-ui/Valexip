# APC — Plataforma de Promoções Comerciais e Eventos

A APC é uma única plataforma web, publicada sob um único domínio e endereço de acesso. Seus recursos são organizados em módulos internos:

- **Pix Prêmio:** operação unificada do antigo Vale Pix e Vale Compra, com uma única fila, um único grupo e uma única contagem; muda somente a modalidade de resgate.
- **Eventos e Sorteios:** módulo de eventos com múltiplos prêmios e filas/grupos independentes por ocasião, incluindo participações gratuitas e pagas separadas.

A separação técnica entre módulos protege as regras de cada operação, mas não cria sites, domínios ou endereços distintos.

## Regras vigentes do produto

As regras abaixo são as regras atuais. Elas prevalecem sobre qualquer texto, tela ou código legado divergente. Toda nova decisão do usuário deve atualizar esta seção e a implementação correspondente.

- **Ganhador:** recebe o prêmio pelo próprio celular, informando sua chave Pix e o tipo da chave na página pública do cupom. O pagamento é enviado via Pix para o ganhador, em qualquer lugar. Não precisa ir à loja, usar a maquininha ou apresentar QR Code a um atendente.
- **Prêmio abandonado:** após 30 dias sem solicitação pelo ganhador, o valor fica disponível na área do administrador da loja de origem. O administrador solicita o Pix para a chave Pix validada da loja, sem precisar apresentar cupom ou QR Code.
- Os dois fluxos são separados: o ganhador usa sua própria chave Pix; a loja usa a chave Pix cadastrada e validada.
- O vínculo interno com o cupom original pode ser usado para controle, auditoria e prevenção de duplicidade, mas não é exigido do administrador da loja para solicitar o saque.
- O pagamento só é concluído após confirmação confiável do provedor Pix. Solicitações ambíguas permanecem em conciliação e não podem gerar pagamento duplicado.

## Áreas e perfis

- **Administrador Geral (ADMIN):** gestão global das lojas, regras e indicadores.
- **Administrador da Loja (STORE_ADMIN):** administra a própria loja e solicita o saque dos prêmios abandonados após 30 dias.
- **Maquininha (CASHIER):** emissão e impressão de cupons; não realiza o pagamento do prêmio ao ganhador.
- **Consumidor:** consulta o cupom e, se premiado e dentro do prazo, solicita o próprio Pix pela página pública.

## Desenvolvimento e operação

- Não remover migrations nem registros históricos sem análise de compatibilidade e autorização.
- Não publicar, fazer deploy, alterar dados de produção ou executar migrações em produção sem autorização expressa.
- Não gerar APK antes da conclusão da plataforma e da validação do fluxo de impressão.
- Validar Prisma, TypeScript, testes, lint, migrações PostgreSQL descartáveis e build antes de integrar alterações.

Consulte `ARCHITECTURE.md` para os detalhes técnicos das regras vigentes.
