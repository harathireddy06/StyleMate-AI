import type {
  CatalogProduct,
  CompatibilityBreakdown,
  CompatibilityFactor,
  GarmentCategory,
  GeneratedOutfit,
  OutfitItemEntry,
  UserProfile,
  WardrobeItem,
} from '../../src/types/stylemate.ts';
import { getAllCatalogProducts } from './productCatalog.ts';

export interface CompatibilityWeights {
  occasion: number;
  style: number;
  color: number;
  category: number;
  fit: number;
  comfort: number;
}

export const DEFAULT_COMPATIBILITY_WEIGHTS: CompatibilityWeights = {
  occasion: 0.30,
  style: 0.25,
  color: 0.20,
  category: 0.10,
  fit: 0.10,
  comfort: 0.05,
};

export interface OutfitRequest {
  occasion: string;
  style?: string;
  preferredCategory?: GarmentCategory | 'Complete Outfit' | 'Ethnic Complete';
  colors?: string[];
  budget?: number;
  fitPreference?: string;
  comfortPreference?: string;
  weather?: string;
  requirements?: string;
  profile?: Partial<UserProfile>;
  dislikedProductIds?: string[];
}

export interface ScoringContext {
  occasion?: string;
  style?: string;
  preferredColors?: string[];
  budgetMax?: number;
  fitPreference?: string;
  comfortPreference?: string;
  weather?: string;
  requirements?: string;
  profile?: Partial<UserProfile>;
  weights?: Partial<CompatibilityWeights>;
}

export interface ScoringGarmentInput {
  id?: string;
  name: string;
  category?: GarmentCategory;
  clothingType?: string;
  style?: string;
  colors?: string[];
  occasions?: string[];
  price?: number;
  fit?: string;
  comfortTags?: string[];
  notes?: string;
  sizeChart?: Record<string, { chestCm?: number; waistCm?: number; hipCm?: number }>;
  availableSizes?: string[];
}

export interface WardrobeOutfitResponse {
  outfits: GeneratedOutfit[];
  noMatchMessage?: string;
  missingCategoryNotice?: string;
}

const NEUTRAL_COLORS = new Set([
  'black',
  'white',
  'cream',
  'ivory',
  'beige',
  'charcoal',
  'grey',
  'gray',
  'taupe',
  'navy',
  'sand',
  'off-white',
  'espresso',
  'brown',
  'tan',
  'oatmeal',
  'stone',
  'camel',
  'khaki',
]);

const WARM_COLORS = new Set([
  'maroon',
  'burgundy',
  'red',
  'crimson',
  'rust',
  'terracotta',
  'gold',
  'mustard',
  'yellow',
  'peach',
  'coral',
  'orange',
  'brown',
  'tan',
  'camel',
  'cream',
  'beige',
  'ivory',
  'oatmeal',
]);

const COOL_COLORS = new Set([
  'navy',
  'blue',
  'cobalt',
  'indigo',
  'sky blue',
  'teal',
  'emerald',
  'mint',
  'sage',
  'olive',
  'lavender',
  'plum',
  'purple',
  'silver',
  'charcoal',
  'grey',
  'gray',
]);

function normalizeList(arr?: string[]): string[] {
  return (arr || []).map((v) => v.trim().toLowerCase()).filter(Boolean);
}

export function normalizeCompatibilityWeights(custom?: Partial<CompatibilityWeights>): CompatibilityWeights {
  const merged: CompatibilityWeights = {
    occasion: typeof custom?.occasion === 'number' && custom.occasion >= 0 ? custom.occasion : DEFAULT_COMPATIBILITY_WEIGHTS.occasion,
    style: typeof custom?.style === 'number' && custom.style >= 0 ? custom.style : DEFAULT_COMPATIBILITY_WEIGHTS.style,
    color: typeof custom?.color === 'number' && custom.color >= 0 ? custom.color : DEFAULT_COMPATIBILITY_WEIGHTS.color,
    category: typeof custom?.category === 'number' && custom.category >= 0 ? custom.category : DEFAULT_COMPATIBILITY_WEIGHTS.category,
    fit: typeof custom?.fit === 'number' && custom.fit >= 0 ? custom.fit : DEFAULT_COMPATIBILITY_WEIGHTS.fit,
    comfort: typeof custom?.comfort === 'number' && custom.comfort >= 0 ? custom.comfort : DEFAULT_COMPATIBILITY_WEIGHTS.comfort,
  };
  const total = merged.occasion + merged.style + merged.color + merged.category + merged.fit + merged.comfort;
  if (total <= 0) return { ...DEFAULT_COMPATIBILITY_WEIGHTS };
  return {
    occasion: Number((merged.occasion / total).toFixed(4)),
    style: Number((merged.style / total).toFixed(4)),
    color: Number((merged.color / total).toFixed(4)),
    category: Number((merged.category / total).toFixed(4)),
    fit: Number((merged.fit / total).toFixed(4)),
    comfort: Number((merged.comfort / total).toFixed(4)),
  };
}

function occasionSynonyms(occasion: string): string[] {
  const o = occasion.trim().toLowerCase();
  const list = [o];
  if (/wedding|shaadi|reception|sangeet|mehendi/.test(o)) {
    list.push('weddings', 'festivals', 'traditional occasions', 'formal events');
  } else if (/festival|diwali|eid|puja|traditional|ethnic/.test(o)) {
    list.push('festivals', 'weddings', 'traditional occasions');
  } else if (/office|work|corporate|business|meeting/.test(o)) {
    list.push('office', 'interviews', 'formal events');
  } else if (/interview/.test(o)) {
    list.push('interviews', 'office', 'formal events');
  } else if (/college|campus|class|university/.test(o)) {
    list.push('college', 'casual outings', 'travel');
  } else if (/party|parties|club|night|dinner|date/.test(o)) {
    list.push('parties', 'casual outings', 'formal events');
  } else if (/casual|brunch|weekend|outing|errand/.test(o)) {
    list.push('casual outings', 'college', 'travel');
  } else if (/travel|trip|vacation|airport/.test(o)) {
    list.push('travel', 'casual outings', 'college');
  } else if (/formal/.test(o)) {
    list.push('formal events', 'office', 'interviews', 'parties');
  }
  return Array.from(new Set(list));
}

function styleCompatibilityMatch(itemStyleRaw: string, targetStyleRaw: string): number {
  const item = itemStyleRaw.trim().toLowerCase();
  const target = targetStyleRaw.trim().toLowerCase();
  if (!item || !target) return 50;
  if (item === target || item.includes(target) || target.includes(item)) return 96;

  // Adjacent compatible styles
  const compatiblePairs: Array<[string[], string[], number]> = [
    [['minimalist'], ['formal', 'smart casual'], 82],
    [['smart casual'], ['casual', 'minimalist', 'formal'], 82],
    [['casual'], ['smart casual', 'streetwear', 'minimalist'], 76],
    [['streetwear'], ['casual'], 72],
    [['formal'], ['minimalist', 'smart casual'], 78],
    [['traditional', 'ethnic'], ['festive', 'formal'], 78],
  ];
  for (const [a, b, score] of compatiblePairs) {
    if (a.some((x) => item.includes(x)) && b.some((x) => target.includes(x))) return score;
    if (b.some((x) => item.includes(x)) && a.some((x) => target.includes(x))) return score;
  }

  // Conflicting styles (e.g., Traditional vs Streetwear, Formal vs Streetwear)
  if (
    (/traditional|ethnic/.test(target) && /streetwear|athletic|sporty|gym/.test(item)) ||
    (/traditional|ethnic/.test(item) && /streetwear|athletic|sporty|gym/.test(target)) ||
    (/formal/.test(target) && /streetwear|gym|lounge/.test(item)) ||
    (/formal/.test(item) && /streetwear|gym|lounge/.test(target))
  ) {
    return 24;
  }

  return 44;
}

export function inferGarmentOccasions(item: {
  name?: string;
  category?: GarmentCategory;
  clothingType?: string;
  style?: string;
  notes?: string;
}): string[] {
  const corpus = `${item.name || ''} ${item.clothingType || ''} ${item.style || ''} ${item.notes || ''}`.toLowerCase();
  const style = (item.style || '').toLowerCase();
  const inferred = new Set<string>();

  if (/kurta|saree|anarkali|lehenga|sherwani|nehru|jutti|dupatta|churidar|ethnic|traditional/.test(corpus) || style.includes('traditional')) {
    inferred.add('Weddings');
    inferred.add('Festivals');
    inferred.add('Traditional occasions');
    if (/kurta|jutti|dupatta/.test(corpus) && !/silk|embroidered|bridal|heavy/.test(corpus)) {
      inferred.add('Parties');
    }
  }

  if (/blazer|trouser|formal shirt|oxford|chino|loafer|pump|heel|trench|blouse|midi skirt|pencil|suit/.test(corpus) || style.includes('formal')) {
    inferred.add('Office');
    inferred.add('Interviews');
    inferred.add('Formal events');
    if (!/interview|suit/.test(corpus)) {
      inferred.add('Parties');
    }
  }

  if (/t-shirt|tee|hoodie|jeans|denim|cargo|sneaker|runner|bomber|sweatshirt|shorts|jogger|overshirt/.test(corpus) || style.includes('casual') || style.includes('streetwear')) {
    inferred.add('College');
    inferred.add('Casual outings');
    inferred.add('Travel');
    if (/bomber|overshirt|dress|heel|jacket/.test(corpus)) {
      inferred.add('Parties');
    }
  }

  if (/dress|gown|jumpsuit|sequin|satin|velvet/.test(corpus)) {
    inferred.add('Parties');
    if (/satin|gown|velvet|midi/.test(corpus)) {
      inferred.add('Formal events');
      inferred.add('Weddings');
    } else {
      inferred.add('Casual outings');
    }
  }

  if (style.includes('minimalist') || style.includes('smart casual')) {
    inferred.add('Office');
    inferred.add('College');
    inferred.add('Casual outings');
  }

  if (item.category === 'Accessory' && /watch|belt|earring|tote|crossbody/.test(corpus)) {
    inferred.add('Office');
    inferred.add('Casual outings');
    inferred.add('Parties');
  }

  if (inferred.size === 0) {
    inferred.add('Casual outings');
    inferred.add('College');
  }

  return Array.from(inferred);
}

function inferComfortTags(item: {
  name?: string;
  clothingType?: string;
  notes?: string;
  comfortTags?: string[];
}): string[] {
  if (item.comfortTags && item.comfortTags.length > 0) return item.comfortTags;
  const corpus = `${item.name || ''} ${item.clothingType || ''} ${item.notes || ''}`.toLowerCase();
  const tags: string[] = [];
  if (/linen|cotton|mulmul|chambray|poplin|breathable|light/.test(corpus)) tags.push('Breathable', 'Lightweight');
  if (/wool|knit|cardigan|trench|bomber|denim|lined|jacket/.test(corpus)) tags.push('Warm Layer', 'Structured');
  if (/relaxed|oversized|wide|elastic|jogger|sneaker|cushioned/.test(corpus)) tags.push('Relaxed Comfort');
  return tags;
}

function deriveWeatherComfortKeywords(weather?: string, comfortPreference?: string, requirements?: string): string[] {
  const tokens: string[] = [];
  if (weather) {
    const w = weather.toLowerCase();
    if (/warm|humid|hot|summer/.test(w)) tokens.push('breathable', 'cotton', 'linen', 'lightweight', 'mulmul', 'airy');
    if (/rain|monsoon|wet/.test(w)) tokens.push('water', 'ripstop', 'nylon', 'gabardine', 'quick', 'dark');
    if (/cool|breeze|winter|evening|ac|cold/.test(w)) tokens.push('wool', 'merino', 'lined', 'lining', 'brushed', 'structured', 'warm', 'layer', 'jacket');
  }
  if (comfortPreference) {
    const c = comfortPreference.toLowerCase();
    if (/breathable|light/.test(c)) tokens.push('breathable', 'linen', 'cotton', 'lightweight', 'mulmul');
    if (/relaxed|loose/.test(c)) tokens.push('relaxed', 'wide', 'oversized', 'elastic', 'comfort');
    if (/structured|tailored/.test(c)) tokens.push('tailored', 'structured', 'lined', 'crisp');
    if (/warm|cozy/.test(c)) tokens.push('wool', 'knit', 'warm', 'lined', 'jacket');
  }
  if (requirements) {
    const words = requirements
      .toLowerCase()
      .split(/[\s,;]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 4);
    tokens.push(...words);
  }
  return Array.from(new Set(tokens));
}

function colorHarmonyScore(colors: string[]): { score: number; note: string } {
  const normalized = normalizeList(colors);
  if (normalized.length <= 1) {
    return { score: 86, note: 'Single cohesive colour anchor.' };
  }
  const unique = Array.from(new Set(normalized));
  const nonNeutrals = unique.filter((c) => !NEUTRAL_COLORS.has(c));
  const hasWarm = nonNeutrals.some((c) => WARM_COLORS.has(c));
  const hasCool = nonNeutrals.some((c) => COOL_COLORS.has(c));

  if (nonNeutrals.length === 0) {
    return { score: 94, note: 'Clean tonal neutral palette that pairs effortlessly.' };
  }
  if (nonNeutrals.length <= 2 && !(hasWarm && hasCool && nonNeutrals.length > 1)) {
    return { score: 91, note: 'Balanced accent tones anchored by neutrals.' };
  }
  if (nonNeutrals.length === 2 && hasWarm && hasCool) {
    return { score: 74, note: 'Contrasting warm and cool accent tones — works best when neutrals anchor the base.' };
  }
  return { score: 56, note: 'Multiple competing accent colours reduce overall palette harmony.' };
}

export function calculateCompatibilityScore(
  product: ScoringGarmentInput,
  ctx: ScoringContext
): CompatibilityBreakdown {
  const profile = ctx.profile;
  const weights = normalizeCompatibilityWeights(ctx.weights);
  const factors: CompatibilityFactor[] = [];
  const missingInformation: string[] = [];
  const suggestions: string[] = [];

  const effectiveOccasions =
    product.occasions && product.occasions.length > 0
      ? product.occasions
      : inferGarmentOccasions(product);
  const effectiveComfortTags = inferComfortTags(product);
  const itemColors = normalizeList(product.colors);

  // 1. Occasion Suitability (default weight 0.30)
  let occasionScore = 50;
  let occasionStatus: CompatibilityFactor['status'] = 'Missing';
  let occasionDetail = 'Target occasion was not specified to evaluate occasion match.';

  if (ctx.occasion && ctx.occasion.trim()) {
    const synonyms = occasionSynonyms(ctx.occasion);
    const occLower = effectiveOccasions.map((o) => o.toLowerCase());
    const exactMatch = occLower.some((o) => o === ctx.occasion!.trim().toLowerCase() || o.includes(ctx.occasion!.trim().toLowerCase()));
    const synonymMatch = occLower.some((o) => synonyms.some((syn) => o.includes(syn) || syn.includes(o)));

    occasionStatus = product.occasions && product.occasions.length > 0 ? 'Available' : 'Partial';
    if (exactMatch) {
      occasionScore = 96;
      occasionDetail = `Well-suited for ${ctx.occasion}.`;
    } else if (synonymMatch) {
      occasionScore = 82;
      occasionDetail = `Compatible with ${ctx.occasion} based on ${effectiveOccasions.slice(0, 2).join(' / ')} styling.`;
    } else {
      // Strong mismatch penalty (e.g., gym/streetwear for Weddings or Formal Interviews)
      const isFormalOrWedding = /wedding|festival|traditional|interview|formal/.test(ctx.occasion.toLowerCase());
      occasionScore = isFormalOrWedding ? 22 : 34;
      occasionDetail = `Better suited for ${effectiveOccasions.slice(0, 2).join(', ')} rather than ${ctx.occasion}.`;
      suggestions.push(`Switch to a garment designed for ${ctx.occasion} instead of ${effectiveOccasions[0] || 'casual'} wear.`);
    }
  } else {
    missingInformation.push('Target occasion was not specified.');
  }
  factors.push({
    name: 'Occasion Suitability',
    score: occasionScore,
    weight: weights.occasion,
    status: occasionStatus,
    detail: occasionDetail,
  });

  // 2. Style Compatibility (default weight 0.25)
  const targetStyles = normalizeList([
    ...(ctx.style ? [ctx.style] : []),
    ...(profile?.preferredStyles || []),
  ]);
  const dislikedStyles = normalizeList(profile?.dislikedStyles);
  const itemStyle = (product.style || '').trim();
  const itemStyleLower = itemStyle.toLowerCase();

  let styleScore = 50;
  let styleStatus: CompatibilityFactor['status'] = 'Missing';
  let styleDetail = 'Style preference not specified.';

  if (!itemStyleLower) {
    missingInformation.push('Garment style tag is missing.');
    styleDetail = 'Garment style attribute was not provided, so style alignment is uncertain.';
  } else if (dislikedStyles.some((d) => itemStyleLower.includes(d))) {
    styleScore = 18;
    styleStatus = 'Available';
    styleDetail = `Conflicts with a style you marked as disliked (${itemStyle}).`;
    suggestions.push(`Replace this ${itemStyle} piece with one matching your preferred aesthetic.`);
  } else if (targetStyles.length > 0) {
    const primaryScore = ctx.style ? styleCompatibilityMatch(itemStyle, ctx.style) : 0;
    const profileBest = Math.max(0, ...targetStyles.map((ts) => styleCompatibilityMatch(itemStyle, ts)));
    styleScore = ctx.style ? Math.round(primaryScore * 0.75 + profileBest * 0.25) : profileBest;
    styleStatus = 'Available';
    if (styleScore >= 85) {
      styleDetail = `Directly aligns with your ${ctx.style || itemStyle} style goal.`;
    } else if (styleScore >= 65) {
      styleDetail = `${itemStyle} aesthetic can blend into ${ctx.style || targetStyles[0]} with balanced layering.`;
    } else {
      styleDetail = `${itemStyle} clashes with your requested ${ctx.style || targetStyles[0]} look.`;
      suggestions.push(`Choose a ${ctx.style || targetStyles[0]} silhouette instead of ${itemStyle} for stronger style cohesion.`);
    }
  } else {
    styleScore = 55;
    styleStatus = 'Partial';
    styleDetail = `Garment style is ${itemStyle}; no target style was set to compare against.`;
    missingInformation.push('Preferred or target fashion style not provided.');
  }
  factors.push({
    name: 'Style Compatibility',
    score: styleScore,
    weight: weights.style,
    status: styleStatus,
    detail: styleDetail,
  });

  // 3. Colour Compatibility (default weight 0.20)
  const desiredColors = normalizeList([
    ...(ctx.preferredColors || []),
    ...(profile?.preferredColors || []),
    ...(profile?.colorProfile?.bestColors || []),
  ]);
  const avoidColors = normalizeList(profile?.colorProfile?.avoidColors);

  let colorScore = 52;
  let colorStatus: CompatibilityFactor['status'] = 'Missing';
  let colorDetail = 'Garment colour information not provided.';

  if (itemColors.length === 0) {
    missingInformation.push('Garment colour details were not provided.');
  } else if (avoidColors.length > 0 && itemColors.some((c) => avoidColors.some((av) => c.includes(av) || av.includes(c)))) {
    colorScore = 28;
    colorStatus = 'Available';
    colorDetail = `Contains tone(s) (${product.colors?.join(', ')}) marked in your avoid list.`;
    suggestions.push(`Pick a colour outside your avoid list (${avoidColors.join(', ')}).`);
  } else if (desiredColors.length > 0) {
    const directMatch = itemColors.some((c) => desiredColors.some((dc) => c.includes(dc) || dc.includes(c)));
    const hasNeutral = itemColors.some((c) => NEUTRAL_COLORS.has(c));
    colorStatus = 'Available';
    if (directMatch) {
      colorScore = 96;
      colorDetail = `Matches your preferred colour palette (${product.colors?.join(', ')}).`;
    } else if (hasNeutral) {
      colorScore = 76;
      colorDetail = `Neutral tone (${product.colors?.join(', ')}) pairs safely with your preferred colours.`;
    } else {
      // Genuine mismatch penalty when non-neutral garment misses explicit preferred colours
      colorScore = 36;
      colorDetail = `${product.colors?.join(', ')} does not match your preferred palette (${desiredColors.slice(0, 3).join(', ')}).`;
      suggestions.push(`Try a shade closer to ${desiredColors.slice(0, 3).join(' or ')} (or a clean neutral base).`);
    }
  } else {
    colorScore = 56;
    colorStatus = 'Partial';
    colorDetail = `Palette is ${product.colors?.join(', ')}, but no preferred colour palette was provided.`;
    missingInformation.push('Preferred colour palette or colour analysis not set.');
  }
  factors.push({
    name: 'Colour Compatibility',
    score: colorScore,
    weight: weights.color,
    status: colorStatus,
    detail: colorDetail,
  });

  // 4. Category & Role Appropriateness (default weight 0.10)
  let categoryScore = 52;
  let categoryStatus: CompatibilityFactor['status'] = 'Missing';
  let categoryDetail = 'Garment category not specified.';
  if (product.category) {
    categoryStatus = 'Available';
    const cat = product.category;
    const occLower = (ctx.occasion || '').toLowerCase();
    const typeLower = (product.clothingType || product.name || '').toLowerCase();
    if (/wedding|festival|traditional/.test(occLower) && /shorts|track|flip-flop|hoodie/.test(typeLower)) {
      categoryScore = 25;
      categoryDetail = `${product.clothingType || cat} is too informal for ${ctx.occasion}.`;
    } else if (/interview|formal/.test(occLower) && /cargo|shorts|sneaker|sandal/.test(typeLower)) {
      categoryScore = 35;
      categoryDetail = `${product.clothingType || cat} falls below dress expectations for ${ctx.occasion}.`;
    } else {
      categoryScore = 90;
      categoryDetail = `${product.clothingType || cat} (${cat}) fits cleanly as a ${cat.toLowerCase()} piece.`;
    }
  } else {
    missingInformation.push('Garment category not specified.');
  }
  factors.push({
    name: 'Category & Role Fit',
    score: categoryScore,
    weight: weights.category,
    status: categoryStatus,
    detail: categoryDetail,
  });

  // 5. Fit & Size Alignment (default weight 0.10) — NEVER assume missing data = 100!
  let fitScore = 46;
  let fitStatus: CompatibilityFactor['status'] = 'Missing';
  let fitDetail = 'Personal measurements and garment size chart unavailable — cannot verify exact fit.';

  const userChest = profile?.measurements?.chestCm;
  const userWaist = profile?.measurements?.waistCm;
  const hasMeasurements = Boolean(userChest || userWaist);
  const hasSizeChart = Boolean(product.sizeChart && Object.keys(product.sizeChart).length > 0);
  const fitPref = (ctx.fitPreference || profile?.preferredFits?.[0] || '').toLowerCase();
  const garmentFit = (product.fit || '').toLowerCase();

  if (hasMeasurements && hasSizeChart && product.sizeChart) {
    fitStatus = 'Available';
    const sizes = Object.entries(product.sizeChart);
    const matchingSize = sizes.find(([, dims]) => {
      const chestOk = !userChest || !dims.chestCm || Math.abs(dims.chestCm - userChest) <= 6;
      const waistOk = !userWaist || !dims.waistCm || Math.abs(dims.waistCm - userWaist) <= 5;
      return chestOk && waistOk;
    });
    if (matchingSize) {
      fitScore = 92;
      fitDetail = `Supplied size chart aligns near size ${matchingSize[0]} for your measurements.`;
    } else {
      fitScore = 52;
      fitDetail = 'Your measurements fall outside standard size chart bands — check garment dimensions before buying.';
      suggestions.push('Compare chest/waist centimetres carefully or look for an adjustable-fit cut.');
    }
  } else if (fitPref && garmentFit) {
    fitStatus = 'Partial';
    if (garmentFit.includes(fitPref) || fitPref.includes(garmentFit)) {
      fitScore = 76;
      fitDetail = `Cut (${product.fit}) matches your preferred silhouette, though exact size measurements are missing.`;
    } else {
      fitScore = 48;
      fitDetail = `Cut (${product.fit}) differs from your preferred ${fitPref} fit.`;
      suggestions.push(`Look for a ${fitPref} silhouette if you prefer more comfort around the torso or legs.`);
    }
    if (!hasMeasurements) missingInformation.push('Personal measurements not saved in profile.');
    if (!hasSizeChart) missingInformation.push('Garment size chart not provided.');
  } else {
    if (!hasMeasurements) missingInformation.push('Personal chest/waist measurements not provided.');
    if (!hasSizeChart) missingInformation.push('Garment measurement size chart unavailable.');
    if (!garmentFit) missingInformation.push('Garment cut/fit label unavailable.');
  }
  factors.push({
    name: 'Fit & Size Alignment',
    score: fitScore,
    weight: weights.fit,
    status: fitStatus,
    detail: fitDetail,
  });

  // 6. Comfort & Weather Suitability (default weight 0.05)
  const extraTokens = deriveWeatherComfortKeywords(ctx.weather, ctx.comfortPreference, ctx.requirements);
  const desiredComfort = normalizeList([
    ...(ctx.comfortPreference ? [ctx.comfortPreference] : []),
    ...(profile?.comfortPreferences || []),
    ...extraTokens,
  ]);
  const comfortCorpus = `${effectiveComfortTags.join(' ')} ${product.name} ${product.fit || ''} ${product.notes || ''}`.toLowerCase();

  let comfortScore = 48;
  let comfortStatus: CompatibilityFactor['status'] = 'Missing';
  let comfortDetail = 'Fabric and weather comfort details were not provided.';

  if (effectiveComfortTags.length > 0 && desiredComfort.length > 0) {
    comfortStatus = 'Available';
    const hits = desiredComfort.filter((dc) => comfortCorpus.includes(dc));
    if (hits.length > 0) {
      comfortScore = 94;
      comfortDetail = `Supports your weather/comfort needs (${effectiveComfortTags.join(', ')}).`;
    } else if (/warm|humid|hot/.test((ctx.weather || '').toLowerCase()) && /wool|heavy|padded|fleece/.test(comfortCorpus)) {
      comfortScore = 30;
      comfortDetail = 'Heavy fabric may feel overly warm for hot or humid weather.';
      suggestions.push('Swap to breathable cotton, linen, or mulmul for warm weather.');
    } else {
      comfortScore = 62;
      comfortDetail = `Attributes (${effectiveComfortTags.join(', ')}) only partially match requested weather/comfort.`;
    }
  } else if (effectiveComfortTags.length > 0) {
    comfortScore = 60;
    comfortStatus = 'Partial';
    comfortDetail = `Fabric notes: ${effectiveComfortTags.join(', ')}. Weather/comfort target not specified.`;
    missingInformation.push('Weather or comfort preference not specified.');
  } else {
    missingInformation.push('Garment fabric/comfort tags not provided.');
  }
  factors.push({
    name: 'Comfort & Weather',
    score: comfortScore,
    weight: weights.comfort,
    status: comfortStatus,
    detail: comfortDetail,
  });

  // Budget warning note (informational without overriding the 6 core weights unless user sets budgetMax)
  const budgetCap = ctx.budgetMax ?? profile?.budgetMax;
  if (typeof budgetCap === 'number' && budgetCap > 0 && typeof product.price === 'number' && product.price > budgetCap) {
    const overPct = Math.round(((product.price - budgetCap) / budgetCap) * 100);
    suggestions.push(`This item exceeds your ₹${budgetCap.toLocaleString('en-IN')} budget by ${overPct}%.`);
  }

  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(factors.reduce((sum, f) => sum + f.score * f.weight, 0)))
  );

  const availableCount = factors.filter((f) => f.status !== 'Missing').length;
  const explanation =
    overallScore >= 80
      ? `Strong overall match (${overallScore}/100): aligns closely on ${factors.filter((f) => f.score >= 80).map((f) => f.name.toLowerCase()).join(', ') || 'key criteria'}.`
      : overallScore >= 60
        ? `Moderate match (${overallScore}/100) across ${availableCount} of 6 evaluated factors — a few adjustments can raise cohesion.`
        : `Low compatibility (${overallScore}/100) due to weak alignment on ${factors.filter((f) => f.score < 55).map((f) => f.name.toLowerCase()).join(', ') || 'multiple criteria'}.`;

  return {
    overallScore,
    occasionScore,
    styleScore,
    colorScore,
    categoryScore,
    fitScore,
    comfortScore,
    factors,
    explanation,
    suggestions: Array.from(new Set(suggestions)),
    missingInformation,
    disclaimer:
      'Scores combine weighted Occasion (30%), Style (25%), Colour (20%), Category (10%), Fit Info (10%), and Comfort (5%). Missing details are scored conservatively rather than assumed.',
  };
}

export function calculateOutfitCompatibilityScore(
  items: ScoringGarmentInput[],
  ctx: ScoringContext
): CompatibilityBreakdown {
  if (items.length === 0) {
    return {
      overallScore: 0,
      occasionScore: 0,
      styleScore: 0,
      colorScore: 0,
      categoryScore: 0,
      fitScore: 0,
      comfortScore: 0,
      factors: [],
      explanation: 'No garments were provided to score.',
      suggestions: ['Select at least one or two garments to evaluate compatibility.'],
      missingInformation: ['No garments selected.'],
      disclaimer: 'Compatibility score requires at least one garment.',
    };
  }

  if (items.length === 1) {
    return calculateCompatibilityScore(items[0], ctx);
  }

  const weights = normalizeCompatibilityWeights(ctx.weights);
  const itemBreakdowns = items.map((item) => calculateCompatibilityScore(item, ctx));
  const missingInformation = Array.from(new Set(itemBreakdowns.flatMap((b) => b.missingInformation)));
  const suggestions = Array.from(new Set(itemBreakdowns.flatMap((b) => b.suggestions || [])));

  // 1. Outfit Occasion Score (average with penalty if any core piece clashes)
  const rawOccAvg = itemBreakdowns.reduce((s, b) => s + (b.occasionScore ?? 50), 0) / itemBreakdowns.length;
  const minOcc = Math.min(...itemBreakdowns.map((b) => b.occasionScore ?? 50));
  const occasionScore = Math.round(minOcc < 40 ? rawOccAvg * 0.65 + minOcc * 0.35 : rawOccAvg);

  // 2. Outfit Style Score + cross-item style cohesion
  const rawStyleAvg = itemBreakdowns.reduce((s, b) => s + (b.styleScore ?? 50), 0) / itemBreakdowns.length;
  const styles = items.map((i) => (i.style || '').toLowerCase()).filter(Boolean);
  let cohesionAdj = 0;
  if (styles.some((s) => /traditional|ethnic/.test(s)) && styles.some((s) => /streetwear|gym|athletic/.test(s))) {
    cohesionAdj = -18;
    suggestions.push('Avoid mixing traditional ethnic wear with streetwear pieces in the same outfit.');
  }
  const styleScore = Math.max(0, Math.min(100, Math.round(rawStyleAvg + cohesionAdj)));

  // 3. Outfit Colour Compatibility (user palette + cross-piece colour harmony)
  const rawColorAvg = itemBreakdowns.reduce((s, b) => s + (b.colorScore ?? 50), 0) / itemBreakdowns.length;
  const allColors = items.flatMap((i) => i.colors || []);
  const harmony = colorHarmonyScore(allColors);
  const colorScore = Math.round(rawColorAvg * 0.6 + harmony.score * 0.4);
  if (harmony.score < 70) suggestions.push(harmony.note);

  // 4. Category Balance & Outfit Completeness
  const cats = new Set(items.map((i) => i.category).filter(Boolean));
  const hasTopAndBottom = cats.has('Top') && cats.has('Bottom');
  const hasDress = cats.has('Dress / Ethnic');
  const hasFootwear = cats.has('Footwear');
  let categoryScore = 62;
  let categoryDetail = 'Partial outfit structure.';

  // Check duplicate core categories (e.g., 2 Bottoms or 2 Dresses)
  const bottomCount = items.filter((i) => i.category === 'Bottom').length;
  const dressCount = items.filter((i) => i.category === 'Dress / Ethnic').length;
  if (bottomCount > 1 || dressCount > 1) {
    categoryScore = 44;
    categoryDetail = 'Contains duplicate base garments (multiple bottoms or one-pieces).';
    suggestions.push('Keep only one base bottom or one-piece garment for a balanced outfit.');
  } else if ((hasTopAndBottom || hasDress) && hasFootwear) {
    categoryScore = 96;
    categoryDetail = 'Complete silhouette with base garments and matching footwear.';
  } else if (hasTopAndBottom || hasDress) {
    categoryScore = 76;
    categoryDetail = 'Core clothing pieces are balanced, though footwear is not included.';
    suggestions.push('Add compatible footwear to complete the look.');
  } else if (cats.has('Top') || cats.has('Bottom')) {
    categoryScore = 48;
    categoryDetail = 'Missing a complementary top or bottom to complete the outfit.';
    suggestions.push(cats.has('Top') ? 'Pair this top with a matching bottom.' : 'Pair this bottom with a matching top.');
  }

  // 5. Fit & Sizing Alignment
  const fitScore = Math.round(itemBreakdowns.reduce((s, b) => s + (b.fitScore ?? 46), 0) / itemBreakdowns.length);

  // 6. Comfort & Weather Readiness
  let comfortScore = Math.round(itemBreakdowns.reduce((s, b) => s + (b.comfortScore ?? 48), 0) / itemBreakdowns.length);
  if (ctx.weather && /cool|cold|breeze|winter/.test(ctx.weather.toLowerCase()) && !cats.has('Outerwear')) {
    comfortScore = Math.max(40, comfortScore - 12);
    suggestions.push('Consider adding an outerwear layer (blazer, jacket, or trench) for cool weather.');
  }

  const factors: CompatibilityFactor[] = [
    {
      name: 'Occasion Suitability',
      score: occasionScore,
      weight: weights.occasion,
      status: ctx.occasion ? 'Available' : 'Missing',
      detail: ctx.occasion
        ? `Outfit pieces average ${occasionScore}/100 suitability for ${ctx.occasion}.`
        : 'Target occasion was not specified.',
    },
    {
      name: 'Style Compatibility',
      score: styleScore,
      weight: weights.style,
      status: ctx.style || (ctx.profile?.preferredStyles?.length ?? 0) > 0 ? 'Available' : 'Partial',
      detail: `Combined piece aesthetic scores ${styleScore}/100 for style cohesion.`,
    },
    {
      name: 'Colour Compatibility',
      score: colorScore,
      weight: weights.color,
      status: allColors.length > 0 ? 'Available' : 'Missing',
      detail: `${harmony.note} (Colours: ${Array.from(new Set(allColors)).slice(0, 5).join(', ') || 'Unspecified'}).`,
    },
    {
      name: 'Category & Outfit Balance',
      score: categoryScore,
      weight: weights.category,
      status: 'Available',
      detail: categoryDetail,
    },
    {
      name: 'Fit & Size Alignment',
      score: fitScore,
      weight: weights.fit,
      status: fitScore >= 75 ? 'Available' : 'Missing',
      detail:
        fitScore >= 75
          ? 'Garment fits/size charts align well across selected pieces.'
          : 'Some selected pieces lack personal measurements or size chart info.',
    },
    {
      name: 'Comfort & Weather',
      score: comfortScore,
      weight: weights.comfort,
      status: ctx.weather || ctx.comfortPreference ? 'Available' : 'Partial',
      detail: ctx.weather
        ? `Evaluated for ${ctx.weather} comfort across selected fabrics.`
        : 'Evaluated from available fabric and comfort attributes.',
    },
  ];

  const overallScore = Math.max(
    0,
    Math.min(100, Math.round(factors.reduce((sum, f) => sum + f.score * f.weight, 0)))
  );

  const explanation =
    overallScore >= 80
      ? `Cohesive outfit (${overallScore}/100) across ${items.length} garments with strong occasion, style, and colour harmony.`
      : overallScore >= 60
        ? `Workable outfit (${overallScore}/100) — refining the lower-scoring factor(s) below will make the look sharper.`
        : `Low outfit compatibility (${overallScore}/100) — key pieces clash with the target occasion, style, or palette.`;

  return {
    overallScore,
    occasionScore,
    styleScore,
    colorScore,
    categoryScore,
    fitScore,
    comfortScore,
    factors,
    explanation,
    suggestions: Array.from(new Set(suggestions)).slice(0, 5),
    missingInformation,
    disclaimer:
      'Outfit score combines weighted Occasion (30%), Style (25%), Colour Harmony (20%), Category Balance (10%), Fit Info (10%), and Comfort (5%).',
  };
}

function categoryFallbackSilhouette(cat: GarmentCategory): string {
  if (cat === 'Bottom') return 'trousers';
  if (cat === 'Footwear') return 'loafer';
  if (cat === 'Outerwear') return 'jacket';
  if (cat === 'Dress / Ethnic') return 'dress';
  if (cat === 'Accessory') return 'bag';
  return 'shirt';
}

function toOutfitItem(product: CatalogProduct, score: number): OutfitItemEntry {
  return {
    productId: product.id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    storeName: product.storeName,
    price: product.price,
    currency: product.currency,
    imageUrl: product.imageUrl,
    svgSilhouette: product.svgSilhouette || categoryFallbackSilhouette(product.category),
    productUrl: product.productUrl,
    colors: product.colors,
    compatibilityScore: score,
    isFromWardrobe: false,
    isDemoData: product.isDemoData,
  };
}

export async function generateCatalogOutfits(req: OutfitRequest, variantCount = 2): Promise<GeneratedOutfit[]> {
  const catalog = await getAllCatalogProducts();
  const excluded = new Set(req.dislikedProductIds || []);
  const available = catalog.filter((p) => p.availability !== 'Out of Stock' && !excluded.has(p.id));

  const ctx: ScoringContext = {
    occasion: req.occasion,
    style: req.style,
    preferredColors: req.colors,
    budgetMax: req.budget,
    fitPreference: req.fitPreference,
    comfortPreference: req.comfortPreference,
    weather: req.weather,
    requirements: req.requirements,
    profile: req.profile,
  };

  const scored = available
    .map((p) => ({
      product: p,
      breakdown: calculateCompatibilityScore(p, ctx),
    }))
    .sort((a, b) => b.breakdown.overallScore - a.breakdown.overallScore);

  const occasionLower = req.occasion.toLowerCase();
  const isEthnicOccasion =
    req.preferredCategory === 'Ethnic Complete' ||
    ['weddings', 'festivals', 'traditional occasions'].includes(occasionLower);

  const byCategory = (cat: GarmentCategory) => {
    const allInCat = scored.filter((s) => s.product.category === cat);
    const occMatched = allInCat.filter((s) =>
      s.product.occasions.some((o) => o.toLowerCase().includes(occasionLower) || occasionLower.includes(o.toLowerCase()))
    );
    return occMatched.length > 0 ? occMatched : allInCat;
  };

  const tops = byCategory('Top');
  const bottoms = byCategory('Bottom');
  const dresses = byCategory('Dress / Ethnic');
  const outerwear = byCategory('Outerwear');
  const footwear = byCategory('Footwear');
  const accessories = byCategory('Accessory');

  const includeLayer =
    Boolean(req.weather && /cool|rain|breeze|winter|evening|ac/i.test(req.weather)) ||
    ['formal events', 'office', 'interviews', 'weddings', 'traditional occasions'].includes(occasionLower);

  const outfits: GeneratedOutfit[] = [];
  const usedInPreviousOutfits = new Set<string>();

  for (let idx = 0; idx < variantCount; idx++) {
    const selected: Array<{ product: CatalogProduct; score: number }> = [];
    const budgetCap = typeof req.budget === 'number' && req.budget > 0 ? req.budget : Infinity;

    const affordableShoes = footwear.filter((s) => s.product.price <= budgetCap * 0.65);
    const minShoePrice =
      Number.isFinite(budgetCap) && affordableShoes.length > 0
        ? Math.min(...affordableShoes.map((s) => s.product.price))
        : 0;

    const pickWithinBudget = (
      pool: typeof scored,
      remaining: number,
      reserveForLater: number,
      offset: number
    ): { product: CatalogProduct; score: number } | undefined => {
      if (pool.length === 0) return undefined;
      const cap = Math.max(0, remaining - reserveForLater);
      let affordable = pool.filter((s) => s.product.price <= cap);
      if (affordable.length === 0 && reserveForLater > 0) {
        affordable = pool.filter((s) => s.product.price <= remaining);
      }
      if (affordable.length === 0) return undefined;

      const unseen = offset > 0 ? affordable.filter((s) => !usedInPreviousOutfits.has(s.product.id)) : affordable;
      const sourcePool = unseen.length > 0 ? unseen : affordable;
      const picked = sourcePool[0];
      return { product: picked.product, score: picked.breakdown.overallScore };
    };

    let remaining = budgetCap;

    if (isEthnicOccasion && dresses.length > 0) {
      const ethnicDresses = dresses.filter((s) => s.product.style.toLowerCase() === 'traditional');
      const dressPool = ethnicDresses.length > 0 ? ethnicDresses : dresses;
      const mainPiece = pickWithinBudget(dressPool, remaining, minShoePrice, idx);
      if (mainPiece) {
        selected.push(mainPiece);
        remaining -= mainPiece.product.price;
      }

      const cType = mainPiece?.product.clothingType.toLowerCase() || '';
      const needsBottom = !cType.includes('set') && !cType.includes('saree') && !cType.includes('jumpsuit');
      if (needsBottom) {
        const ethnicBottoms = bottoms.filter((s) => s.product.style.toLowerCase() === 'traditional');
        const bottomPool = ethnicBottoms.length > 0 ? ethnicBottoms : bottoms;
        const bottom = pickWithinBudget(bottomPool, remaining, minShoePrice, idx);
        if (bottom) {
          selected.push(bottom);
          remaining -= bottom.product.price;
        }
      }
    } else if (req.preferredCategory === 'Dress / Ethnic' && dresses.length > 0) {
      const dress = pickWithinBudget(dresses, remaining, minShoePrice, idx);
      if (dress) {
        selected.push(dress);
        remaining -= dress.product.price;
      }
    } else {
      const cheapestBottom =
        Number.isFinite(budgetCap) && bottoms.length > 0
          ? Math.min(...bottoms.map((s) => s.product.price))
          : 0;
      const top = pickWithinBudget(tops, remaining, minShoePrice + cheapestBottom, idx);
      if (top) {
        selected.push(top);
        remaining -= top.product.price;
      }
      const bottom = pickWithinBudget(bottoms, remaining, minShoePrice, idx);
      if (bottom) {
        selected.push(bottom);
        remaining -= bottom.product.price;
      }
    }

    const shoe = pickWithinBudget(footwear, remaining, 0, idx);
    if (shoe) {
      selected.push(shoe);
      remaining -= shoe.product.price;
    }

    if (includeLayer) {
      const layer = pickWithinBudget(outerwear, remaining, 0, idx);
      if (layer) {
        selected.push(layer);
        remaining -= layer.product.price;
      }
    }

    const acc = pickWithinBudget(accessories, remaining, 0, idx);
    if (acc) {
      selected.push(acc);
      remaining -= acc.product.price;
    }

    if (selected.length === 0) continue;

    const signature = selected.map((s) => s.product.id).sort().join(',');
    if (outfits.some((o) => o.items.map((i) => i.productId).sort().join(',') === signature)) {
      continue;
    }

    selected.forEach((s) => usedInPreviousOutfits.add(s.product.id));

    const totalCost = selected.reduce((sum, s) => sum + s.product.price, 0);
    const outfitBreakdown = calculateOutfitCompatibilityScore(
      selected.map((s) => s.product),
      ctx
    );
    const allColors = Array.from(new Set(selected.flatMap((s) => s.product.colors)));

    const styleLabel = req.style || selected[0].product.style;
    outfits.push({
      id: `outfit-${Date.now()}-${idx + 1}`,
      title: `${req.occasion} ${styleLabel} Look ${idx + 1}`,
      occasion: req.occasion,
      style: styleLabel,
      items: selected.map((s) => toOutfitItem(s.product, s.score)),
      totalCost,
      currency: 'INR',
      budgetLimit: Number.isFinite(budgetCap) ? budgetCap : undefined,
      remainingBudget: Number.isFinite(budgetCap) ? Math.max(0, budgetCap - totalCost) : undefined,
      compatibilityScore: outfitBreakdown.overallScore,
      compatibilityBreakdown: outfitBreakdown,
      explanation: `Curated for ${req.occasion} combining ${selected.map((s) => s.product.clothingType.toLowerCase()).join(', ')} in ${allColors.slice(0, 3).join(', ')}.${Number.isFinite(budgetCap) ? ` Total ₹${totalCost.toLocaleString('en-IN')} stays within your ₹${budgetCap.toLocaleString('en-IN')} budget.` : ''}`,
      colorHarmonyNote: `Color pairing balances ${allColors.slice(0, 3).join(' & ')} tones for cohesive contrast.`,
      isDemoData: selected.some((s) => s.product.isDemoData),
    });
  }

  return outfits;
}

export async function getReplacementAlternatives(params: {
  category: GarmentCategory;
  excludeIds: string[];
  occasion?: string;
  style?: string;
  maxPrice?: number;
  profile?: Partial<UserProfile>;
}): Promise<OutfitItemEntry[]> {
  const catalog = await getAllCatalogProducts();
  const excluded = new Set(params.excludeIds);
  const pool = catalog.filter(
    (p) =>
      p.category === params.category &&
      !excluded.has(p.id) &&
      p.availability !== 'Out of Stock' &&
      (typeof params.maxPrice !== 'number' || p.price <= params.maxPrice)
  );

  return pool
    .map((p) => {
      const breakdown = calculateCompatibilityScore(p, {
        occasion: params.occasion,
        style: params.style,
        budgetMax: params.maxPrice,
        profile: params.profile,
      });
      return toOutfitItem(p, breakdown.overallScore);
    })
    .sort((a, b) => b.compatibilityScore - a.compatibilityScore)
    .slice(0, 4);
}

export function generateWardrobeOutfits(params: {
  wardrobe: WardrobeItem[];
  occasion: string;
  style?: string;
  preferredColors?: string[];
  weather?: string;
  comfortPreference?: string;
  includeIds?: string[];
  excludeIds?: string[];
  profile?: Partial<UserProfile>;
}): WardrobeOutfitResponse {
  const excluded = new Set(params.excludeIds || []);
  const included = new Set(params.includeIds || []);
  const items = params.wardrobe.filter((w) => !excluded.has(w.id));

  if (items.length === 0) {
    return {
      outfits: [],
      noMatchMessage:
        'No suitable outfit found in your wardrobe for this occasion and style. Try changing your requirements or adding more clothes to your wardrobe.',
    };
  }

  const ctx: ScoringContext = {
    occasion: params.occasion,
    style: params.style,
    preferredColors: params.preferredColors,
    weather: params.weather,
    comfortPreference: params.comfortPreference,
    profile: params.profile,
  };

  const toScoringInput = (w: WardrobeItem): ScoringGarmentInput => ({
    id: w.id,
    name: w.name,
    category: w.category,
    clothingType: w.clothingType || w.name,
    style: w.style,
    colors: w.colors,
    occasions: inferGarmentOccasions(w),
    price: w.purchasePrice || 0,
    comfortTags: inferComfortTags(w),
    notes: w.notes,
  });

  const scoredItems = items.map((w) => {
    const input = toScoringInput(w);
    const breakdown = calculateCompatibilityScore(input, ctx);
    return { item: w, input, breakdown };
  });

  // Strict suitability check: reject garments whose occasion or style clashes with requested context
  const isSuitable = (entry: (typeof scoredItems)[number]): boolean => {
    const occOk = (entry.breakdown.occasionScore ?? 0) >= 50;
    const styleOk = !params.style || (entry.breakdown.styleScore ?? 0) >= 48;
    return occOk && styleOk;
  };

  const suitablePool = scoredItems
    .filter((entry) => isSuitable(entry) || included.has(entry.item.id))
    .sort((a, b) => {
      const aForced = included.has(a.item.id) ? 1 : 0;
      const bForced = included.has(b.item.id) ? 1 : 0;
      if (aForced !== bForced) return bForced - aForced;
      return b.breakdown.overallScore - a.breakdown.overallScore;
    });

  // If forced include items fail suitability completely and there are no genuinely suitable pieces, reject cleanly
  const genuinelySuitable = scoredItems.filter(isSuitable);
  if (genuinelySuitable.length === 0) {
    return {
      outfits: [],
      noMatchMessage:
        'No suitable outfit found in your wardrobe for this occasion and style. Try changing your requirements or adding more clothes to your wardrobe.',
    };
  }

  const byCat = (cat: GarmentCategory) =>
    suitablePool.filter((e) => e.item.category === cat);

  const tops = byCat('Top');
  const bottoms = byCat('Bottom');
  const dresses = byCat('Dress / Ethnic');
  const footwear = byCat('Footwear');
  const outerwear = byCat('Outerwear');
  const accessories = byCat('Accessory');

  const isEthnic = /wedding|festival|traditional/i.test(params.occasion) || /traditional|ethnic/i.test(params.style || '');
  const hasCorePair = (tops.length > 0 && bottoms.length > 0) || dresses.length > 0;

  let missingCategoryNotice: string | undefined;
  if (!hasCorePair) {
    if (tops.length > 0 && bottoms.length === 0) {
      missingCategoryNotice =
        footwear.length === 0
          ? 'You have a suitable top, but no matching bottom or footwear is available in your wardrobe.'
          : 'You have a suitable top, but no matching bottom is available in your wardrobe.';
    } else if (bottoms.length > 0 && tops.length === 0) {
      missingCategoryNotice =
        footwear.length === 0
          ? 'You have a suitable bottom, but no matching top or footwear is available in your wardrobe.'
          : 'You have a suitable bottom, but no matching top is available in your wardrobe.';
    }
    return {
      outfits: [],
      missingCategoryNotice,
      noMatchMessage:
        missingCategoryNotice ||
        'No suitable outfit found in your wardrobe for this occasion and style. Try changing your requirements or adding more clothes to your wardrobe.',
    };
  }

  if (footwear.length === 0) {
    missingCategoryNotice =
      tops.length > 0 && bottoms.length > 0
        ? 'You have a suitable top and bottom, but no matching footwear is available in your wardrobe.'
        : 'You have a suitable dress/ethnic piece, but no matching footwear is available in your wardrobe.';
  }

  const toEntry = (entry: (typeof scoredItems)[number]): OutfitItemEntry => ({
    productId: entry.item.id,
    name: entry.item.name,
    category: entry.item.category,
    brand: entry.item.brand || 'Personal Wardrobe',
    storeName: 'Your Digital Wardrobe',
    price: 0,
    currency: 'INR',
    imageUrl: entry.item.imageUrl || '',
    svgSilhouette: categoryFallbackSilhouette(entry.item.category),
    colors: entry.item.colors,
    compatibilityScore: entry.breakdown.overallScore,
    isFromWardrobe: true,
    isDemoData: false,
  });

  const outfits: GeneratedOutfit[] = [];
  const usedSignatures = new Set<string>();
  const usedCoreIds = new Set<string>();

  const pickDiverse = (
    pool: typeof suitablePool,
    idx: number,
    preferUnseen: boolean
  ): (typeof suitablePool)[number] | undefined => {
    if (pool.length === 0) return undefined;
    const forced = pool.find((p) => included.has(p.item.id));
    if (forced && idx === 0) return forced;
    if (preferUnseen) {
      const unseen = pool.filter((p) => !usedCoreIds.has(p.item.id));
      if (unseen.length > 0) return unseen[0];
    }
    return pool[idx % pool.length];
  };

  for (let v = 0; v < 3; v++) {
    const combo: Array<(typeof scoredItems)[number]> = [];

    const useDress =
      dresses.length > 0 &&
      (isEthnic || tops.length === 0 || bottoms.length === 0 || v === 2);

    if (useDress) {
      const dress = pickDiverse(dresses, v, v > 0);
      if (dress) combo.push(dress);
      const isSingleKurta = dress && /kurta/i.test(dress.item.name) && !/set|anarkali|saree|dress|jumpsuit/i.test(dress.item.name);
      if (isSingleKurta && bottoms.length > 0) {
        const b = pickDiverse(bottoms, v, v > 0);
        if (b) combo.push(b);
      }
    } else if (tops.length > 0 && bottoms.length > 0) {
      // Vary combination cleanly across Look 1, Look 2, Look 3
      const top = tops[v % tops.length];
      const bottomOffset = tops.length > 1 ? Math.floor(v / Math.max(1, tops.length)) + v : v;
      const bottom = bottoms[bottomOffset % bottoms.length];
      if (top) combo.push(top);
      if (bottom) combo.push(bottom);
    }

    if (combo.length === 0) continue;

    if (footwear.length > 0) {
      combo.push(footwear[v % footwear.length]);
    }

    if (outerwear.length > 0 && (params.weather?.toLowerCase().includes('cool') || /office|formal|interview/i.test(params.occasion))) {
      combo.push(outerwear[v % outerwear.length]);
    }

    if (accessories.length > 0) {
      combo.push(accessories[v % accessories.length]);
    }

    // Add forced included items if compatible and not duplicating category
    for (const reqId of included) {
      const reqEntry = suitablePool.find((e) => e.item.id === reqId);
      if (reqEntry && !combo.some((c) => c.item.id === reqId) && !combo.some((c) => c.item.category === reqEntry.item.category)) {
        combo.push(reqEntry);
      }
    }

    const signature = combo.map((c) => c.item.id).sort().join(',');
    if (usedSignatures.has(signature)) continue;

    const outfitBreakdown = calculateOutfitCompatibilityScore(
      combo.map((c) => c.input),
      ctx
    );

    // Reject if full outfit compatibility fails suitability threshold
    if ((outfitBreakdown.occasionScore ?? 0) < 50 || outfitBreakdown.overallScore < 52) {
      continue;
    }

    usedSignatures.add(signature);
    combo.forEach((c) => {
      if (c.item.category === 'Top' || c.item.category === 'Bottom' || c.item.category === 'Dress / Ethnic') {
        usedCoreIds.add(c.item.id);
      }
    });

    const colorList = Array.from(new Set(combo.flatMap((c) => c.item.colors)));
    outfits.push({
      id: `wardrobe-look-${Date.now()}-${v + 1}`,
      title: `${params.occasion} Closet Look ${outfits.length + 1}`,
      occasion: params.occasion,
      style: params.style || combo[0].item.style,
      items: combo.map(toEntry),
      totalCost: 0,
      currency: 'INR',
      compatibilityScore: outfitBreakdown.overallScore,
      compatibilityBreakdown: outfitBreakdown,
      explanation: `Styled exclusively from your saved Digital Wardrobe (${combo.map((c) => c.item.name).join(' + ')}). ${outfitBreakdown.explanation}`,
      colorHarmonyNote: `Combines ${colorList.join(', ')} tones from your wardrobe for ${params.occasion.toLowerCase()}.`,
      isDemoData: false,
    });
  }

  if (outfits.length === 0) {
    return {
      outfits: [],
      missingCategoryNotice,
      noMatchMessage:
        'No suitable outfit found in your wardrobe for this occasion and style. Try changing your requirements or adding more clothes to your wardrobe.',
    };
  }

  return {
    outfits,
    missingCategoryNotice,
  };
}
