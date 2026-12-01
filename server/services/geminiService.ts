import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  CatalogProduct,
  GeneratedOutfit,
  ReviewSummaryResult,
  UserProfile,
  WardrobeItem,
} from '../../src/types/stylemate.ts';
import { searchCatalogProducts } from './productCatalog.ts';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

let primaryQuotaCooldownUntil = 0;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err || '');
  return /RESOURCE_EXHAUSTED|429|quota/i.test(msg);
}

function getPreferredModels(): Array<{ model: string; useLowThinking: boolean }> {
  const now = Date.now();
  if (now < primaryQuotaCooldownUntil) {
    return [{ model: FALLBACK_MODEL, useLowThinking: false }];
  }
  return [
    { model: PRIMARY_MODEL, useLowThinking: true },
    { model: FALLBACK_MODEL, useLowThinking: false },
  ];
}

function notePrimaryFailure(model: string, err: unknown): void {
  if (model === PRIMARY_MODEL && isQuotaError(err)) {
    primaryQuotaCooldownUntil = Date.now() + 10 * 60_000;
    console.warn(`Gemini primary model (${PRIMARY_MODEL}) reached quota; routing requests to ${FALLBACK_MODEL} for 10m.`);
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key || key === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey: key,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiClient());
}

export function formatGeminiApiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err || '');
  if (/PERMISSION_DENIED|API_KEY_INVALID|API key not valid|403|401/i.test(msg)) {
    return 'The fashion assistant is temporarily unavailable due to a service configuration issue.';
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(msg)) {
    return 'The fashion assistant is receiving a lot of questions right now. Please try again in a moment.';
  }
  return 'The fashion assistant is temporarily unavailable. Please try again in a moment.';
}

async function generateWithFallback(
  ai: GoogleGenAI,
  buildRequest: (model: string, useLowThinking: boolean) => Parameters<typeof ai.models.generateContent>[0]
) {
  const candidates = getPreferredModels();
  let lastErr: unknown;

  for (const candidate of candidates) {
    try {
      return await ai.models.generateContent(buildRequest(candidate.model, candidate.useLowThinking));
    } catch (err) {
      lastErr = err;
      notePrimaryFailure(candidate.model, err);
    }
  }

  throw lastErr;
}

export async function enhanceOutfitExplanation(
  outfit: GeneratedOutfit,
  profile?: Partial<UserProfile>,
  weather?: string
): Promise<{ explanation: string; isAiGenerated: boolean }> {
  const ai = getGeminiClient();
  if (!ai) {
    return { explanation: outfit.explanation, isAiGenerated: false };
  }

  try {
    const prompt = `You are StyleMate AI, an inclusive, supportive personal fashion stylist. Never use body-shaming language or imply a user's body needs correction.
Explain in 2-3 concise, practical sentences why this outfit works well for the user. Do not invent any prices, brands, or items not listed below.
Occasion: ${outfit.occasion}
Style: ${outfit.style}
Weather: ${weather || 'Unspecified'}
User preferred styles: ${(profile?.preferredStyles || []).join(', ') || 'Open'}
User color palette: ${(profile?.colorProfile?.bestColors || profile?.preferredColors || []).join(', ') || 'Balanced neutrals'}
Selected pieces: ${outfit.items.map((i) => `${i.name} (${i.category}, ${i.colors.join('/')}, ₹${i.price})`).join('; ')}`;

    const res = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: prompt,
      config: {
        systemInstruction: 'Keep responses concise (under 75 words), editorial, warm, and strictly grounded in the listed items.',
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    if (res.text && res.text.trim()) {
      return { explanation: res.text.trim(), isAiGenerated: true };
    }
    return { explanation: outfit.explanation, isAiGenerated: false };
  } catch (err) {
    console.warn('Gemini outfit explanation fallback:', err instanceof Error ? err.message.slice(0, 140) : String(err));
    return { explanation: outfit.explanation, isAiGenerated: false };
  }
}

export interface SuggestedChatProduct {
  id: string;
  name: string;
  brand: string;
  storeName: string;
  price: number;
  currency: string;
  productUrl: string;
  isDemoData: boolean;
}

function isFashionRelatedMessage(message: string, history: Array<{ role: string; content: string }>): boolean {
  const text = message.trim().toLowerCase();
  const fashionKeywords =
    /\b(wear|outfit|cloth|clothes|clothing|dress|shirt|t-shirt|tee|top|jeans|trouser|pant|skirt|kurta|saree|anarkali|ethnic|blazer|jacket|coat|shoe|footwear|sneaker|loafer|heel|jutti|boot|bag|watch|belt|earring|accessory|fashion|style|styling|wardrobe|closet|color|colour|fit|size|fabric|cotton|linen|silk|denim|college|office|wedding|party|interview|casual|formal|traditional|travel|budget|look|pair|match|try-on|try on|makeup|jewelry|jewellery|layer)\b/;
  if (fashionKeywords.test(text)) return true;

  // Short follow-ups like "yes", "under 1500", "black ones", "more options" count as fashion if previous turn existed
  if (text.split(/\s+/).length <= 5 && history.length > 0) return true;

  // Clearly off-topic patterns (math, programming, crypto, homework, general trivia)
  const offTopicKeywords =
    /\b(python|javascript|typescript|sql|algorithm|equation|integral|derivative|solve|capital of|president|recipe|cook|bitcoin|crypto|stock market|homework|physics|chemistry|biology|code|html|css|debug|cricket score|weather forecast only)\b/;
  if (offTopicKeywords.test(text)) return false;

  // Allow conversational greetings ("hi", "hello", "help")
  if (/^(hi|hello|hey|good morning|good evening|help|thanks|thank you)\b/.test(text)) return true;

  return false;
}

async function buildChatPromptContext(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  profile?: Partial<UserProfile>;
  wardrobe?: Array<Partial<WardrobeItem>>;
}): Promise<{
  suggestedProducts: SuggestedChatProduct[];
  contents: string;
  systemInstruction: string;
}> {
  const onTopic = isFashionRelatedMessage(params.message, params.history);
  const budgetMatch = params.message.match(/(?:under|below|within|budget)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*)/i);
  const parsedBudget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, '')) : undefined;

  const catalogResult = onTopic
    ? await searchCatalogProducts({
        maxPrice: parsedBudget,
        sortBy: 'rating',
      })
    : { products: [] as CatalogProduct[] };

  const msgLower = params.message.toLowerCase();
  const colorTerms = ['black', 'ivory', 'white', 'cream', 'beige', 'navy', 'indigo', 'sage', 'emerald', 'charcoal', 'espresso', 'brown', 'burgundy', 'olive', 'sand', 'gold', 'grey']
    .filter((c) => msgLower.includes(c));

  const filteredProducts = catalogResult.products.filter((p) => {
    if (/wedding|festival|ethnic|kurta|saree|anarkali|jutti|dupatta/.test(msgLower)) {
      return p.occasions.some((o) => /wedding|festival|traditional/i.test(o)) || p.style === 'Traditional';
    }
    if (/college|casual|tee|denim|jeans|cargo|chino/.test(msgLower)) {
      return p.occasions.some((o) => /college|casual/i.test(o));
    }
    if (/office|interview|formal|blazer|trench|trouser|blouse|skirt/.test(msgLower)) {
      return p.occasions.some((o) => /office|interview|formal/i.test(o));
    }
    if (/shoe|footwear|sneaker|loafer|heel|runner|jutti/.test(msgLower)) {
      return p.category === 'Footwear';
    }
    if (/bag|tote|watch|belt|earring|accessory|stole/.test(msgLower)) {
      return p.category === 'Accessory';
    }
    if (/jacket|coat|blazer|outerwear|bomber|overshirt/.test(msgLower)) {
      return p.category === 'Outerwear';
    }
    if (colorTerms.length > 0) {
      return p.colors.some((c) => colorTerms.some((t) => c.toLowerCase().includes(t)));
    }
    return true;
  });

  const matchedProducts: CatalogProduct[] = onTopic
    ? (filteredProducts.length > 0 ? filteredProducts : catalogResult.products).slice(0, 4)
    : [];

  const suggestedProducts: SuggestedChatProduct[] = matchedProducts.map((p) => ({
    id: p.id,
    name: p.name,
    brand: p.brand,
    storeName: p.storeName,
    price: p.price,
    currency: p.currency,
    productUrl: p.productUrl,
    isDemoData: p.isDemoData,
  }));

  const profileContext = params.profile
    ? `Name: ${params.profile.displayName || 'Guest'}, Styles: ${(params.profile.preferredStyles || []).join(', ') || 'Any'}, Colors: ${(params.profile.preferredColors || []).join(', ') || 'Any'}, Color Season: ${params.profile.colorProfile?.season || 'Not analyzed'}, Budget Max: ${params.profile.budgetMax ? `₹${params.profile.budgetMax}` : 'Open'}, Comfort: ${(params.profile.comfortPreferences || []).join(', ') || 'Standard'}`
    : 'No saved profile provided.';

  const wardrobeSummary =
    params.wardrobe && params.wardrobe.length > 0
      ? params.wardrobe
          .slice(0, 15)
          .map((w) => `${w.name || 'Garment'} (${w.category || 'Item'}, ${(w.colors || []).join('/') || 'Neutral'}, ${w.style || 'Casual'})`)
          .join('; ')
      : 'No wardrobe items saved yet.';

  const groundedCatalogText = matchedProducts
    .map((p) => `- ${p.name} by ${p.brand} (${p.storeName}) — ₹${p.price} [Sample Catalogue]`)
    .join('\n');

  const conversationTranscript = params.history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'StyleMate AI'}: ${h.content}`)
    .join('\n');

  const contents = `Conversation so far:\n${conversationTranscript || 'None'}\n\nLatest User Question: ${params.message}\nTopic Check: ${onTopic ? 'Fashion / Styling question' : 'Off-topic (not related to fashion or clothing)'}\n\nUser Profile: ${profileContext}\nUser Digital Wardrobe: ${wardrobeSummary}\nGrounded Sample Products Available:\n${groundedCatalogText || 'None matched'}`;

  const systemInstruction = `You are StyleMate AI, a warm, inclusive, friendly personal fashion stylist.
Follow these strict style and formatting rules on EVERY reply:
1. Language: Use simple, everyday English and short sentences. Avoid fashion jargon or long dense paragraphs.
2. Structure: Always organize your answer with clear bold headings (example: **Outfit Idea**, **Key Pieces**, **Styling Tip**) and concise bullet points (- ) or numbered items (1. ).
3. Wardrobe & Catalogue Grounding: Check the User Digital Wardrobe first and mention real pieces they own when helpful. Only name store products that appear in "Grounded Sample Products Available" (label them as sample catalogue items). Never invent prices, brands, or links.
4. No Repetition: Answer the new question directly without repeating full profile summaries or earlier replies.
5. Off-Topic Boundary: If Topic Check says Off-topic or the user asks about coding, math, homework, news, medical, or non-fashion topics, politely explain in 2 short sentences that you only help with fashion, outfits, colour pairing, and wardrobe styling, and invite them to ask a styling question.`;

  return { suggestedProducts, contents, systemInstruction };
}

export async function streamChatWithFashionStylist(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  profile?: Partial<UserProfile>;
  wardrobe?: Array<Partial<WardrobeItem>>;
  onMeta: (meta: { suggestedProducts: SuggestedChatProduct[]; isDemoMode: boolean }) => void;
  onChunk: (deltaText: string) => void;
}): Promise<{ reply: string; suggestedProducts: SuggestedChatProduct[]; isDemoMode: boolean }> {
  const { suggestedProducts, contents, systemInstruction } = await buildChatPromptContext(params);

  const ai = getGeminiClient();
  if (!ai) {
    const demoReply =
      'Demo Mode Notice: Gemini AI API key is not configured on the server, so live conversational AI is inactive. Based on our deterministic catalog filter, here are matching sample items you can explore.';
    params.onMeta({ suggestedProducts, isDemoMode: true });
    params.onChunk(demoReply);
    return { reply: demoReply, suggestedProducts, isDemoMode: true };
  }

  params.onMeta({ suggestedProducts, isDemoMode: false });

  const streamWithModel = async (modelName: string, useLowThinking: boolean): Promise<string> => {
    const stream = await ai.models.generateContentStream({
      model: modelName,
      contents,
      config: {
        systemInstruction,
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    });
    let fullText = '';
    for await (const chunk of stream) {
      const piece = chunk.text || '';
      if (piece) {
        fullText += piece;
        params.onChunk(piece);
      }
    }
    return fullText.trim();
  };

  const candidates = getPreferredModels();
  let lastErr: unknown;

  for (const candidate of candidates) {
    try {
      const reply = await streamWithModel(candidate.model, candidate.useLowThinking);
      if (reply) {
        return { reply, suggestedProducts, isDemoMode: false };
      }
    } catch (err) {
      lastErr = err;
      notePrimaryFailure(candidate.model, err);
    }
  }

  if (lastErr) {
    throw new Error(formatGeminiApiError(lastErr));
  }

  const defaultReply = 'Here are curated garment matches and styling ideas tailored to your question.';
  params.onChunk(defaultReply);
  return { reply: defaultReply, suggestedProducts, isDemoMode: false };
}

export async function chatWithFashionStylist(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  profile?: Partial<UserProfile>;
  wardrobe?: Array<Partial<WardrobeItem>>;
}): Promise<{
  reply: string;
  suggestedProducts: SuggestedChatProduct[];
  isDemoMode: boolean;
}> {
  const { suggestedProducts, contents, systemInstruction } = await buildChatPromptContext(params);

  const ai = getGeminiClient();
  if (!ai) {
    return {
      reply:
        'Demo Mode Notice: Gemini AI API key is not configured on the server, so live conversational AI is inactive. Based on our deterministic catalog filter, here are matching sample items you can explore.',
      suggestedProducts,
      isDemoMode: true,
    };
  }

  try {
    const response = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents,
      config: {
        systemInstruction,
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));

    return {
      reply: response.text?.trim() || 'Here are styling ideas tailored to your question and profile.',
      suggestedProducts,
      isDemoMode: false,
    };
  } catch (err) {
    throw new Error(formatGeminiApiError(err));
  }
}

export async function summarizeReviewsWithAI(params: {
  productName: string;
  reviewsText: string;
}): Promise<ReviewSummaryResult> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error(
      'AI summarization is unavailable because GEMINI_API_KEY is not configured in server secrets.'
    );
  }

  try {
    const response = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: `Analyze ONLY the following customer reviews for "${params.productName}". Do NOT invent any details, ratings, or claims not supported by the text.\n\nReviews:\n${params.reviewsText}`,
      config: {
        systemInstruction:
          'Summarize customer reviews factually. If a category (e.g., durability) is not mentioned in the provided text, explicitly state "Not mentioned in provided reviews."',
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            pros: { type: Type.ARRAY, items: { type: Type.STRING } },
            cons: { type: Type.ARRAY, items: { type: Type.STRING } },
            fabricQuality: { type: Type.STRING },
            comfort: { type: Type.STRING },
            fitFeedback: { type: Type.STRING },
            sizingConsistency: { type: Type.STRING },
            durability: { type: Type.STRING },
            sizingWarning: { type: Type.STRING },
            sentiment: { type: Type.STRING },
          },
          required: [
            'summary',
            'pros',
            'cons',
            'fabricQuality',
            'comfort',
            'fitFeedback',
            'sizingConsistency',
            'durability',
            'sizingWarning',
            'sentiment',
          ],
        },
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return {
      id: `rev-${Date.now()}`,
      productName: params.productName,
      summary: parsed.summary || 'Summary unavailable.',
      pros: Array.isArray(parsed.pros) ? parsed.pros.slice(0, 8) : [],
      cons: Array.isArray(parsed.cons) ? parsed.cons.slice(0, 8) : [],
      observations: {
        fabricQuality: parsed.fabricQuality || 'Not mentioned in provided reviews.',
        comfort: parsed.comfort || 'Not mentioned in provided reviews.',
        fitFeedback: parsed.fitFeedback || 'Not mentioned in provided reviews.',
        sizingConsistency: parsed.sizingConsistency || 'Not mentioned in provided reviews.',
        durability: parsed.durability || 'Not mentioned in provided reviews.',
      },
      sizingWarning: parsed.sizingWarning || 'No specific sizing warning reported in these reviews.',
      sentiment: parsed.sentiment || 'Mixed / Neutral',
      isDemoMode: false,
    };
  } catch (err) {
    throw new Error(formatGeminiApiError(err));
  }
}

export async function analyzeFashionPhotoWithAI(params: {
  imageBase64: string;
  mimeType: string;
  mode: 'proportion' | 'color';
}): Promise<{
  notes: string[];
  suggestedFrame?: string;
  undertoneHint?: 'Warm' | 'Cool' | 'Neutral';
  isAiGenerated: boolean;
}> {
  const ai = getGeminiClient();
  if (!ai) {
    return {
      notes: [
        'Local visual sampling completed. Configure GEMINI_API_KEY on the server for AI-assisted garment drape and lighting feedback.',
      ],
      isAiGenerated: false,
    };
  }

  try {
    const prompt =
      params.mode === 'proportion'
        ? 'Provide 3 supportive, body-positive styling observations about silhouette balance and layering proportions visible in this outfit photo. Never claim exact physical measurements, never use body-shaming language, and remind the user that camera angle, pose, and lighting affect visual appearance.'
        : 'Observe visible surface lighting and color contrast in this photo to suggest 2-3 clothing color styling notes. State clearly that camera white-balance, ambient lighting, and makeup strongly affect perceived tones.';

    const response = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: params.mimeType,
              data: params.imageBase64,
            },
          },
          { text: prompt },
        ],
      },
      config: {
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            notes: { type: Type.ARRAY, items: { type: Type.STRING } },
            suggestedFrame: { type: Type.STRING },
            undertoneHint: { type: Type.STRING },
          },
          required: ['notes'],
        },
      },
    }));

    const parsed = JSON.parse((response.text ?? '{}').trim());
    const undertone =
      parsed.undertoneHint === 'Warm' || parsed.undertoneHint === 'Cool' || parsed.undertoneHint === 'Neutral'
        ? parsed.undertoneHint
        : undefined;
    return {
      notes: Array.isArray(parsed.notes) ? parsed.notes.slice(0, 4) : [],
      suggestedFrame: parsed.suggestedFrame,
      undertoneHint: undertone,
      isAiGenerated: true,
    };
  } catch (err) {
    const notice = isQuotaError(err)
      ? 'Cloud AI vision quota is temporarily exhausted on the free tier; local pixel color & silhouette estimates remain active below. Select a billing-enabled key in Settings > Secrets for higher cloud limits.'
      : 'Could not complete cloud visual notes; local color/proportion estimates remain editable below.';
    console.warn('Gemini photo analysis notice:', err instanceof Error ? err.message.slice(0, 140) : String(err));
    return {
      notes: [notice],
      isAiGenerated: false,
    };
  }
}

export async function generateDualImageStylingText(params: {
  personMimeType: string;
  personData: string;
  garmentMimeType: string;
  garmentData: string;
  garmentName: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  reason: string;
}): Promise<string | undefined> {
  const ai = getGeminiClient();
  if (!ai) return undefined;

  try {
    const res = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: {
        parts: [
          { text: 'IMAGE 1 (User photograph):' },
          { inlineData: { mimeType: params.personMimeType, data: params.personData } },
          { text: `IMAGE 2 (Selected/uploaded ${params.garmentCategory} garment titled "${params.garmentName}"):` },
          { inlineData: { mimeType: params.garmentMimeType, data: params.garmentData } },
          {
            text: `${params.reason} Without fabricating or pretending to render a virtual try-on image, analyze BOTH Image 1 (the user) and Image 2 (the garment). First briefly describe the exact garment you see in Image 2 (cut, color, pattern, neckline/silhouette). Then give 2 practical, supportive styling and proportion notes on how that specific garment from Image 2 would pair with or replace what the user is wearing in Image 1 (including color harmony, layering, footwear, or sizing balance). Keep it concise and warm.`,
          },
        ],
      },
      config: {
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    }));
    return res.text?.trim();
  } catch (err) {
    console.warn('Virtual try-on dual-image fallback notice:', err instanceof Error ? err.message.slice(0, 140) : String(err));
    return undefined;
  }
}

export interface TryOnStyleAssessment {
  verdict: string;
  colorHarmony: string;
  fitAndProportion: string;
  pairingTips: string[];
  summary: string;
  isAiGenerated: boolean;
}

export interface TryOnPlacementGuidance {
  personDetected: boolean;
  centerX: number;
  topY: number;
  bottomY: number;
  width: number;
  tiltDeg: number;
  garmentBox?: { top: number; left: number; bottom: number; right: number };
  stylingNote?: string;
  styleAssessment?: TryOnStyleAssessment;
}

export async function analyzeVirtualTryOnPlacement(params: {
  personMimeType: string;
  personData: string;
  garmentMimeType: string;
  garmentData: string;
  garmentName: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
}): Promise<TryOnPlacementGuidance | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  try {
    const res = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: {
        parts: [
          { text: 'IMAGE 1 (User photograph):' },
          { inlineData: { mimeType: params.personMimeType, data: params.personData } },
          { text: `IMAGE 2 (Garment "${params.garmentName}", category: ${params.garmentCategory}):` },
          { inlineData: { mimeType: params.garmentMimeType, data: params.garmentData } },
          {
            text: `Analyze IMAGE 1 (the person) and IMAGE 2 (the garment).
1) Locate the target ${params.garmentCategory} wearing zone on the person in IMAGE 1 and the tight garment bounding box in IMAGE 2 using normalized 0..1000 coordinates (0=top/left, 1000=bottom/right).
- For "tops": topY = collarbone/shoulder top, bottomY = waist/upper-hip hem, width = full shoulder span including sleeves.
- For "bottoms": topY = natural waist line, bottomY = ankle/hem line, width = hip/leg width.
- For "one-pieces": topY = shoulder/neckline, bottomY = knee/ankle hem, width = shoulder-to-hem silhouette width.
2) Provide a grounded Style Assessment comparing IMAGE 1 and IMAGE 2 (do NOT claim you generated an AI photo):
- verdict: short 3-6 word match rating (e.g., "Strong Match · Clean Contrast", "Good Match · Needs Tailored Layering")
- colorHarmony: 1-2 plain sentences comparing the garment's visible colours/pattern in IMAGE 2 with the person's skin undertone, hair, and existing outfit in IMAGE 1.
- fitAndProportion: 1-2 plain sentences on how this garment's cut, neckline, or length balances the pose/silhouette in IMAGE 1.
- pairingTips: 2 concise, actionable styling or footwear/accessory tips.
- summary: 2 concise sentences summarizing the overall look.`,
          },
        ],
      },
      config: {
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            personDetected: { type: Type.BOOLEAN },
            centerX: { type: Type.NUMBER },
            topY: { type: Type.NUMBER },
            bottomY: { type: Type.NUMBER },
            width: { type: Type.NUMBER },
            tiltDeg: { type: Type.NUMBER },
            garmentTop: { type: Type.NUMBER },
            garmentLeft: { type: Type.NUMBER },
            garmentBottom: { type: Type.NUMBER },
            garmentRight: { type: Type.NUMBER },
            verdict: { type: Type.STRING },
            colorHarmony: { type: Type.STRING },
            fitAndProportion: { type: Type.STRING },
            pairingTips: { type: Type.ARRAY, items: { type: Type.STRING } },
            summary: { type: Type.STRING },
          },
          required: ['personDetected', 'centerX', 'topY', 'bottomY', 'width', 'tiltDeg', 'verdict', 'colorHarmony', 'fitAndProportion', 'pairingTips', 'summary'],
        },
      },
    }));

    const parsed = JSON.parse((res.text ?? '{}').trim());
    const clamp = (val: unknown, fallback: number, min = 0, max = 1000) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(min, Math.min(max, val)) : fallback;

    const garmentTop = clamp(parsed.garmentTop, 20, 0, 900);
    const garmentLeft = clamp(parsed.garmentLeft, 20, 0, 900);
    const garmentBottom = clamp(parsed.garmentBottom, 980, garmentTop + 80, 1000);
    const garmentRight = clamp(parsed.garmentRight, 980, garmentLeft + 80, 1000);

    const summaryText = typeof parsed.summary === 'string' ? parsed.summary.trim() : '';

    return {
      personDetected: Boolean(parsed.personDetected),
      centerX: clamp(parsed.centerX, 500, 100, 900),
      topY: clamp(parsed.topY, params.garmentCategory === 'bottoms' ? 470 : 210, 40, 850),
      bottomY: clamp(parsed.bottomY, params.garmentCategory === 'tops' ? 560 : 880, 180, 980),
      width: clamp(parsed.width, 400, 120, 900),
      tiltDeg: clamp(parsed.tiltDeg, 0, -25, 25),
      garmentBox: {
        top: garmentTop,
        left: garmentLeft,
        bottom: garmentBottom,
        right: garmentRight,
      },
      stylingNote: summaryText || undefined,
      styleAssessment: {
        verdict: typeof parsed.verdict === 'string' ? parsed.verdict.trim() : 'Style Assessment Complete',
        colorHarmony: typeof parsed.colorHarmony === 'string' ? parsed.colorHarmony.trim() : '',
        fitAndProportion: typeof parsed.fitAndProportion === 'string' ? parsed.fitAndProportion.trim() : '',
        pairingTips: Array.isArray(parsed.pairingTips)
          ? parsed.pairingTips.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 3)
          : [],
        summary: summaryText,
        isAiGenerated: true,
      },
    };
  } catch (err) {
    console.warn('Gemini try-on placement notice:', err instanceof Error ? err.message.slice(0, 140) : String(err));
    return null;
  }
}

export interface TryOnPostureColorInput {
  personDetected: boolean;
  framing: string;
  stance: string;
  shoulderTiltDeg: number;
  torsoLeanDeg: number;
  shoulderToHipRatio: number;
  garmentDominantHex: string;
  garmentColorName: string;
  garmentTemperature: 'Warm' | 'Cool' | 'Neutral';
  garmentBrightness: 'Light' | 'Medium' | 'Deep';
  personLightingBrightness: string;
  personToneTemperature: 'Warm' | 'Cool' | 'Neutral';
}

export interface TryOnSuitabilityReport {
  overallScore: number;
  colorScore: number;
  postureFitScore: number;
  verdict: string;
  postureSummary: string;
  colorAnalysis: string;
  suitabilityExplanation: string;
  pairingTips: string[];
  isAiGenerated: boolean;
}

export async function analyzeTryOnSuitability(params: {
  personMimeType: string;
  personData: string;
  garmentMimeType: string;
  garmentData: string;
  garmentName: string;
  garmentCategory: 'tops' | 'bottoms' | 'one-pieces';
  metrics?: TryOnPostureColorInput;
}): Promise<TryOnSuitabilityReport | null> {
  const ai = getGeminiClient();
  if (!ai) return null;

  const metricsContext = params.metrics
    ? `Measured visual signals (MediaPipe Pose + Pixel Colour Sampling):
- Pose detected: ${params.metrics.personDetected ? 'Yes' : 'Partial'}, Framing: ${params.metrics.framing}, Stance: ${params.metrics.stance}
- Shoulder tilt: ${params.metrics.shoulderTiltDeg}°, Torso lean: ${params.metrics.torsoLeanDeg}°, Shoulder-to-hip ratio: ${params.metrics.shoulderToHipRatio}
- Garment dominant colour: ${params.metrics.garmentColorName} (${params.metrics.garmentDominantHex}, ${params.metrics.garmentTemperature} temperature, ${params.metrics.garmentBrightness} brightness)
- Person photo lighting/tone cue: ${params.metrics.personLightingBrightness} lighting, ${params.metrics.personToneTemperature} tone temperature`
    : 'No client-side landmark telemetry provided.';

  try {
    const res = await generateWithFallback(ai, (model, useLowThinking) => ({
      model,
      contents: {
        parts: [
          { text: 'IMAGE 1 (User photograph):' },
          { inlineData: { mimeType: params.personMimeType, data: params.personData } },
          { text: `IMAGE 2 (Garment "${params.garmentName}", category: ${params.garmentCategory}):` },
          { inlineData: { mimeType: params.garmentMimeType, data: params.garmentData } },
          {
            text: `You are StyleMate AI, a supportive, expert personal stylist. Do NOT generate or claim to generate a try-on photo.
Evaluate how well the garment in IMAGE 2 suits the person in IMAGE 1 based specifically on:
1) POSTURE & SILHOUETTE ALIGNMENT: Examine the user's posture, stance, shoulder slope, torso uprightness, and framing in IMAGE 1 alongside the garment's cut, neckline, shoulder seams, waist/hem drape, and structure in IMAGE 2. Use inclusive, body-positive language.
2) COLOUR HARMONY: Compare the garment's visible colours, contrast, and undertone in IMAGE 2 against the user's visible skin undertone, hair contrast, and photo lighting in IMAGE 1.

${metricsContext}

Return an honest, accurate compatibility report as JSON:
- overallScore: integer 0..100 reflecting overall colour + posture suitability.
- colorScore: integer 0..100 reflecting colour/undertone harmony.
- postureFitScore: integer 0..100 reflecting how well the garment silhouette suits the user's posture and frame.
- verdict: short 2-4 word rating (e.g., "Excellent Suit · 90% Match", "Good Match · Subtle Contrast", "Moderate Match · Needs Layering").
- postureSummary: 2 concise sentences describing what you observe about the user's posture/stance/shoulders and how this garment's silhouette drapes on it.
- colorAnalysis: 2 concise sentences comparing the garment's colours/pattern with the user's visible tone and lighting.
- suitabilityExplanation: 2-3 plain sentences clearly answering how well this outfit will suit the user overall.
- pairingTips: 2-3 short, actionable styling tips (e.g., tuck/layering, complementary colour accent, footwear balance).`,
          },
        ],
      },
      config: {
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            overallScore: { type: Type.INTEGER },
            colorScore: { type: Type.INTEGER },
            postureFitScore: { type: Type.INTEGER },
            verdict: { type: Type.STRING },
            postureSummary: { type: Type.STRING },
            colorAnalysis: { type: Type.STRING },
            suitabilityExplanation: { type: Type.STRING },
            pairingTips: { type: Type.ARRAY, items: { type: Type.STRING } },
          },
          required: [
            'overallScore',
            'colorScore',
            'postureFitScore',
            'verdict',
            'postureSummary',
            'colorAnalysis',
            'suitabilityExplanation',
            'pairingTips',
          ],
        },
      },
    }));

    const parsed = JSON.parse((res.text ?? '{}').trim());
    const clampScore = (val: unknown, fallback: number) =>
      typeof val === 'number' && Number.isFinite(val) ? Math.max(20, Math.min(99, Math.round(val))) : fallback;

    const colorScore = clampScore(parsed.colorScore, 78);
    const postureFitScore = clampScore(parsed.postureFitScore, 78);
    const overallScore = clampScore(parsed.overallScore, Math.round((colorScore + postureFitScore) / 2));

    return {
      overallScore,
      colorScore,
      postureFitScore,
      verdict: typeof parsed.verdict === 'string' && parsed.verdict.trim() ? parsed.verdict.trim() : 'Compatibility Complete',
      postureSummary: typeof parsed.postureSummary === 'string' ? parsed.postureSummary.trim() : '',
      colorAnalysis: typeof parsed.colorAnalysis === 'string' ? parsed.colorAnalysis.trim() : '',
      suitabilityExplanation:
        typeof parsed.suitabilityExplanation === 'string' ? parsed.suitabilityExplanation.trim() : '',
      pairingTips: Array.isArray(parsed.pairingTips)
        ? parsed.pairingTips.filter((t: unknown): t is string => typeof t === 'string' && t.trim().length > 0).slice(0, 3)
        : [],
      isAiGenerated: true,
    };
  } catch (err) {
    console.warn('Gemini suitability analysis notice:', err instanceof Error ? err.message.slice(0, 140) : String(err));
    return null;
  }
}

