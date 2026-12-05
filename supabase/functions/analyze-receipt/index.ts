import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { downloadOwnFile, geminiFetch, PublicError, safeErrorBody } from '../_shared/safeIo.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const VALID_CATEGORIES = ['transporte', 'alimentacao', 'equipamento', 'hospedagem', 'combustivel', 'manutencao', 'outros'];

function toBase64(arrayBuffer: ArrayBuffer): string {
  const uint8 = new Uint8Array(arrayBuffer);
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < uint8.length; i += chunk) {
    binary += String.fromCharCode(...uint8.subarray(i, Math.min(i + chunk, uint8.length)));
  }
  return btoa(binary);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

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
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { image_url } = await req.json() as { image_url?: string };
    if (!image_url) {
      return new Response(JSON.stringify({ error: 'image_url é obrigatório' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const geminiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    if (!geminiKey) {
      return new Response(JSON.stringify({ error: 'OCR indisponível: configure GEMINI_API_KEY' }), {
        status: 503,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Só a pasta do próprio usuário no Storage, com o login dele e limite de tamanho.
    const file = await downloadOwnFile(supabase, user.id, image_url, {
      supabaseUrl: Deno.env.get('SUPABASE_URL') ?? '',
      buckets: ['backstage', 'privado'],
      maxBytes: 8 * 1024 * 1024,
      label: 'recibo',
    });
    const mimeType = file.mimeType.startsWith('image/') ? file.mimeType : 'image/jpeg';
    const base64 = toBase64(await file.blob.arrayBuffer());

    const prompt = `Analise este recibo/nota fiscal e extraia os dados de despesa.
Retorne SOMENTE JSON válido (sem markdown) com os campos:
- "title": string (nome do estabelecimento ou descrição, máx 60 chars)
- "amount": number (valor total em reais, sem símbolo, ex: 45.90)
- "date": string (YYYY-MM-DD) ou null se não encontrar
- "category": uma de: transporte, alimentacao, equipamento, hospedagem, combustivel, manutencao, outros
- "category_confidence": "alta" se o recibo deixa claro o tipo de gasto (ex.: restaurante = alimentacao, posto = combustivel, Uber/ônibus = transporte), senão "baixa"
- "category_options": lista com até 3 categorias possíveis (da lista acima), da mais provável para a menos
- "notes": string (observações opcionais como número NF, máx 100 chars, ou "")
- "location": string (cidade ou endereço impresso no recibo, máx 80 chars, ou "")
- "items": string (itens comprados ou serviço, separados por vírgula, máx 160 chars, ou "")
- "payment_method": string (forma de pagamento como aparece no recibo, ex: "PIX", "Cartão de débito", ou "")`;

    const geminiRes = await geminiFetch('/v1beta/models/gemini-2.5-flash:generateContent', geminiKey, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: mimeType, data: base64 } },
          ],
        }],
        generationConfig: {
          maxOutputTokens: 768,
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    const geminiJson = await geminiRes.json();
    if (!geminiRes.ok) {
      if (geminiRes.status === 429) throw new PublicError('A IA está ocupada agora. Tente de novo em 1 minuto.', 429);
      throw new Error(geminiJson.error?.message ?? `Gemini API ${geminiRes.status}`);
    }

    const text = geminiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    let extracted: Record<string, unknown>;
    try {
      extracted = JSON.parse(text);
    } catch {
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error('Resposta da IA em formato inválido');
      extracted = JSON.parse(match[0]);
    }

    const result = {
      title: String(extracted.title || '').slice(0, 60),
      amount: Number(extracted.amount) || 0,
      date: extracted.date && /^\d{4}-\d{2}-\d{2}$/.test(String(extracted.date)) ? String(extracted.date) : null,
      category: VALID_CATEGORIES.includes(String(extracted.category)) ? String(extracted.category) : 'outros',
      // Insegura (ou sem categoria): o app pergunta ao usuário em vez de chutar.
      category_confidence: String(extracted.category_confidence) === 'alta' && VALID_CATEGORIES.includes(String(extracted.category)) && String(extracted.category) !== 'outros' ? 'alta' : 'baixa',
      category_options: Array.isArray(extracted.category_options)
        ? [...new Set((extracted.category_options as unknown[]).map(String).filter((c) => VALID_CATEGORIES.includes(c)))].slice(0, 3)
        : [],
      notes: String(extracted.notes || '').slice(0, 100),
      location: String(extracted.location || '').slice(0, 80),
      items: String(extracted.items || '').slice(0, 160),
      payment_method: String(extracted.payment_method || '').slice(0, 40),
    };

    return new Response(JSON.stringify({ success: true, data: result }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  } catch (err) {
    const { status, body } = safeErrorBody(err, 'Não deu para ler o recibo agora. Preencha à mão ou tente de novo.');
    return new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
