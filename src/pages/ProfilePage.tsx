import React, { useState } from 'react';
import { Check, ExternalLink } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const ProfilePage: React.FC = () => {
  const { profile, saveProfile, savedProducts } = useAuth();
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [genderPreference, setGenderPreference] = useState(profile?.genderPreference || '');
  const [preferredStyles, setPreferredStyles] = useState((profile?.preferredStyles || []).join(', '));
  const [preferredColors, setPreferredColors] = useState((profile?.preferredColors || []).join(', '));
  const [dislikedStyles, setDislikedStyles] = useState((profile?.dislikedStyles || []).join(', '));
  const [preferredFits, setPreferredFits] = useState((profile?.preferredFits || []).join(', '));
  const [comfortPreferences, setComfortPreferences] = useState((profile?.comfortPreferences || []).join(', '));
  const [preferredBrands, setPreferredBrands] = useState((profile?.preferredBrands || []).join(', '));
  const [budgetMin, setBudgetMin] = useState(String(profile?.budgetMin ?? 500));
  const [budgetMax, setBudgetMax] = useState(String(profile?.budgetMax ?? 5000));

  const [sizeTop, setSizeTop] = useState(profile?.clothingSizes?.top || '');
  const [sizeBottom, setSizeBottom] = useState(profile?.clothingSizes?.bottom || '');
  const [sizeFootwear, setSizeFootwear] = useState(profile?.clothingSizes?.footwear || '');

  const [heightCm, setHeightCm] = useState(profile?.measurements?.heightCm ? String(profile.measurements.heightCm) : '');
  const [chestCm, setChestCm] = useState(profile?.measurements?.chestCm ? String(profile.measurements.chestCm) : '');
  const [waistCm, setWaistCm] = useState(profile?.measurements?.waistCm ? String(profile.measurements.waistCm) : '');
  const [hipCm, setHipCm] = useState(profile?.measurements?.hipCm ? String(profile.measurements.hipCm) : '');

  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const parseCsv = (val: string, limit = 15) =>
    val.split(',').map((s) => s.trim()).filter(Boolean).slice(0, limit);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) {
      setError('Display name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    setSavedNotice(false);
    try {
      await saveProfile({
        displayName: displayName.trim(),
        genderPreference: genderPreference.trim() || undefined,
        preferredStyles: parseCsv(preferredStyles, 15),
        preferredColors: parseCsv(preferredColors, 15),
        dislikedStyles: parseCsv(dislikedStyles, 15),
        preferredFits: parseCsv(preferredFits, 10),
        comfortPreferences: parseCsv(comfortPreferences, 10),
        preferredBrands: parseCsv(preferredBrands, 20),
        budgetMin: Number(budgetMin) || 0,
        budgetMax: Number(budgetMax) || 5000,
        clothingSizes: {
          top: sizeTop.trim() || undefined,
          bottom: sizeBottom.trim() || undefined,
          footwear: sizeFootwear.trim() || undefined,
        },
        measurements: {
          heightCm: heightCm ? Number(heightCm) : undefined,
          chestCm: chestCm ? Number(chestCm) : undefined,
          waistCm: waistCm ? Number(waistCm) : undefined,
          hipCm: hipCm ? Number(hipCm) : undefined,
        },
      });
      setSavedNotice(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Personal Style & Preferences</p>
        <h1 className="font-editorial text-3xl font-semibold">My Profile</h1>
        <p className="text-sm text-[#5C5852]">
          Review and refine your fashion preferences, sizes, optional measurements, and saved items.
        </p>
      </div>

      <form onSubmit={handleSave} className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Display Name *</label>
            <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Account Email</label>
            <input type="text" value={profile?.email || ''} disabled className="w-full px-3 py-2 text-sm bg-[#F3F1ED] border border-[#E5E0D8] rounded-lg text-[#6B665E]" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Section Preference</label>
            <select value={genderPreference} onChange={(e) => setGenderPreference(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
              <option value="">Open / All Sections</option>
              <option value="Womenswear">Womenswear</option>
              <option value="Menswear">Menswear</option>
              <option value="Gender-Neutral / Unisex">Gender-Neutral / Unisex</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Styles (comma-separated)</label>
            <input type="text" value={preferredStyles} onChange={(e) => setPreferredStyles(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Colors (comma-separated)</label>
            <input type="text" value={preferredColors} onChange={(e) => setPreferredColors(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Fits</label>
            <input type="text" value={preferredFits} onChange={(e) => setPreferredFits(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Comfort Preferences</label>
            <input type="text" value={comfortPreferences} onChange={(e) => setComfortPreferences(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Preferred Brands</label>
            <input type="text" value={preferredBrands} onChange={(e) => setPreferredBrands(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Disliked Styles</label>
            <input type="text" value={dislikedStyles} onChange={(e) => setDislikedStyles(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-[#E5E0D8]">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Budget Min (₹)</label>
            <input type="number" value={budgetMin} onChange={(e) => setBudgetMin(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Budget Max (₹)</label>
            <input type="number" value={budgetMax} onChange={(e) => setBudgetMax(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Top Size</label>
            <input type="text" value={sizeTop} onChange={(e) => setSizeTop(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Bottom Size</label>
            <input type="text" value={sizeBottom} onChange={(e) => setSizeBottom(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[#3D3A36]">Footwear Size</label>
            <input type="text" value={sizeFootwear} onChange={(e) => setSizeFootwear(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
          </div>
        </div>

        <div className="space-y-2 pt-2 border-t border-[#E5E0D8]">
          <div className="text-xs font-medium text-[#3D3A36]">Optional Body Measurements (cm)</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input type="number" value={heightCm} onChange={(e) => setHeightCm(e.target.value)} placeholder="Height (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
            <input type="number" value={chestCm} onChange={(e) => setChestCm(e.target.value)} placeholder="Chest (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
            <input type="number" value={waistCm} onChange={(e) => setWaistCm(e.target.value)} placeholder="Waist (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
            <input type="number" value={hipCm} onChange={(e) => setHipCm(e.target.value)} placeholder="Hip (cm)" className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
        )}

        <div className="flex items-center justify-between gap-4 pt-2">
          {savedNotice ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
              <Check className="w-4 h-4" />
              Profile saved permanently to your account.
            </span>
          ) : (
            <span className="text-xs text-[#6B665E]">Changes immediately personalize all 10 features.</span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="px-6 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </div>
      </form>

      {/* Saved Products */}
      <div className="space-y-4">
        <h2 className="font-editorial text-2xl font-semibold">Saved Products ({savedProducts.length})</h2>
        {savedProducts.length === 0 ? (
          <p className="text-sm text-[#5C5852]">Products you bookmark in Discover Products appear here.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {savedProducts.map((sp) => (
              <div key={sp.id} className="bg-white border border-[#E5E0D8] rounded-xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold truncate">{sp.name}</div>
                  <div className="text-xs text-[#5C5852]">
                    {sp.storeName} · <span className="font-mono-num">₹{sp.price.toLocaleString('en-IN')}</span>
                  </div>
                </div>
                {sp.productUrl && (
                  <a
                    href={sp.productUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 text-[#6E5A44] hover:text-[#141413]"
                    aria-label="Open product store"
                  >
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
