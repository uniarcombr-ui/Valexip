# Auditoria documental do Super Sena — divergências e correções

**Origem auditada:** `loteriasupersena/Site-Super-Sena`, branch `main`.  
**Destino:** documentação de integração da APE.  
**Referência de código:** arquivos de domínio e módulos de sorteio/liquidação listados ao final.

## 1. Resultado executivo

A documentação funcional de origem contém afirmações contraditórias sobre as categorias de premiação. O código atual implementa cinco categorias premiadas: Dezena, Centena, Milhar, Quina e Sena. Unidade é somente a posição do último algarismo e não recebe prêmio.

A integração com a APE deve adotar a regra comprovada no código atual e nos testes correspondentes, sem copiar literalmente trechos antigos da especificação que descrevem seis faixas.

## 2. Divergências encontradas

| Documento/área | Afirmação encontrada | Implementação observada | Correção documental necessária |
|---|---|---|---|
| `ARCHITECTURE.md` | Lista Unidade, Dezena, Centena, Quadra, Quina e Sena | Cinco categorias: `tens`, `hundreds`, `milhar`, `quina`, `sena` | Corrigir para cinco categorias; remover Unidade e Quadra como categorias |
| `docs/PRODUCT_SPEC.md` | Seis partes, Unidade recebe sobra; tabela inclui Unidade e multiplicadores 3× a 300.000× | Rateio em cinco partes, sobra vai para Dezena; multiplicadores padrão 20× a 200.000× | Substituir tabela e fórmula pelos valores e regras do código atual |
| `docs/PRODUCT_RULES.md` | Conceitos e tabelas dizem seis categorias e Unidade premiada | Não existe categoria `unit` nem alocação de centavos para Unidade | Reescrever seções de categorias, rateio e multiplicadores |
| `src/domain/numeric-prize-rules.ts` | Fonte executável | Define cinco categorias, versão `numeric-six-digit-five-prizes-v3` e multiplicadores padrão 20/200/2.000/20.000/200.000 | Usar como evidência normativa da implementação atual |
| `src/domain/allocate-number-stake.ts` | Fonte executável | Divide por cinco; todo resto de centavos é adicionado à Dezena | Documentar cinco parcelas e resto na Dezena |
| `src/modules/numbers/calculate-number-prize.ts` | Fonte executável | Verifica Sena, Quina, Milhar, Centena e Dezena; paga somente a categoria de maior precisão | Documentar ausência de prêmio de Unidade e não acumulação de faixas inferiores |
| `src/modules/rounds/draw-round-results.ts` | Comentário e metadado | O resultado usa `drawNumber()`, que gera seis algarismos de 000000 a 999999 | Corrigir texto interno que ainda diz “five-digit”/00000–99999; não confundir comentário com regra funcional |

## 3. Regra numérica corrigida

- Resultado e aposta: exatamente seis algarismos, de `000000` a `999999`.
- Unidade: último algarismo, componente posicional da Dezena, sem prêmio individual.
- Categorias premiadas: Dezena, Centena, Milhar, Quina e Sena.
- Critérios: sufixos de 2, 3, 4, 5 e 6 algarismos.
- Multiplicadores padrão atuais: 20×, 200×, 2.000×, 20.000× e 200.000×.
- Rateio: cinco partes; sobra de centavos integralmente destinada à Dezena.
- Pagamento: somente a categoria de maior precisão acertada.
- Liquidação: usa a versão e o snapshot da regra gravados na linha da aposta.

Os multiplicadores do snapshot persistido são a fonte efetiva para apostas históricas. A tabela de valores padrão não deve ser usada para recalcular apostas já vendidas.

## 4. Outras observações de consistência

1. O comentário em `draw-round-results.ts` descreve “five-digit numeric result”, embora a função de sorteio gere seis algarismos. O metadado `method` também contém `00000_99999`. É uma inconsistência textual no código que deve ser corrigida quando iniciar a etapa de correção de código da origem ou ao transportar o módulo; não altera o algoritmo `drawNumber()`.
2. A documentação de origem descreve Mercado Pago, CASH, WALLET, scheduler de 48 rodadas, recibos, cambistas, carteira e APK Android. Esses recursos devem ser confirmados por auditoria de rotas, schema e testes antes de serem declarados integrados à APE.
3. O README informa que o Super Sena tem banco próprio e não deve importar histórico de outro sistema. A integração APE deve manter essa separação até uma decisão formal de migração.
4. A especificação original alerta que documento não prova teste. A auditoria da APE deve exigir CI e testes de caracterização; a simples cópia dos arquivos não demonstra equivalência.
5. Os documentos de origem apresentam regras e decisões operacionais extensas que não são necessariamente compatíveis com a carteira, pagamentos e rateio da APE. Não copiar essas regras para os módulos financeiros existentes.

## 5. Matriz de transporte para a APE

| Componente Super Sena | Diretriz de integração |
|---|---|
| Regras numéricas e normalização | Transportar isoladas, com testes originais |
| Sorteio de seis algarismos | Transportar preservando RNG seguro e zeros à esquerda |
| Rodadas e scheduler | Manter domínio e ciclo de vida próprios |
| Compra e alocação | Transportar isoladas; mapear estados e transações |
| Pagamento Mercado Pago | Não transportar como decisão automática; comparar com Asaas e aprovar estratégia |
| Carteira e comissões | Manter ledger isolado; não aplicar 40/40/20 |
| Jogador/cambista/admin | Mapear papéis com autorização contextual |
| Recibo e QR | Preservar sem confundir com título de capitalização APE |
| APK Android e impressão Bluetooth | Auditar como cliente separado; integração posterior |
| Dados históricos de produção | Não importar nesta etapa |

## 6. Arquivos de origem examinados

Documentação:
- `README.md`
- `ARCHITECTURE.md`
- `docs/PRODUCT_SPEC.md`
- `docs/PRODUCT_RULES.md`
- `docs/MANUAL_TECNICO.md`
- `docs/AUTHENTICATION_DESIGN.md`
- `docs/CASHIER_TICKET_PRIZE_PAYOUT_PLAN.md`

Código:
- `src/domain/numeric-prize-rules.ts`
- `src/domain/allocate-number-stake.ts`
- `src/modules/numbers/calculate-number-prize.ts`
- `src/modules/numbers/draw-number.ts`
- `src/modules/rounds/draw-round-results.ts`
- `src/modules/rounds/settle-numeric-round-prizes.ts`

## 7. Limites desta auditoria

Esta é uma auditoria documental e estática dos arquivos citados. Não foram executados testes, não foi alterado código do Super Sena, não foi feita migração de banco e não foi realizado deploy. A correção dos documentos de origem ainda depende de permissão de escrita naquele repositório; esta branch registra a especificação corrigida para a integração APE.
