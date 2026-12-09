## O que muda e por quê

<!-- Descreva a mudança e o problema que ela resolve. Link para issue/tarefa, se houver. -->

## Tipo de mudança

- [ ] Correção de bug
- [ ] Nova funcionalidade / tela
- [ ] Refatoração sem mudança de comportamento
- [ ] Infraestrutura, CI ou dependências
- [ ] Documentação

## Checklist

- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage` e `pnpm build` passam localmente
- [ ] Testes adicionados ou atualizados para a lógica nova (sem baixar os limites de cobertura)
- [ ] Textos da interface em pt-BR
- [ ] Permissões (`can(...)`) respeitadas na interface; a API continua sendo quem garante
- [ ] Nenhum segredo, chave ou dado real no código, nos logs ou nos testes
- [ ] Variáveis de ambiente novas estão em `.env.example` e no README (lembre: `NEXT_PUBLIC_*` valem em tempo de build)
- [ ] `CHANGELOG.md` e versão do `package.json` atualizados (`node scripts/check-release.mjs` passa)

## Como testar

<!-- Passos para validar, rotas afetadas, prints se houver mudança visual. -->

## Riscos e observações

<!-- Contratos da API, migrações, CSP/cabeçalhos, impacto em Docker/CI etc. -->
