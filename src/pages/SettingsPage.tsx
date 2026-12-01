import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldCheck, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface HealthStatus {
  geminiConfigured: boolean;
  falConfigured: boolean;
  liveStoreSources: boolean;
}

export const SettingsPage: React.FC = () => {
  const { profile, saveProfile, removeAllUserData, logout } = useAuth();
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => r.json())
      .then((data) => setHealth(data))
      .catch(() => {});
  }, []);

  const handleToggleConsent = async () => {
    try {
      await saveProfile({ photoConsent: !profile?.photoConsent });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update privacy preference.');
    }
  };

  const handleDeleteAll = async () => {
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Please type DELETE to confirm permanent removal.');
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await removeAllUserData();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete all user data.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-8 max-w-3xl">
      <div className="space-y-1">
        <p className="text-xs font-medium text-[#6E5A44]">Account Privacy & Integrations</p>
        <h1 className="font-editorial text-3xl font-semibold">Settings</h1>
        <p className="text-sm text-[#5C5852]">
          Manage photo processing consent, inspect active AI & shopping integrations, or permanently remove your personal data.
        </p>
      </div>

      {/* Integration Transparency */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-[#141413]">Connected Services Overview</h2>
        <div className="divide-y divide-[#E5E0D8] text-sm">
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">Gemini AI Styling & Review Analysis</div>
              <div className="text-xs text-[#5C5852]">Powers AI Fashion Chatbot, Review Summarizer, and outfit explanations.</div>
            </div>
            <span className="text-xs font-mono-num text-[#3D3A36]">
              {health ? (health.geminiConfigured ? 'Connected' : 'Demo Mode') : 'Checking...'}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">fal.ai Virtual Try-On Pipeline</div>
              <div className="text-xs text-[#5C5852]">Renders consented garment try-on visual approximations.</div>
            </div>
            <span className="text-xs font-mono-num text-[#3D3A36]">
              {health ? (health.falConfigured ? 'Connected' : 'Requires FAL_KEY Secret') : 'Checking...'}
            </span>
          </div>
          <div className="py-3 flex items-center justify-between gap-4">
            <div>
              <div className="font-medium">Store Product Catalogues</div>
              <div className="text-xs text-[#5C5852]">Modular store adapters for product discovery and budget planning.</div>
            </div>
            <span className="text-xs font-mono-num text-[#3D3A36]">
              {health?.liveStoreSources ? 'Live Feeds Active' : 'Sample Catalogue Mode'}
            </span>
          </div>
        </div>
      </div>

      {/* Privacy & Photo Consent */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-[#141413]">
          <ShieldCheck className="w-5 h-5 text-[#6E5A44]" />
          <span>Photo Privacy & Consent</span>
        </div>
        <p className="text-xs text-[#5C5852] leading-relaxed">
          StyleMate AI never uses your personal photographs for AI model training and never stores uploaded try-on photos without explicit consent.
        </p>
        <label className="flex items-center justify-between gap-4 p-4 rounded-lg bg-[#FAF9F6] border border-[#E5E0D8] cursor-pointer">
          <span className="text-xs font-medium text-[#141413]">
            Allow consented photo analysis in Onboarding & Personal Color Analysis
          </span>
          <input
            type="checkbox"
            checked={Boolean(profile?.photoConsent)}
            onChange={handleToggleConsent}
          />
        </label>
      </div>

      {/* Remove My Data */}
      <div className="bg-white border border-[#F5C2C2] rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2 text-base font-semibold text-[#991B1B]">
          <AlertTriangle className="w-5 h-5" />
          <span>Remove My Data</span>
        </div>
        <p className="text-xs text-[#3D3A36] leading-relaxed">
          Requesting permanent deletion immediately erases all of the following records from your account:
        </p>
        <ul className="text-xs text-[#5C5852] space-y-1 pl-4 list-disc">
          <li>Style profile, clothing sizes, and optional body measurements</li>
          <li>Color palette and photo analysis records</li>
          <li>All Digital Wardrobe items and uploaded garment photos</li>
          <li>Saved outfits, saved products, and recommendation feedback</li>
          <li>AI Fashion Chatbot history, review summaries, and saved virtual try-on previews</li>
        </ul>

        {error && (
          <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
        )}

        {!confirmOpen ? (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 bg-[#991B1B] text-white text-xs font-medium rounded-lg hover:bg-[#7F1D1D] cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Remove My Data</span>
            </button>
            <button
              type="button"
              onClick={logout}
              className="px-4 py-2 border border-[#D9D3C9] text-xs font-medium rounded-lg text-[#3D3A36] cursor-pointer"
            >
              Logout
            </button>
          </div>
        ) : (
          <div className="p-4 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] space-y-3">
            <div className="text-xs font-semibold text-[#991B1B]">
              Confirm permanent deletion: this action cannot be undone.
            </div>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type DELETE to confirm"
              className="w-full px-3 py-2 text-sm bg-white border border-[#F5C2C2] rounded-lg"
            />
            <div className="flex items-center gap-3">
              <button
                type="button"
                disabled={deleting}
                onClick={handleDeleteAll}
                className="px-4 py-2 bg-[#991B1B] text-white text-xs font-medium rounded-lg disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting All Records...' : 'Permanently Delete Everything'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmOpen(false);
                  setConfirmText('');
                }}
                className="px-4 py-2 bg-white border border-[#D9D3C9] text-xs font-medium rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
