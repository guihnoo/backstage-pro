---
name: backstage-pro-especialista
description: Conhecimento completo do Backstage Pro (por que existe, para quem, cada tela, regras de cachê e horas, banco, integrações, visual e motion). Use SEMPRE antes de opinar, planejar ou mudar qualquer coisa no app, e em toda reunião do conselho.
---

# Especialista no Backstage Pro

O Backstage Pro é o app de **controle pessoal do freelancer de eventos** (técnico de luz, som, vídeo):
trabalhos do mês, horas, cachê, a receber, despesas, NF/MEI, agenda, metas e o mapa da estrada.
Não é ferramenta do produtor. Dono: Guih, técnico de iluminação em Campinas/SP e dev.

## Antes de qualquer parecer ou mudança

1. Leia o capítulo da sua área em `docs/conselho/conhecimento/` (e o 00 sempre):

| Capítulo | Quando ler |
|---|---|
| `00-o-app-e-o-dono.md` | Sempre. Propósito, persona, princípios, glossário (~60 termos), linha do tempo, como o Guih trabalha, decisões já tomadas |
| `10-telas-item-a-item.md` | Mexer em tela, navegação, textos, onboarding, enxugar. As 22 rotas, cada bloco e botão, caminho mais curto para 17 tarefas |
| `20-dados-servidor-integracoes.md` | Banco, RLS, Storage, Edge Functions, offline, push, Google Agenda, IA, deploy. As 18 tabelas e o que acontece quando cada integração cai |
| `30-regras-e-calculos.md` | Qualquer número: cachê por dia, hora extra, meia/dobra, a receber, vencimento, despesas, NF/MEI, PIX, metas, Mapa. Fórmulas, testes e as funções que nunca podem quebrar |
| `40-visual-motion-componentes.md` | Visual All Access, cores, fontes, componentes, todas as animações, scroll e z-index, acessibilidade e o catálogo de ~60 oportunidades de motion |
| `50-segundo-estudo-2026-12-03.md` | Sempre que for decidir prioridade ou mexer em motion. Achados novos do 2º estudo (dinheiro que diverge, avisos repetidos, ações sem desfazer, vocabulário), perguntas abertas e o mapa de motion tela a tela com as 15 ideias de "uau" |

2. Leia também: `AGENTS.md` (arquivos protegidos e regras), `CLAUDE.md`, `.claude/CONSELHO.md`,
   a ata mais recente em `docs/conselho/` e o changelog em `docs/RELATORIO_VIDA_APP.md`.
3. **O código manda.** Os capítulos foram escritos em 02/12/2026. Se o código mudou, confira antes de afirmar,
   e corrija o capítulo no mesmo PR.

## Regras que valem sempre

- Velocidade antes de tudo: o app é usado no celular, na porta do show, com internet ruim, muitas vezes de madrugada.
- Respeite as regras de negócio do Guih (capítulo 30): cachê por dia, jornada de 12 h, hora extra só se marcada,
  meia/dobra por escolha do usuário. Onde o código diverge, está listado — não "conserte" sem combinar.
- `clients.company` é TEXTO; o catálogo entra como `catalog:companies(...)`.
- Scroll: `main[data-app-scroll]`, `useAppScrollLock`, `.bp-modal-scroll`, `ScrollArea fill`.
- Deploy, merge, migração e dados de usuário: só com OK explícito do Guih. Nunca dado pessoal em doc ou log.
- O repositório é **público**: detalhe de falha de segurança ainda não corrigida no ar não entra em arquivo do repo.
- Textos do app em pt-BR simples. Termos rejeitados pelo Guih: "portaria" (use "Mostrar credencial"), "Contrarregra".
- Mais vida e motion é pedido do Guih, mas dentro do orçamento (capítulo 40 e ata de 30/11) e com "menos movimento" respeitado.

## Ao terminar

Se aprendeu algo novo e durável sobre o app, atualize o capítulo certo (seção "Armadilhas conhecidas" ou
"Perguntas em aberto") no mesmo PR.
