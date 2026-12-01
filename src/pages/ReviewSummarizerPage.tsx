import React, { useEffect, useState } from 'react';
import { AlertTriangle, Bookmark, Check, ThumbsDown, ThumbsUp } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/apiClient';
import type { CatalogProduct, ReviewSummaryResult } from '../types/stylemate';

export const ReviewSummarizerPage: React.FC = () => {
  const { reviewSummaries, saveReviewSummary } = useAuth();
  const [productsWithReviews, setProductsWithReviews] = useState<CatalogProduct[]>([]);
  const [productName, setProductName] = useState('');
  const [reviewsText, setReviewsText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReviewSummaryResult | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    apiFetch<{ products: CatalogProduct[] }>('/api/products')
      .then((res) => {
        const list = res.products.filter((p) => p.sampleReviews && p.sampleReviews.length > 0);
        setProductsWithReviews(list);
      })
      .catch(() => {});
  }, []);

  const handleLoadSample = (productId: string) => {
    const found = productsWithReviews.find((p) => p.id === productId);
    if (!found || !found.sampleReviews) return;
    setProductName(`${found.name} (Sample Reviews)`);
    setReviewsText(found.sampleReviews.map((r, i) => `Review ${i + 1}: ${r}`).join('\n'));
    setResult(null);
    setSaved(false);
  };

  const handleSummarize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reviewsText.trim().length < 20) {
      setError('Please paste at least 20 characters of customer review text to analyze.');
      return;
    }
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const res = await apiFetch<{ summary: ReviewSummaryResult }>('/api/ai/summarize-reviews', {
        method: 'POST',
        body: JSON.stringify({
          productName: productName.trim() || 'Pasted Product Reviews',
          reviewsText,
        }),
      });
      setResult(res.summary);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to summarize reviews.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!result) return;
    try {
      await saveReviewSummary(result);
      setSaved(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save summary.');
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Feature 10 · Fact-Grounded Review Analysis</p>
        <h1 className="font-editorial text-3xl font-semibold">Customer Review Summarizer</h1>
        <p className="text-sm text-[#5C5852]">
          Paste real customer reviews—or load clearly labelled sample reviews—to extract fabric quality, comfort, sizing consistency, and fit warnings without fabricated claims.
        </p>
      </div>

      <form onSubmit={handleSummarize} className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
        {productsWithReviews.length > 0 && (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">
              Load Demonstration Product Reviews (Optional)
            </label>
            <select
              defaultValue=""
              onChange={(e) => handleLoadSample(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
            >
              <option value="" disabled>
                Choose a sample catalogue product to load its demonstration reviews...
              </option>
              {productsWithReviews.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.brand} · Sample Reviews)
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#3D3A36]">Product Name</label>
          <input
            type="text"
            value={productName}
            onChange={(e) => setProductName(e.target.value)}
            placeholder="e.g., Linen Relaxed Shirt"
            className="w-full px-3.5 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-medium text-[#3D3A36]">Customer Reviews Text *</label>
          <textarea
            rows={6}
            value={reviewsText}
            onChange={(e) => setReviewsText(e.target.value)}
            placeholder="Paste customer reviews from the retailer page here..."
            className="w-full px-3.5 py-2.5 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
        >
          {loading ? 'Analyzing Reviews...' : 'Summarize Customer Reviews'}
        </button>
      </form>

      {result && (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E0D8]">
            <div>
              <div className="text-xs text-[#6E5A44]">Sentiment: {result.sentiment}</div>
              <h2 className="font-editorial text-2xl font-semibold mt-0.5">{result.productName}</h2>
            </div>
            <button
              type="button"
              disabled={saved}
              onClick={handleSave}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg disabled:opacity-60 cursor-pointer"
            >
              {saved ? <Check className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{saved ? 'Saved to Profile' : 'Save Summary'}</span>
            </button>
          </div>

          <p className="text-sm text-[#3D3A36] leading-relaxed">{result.summary}</p>

          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#D9D3C9] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#6E5A44] shrink-0 mt-0.5" />
            <div className="text-xs text-[#3D3A36]">
              <strong className="font-semibold">Sizing & Fit Note:</strong> {result.sizingWarning}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#166534]">
                <ThumbsUp className="w-3.5 h-3.5" />
                <span>Common Positive Feedback</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#3D3A36]">
                {result.pros.map((p, i) => <li key={i}>• {p}</li>)}
              </ul>
            </div>

            <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#991B1B]">
                <ThumbsDown className="w-3.5 h-3.5" />
                <span>Common Complaints</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#3D3A36]">
                {result.cons.length > 0 ? result.cons.map((c, i) => <li key={i}>• {c}</li>) : <li>• No major complaints mentioned.</li>}
              </ul>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-2 border-t border-[#E5E0D8]">
            {Object.entries(result.observations).map(([key, val]) => (
              <div key={key} className="p-3 bg-[#FAF9F6] rounded-lg border border-[#E5E0D8] space-y-1">
                <div className="text-[11px] font-semibold text-[#6E5A44] capitalize">
                  {key.replace(/([A-Z])/g, ' $1')}
                </div>
                <div className="text-xs text-[#3D3A36]">{val}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {reviewSummaries.length > 0 && (
        <div className="pt-4 border-t border-[#E5E0D8] space-y-3">
          <h2 className="font-editorial text-2xl font-semibold">Saved Review Summaries ({reviewSummaries.length})</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {reviewSummaries.map((rs) => (
              <div key={rs.id} className="bg-white border border-[#E5E0D8] rounded-xl p-4 space-y-1.5">
                <div className="text-xs text-[#6E5A44]">{rs.sentiment}</div>
                <div className="text-sm font-semibold">{rs.productName}</div>
                <p className="text-xs text-[#5C5852] line-clamp-3">{rs.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
