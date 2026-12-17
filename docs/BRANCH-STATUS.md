# Estado do projeto — Plataforma de Benefícios

Atualizado em 2026-11-29. Repositório: meuvalepix-eng/Meu-Vale-Pix.

## Branches e segurança

- main é a branch principal.
- A auditoria e as correções de adaptação estão sendo feitas em work/benefits-platform-cleanup.
- Não fazer merge nem deploy sem autorização expressa.
- Não alterar dados de produção nem executar migrações de produção.
- Não apagar migrations, modelos ou registros históricos do sistema numérico sem análise de compatibilidade.
- Não gerar APK antes da conclusão do projeto e da validação do fluxo de impressão térmica.

## Direção atual do produto

O produto é a Plataforma de Benefícios, com quatro superfícies: Administrador Geral, Administrador da Loja, Maquininha e consulta pública de cupons. O perfil PLAYER e os fluxos numéricos são legado, não funcionalidades atuais.

## Auditoria de adaptação

O relatório [AUDIT_LEGACY_REVIEW.md](AUDIT_LEGACY_REVIEW.md) acompanha os vestígios antigos, correções aplicadas e pendências que ainda exigem implementação/testes.

## Validação

A validação da branch deve incluir Prisma validate/generate, TypeScript, testes unitários e de rota, lint, migrations em PostgreSQL descartável, integração PostgreSQL e build de produção. A aprovação anterior da CI em main não comprova a validação destas novas alterações.
