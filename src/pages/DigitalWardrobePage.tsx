import React, { useState } from 'react';
import { Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { GarmentVisual } from '../components/GarmentVisual';
import { compressImageToDataUrl } from '../lib/imageUtils';
import type { GarmentCategory, WardrobeItem } from '../types/stylemate';

const CATEGORIES: GarmentCategory[] = ['Top', 'Bottom', 'Dress / Ethnic', 'Outerwear', 'Footwear', 'Accessory'];
const STYLES = ['Casual', 'Minimalist', 'Formal', 'Traditional', 'Streetwear', 'Smart Casual'];

export const DigitalWardrobePage: React.FC = () => {
  const { wardrobe, addWardrobeItem, updateWardrobeItem, deleteWardrobeItem } = useAuth();
  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [filterColor, setFilterColor] = useState('All');
  const [filterStyle, setFilterStyle] = useState('All');

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [category, setCategory] = useState<GarmentCategory>('Top');
  const [clothingType, setClothingType] = useState('');
  const [colorsText, setColorsText] = useState('');
  const [style, setStyle] = useState('Casual');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [purchaseSource, setPurchaseSource] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCategory('Top');
    setClothingType('');
    setColorsText('');
    setStyle('Casual');
    setBrand('');
    setSize('');
    setPurchasePrice('');
    setPurchaseSource('');
    setImageUrl('');
    setNotes('');
    setError(null);
  };

  const handleEdit = (item: WardrobeItem) => {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setClothingType(item.clothingType || '');
    setColorsText(item.colors.join(', '));
    setStyle(item.style);
    setBrand(item.brand || '');
    setSize(item.size || '');
    setPurchasePrice(item.purchasePrice ? String(item.purchasePrice) : '');
    setPurchaseSource(item.purchaseSource || '');
    setImageUrl(item.imageUrl || '');
    setNotes(item.notes || '');
    setShowForm(true);
    setError(null);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 520, 0.72);
      setImageUrl(dataUrl);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Item name is required.');
      return;
    }
    const colors = colorsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 5);
    if (colors.length === 0) {
      setError('Please enter at least one color (e.g., Black, Cream).');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        category,
        clothingType: clothingType.trim() || undefined,
        colors,
        style,
        brand: brand.trim() || undefined,
        size: size.trim() || undefined,
        purchasePrice: purchasePrice ? Number(purchasePrice) : undefined,
        purchaseSource: purchaseSource.trim() || undefined,
        imageUrl: imageUrl || undefined,
        notes: notes.trim() || undefined,
      };

      if (editingId) {
        await updateWardrobeItem(editingId, payload);
      } else {
        await addWardrobeItem(payload);
      }
      resetForm();
      setShowForm(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save item.');
    } finally {
      setSaving(false);
    }
  };

  const allColors = Array.from(new Set(wardrobe.flatMap((w) => w.colors)));
  const filtered = wardrobe.filter((item) => {
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      item.name.toLowerCase().includes(q) ||
      (item.brand || '').toLowerCase().includes(q) ||
      (item.clothingType || '').toLowerCase().includes(q);
    const matchesCat = filterCategory === 'All' || item.category === filterCategory;
    const matchesColor = filterColor === 'All' || item.colors.includes(filterColor);
    const matchesStyle = filterStyle === 'All' || item.style === filterStyle;
    return matchesQuery && matchesCat && matchesColor && matchesStyle;
  });

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#6E5A44]">Feature 03 · Persistent Personal Closet</p>
          <h1 className="font-editorial text-3xl font-semibold">Digital Wardrobe</h1>
          <p className="text-sm text-[#5C5852]">
            Organize garments you already own so StyleMate AI can build zero-purchase outfits for any occasion.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            resetForm();
            setShowForm((s) => !s);
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{showForm ? 'Close Form' : 'Add Clothing Item'}</span>
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSubmit} className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-5">
          <h2 className="text-base font-semibold text-[#141413]">
            {editingId ? 'Edit Wardrobe Item' : 'Add Item to Digital Wardrobe'}
          </h2>

          {error && (
            <div className="p-3 rounded-lg bg-[#FDF2F2] border border-[#F5C2C2] text-xs text-[#991B1B]">{error}</div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Item Name *</label>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Tailored Black Trousers" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Category *</label>
              <select value={category} onChange={(e) => setCategory(e.target.value as GarmentCategory)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Clothing Type</label>
              <input type="text" value={clothingType} onChange={(e) => setClothingType(e.target.value)} placeholder="e.g., Kurta, Chinos, Blazer" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Colors (comma-separated) *</label>
              <input type="text" value={colorsText} onChange={(e) => setColorsText(e.target.value)} placeholder="Black, Charcoal" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Style *</label>
              <select value={style} onChange={(e) => setStyle(e.target.value)} className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
                {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Brand</label>
              <input type="text" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Size</label>
              <input type="text" value={size} onChange={(e) => setSize(e.target.value)} placeholder="e.g., M, 32, UK 8" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Purchase Price (₹, optional)</label>
              <input type="number" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} placeholder="e.g., 1499" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg font-mono-num" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Purchase Store / Note</label>
              <input type="text" value={purchaseSource} onChange={(e) => setPurchaseSource(e.target.value)} placeholder="e.g., Local boutique" className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg" />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-[#3D3A36]">Garment Photograph</label>
              <label className="flex items-center justify-center gap-2 px-3 py-2 bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg text-xs font-medium cursor-pointer hover:border-[#141413]">
                <Upload className="w-3.5 h-3.5" />
                <span>{imageUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
              </label>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setShowForm(false);
              }}
              className="px-4 py-2 text-xs font-medium border border-[#D9D3C9] rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : editingId ? 'Update Item' : 'Save to Wardrobe'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-[#E5E0D8] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#6B665E] absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items or brands..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg"
          />
        </div>
        <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filterColor} onChange={(e) => setFilterColor(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Colors</option>
          {allColors.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filterStyle} onChange={(e) => setFilterStyle(e.target.value)} className="px-3 py-2 text-sm bg-[#FAF9F6] border border-[#D9D3C9] rounded-lg">
          <option value="All">All Styles</option>
          {STYLES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>

      {/* Wardrobe Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E5E0D8] rounded-xl p-10 text-center space-y-3">
          <p className="text-sm text-[#5C5852]">
            {wardrobe.length === 0
              ? 'Your Digital Wardrobe is currently empty. Add tops, trousers, kurtas, or footwear you own to start styling.'
              : 'No wardrobe items match your current search filters.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filtered.map((item) => (
            <div key={item.id} className="bg-white border border-[#E5E0D8] rounded-xl overflow-hidden flex flex-col justify-between group">
              <div>
                <GarmentVisual
                  imageUrl={item.imageUrl}
                  svgSilhouette={
                    item.category === 'Bottom'
                      ? 'trousers'
                      : item.category === 'Footwear'
                        ? 'loafer'
                        : item.category === 'Outerwear'
                          ? 'jacket'
                          : item.category === 'Dress / Ethnic'
                            ? 'dress'
                            : item.category === 'Accessory'
                              ? 'bag'
                              : 'shirt'
                  }
                  name={item.name}
                  colors={item.colors}
                  className="w-full h-44"
                />
                <div className="p-4 space-y-1">
                  <div className="text-xs text-[#6B665E]">
                    {item.category} · {item.style}
                  </div>
                  <h3 className="text-sm font-semibold text-[#141413]">{item.name}</h3>
                  <div className="text-xs text-[#5C5852]">
                    {item.colors.join(', ')}
                    {item.brand ? ` · ${item.brand}` : ''}
                    {item.size ? ` · Size ${item.size}` : ''}
                  </div>
                </div>
              </div>

              <div className="px-4 py-3 border-t border-[#E5E0D8] flex items-center justify-between text-xs">
                <span className="font-mono-num text-[#6B665E]">
                  {item.purchasePrice ? `₹${item.purchasePrice.toLocaleString('en-IN')}` : 'Owned'}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleEdit(item)}
                    className="inline-flex items-center gap-1 text-[#5C5852] hover:text-[#141413] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteWardrobeItem(item.id)}
                    className="inline-flex items-center gap-1 text-[#991B1B] hover:opacity-80 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
