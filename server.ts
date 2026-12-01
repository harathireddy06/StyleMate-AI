import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { requireAuth, AuthRequest } from './server/middleware/auth.ts';
import { rateLimit } from './server/middleware/rateLimit.ts';
import { getAllCatalogProducts, searchCatalogProducts } from './server/services/productCatalog.ts';
import {
  calculateCompatibilityScore,
  calculateOutfitCompatibilityScore,
  generateCatalogOutfits,
  generateWardrobeOutfits,
  getReplacementAlternatives,
  inferGarmentOccasions,
  type ScoringGarmentInput,
} from './server/services/recommendationEngine.ts';
import {
  analyzeFashionPhotoWithAI,
  chatWithFashionStylist,
  enhanceOutfitExplanation,
  isGeminiConfigured,
  streamChatWithFashionStylist,
  summarizeReviewsWithAI,
} from './server/services/geminiService.ts';
import { runVirtualTryOn } from './server/services/virtualTryOn.ts';
import type { GarmentCategory } from './src/types/stylemate.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Health & Capability Status (never exposes secret values)
  app.get('/api/health', (_req, res) => {
    const falConfigured = Boolean(process.env.FAL_KEY?.trim());
    res.json({
      status: 'ok',
      geminiConfigured: isGeminiConfigured(),
      falConfigured,
      tryOnReady: falConfigured,
      tryOnProvider: falConfigured ? 'fal.ai FASHN Try-On v1.6' : 'Not configured (FAL_KEY required)',
      liveStoreSources: false,
    });
  });

  // Product Discovery & Filtering
  app.get('/api/products', async (req, res) => {
    try {
      const q = req.query;
      const result = await searchCatalogProducts({
        query: typeof q.query === 'string' ? q.query : undefined,
        category: typeof q.category === 'string' ? (q.category as GarmentCategory | 'All') : undefined,
        clothingType: typeof q.clothingType === 'string' ? q.clothingType : undefined,
        color: typeof q.color === 'string' ? q.color : undefined,
        style: typeof q.style === 'string' ? q.style : undefined,
        occasion: typeof q.occasion === 'string' ? q.occasion : undefined,
        store: typeof q.store === 'string' ? q.store : undefined,
        minPrice: typeof q.minPrice === 'string' && q.minPrice ? Number(q.minPrice) : undefined,
        maxPrice: typeof q.maxPrice === 'string' && q.maxPrice ? Number(q.maxPrice) : undefined,
        sortBy:
          typeof q.sortBy === 'string'
            ? (q.sortBy as 'relevance' | 'price-asc' | 'price-desc' | 'rating')
            : 'relevance',
      });
      res.json(result);
    } catch (err) {
      console.error('Product search error:', err);
      res.status(500).json({ error: 'Unable to load product catalogue.' });
    }
  });

  // AI Outfit Generator / Budget Planner / Occasion Look
  app.post('/api/recommendations/outfits', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body || {};
      if (typeof body.occasion !== 'string' || !body.occasion.trim()) {
        res.status(400).json({ error: 'Occasion is required.' });
        return;
      }

      const budget = typeof body.budget === 'number' && body.budget > 0 ? body.budget : undefined;
      const outfits = await generateCatalogOutfits(
        {
          occasion: body.occasion.trim(),
          style: typeof body.style === 'string' ? body.style.trim() : undefined,
          preferredCategory: body.preferredCategory,
          colors: Array.isArray(body.colors) ? body.colors : undefined,
          budget,
          fitPreference: typeof body.fitPreference === 'string' ? body.fitPreference : undefined,
          comfortPreference: typeof body.comfortPreference === 'string' ? body.comfortPreference : undefined,
          weather: typeof body.weather === 'string' ? body.weather : undefined,
          requirements: typeof body.requirements === 'string' ? body.requirements : undefined,
          profile: body.profile,
          dislikedProductIds: Array.isArray(body.dislikedProductIds) ? body.dislikedProductIds : undefined,
        },
        2
      );

      if (outfits.length > 0 && isGeminiConfigured()) {
        const fastTimeout = <T,>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
          Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);

        const enhancedResults = await Promise.all(
          outfits.map((o) =>
            fastTimeout(enhanceOutfitExplanation(o, body.profile, body.weather), 2800, {
              explanation: o.explanation,
              isAiGenerated: false,
            })
          )
        );
        enhancedResults.forEach((item, i) => {
          outfits[i].explanation = item.explanation;
        });
      }

      res.json({ outfits, geminiEnhanced: isGeminiConfigured() });
    } catch (err) {
      console.error('Outfit generation error:', err);
      res.status(500).json({ error: 'Failed to generate outfit combinations.' });
    }
  });

  // Replace Individual Item in Outfit
  app.post('/api/recommendations/alternatives', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { category, excludeIds, occasion, style, maxPrice, profile } = req.body || {};
      if (!category) {
        res.status(400).json({ error: 'Item category is required.' });
        return;
      }
      const alternatives = await getReplacementAlternatives({
        category,
        excludeIds: Array.isArray(excludeIds) ? excludeIds : [],
        occasion,
        style,
        maxPrice: typeof maxPrice === 'number' ? maxPrice : undefined,
        profile,
      });
      res.json({ alternatives });
    } catch (err) {
      console.error('Alternatives error:', err);
      res.status(500).json({ error: 'Unable to fetch replacement alternatives.' });
    }
  });

  // Style My Existing Clothes
  app.post('/api/recommendations/wardrobe-outfits', requireAuth, (req: AuthRequest, res) => {
    try {
      const { wardrobe, occasion, style, preferredColors, weather, comfortPreference, includeIds, excludeIds, profile } = req.body || {};
      if (!Array.isArray(wardrobe) || wardrobe.length === 0) {
        res.status(400).json({ error: 'Add at least one item to your Digital Wardrobe first.' });
        return;
      }
      const result = generateWardrobeOutfits({
        wardrobe,
        occasion: typeof occasion === 'string' && occasion.trim() ? occasion.trim() : 'Casual outings',
        style: typeof style === 'string' && style.trim() ? style.trim() : undefined,
        preferredColors: Array.isArray(preferredColors) ? preferredColors : undefined,
        weather: typeof weather === 'string' ? weather : undefined,
        comfortPreference: typeof comfortPreference === 'string' ? comfortPreference : undefined,
        includeIds: Array.isArray(includeIds) ? includeIds : undefined,
        excludeIds: Array.isArray(excludeIds) ? excludeIds : undefined,
        profile,
      });
      res.json(result);
    } catch (err) {
      console.error('Wardrobe styling error:', err);
      res.status(500).json({ error: 'Unable to style wardrobe outfits.' });
    }
  });

  // Clothing Compatibility Score Engine (single item OR full outfit combination)
  app.post('/api/recommendations/compatibility', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        productId,
        wardrobeItem,
        customGarment,
        items,
        occasion,
        style,
        preferredColors,
        budgetMax,
        fitPreference,
        comfortPreference,
        weather,
        profile,
        weights,
      } = req.body || {};

      const allCatalog = await getAllCatalogProducts();
      const resolveGarment = (entry: Record<string, unknown>): ScoringGarmentInput | null => {
        if (typeof entry.productId === 'string' && entry.productId.trim()) {
          const found = allCatalog.find((p) => p.id === entry.productId);
          return found || null;
        }
        const source = (entry.wardrobeItem || entry.customGarment || entry) as Record<string, unknown>;
        if (!source || typeof source.name !== 'string' || !source.name.trim()) return null;

        const category = typeof source.category === 'string' ? (source.category as GarmentCategory) : undefined;
        const clothingType = typeof source.clothingType === 'string' ? source.clothingType : undefined;
        const itemStyle = typeof source.style === 'string' ? source.style : undefined;
        const notes = typeof source.notes === 'string' ? source.notes : undefined;
        const explicitOccasions = Array.isArray(source.occasions)
          ? source.occasions.filter((o): o is string => typeof o === 'string' && o.trim().length > 0)
          : [];

        return {
          name: source.name.trim(),
          category,
          clothingType,
          style: itemStyle,
          colors: Array.isArray(source.colors)
            ? source.colors.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
            : undefined,
          occasions: explicitOccasions.length > 0 ? explicitOccasions : inferGarmentOccasions({ name: source.name, category, clothingType, style: itemStyle, notes }),
          price: typeof source.price === 'number' ? source.price : typeof source.purchasePrice === 'number' ? source.purchasePrice : undefined,
          fit: typeof source.fit === 'string' && source.fit.trim() ? source.fit.trim() : undefined,
          comfortTags: Array.isArray(source.comfortTags) ? source.comfortTags : undefined,
          notes,
          sizeChart: source.sizeChart as ScoringGarmentInput['sizeChart'],
        };
      };

      const ctx = {
        occasion: typeof occasion === 'string' && occasion.trim() ? occasion.trim() : undefined,
        style: typeof style === 'string' && style.trim() ? style.trim() : undefined,
        preferredColors: Array.isArray(preferredColors) ? preferredColors : undefined,
        budgetMax: typeof budgetMax === 'number' ? budgetMax : undefined,
        fitPreference: typeof fitPreference === 'string' ? fitPreference : undefined,
        comfortPreference: typeof comfortPreference === 'string' ? comfortPreference : undefined,
        weather: typeof weather === 'string' ? weather : undefined,
        profile,
        weights,
      };

      if (Array.isArray(items) && items.length > 0) {
        const resolved = items
          .map((item) => (item && typeof item === 'object' ? resolveGarment(item as Record<string, unknown>) : null))
          .filter((x): x is ScoringGarmentInput => Boolean(x));

        if (resolved.length === 0) {
          res.status(400).json({ error: 'Select valid garments for the outfit combination.' });
          return;
        }
        const breakdown = calculateOutfitCompatibilityScore(resolved, ctx);
        const label = resolved.map((r) => r.name).join(' + ');
        res.json({ productName: label, breakdown });
        return;
      }

      const targetProduct = resolveGarment({ productId, wardrobeItem, customGarment });
      if (!targetProduct) {
        res.status(400).json({ error: 'Select a valid product or enter garment details.' });
        return;
      }

      const breakdown = calculateCompatibilityScore(targetProduct, ctx);
      res.json({ productName: targetProduct.name, breakdown });
    } catch (err) {
      console.error('Compatibility score error:', err);
      res.status(500).json({ error: 'Failed to calculate compatibility score.' });
    }
  });

  // AI Fashion Chatbot (Streaming SSE for immediate reply)
  app.post('/api/ai/chat/stream', requireAuth, rateLimit(30, 60_000), async (req: AuthRequest, res) => {
    const { message, history, profile, wardrobe } = req.body || {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ error: 'Please enter a styling question.' });
      return;
    }
    if (message.length > 2000) {
      res.status(400).json({ error: 'Message exceeds 2,000 characters.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (!closed && !res.writableEnded) {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
      }
    };

    try {
      const result = await streamChatWithFashionStylist({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        profile,
        wardrobe: Array.isArray(wardrobe) ? wardrobe : [],
        onMeta: (meta) => {
          sendEvent({ type: 'meta', ...meta });
        },
        onChunk: (text) => {
          sendEvent({ type: 'delta', text });
        },
      });
      sendEvent({ type: 'done', ...result });
    } catch (err: unknown) {
      console.error('Chat stream error:', err);
      sendEvent({
        type: 'error',
        error: err instanceof Error ? err.message : 'Fashion chatbot failed to respond.',
      });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // AI Fashion Chatbot (JSON fallback)
  app.post('/api/ai/chat', requireAuth, rateLimit(25, 60_000), async (req: AuthRequest, res) => {
    try {
      const { message, history, profile, wardrobe } = req.body || {};
      if (typeof message !== 'string' || !message.trim()) {
        res.status(400).json({ error: 'Please enter a styling question.' });
        return;
      }
      if (message.length > 2000) {
        res.status(400).json({ error: 'Message exceeds 2,000 characters.' });
        return;
      }
      const result = await chatWithFashionStylist({
        message: message.trim(),
        history: Array.isArray(history) ? history : [],
        profile,
        wardrobe: Array.isArray(wardrobe) ? wardrobe : [],
      });
      res.json(result);
    } catch (err: unknown) {
      console.error('Chat error:', err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Fashion chatbot failed to respond.',
      });
    }
  });

  // Customer Review Summarizer
  app.post('/api/ai/summarize-reviews', requireAuth, rateLimit(15, 60_000), async (req: AuthRequest, res) => {
    try {
      const { productName, reviewsText } = req.body || {};
      if (typeof reviewsText !== 'string' || reviewsText.trim().length < 20) {
        res.status(400).json({ error: 'Please provide at least 20 characters of customer review text.' });
        return;
      }
      const summary = await summarizeReviewsWithAI({
        productName: typeof productName === 'string' && productName.trim() ? productName.trim() : 'Selected Garment',
        reviewsText: reviewsText.slice(0, 12000),
      });
      res.json({ summary });
    } catch (err: unknown) {
      console.error('Review summarizer error:', err);
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Review summarization failed.',
      });
    }
  });

  // Consented Photo Analysis (non-diagnostic visual styling notes)
  app.post('/api/ai/photo-analysis', requireAuth, rateLimit(12, 60_000), async (req: AuthRequest, res) => {
    try {
      const { imageDataUrl, mode, consentConfirmed } = req.body || {};
      if (!consentConfirmed) {
        res.status(400).json({ error: 'Explicit consent is required before analyzing your photograph.' });
        return;
      }
      if (typeof imageDataUrl !== 'string') {
        res.status(400).json({ error: 'Image data is required.' });
        return;
      }
      const match = imageDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/i);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
        return;
      }
      const result = await analyzeFashionPhotoWithAI({
        mimeType: match[1],
        imageBase64: match[2],
        mode: mode === 'color' ? 'color' : 'proportion',
      });
      res.json(result);
    } catch (err) {
      console.error('Photo analysis error:', err);
      res.status(500).json({ error: 'Unable to process photograph.' });
    }
  });

  // Virtual Try-On (fal.ai FASHN v1.6 + Gemini Vision Style Assessment fallback)
  app.post('/api/try-on', requireAuth, rateLimit(8, 60_000), async (req: AuthRequest, res) => {
    try {
      const {
        personImageDataUrl,
        garmentImageDataUrl,
        garmentName,
        garmentCategory,
        tryOnMode,
        garmentPhotoType,
        consentConfirmed,
      } = req.body || {};

      if (!['tops', 'bottoms', 'one-pieces'].includes(garmentCategory)) {
        res.status(400).json({ error: 'Unsupported garment category. Choose tops, bottoms, or one-pieces.' });
        return;
      }

      if (typeof personImageDataUrl !== 'string' || !personImageDataUrl.trim()) {
        res.status(400).json({ error: 'Your uploaded photo is missing.' });
        return;
      }

      if (typeof garmentImageDataUrl !== 'string' || !garmentImageDataUrl.trim()) {
        res.status(400).json({ error: 'Selected or uploaded garment image is missing.' });
        return;
      }

      const result = await runVirtualTryOn({
        personImageDataUrl: personImageDataUrl.trim(),
        garmentImageDataUrl: garmentImageDataUrl.trim(),
        garmentName: String(garmentName || 'Selected Garment').slice(0, 140),
        garmentCategory,
        tryOnMode,
        garmentPhotoType,
        consentConfirmed: Boolean(consentConfirmed),
      });

      res.json(result);
    } catch (err) {
      console.error('Try-on error:', err);
      res.status(500).json({ error: 'Virtual try-on failed unexpectedly.' });
    }
  });

  // Vite / Static Frontend Serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`StyleMate AI server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
