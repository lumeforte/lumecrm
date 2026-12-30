# Lume Forte CRM

CRM de energia solar da Lume Forte: leads, vendas, engenharia e pós-venda num lugar só.

- **Next.js 16** (Vercel) + **Supabase** (Postgres, login e arquivos), região São Paulo
- Regras de negócio e permissões **no banco** (RLS + funções): a tela só mostra, quem decide é o banco
- Card aponta para a etapa por ID (renomear etapa não perde cards) e tem situação própria: aberto, ganho ou perdido
- Perda exige motivo; venda fechada exige a data real e abre Engenharia e Pós-venda sozinha
- Alerta de card parado conta **dias sem contato** (ligação, WhatsApp, visita), não qualquer edição
- Proposta calcula geração **com perdas reais** (taxa de desempenho), reajuste de tarifa e degradação dos módulos
- Contratos numerados pelo banco, ligados ao card, com versão do modelo; contrato assinado não pode ser alterado nem apagado

## Colocar no ar pela primeira vez

1. **Supabase → SQL Editor:** rode, em ordem, os arquivos de `supabase/migrations/`.
2. **Supabase → Authentication → Users → Invite user:** convide seu e-mail.
3. **Supabase → SQL Editor:** torne-se admin (troque o e-mail):
   ```sql
   update perfis set papel = 'admin'
   where email = 'seu-email@exemplo.com';
   ```
4. **Vercel → Add New → Project:** importe este repositório e, em *Environment Variables*, preencha:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

   (Supabase → Project Settings → API). **Nunca** coloque a chave `secret`/`service_role` no código.
5. Na Vercel, em *Settings → Functions*, escolha a região **São Paulo (gru1)**.

## Desenvolver

```bash
cp .env.example .env.local   # preencha com os dados do Supabase
npm install
npm run dev                  # http://localhost:3000
npm run test:banco           # testa as regras e permissões do banco
```

## Papéis

| Papel | Vê | Pode |
|---|---|---|
| admin | tudo | usuários, configurações, excluir cards, modelos de contrato |
| gestor | cards da unidade | enviar leads, data de venda retroativa, relatórios |
| sdr | cards da unidade | qualificar e enviar leads para vendas |
| vendedor | os próprios cards | trabalhar os próprios clientes |
| engenharia / posvenda | cards da unidade | mover nas trilhas de execução |
| financeiro | todos os cards | contratos e relatórios |
| leitura | cards da unidade | só visualizar |

As permissões ficam na tabela `permissoes` e podem ser ajustadas sem mudar código.

## LGPD

- CPF e endereço completo só quando chega a proposta/contrato
- Contratos (com CPF/RG) visíveis só para quem criou e para quem tem `contratos.ver_todos`
- Arquivos num bucket privado, acessados por links temporários
- Segredos (tokens, chaves) nunca no banco: variáveis de ambiente da Vercel ou Supabase Vault

> O modelo de contrato em `supabase/migrations/20261229000002_dados_iniciais.sql` é um **ponto de partida** e precisa ser revisado por um advogado antes do uso.
