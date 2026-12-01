export type AppPage =
  | 'landing'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'outfit-generator'
  | 'virtual-try-on'
  | 'digital-wardrobe'
  | 'style-existing'
  | 'compatibility-score'
  | 'color-analysis'
  | 'fashion-chatbot'
  | 'budget-planner'
  | 'occasion-look'
  | 'review-summarizer'
  | 'discover-products'
  | 'profile'
  | 'settings';

export type GarmentCategory =
  | 'Top'
  | 'Bottom'
  | 'Dress / Ethnic'
  | 'Outerwear'
  | 'Footwear'
  | 'Accessory';

export interface ClothingSizes {
  top?: string;
  bottom?: string;
  footwear?: string;
  ethnic?: string;
}

export interface BodyMeasurements {
  heightCm?: number;
  chestCm?: number;
  waistCm?: number;
  hipCm?: number;
  shoulderCm?: number;
  inseamCm?: number;
}

export interface ColorProfile {
  season: string;
  undertone: 'Warm' | 'Cool' | 'Neutral';
  contrast: 'High' | 'Medium' | 'Soft';
  bestColors: string[];
  accentColors: string[];
  avoidColors: string[];
  lightingNote: string;
  analyzedAt?: string;
  isManualOverride?: boolean;
}

export interface PhotoProportionAnalysis {
  estimatedFrame: string;
  shoulderToHipBalance: string;
  silhouetteNotes: string[];
  disclaimer: string;
  consentGiven: boolean;
  analyzedAt?: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  onboardingCompleted: boolean;
  genderPreference?: string;
  preferredStyles: string[];
  preferredColors: string[];
  clothingCategories: string[];
  clothingSizes?: ClothingSizes;
  measurements?: BodyMeasurements;
  budgetMin?: number;
  budgetMax?: number;
  currency?: string;
  preferredBrands?: string[];
  preferredFits?: string[];
  comfortPreferences?: string[];
  dislikedStyles?: string[];
  shoppingPreferences?: string[];
  colorProfile?: ColorProfile;
  photoAnalysis?: PhotoProportionAnalysis;
  photoConsent?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WardrobeItem {
  id: string;
  userId: string;
  name: string;
  category: GarmentCategory;
  clothingType?: string;
  colors: string[];
  style: string;
  brand?: string;
  size?: string;
  purchasePrice?: number;
  purchaseSource?: string;
  imageUrl?: string;
  notes?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CatalogProduct {
  id: string;
  name: string;
  brand: string;
  storeName: string;
  storeAdapterId: string;
  category: GarmentCategory;
  clothingType: string;
  style: string;
  occasions: string[];
  colors: string[];
  fit: string;
  comfortTags: string[];
  price: number;
  originalPrice?: number;
  currency: string;
  productUrl: string;
  imageUrl: string;
  svgSilhouette?: string;
  availableSizes: string[];
  availability: 'In Stock' | 'Low Stock' | 'Out of Stock';
  rating?: number;
  reviewCount?: number;
  sizeChart?: Record<string, { chestCm?: number; waistCm?: number; hipCm?: number }>;
  lastUpdated: string;
  isDemoData: boolean;
  description?: string;
  sampleReviews?: string[];
}

export interface CompatibilityFactor {
  name: string;
  score: number;
  weight: number;
  status: 'Available' | 'Partial' | 'Missing';
  detail: string;
}

export interface CompatibilityBreakdown {
  overallScore: number;
  occasionScore?: number;
  styleScore?: number;
  colorScore?: number;
  categoryScore?: number;
  fitScore?: number;
  comfortScore?: number;
  factors: CompatibilityFactor[];
  explanation: string;
  suggestions?: string[];
  missingInformation: string[];
  disclaimer: string;
}

export interface OutfitItemEntry {
  productId: string;
  name: string;
  category: GarmentCategory;
  brand: string;
  storeName: string;
  price: number;
  currency: string;
  imageUrl: string;
  svgSilhouette?: string;
  productUrl?: string;
  colors: string[];
  compatibilityScore: number;
  isFromWardrobe?: boolean;
  isDemoData?: boolean;
}

export interface GeneratedOutfit {
  id: string;
  title: string;
  occasion: string;
  style: string;
  items: OutfitItemEntry[];
  totalCost: number;
  currency: string;
  budgetLimit?: number;
  remainingBudget?: number;
  compatibilityScore: number;
  compatibilityBreakdown?: CompatibilityBreakdown;
  explanation: string;
  colorHarmonyNote?: string;
  isDemoData: boolean;
}

export interface SavedOutfit {
  id: string;
  userId: string;
  title: string;
  occasion: string;
  style?: string;
  sourceFeature?: string;
  items: OutfitItemEntry[];
  totalCost: number;
  compatibilityScore: number;
  explanation?: string;
  rating?: 'like' | 'dislike' | 'neutral';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedProduct {
  id: string;
  userId: string;
  productId: string;
  name: string;
  brand?: string;
  storeName: string;
  price: number;
  currency?: string;
  productUrl?: string;
  imageUrl?: string;
  category?: string;
  isDemoData?: boolean;
  createdAt?: unknown;
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  suggestedProducts?: Array<{
    id: string;
    name: string;
    brand: string;
    storeName: string;
    price: number;
    currency: string;
    productUrl: string;
    isDemoData: boolean;
  }>;
  isDemoMode?: boolean;
  createdAt?: unknown;
}

export interface TryOnResult {
  id: string;
  userId: string;
  garmentName: string;
  garmentCategory: string;
  resultImageUrl: string;
  isVisualApproximation: boolean;
  createdAt?: unknown;
}

export interface ReviewSummaryResult {
  id: string;
  userId?: string;
  productName: string;
  summary: string;
  pros: string[];
  cons: string[];
  observations: {
    fabricQuality: string;
    comfort: string;
    fitFeedback: string;
    sizingConsistency: string;
    durability: string;
  };
  sizingWarning: string;
  sentiment: string;
  isDemoMode?: boolean;
  createdAt?: unknown;
}
