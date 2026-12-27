# Especificação funcional vigente — APE | Pix Prêmio

> **Documento de referência para a nova plataforma APE — Assessoria de Promoção e Eventos.** Atualizado em 27/12/2026. Este documento consolida as decisões mais recentes do usuário e prevalece sobre descrições anteriores incompatíveis. Regras antigas devem ser tratadas como histórico, não como comportamento vigente.

## 1. Objetivo e escopo

A APE é a plataforma central de promoção e eventos. Este documento especifica o módulo Pix Prêmio: lojas participantes registram operações, emitem títulos/cupons individuais com QR Code e os consumidores consultam o resultado publicamente.

**Escopo exclusivo:** Pix Prêmio. A plataforma não terá produto, modalidade, prêmio, resgate, telas, APIs, campos, tabelas ou documentação de vale-compras/mercadorias. Remover integralmente da especificação e da implementação todas as referências e funcionalidades desse produto. Não manter compatibilidade funcional com esse produto.

## 2. Áreas e responsabilidades

| Área | Perfil | Responsabilidades |
|---|---|---|
| Administrador Geral | ADMIN | Administrar lojas, configurar grupos, percentuais, limites, consultar resultados, cobranças e auditoria |
| Administrador da Loja | STORE_ADMIN | Administrar a própria loja, acessos operacionais, chave Pix, cobranças e histórico |
| Maquininha | CASHIER | Registrar operações, emitir/imprimir títulos com QR Code e consultar títulos |
| Consumidor | Público | Consultar o título e, se premiado, solicitar o recebimento do prêmio por Pix |

## 3. Fila global e grupos

1. Todas as lojas habilitadas participam de uma única fila global e contínua.
2. Existe somente um grupo global ativo em formação por vez. Não há filas individuais por loja.
3. Todos os títulos elegíveis emitidos pelas lojas entram nessa fila, preservando loja de origem, operador, valor da operação, valor de participação/comissão e grupo.
4. Nenhum título emitido pode ser apagado, duplicado, transferido de grupo, ignorado ou excluído por conveniência operacional.
5. O fechamento deve considerar a quantidade real de títulos vinculados ao grupo no banco de dados, não apenas contador, cache ou indicador visual.
6. **Um grupo já criado é imutável.** Seu tamanho, quantidade de ganhadores e demais parâmetros ficam congelados no momento da criação. O Administrador Geral não pode alterar nenhum desses dados retroativamente.
7. Toda alteração feita pelo Administrador Geral nas configurações de grupo passa a valer **somente para o próximo grupo criado em seguida**. O grupo que já está em formação conserva suas configurações originais e fecha segundo elas.
8. A alteração de configuração não pode fechar antecipadamente, reabrir, redimensionar ou recalcular o grupo em andamento.
9. A emissão concorrente deve reservar vagas e vincular títulos com segurança, sem duplicidade, perda ou ocupação indevida de posição.
10. O fechamento, a apuração financeira, a seleção e gravação dos ganhadores e a abertura automática do grupo seguinte devem ocorrer atomicamente. Se uma etapa falhar, toda a transação deve ser revertida.
11. A seleção deve usar os títulos válidos realmente vinculados ao grupo, sem repetir título, com resultado persistido e auditável.
12. Após o fechamento e sorteio, o sistema cria automaticamente o próximo grupo global, que recebe as emissões seguintes.

## 4. Distribuição financeira obrigatória

A distribuição financeira vigente é fixa e deve respeitar exatamente estes percentuais:

| Destinação | Percentual |
|---|---:|
| Fundo de prêmios | **50%** |
| Plataforma APE | **30%** |
| Cambista — proprietário/dono da loja | **20%** |
| **Total** | **100%** |

Regras obrigatórias:

1. É proibido destinar 100% do valor de distribuição aos prêmios.
2. A plataforma deve reservar e contabilizar integralmente sua parcela de 30%.
3. Os 20% do cambista pertencem integralmente ao proprietário/dono da loja responsável pela operação. Não dividir essa parcela com a plataforma nem com o prêmio.
4. Os 50% destinados aos prêmios compõem o fundo de premiação do grupo e são distribuídos conforme a quantidade de ganhadores configurada para aquele grupo.
5. O rateio deve ser calculado em centavos inteiros, com regra explícita e auditável para eventual resíduo de arredondamento, sem alterar os percentuais-base.
6. Cada título e cada grupo devem preservar snapshot dos valores e percentuais aplicados, para impedir recálculo retroativo.
7. A alteração futura de configuração financeira, caso autorizada, não altera operações nem grupos já criados; deve valer somente para novas operações/grupos conforme a regra configurada.
8. O sistema deve manter separados o valor bruto da operação, o valor-base sujeito à distribuição, a parcela de prêmio, a parcela da plataforma, a parcela do proprietário da loja, os valores cobrados e os valores efetivamente liquidados.
9. Nenhuma implementação pode substituir essa distribuição por 100% de prêmio, por divisão entre banca e ganhadores, ou por qualquer percentual legado.

## 5. Configuração administrativa

O Administrador Geral pode configurar, com validação no servidor e auditoria:

- Quantidade de títulos por grupo.
- Quantidade de ganhadores por grupo.
- Parâmetros operacionais de emissão e cobrança.
- Limite de operações/cobranças pendentes por loja, quando aplicável.

As configurações de grupo são prospectivas: alterações são aplicadas somente ao próximo grupo criado. O grupo em andamento mantém seu snapshot imutável.

Toda alteração administrativa deve registrar valor anterior, valor novo, responsável e data/hora. A interface deve deixar claro que a alteração não afeta o grupo atual.

## 6. Emissão e validade dos títulos

1. Cada operação autorizada gera um título individual com identificador único e QR Code.
2. A emissão deve ser idempotente.
3. O título mantém vínculo permanente com loja, operador/maquininha, operação de origem, grupo e snapshot financeiro.
4. A validade e participação do título no grupo não podem ser alteradas silenciosamente por atraso de cobrança da loja.
5. Cobranças da loja e pagamento de prêmios são fluxos financeiros distintos.
6. A plataforma deve distinguir emissão, participação, resultado, dívida/cobrança da loja, distribuição financeira e liquidação.

## 7. Resgate do prêmio — prazo de sete dias

1. O ganhador consulta o resultado e solicita o recebimento do prêmio pelo próprio celular, informando sua chave Pix e o tipo correspondente.
2. O prazo para solicitar o resgate é de **7 (sete) dias corridos após a conclusão do sorteio/grupo**.
3. Durante esse prazo, o prêmio fica reservado ao ganhador identificado no resultado.
4. Se o ganhador não solicitar o resgate dentro dos sete dias, o direito de resgate expira automaticamente.
5. **O valor do prêmio expirado pertence à plataforma APE.** Não deve ser transferido à loja, ao proprietário/cambista ou a outro ganhador.
6. A expiração deve ser processada por rotina automática, idempotente e auditável, com registro do título, grupo, valor, data/hora, regra aplicada e destinação do valor à plataforma.
7. Após a expiração, o endpoint público e qualquer outro canal devem recusar novas solicitações daquele prêmio.
8. Uma transferência Pix só pode ser considerada concluída após confirmação confiável do provedor. Timeouts, estados ambíguos e falhas devem permanecer em conciliação, sem pagamentos duplicados.
9. O prazo de sete dias deve ser aplicado uniformemente aos novos grupos. Não usar o prazo legado de 30 dias.

## 8. Cobranças e pagamentos

1. A cobrança de valores devidos pela loja à plataforma é independente do resgate de prêmios.
2. A integração com o provedor Pix deve utilizar validação de valor, referência, status, idempotência e conciliação.
3. Webhooks repetidos não podem duplicar cobranças, baixas ou transferências.
4. Estados incertos não podem liberar uma segunda transferência sem reconciliação.
5. O painel administrativo deve distinguir valores devidos, cobrados, recebidos, destinados a prêmios, destinados à plataforma e destinados ao proprietário da loja.
6. O pagamento dos prêmios é limitado ao fundo de 50%; a plataforma mantém sua parcela de 30% e a loja sua parcela de 20%.

## 9. Segurança, integridade e auditoria

- APIs validam sessão, papel, loja, origem, propriedade e estado do título.
- QR Code é identificador de consulta, não substitui autorização no servidor.
- Emissões, grupos, resultados, cobranças, percentuais, resgates e expirações mantêm trilha de auditoria.
- Snapshots de grupo e distribuição financeira são imutáveis após a criação/emissão.
- Não permitir exclusão ou alteração silenciosa de registros históricos.
- Falhas, timeouts ou respostas incertas do provedor não podem gerar repetição cega de transferências.
- Toda rotina de expiração e destinação dos prêmios não resgatados deve ser idempotente.

## 10. Regras de manutenção e prevalência

1. Este documento substitui as regras anteriores incompatíveis sobre tamanho mutável de grupo, percentuais financeiros, prazo de resgate e produtos da plataforma.
2. A regra vigente de grupos é: grupo criado não muda; toda configuração administrativa vale apenas para o próximo grupo criado em seguida.
3. A distribuição vigente é 50% prêmios, 30% plataforma APE e 20% proprietário da loja/cambista.
4. O prazo vigente de resgate é de sete dias corridos; após a expiração, o valor pertence à plataforma APE.
5. O produto de vale-compras/mercadorias está extinto e deve ser removido integralmente da plataforma, do código, das APIs, do banco, das telas, do APK, dos testes e da documentação.
6. Não executar deploy, migrações em produção, transferências Pix reais ou publicação de APK sem autorização expressa.
7. Antes de considerar a implementação concluída, validar Prisma, TypeScript, testes unitários, testes PostgreSQL, lint, migrações em banco descartável e build.

