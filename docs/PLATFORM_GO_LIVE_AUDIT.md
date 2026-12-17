# Auditoria de prontidão para operação — Meu Vale Pix

Atualizado em 2026-11-30. Documento de acompanhamento da branch `work/benefits-platform-cleanup`.

## Estado comprovado nesta revisão

- O workflow de qualidade associado ao commit atual `ccd131de257cdc000d54fb74fce11829cee542e5` concluiu com sucesso (run `46481880105`). Esse resultado confirma as verificações automatizadas executadas pelo workflow, não homologação em produção.
- O workflow Android de qualidade compila Kotlin, mas não empacota APK.
- O fluxo manual `.github/workflows/build-unified-apk.yml` produz APK `debug` para teste; não é release assinado para distribuição.
- O manifesto Android declara Bluetooth clássico e a permissão `BLUETOOTH_CONNECT` para Android 12 ou superior. A aplicação lista impressoras pareadas, não faz descoberta Bluetooth.
- A inicialização do APK abre `/cashier-app-login`; o login rejeita perfis diferentes de `CASHIER`, verifica status ativo da loja e cria sessão de 12 horas.
- A documentação Android foi alinhada para explicar que a permissão Bluetooth é solicitada ao abrir a configuração da impressora, não no início do login.
- Nenhum APK foi gerado nesta revisão; nenhum dispositivo físico ou impressora foi homologado.

## Bloqueadores antes de operação real

### 1. Enquadramento jurídico — bloqueador absoluto

O modelo envolve compras, emissão de cupons, sorteio e prêmio em dinheiro/Pix. A classificação jurídica e o formato permitido precisam ser avaliados por advogado brasileiro especializado e, se aplicável, pela autoridade competente. A regulamentação de promoções comerciais pode exigir autorização prévia e restringir a entrega de prêmios em dinheiro/Pix. Não ativar sorteios reais, cobranças comerciais associadas ou transferências de prêmios antes de obter orientação formal sobre o enquadramento específico do produto.

### 2. Acesso em várias maquininhas — regra de produto definida

A conta operacional pertence à loja, não ao aparelho. O administrador da loja cria um único usuário operacional com login e senha; a mesma conta pode ser usada simultaneamente em várias maquininhas, sem criar um usuário por aparelho. O projeto ainda está em desenvolvimento: não existem contas operacionais reais criadas nem histórico prático para migrar. As mudanças descritas estão somente no código. No painel da loja, ele pode alterar o login e a senha diretamente, sem aprovação externa ou cadastro de aparelho.

O login já cria uma nova sessão independente a cada autenticação. O modelo `Session` permite várias sessões para o mesmo `userId`, e o fluxo de login não revoga sessões anteriores ao entrar novamente. Portanto, o mesmo usuário pode manter sessões simultâneas em diferentes aparelhos. Foi acrescentado teste automatizado para cobrir dois logins simultâneos do mesmo usuário e a criação de tokens de sessão distintos. A tela e as rotas de gestão foram ajustadas para criar um único acesso operacional por loja e permitir a alteração simples do login e da senha. A rota de criação impede cadastrar um segundo acesso operacional para a mesma loja.

Não haverá cadastro, identidade, pareamento ou vínculo individual da maquininha com a plataforma. A autenticação identifica o usuário e sua loja; os cupons continuam vinculados à loja e registram o usuário que os emitiu. As permissões, o estado da conta, o estado da loja e os limites de emissão são verificados no servidor. Alterar as credenciais não exige aprovação e não cria vínculo com qualquer aparelho. Impressora Bluetooth, quando usada, é apenas um periférico local de impressão e não identidade da maquininha.


### 3. Homologação física do Android e impressão

Executar APK de teste em aparelhos Android reais, incluindo:
- login, logout, expiração e revogação de sessão;
- câmera e leitura de QR Code;
- pareamento, reconexão e perda de conexão Bluetooth;
- impressoras térmicas reais de 58 mm e, se suportadas comercialmente, 80 mm;
- impressão de cupom e das duas vias de comprovante;
- falha de papel, desligamento da impressora, repetição e confirmação do evento de impressão.

A compilação Kotlin no CI não substitui esses testes. Gerar APK `release` assinado e configurar política de distribuição somente depois da homologação e autorização de lançamento.

### 4. Asaas e operação financeira

Executar testes completos no Sandbox para cobrança de loja, webhooks, reconciliação, transferências simuladas, falhas, eventos duplicados/atrasados e retomada após indisponibilidade. Conferir os valores, referências, destinatários e estados canônicos no provedor. Não usar credenciais de produção nem enviar transferências reais durante homologação.

### 5. Infraestrutura de produção

Antes de publicar:
- confirmar domínio e HTTPS;
- revisar variáveis e secrets obrigatórios no ambiente real;
- validar banco novo e cadeia completa de migrations em ambiente descartável;
- testar backup e restauração;
- configurar monitoramento, alertas e procedimento de incidente;
- executar checklist de deploy e rollback;
- obter autorização explícita antes de migration ou deploy em produção.

## Estado da entrega

**Parcial — pipeline automatizado aprovado; homologação jurídica, Sandbox, hardware e infraestrutura de produção pendentes.**

Este documento registra evidências e pendências. Não autoriza deploy, alteração de DNS/secrets, migration em banco real, emissão comercial, sorteio real ou movimentação financeira.
