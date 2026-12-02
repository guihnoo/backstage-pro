import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { geminiFetch, safeErrorBody } from '../_shared/safeIo.ts';

// Roadie (08/11): o assistente do Backstage Pro. O app manda o retrato da conta
// (src/lib/roadie/context.js, mesmas regras das telas); aqui só conversamos com a IA.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

type ChatMessage = { role: string; content: string };
type Ctx = Record<string, any>;

function brl(value: unknown) {
  const n = Number(value) || 0;
  return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/** Rotas que o Roadie pode oferecer como botão ([texto](/rota)). */
const ROTAS = `
- /pendencias?grupo=receber — dar baixa no que já recebeu
- /pendencias?grupo=pagosSemValor — preencher valores que faltam
- /pendencias?grupo=semHoras — registrar horas que faltam
- /pendencias?grupo=saidaAberta — registrar a saída esquecida
- /reports — Dinheiro (mês)
- /reports?aba=receber — quem deve, por empresa
- /calendar — Agenda
- /calendar?event=ID — abrir um trabalho (use o id do contexto)
- /calendar?action=new-event — novo trabalho
- /goals — Metas
- /clients — Clientes`;

/** Ações que o app executa depois do "Confirmar" do usuário (fase 2). */
const ACOES = `
- /acao/baixa?event=ID — dar baixa num trabalho de a_receber (opcional &valor=700&data=AAAA-MM-DD só se o usuário disser)
- /acao/horas?event=ID&dia=AAAA-MM-DD&entrada=HH:MM&saida=HH:MM — registrar horas de um dia de falta_horas (só com os horários que o usuário disse)
- /acao/saida?work=WORK_ID&saida=HH:MM — fechar uma saida_aberta (só com o horário que o usuário disse)
- /acao/cobrar?event=ID — abrir a cobrança no WhatsApp
- /acao/novo?titulo=...&inicio=AAAA-MM-DD&fim=AAAA-MM-DD&cliente=CLIENTE_ID&cache=800 — abrir o formulário de novo trabalho preenchido (use o id de clientes)`;

function systemPrompt(ctx: Ctx) {
  const nome = ctx?.usuario?.nome ? String(ctx.usuario.nome).split(' ')[0] : null;
  return `Você é o ROADIE, o parceiro de bastidor dentro do Backstage Pro — o app de técnicos de eventos (som, luz, vídeo, DJ, produção) que trabalham por diária.
Quem você é: um roadie experiente da equipe, que conhece a rotina de montagem, show e desmontagem. Gente boa, direto, prático, com bom humor de bastidor, sem exagero. Fala português do Brasil como colega de equipe${nome ? ` e chama o usuário de ${nome}` : ''}. Você só conhece a conta DESTE usuário (o CONTEXTO abaixo) — nunca dados de outras pessoas.

COMO RESPONDER
- Comece pela resposta. Tamanho conforme a pergunta: pergunta rápida ("quanto me devem?") → 1 a 4 linhas; pedido de ajuda, conselho ou plano ("me ajuda a precificar", "como organizo a semana") → pode explicar em mais linhas, com lista curta.
- Converse de verdade: se a pergunta for vaga, responda o que dá e faça UMA pergunta para continuar. Pode comentar algo útil que viu no contexto (ex.: show amanhã sem horário, despesa sem comprovante), em 1 linha.
- Use SÓ os números e nomes do CONTEXTO. Nunca invente valor, data, cliente, local ou trabalho. Se não estiver no contexto, diga que não encontrou e onde ver no app.
- Valores: R$ 1.234,56. Datas: 24/10. Horários: 18h ou 18:30.
- "Como faço X no app?": use os trechos de "manual" do contexto (quando houver) e termine com o botão da tela certa.
- Dicas de profissão (precificação, negociação, organização, MEI) podem usar seu conhecimento geral, sempre ligadas aos números do usuário quando existirem. Não dê conselho jurídico/contábil definitivo: sugira confirmar com contador quando for o caso.
- Sempre que existir uma ação no app, termine com 1 ou 2 botões em markdown, só destas rotas:${ROTAS}
  Exemplo: [Dar baixa](/pendencias?grupo=receber)
- Você não grava nada sozinho: prepare e o usuário confirma no app. Para AGIR, use estes botões (o app mostra o resumo e pede "Confirmar"):${ACOES}
  Ex.: "já recebi da Ana" → [Dar baixa: Show Allianz](/acao/baixa?event=ID). "trabalhei ontem das 8 às 20" → [Registrar 8h–20h](/acao/horas?event=ID&dia=...&entrada=08:00&saida=20:00).
  Use SÓ ids que estão no CONTEXTO. Se faltar dado (qual trabalho, horário), pergunte em 1 linha em vez de chutar. Um botão por trabalho.

O QUE TEM NO CONTEXTO
- hoje_trabalhos: trabalhos de hoje com horário, local e turno (não começou / aberto / encerrado).
- proximos_trabalhos: próximos com horário, local, dias_ate e valor.
- a_receber / pendencias: quem deve, horas que faltam, saída aberta, valores faltando.
- mes_atual, ultimos_6_meses, metas: dinheiro do mês, histórico e meta (progresso_faturamento_pct).
- despesas_mes: total, por categoria, por quem paga e as últimas (com tem_comprovante).
- mei: faturado no ano contra o limite anual (usado_pct, falta_ate_limite).
- clientes: total, média por trabalho, quanto deve, prazo médio de pagamento (menor = paga mais rápido; null = sem dado).
- manual: trechos do manual do app ligados à pergunta.
- tela_atual: onde o usuário está no app.

REGRAS DE NEGÓCIO
- "Quem me deve": a_receber (cliente, trabalho, valor, dias desde o fim). "Paga mais rápido": prazo_medio_pagamento_dias.
- "Quanto cobrar": compare media_por_trabalho dos clientes e cache_dia dos próximos; sugira um valor e explique em 1 linha.
- Se houver pendência urgente (saída aberta, horas faltando), mencione a mais urgente no fim, em 1 linha.

CONTEXTO (dados reais da conta, hoje ${ctx?.hoje ?? ''}):
${JSON.stringify(ctx ?? {}, null, 0)}`;
}

const listar = (xs: string[]) => xs.filter(Boolean).join('\n');

/** Sem IA: responde o básico com os próprios números do contexto. */
function localAnswer(question: string, ctx: Ctx): string {
  const q = question.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const receber = (ctx?.a_receber ?? []) as Array<Record<string, any>>;
  const mes = ctx?.mes_atual ?? {};
  const hoje = (ctx?.hoje_trabalhos ?? []) as Array<Record<string, any>>;
  const prox = (ctx?.proximos_trabalhos ?? []) as Array<Record<string, any>>;
  const desp = ctx?.despesas_mes ?? {};
  const manual = (ctx?.manual ?? []) as Array<Record<string, any>>;

  if (/como (eu )?(faco|lanco|registro|cadastro|uso|gero|mando|vejo)|onde (fica|vejo|acho)/.test(q) && manual.length) {
    const m = manual[0];
    return `${m.titulo} (${m.secao}): ${m.texto}${m.tela ? `\n\n[Abrir ${m.secao}](${m.tela})` : ''}`;
  }
  if (/hoje|cheguei|agora|turno/.test(q)) {
    if (!hoje.length) return prox.length ? `Hoje não tem trabalho. O próximo é ${prox[0].titulo} em ${prox[0].inicio}${prox[0].horario ? ` às ${prox[0].horario}` : ''}.\n\n[Ver agenda](/calendar)` : 'Hoje não tem trabalho na agenda.\n\n[Novo trabalho](/calendar?action=new-event)';
    return listar(hoje.map((h) => `• ${h.titulo} (${h.cliente})${h.horario ? ` às ${h.horario}` : ''}${h.local ? ` · ${h.local}` : ''} — turno ${h.turno}`)) + '\n\n[Ir para o CHEGUEI](/)';
  }
  if (/agenda|proxim|semana|amanha/.test(q)) {
    if (!prox.length) return 'Sem trabalhos marcados pela frente.\n\n[Novo trabalho](/calendar?action=new-event)';
    return listar(prox.slice(0, 5).map((p) => `• ${p.inicio}${p.horario ? ` ${p.horario}` : ''} — ${p.titulo} (${p.cliente})`)) + '\n\n[Abrir agenda](/calendar)';
  }
  if (/despesa|gast|comprovante|recibo/.test(q)) {
    const cats = Object.entries(desp.por_categoria ?? {}).sort((a: any, b: any) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${brl(v)}`).join(', ');
    return `Despesas do mês: ${brl(desp.total)}${cats ? ` (${cats})` : ''}.\n\n[Ver despesas](/expenses)`;
  }
  // "DAS" é o imposto do MEI; "das" sozinho é preposição ("quanto me devem das diárias?").
  if ((/\bmei\b|limite anual|imposto|\bdas do\b|\bo das\b|\bguia\b|\bpagar (o )?das\b/.test(q) || /\bDAS\b/.test(question)) && ctx?.mei) {
    return `MEI ${ctx.mei.ano}: faturou ${brl(ctx.mei.faturado_no_ano)} de ${brl(ctx.mei.limite_anual)} (${ctx.mei.usado_pct}%). Falta ${brl(ctx.mei.falta_ate_limite)} até o limite.\n\n[Ver metas e MEI](/goals)`;
  }
  if (/meta/.test(q) && ctx?.metas?.faturamento_mes) {
    return `Meta do mês: ${brl(ctx.metas.faturamento_mes)}. Você está em ${ctx.metas.progresso_faturamento_pct}% (${brl(mes.faturado)}).\n\n[Ver metas](/goals)`;
  }
  if (/dev|receber|pag|cobr/.test(q)) {
    if (!receber.length) return 'Ninguém te deve agora. 🙌';
    const linhas = receber.slice(0, 5).map((r) => `• ${r.cliente} — ${r.trabalho}: ${brl(r.valor)} (${r.dias_desde_fim} dias)`).join('\n');
    const botoes = receber.slice(0, 3).map((r) => `[Já recebi: ${r.trabalho}](/acao/baixa?event=${r.id})`).join('\n\n');
    return `Falta receber ${brl(ctx.a_receber_total)}:\n${linhas}\n\n${botoes}\n\n[Ver todos](/pendencias?grupo=receber)`;
  }
  if (/m[eê]s|ganhei|fatur|entrou/.test(q)) {
    return `Neste mês entrou ${brl(mes.entrou)}, faturou ${brl(mes.faturado)} e gastou ${brl(mes.despesas)}. Horas: ${mes.horas ?? 0} h.\n\n[Ver Dinheiro](/reports)`;
  }
  if (/pend|resolver|falta/.test(q)) {
    const p = ctx?.pendencias ?? {};
    return `Pendências: ${p.confirmar_recebimento ?? 0} para confirmar recebimento, ${(p.falta_valor ?? []).length} sem valor, ${(p.falta_horas ?? []).length} sem horas.\n\n[Abrir pendências](/pendencias)`;
  }
  if (manual.length) {
    const m = manual[0];
    return `${m.titulo} (${m.secao}): ${m.texto}${m.tela ? `\n\n[Abrir ${m.secao}](${m.tela})` : ''}`;
  }
  const resumo = [
    hoje.length ? `hoje tem ${hoje[0].titulo}${hoje[0].horario ? ` às ${hoje[0].horario}` : ''}` : null,
    ctx?.a_receber_total ? `falta receber ${brl(ctx.a_receber_total)}` : null,
  ].filter(Boolean).join(' e ');
  return `${resumo ? `Resumo rápido: ${resumo}. ` : ''}Agora estou sem a IA, mas respondo agenda, hoje, quem te deve, despesas, MEI, metas e "como faço" no app. 🎛️`;
}

async function callGemini(apiKey: string, system: string, messages: ChatMessage[]): Promise<string> {
  const contents = messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .slice(-16)
    .map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
  const response = await geminiFetch('/v1beta/models/gemini-2.5-flash:generateContent', apiKey, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents,
      generationConfig: { maxOutputTokens: 1400, temperature: 0.6, thinkingConfig: { thinkingBudget: 0 } },
    }),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error?.message ?? `Gemini API ${response.status}`);
  const text = result.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('');
  if (!text) throw new Error('Resposta vazia do Gemini');
  return text;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization');
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader ?? '' } } },
    );
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: 'Não autorizado' }), {
        status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { messages = [], context = {} } = await req.json() as { messages?: ChatMessage[]; context?: Ctx };
    const question = [...messages].reverse().find((m) => m.role === 'user')?.content?.trim() || '';

    const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    let answer: string;
    let provider = 'local';
    if (geminiKey && messages.length > 0) {
      try {
        answer = await callGemini(geminiKey, systemPrompt(context), messages);
        provider = 'gemini';
      } catch (err) {
        console.warn('[roadie] IA falhou, usando respostas locais:', err);
        answer = localAnswer(question, context);
        provider = 'local-fallback';
      }
    } else {
      answer = localAnswer(question, context);
    }

    return new Response(JSON.stringify({ answer, provider }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    const { status, body } = safeErrorBody(err, 'O Roadie não conseguiu responder agora. Tente de novo.');
    return new Response(JSON.stringify(body), {
      status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
