import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, googleAuthProvider } from '../lib/firebase';
import { OperationType, handleFirestoreError } from '../lib/firestoreError';
import type {
  ChatMessage,
  ReviewSummaryResult,
  SavedOutfit,
  SavedProduct,
  TryOnResult,
  UserProfile,
  WardrobeItem,
} from '../types/stylemate';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  profile: UserProfile | null;
  profileLoading: boolean;
  wardrobe: WardrobeItem[];
  savedOutfits: SavedOutfit[];
  savedProducts: SavedProduct[];
  chatMessages: ChatMessage[];
  tryOnResults: TryOnResult[];
  reviewSummaries: ReviewSummaryResult[];
  loginWithGoogle: () => Promise<void>;
  registerWithEmail: (email: string, password: string, displayName: string) => Promise<void>;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
  saveProfile: (partial: Partial<UserProfile>) => Promise<void>;
  addWardrobeItem: (item: Omit<WardrobeItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  updateWardrobeItem: (id: string, partial: Partial<WardrobeItem>) => Promise<void>;
  deleteWardrobeItem: (id: string) => Promise<void>;
  saveOutfit: (outfit: Omit<SavedOutfit, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<string>;
  rateSavedOutfit: (id: string, rating: 'like' | 'dislike' | 'neutral') => Promise<void>;
  deleteSavedOutfit: (id: string) => Promise<void>;
  toggleSaveProduct: (product: Omit<SavedProduct, 'id' | 'userId' | 'createdAt'>) => Promise<boolean>;
  appendChatMessage: (msg: Omit<ChatMessage, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  clearChatHistory: () => Promise<void>;
  saveTryOnResult: (res: Omit<TryOnResult, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  deleteTryOnResult: (id: string) => Promise<void>;
  saveReviewSummary: (summary: Omit<ReviewSummaryResult, 'id' | 'userId' | 'createdAt'>) => Promise<void>;
  submitFeedback: (targetType: string, targetId: string, sentiment: 'like' | 'dislike', notes?: string) => Promise<void>;
  removeAllUserData: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`;
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      clean[k] = v;
    }
  }
  return clean;
}

function createdAtMs(val: unknown, fallbackMs: number): number {
  if (val && typeof val === 'object') {
    const maybe = val as { toMillis?: () => number; seconds?: number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallbackMs;
}

function sortByCreatedAt<T extends { createdAt?: unknown }>(items: T[], direction: 'asc' | 'desc'): T[] {
  const fallback = Date.now() + 60_000;
  return [...items].sort((a, b) => {
    const diff = createdAtMs(a.createdAt, fallback) - createdAtMs(b.createdAt, fallback);
    return direction === 'asc' ? diff : -diff;
  });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [wardrobe, setWardrobe] = useState<WardrobeItem[]>([]);
  const [savedOutfits, setSavedOutfits] = useState<SavedOutfit[]>([]);
  const [savedProducts, setSavedProducts] = useState<SavedProduct[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [tryOnResults, setTryOnResults] = useState<TryOnResult[]>([]);
  const [reviewSummaries, setReviewSummaries] = useState<ReviewSummaryResult[]>([]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setProfile(null);
        setWardrobe([]);
        setSavedOutfits([]);
        setSavedProducts([]);
        setChatMessages([]);
        setTryOnResults([]);
        setReviewSummaries([]);
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }

    const uid = user.uid;
    setProfileLoading(true);

    // Ensure profile exists on first verified sign-in
    const profileRef = doc(db, 'users', uid);
    getDoc(profileRef)
      .then(async (snap) => {
        if (!snap.exists()) {
          const initialProfile = {
            uid,
            email: (user.email || 'user@example.com').slice(0, 320),
            displayName: (user.displayName || user.email?.split('@')[0] || 'StyleMate Member').slice(0, 100),
            onboardingCompleted: false,
            preferredStyles: ['Minimalist'],
            preferredColors: ['Cream', 'Black', 'Navy'],
            clothingCategories: ['Top', 'Bottom', 'Footwear'],
            currency: 'INR',
            budgetMin: 500,
            budgetMax: 5000,
            photoConsent: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(profileRef, initialProfile);
        }
      })
      .catch((err) => {
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      });

    const unsubProfile = onSnapshot(
      profileRef,
      (snap) => {
        setProfile(snap.exists() ? (snap.data() as UserProfile) : null);
        setProfileLoading(false);
      },
      (err) => {
        setProfileLoading(false);
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const unsubWardrobe = onSnapshot(
      query(collection(db, 'users', uid, 'wardrobe'), where('userId', '==', uid)),
      (snap) => setWardrobe(sortByCreatedAt(snap.docs.map((d) => d.data() as WardrobeItem), 'desc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/wardrobe`)
    );

    const unsubOutfits = onSnapshot(
      query(collection(db, 'users', uid, 'savedOutfits'), where('userId', '==', uid)),
      (snap) => setSavedOutfits(sortByCreatedAt(snap.docs.map((d) => d.data() as SavedOutfit), 'desc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/savedOutfits`)
    );

    const unsubProducts = onSnapshot(
      query(collection(db, 'users', uid, 'savedProducts'), where('userId', '==', uid)),
      (snap) => setSavedProducts(sortByCreatedAt(snap.docs.map((d) => d.data() as SavedProduct), 'desc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/savedProducts`)
    );

    const unsubChat = onSnapshot(
      query(collection(db, 'users', uid, 'chatMessages'), where('userId', '==', uid)),
      (snap) => setChatMessages(sortByCreatedAt(snap.docs.map((d) => d.data() as ChatMessage), 'asc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/chatMessages`)
    );

    const unsubTryOn = onSnapshot(
      query(collection(db, 'users', uid, 'tryOnResults'), where('userId', '==', uid)),
      (snap) => setTryOnResults(sortByCreatedAt(snap.docs.map((d) => d.data() as TryOnResult), 'desc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/tryOnResults`)
    );

    const unsubReviews = onSnapshot(
      query(collection(db, 'users', uid, 'reviewSummaries'), where('userId', '==', uid)),
      (snap) => setReviewSummaries(sortByCreatedAt(snap.docs.map((d) => d.data() as ReviewSummaryResult), 'desc')),
      (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/reviewSummaries`)
    );

    return () => {
      unsubProfile();
      unsubWardrobe();
      unsubOutfits();
      unsubProducts();
      unsubChat();
      unsubTryOn();
      unsubReviews();
    };
  }, [authReady, user, user?.emailVerified]);

  const requireVerifiedUser = (): User => {
    if (!user) throw new Error('Please sign in first.');
    if (!user.emailVerified) {
      throw new Error('Please verify your email address (or sign in with Google) to save changes.');
    }
    return user;
  };

  const loginWithGoogle = async () => {
    await signInWithPopup(auth, googleAuthProvider);
  };

  const registerWithEmail = async (email: string, password: string, displayName: string) => {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    await sendEmailVerification(cred.user);
  };

  const loginWithEmail = async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email, password);
  };

  const resetPassword = async (email: string) => {
    await sendPasswordResetEmail(auth, email);
  };

  const resendVerification = async () => {
    if (!auth.currentUser) throw new Error('No signed-in user.');
    await sendEmailVerification(auth.currentUser);
  };

  const logout = async () => {
    await signOut(auth);
  };

  const saveProfile = async (partial: Partial<UserProfile>) => {
    const u = requireVerifiedUser();
    const ref = doc(db, 'users', u.uid);
    try {
      const payload = stripUndefined({
        ...partial,
        updatedAt: serverTimestamp(),
      });
      delete payload.uid;
      delete payload.email;
      delete payload.createdAt;
      if (typeof payload.displayName === 'string') {
        payload.displayName = payload.displayName.trim().slice(0, 100) || 'StyleMate Member';
      }
      await updateDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const addWardrobeItem = async (
    item: Omit<WardrobeItem, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ) => {
    const u = requireVerifiedUser();
    const id = makeId('item');
    const path = `users/${u.uid}/wardrobe/${id}`;
    try {
      const payload = stripUndefined({
        ...item,
        id,
        userId: u.uid,
        name: (item.name || 'Wardrobe Item').trim().slice(0, 140),
        colors: (item.colors || []).slice(0, 5),
        style: (item.style || 'Minimalist').trim().slice(0, 60),
        notes: item.notes ? item.notes.slice(0, 500) : undefined,
        imageUrl: item.imageUrl ? item.imageUrl.slice(0, 350000) : undefined,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'users', u.uid, 'wardrobe', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateWardrobeItem = async (id: string, partial: Partial<WardrobeItem>) => {
    const u = requireVerifiedUser();
    const path = `users/${u.uid}/wardrobe/${id}`;
    try {
      const payload = stripUndefined({
        ...partial,
        updatedAt: serverTimestamp(),
      });
      delete payload.id;
      delete payload.userId;
      delete payload.createdAt;
      if (typeof payload.name === 'string') payload.name = payload.name.trim().slice(0, 140) || 'Wardrobe Item';
      if (Array.isArray(payload.colors)) payload.colors = payload.colors.slice(0, 5);
      if (typeof payload.style === 'string') payload.style = payload.style.trim().slice(0, 60) || 'Minimalist';
      if (typeof payload.notes === 'string') payload.notes = payload.notes.slice(0, 500);
      if (typeof payload.imageUrl === 'string') payload.imageUrl = payload.imageUrl.slice(0, 350000);
      await updateDoc(doc(db, 'users', u.uid, 'wardrobe', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteWardrobeItem = async (id: string) => {
    const u = requireVerifiedUser();
    const path = `users/${u.uid}/wardrobe/${id}`;
    try {
      await deleteDoc(doc(db, 'users', u.uid, 'wardrobe', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const saveOutfit = async (
    outfit: Omit<SavedOutfit, 'id' | 'userId' | 'createdAt' | 'updatedAt'>
  ): Promise<string> => {
    const u = requireVerifiedUser();
    const id = makeId('outfit');
    const path = `users/${u.uid}/savedOutfits/${id}`;
    try {
      await setDoc(
        doc(db, 'users', u.uid, 'savedOutfits', id),
        stripUndefined({
          ...outfit,
          id,
          userId: u.uid,
          title: (outfit.title || 'Styled Look').trim().slice(0, 160),
          occasion: (outfit.occasion || 'Casual outings').trim().slice(0, 80),
          items: (outfit.items || []).slice(0, 10),
          explanation: outfit.explanation ? outfit.explanation.slice(0, 2000) : undefined,
          rating: outfit.rating || 'neutral',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
      return id;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const rateSavedOutfit = async (id: string, rating: 'like' | 'dislike' | 'neutral') => {
    const u = requireVerifiedUser();
    const path = `users/${u.uid}/savedOutfits/${id}`;
    try {
      await updateDoc(doc(db, 'users', u.uid, 'savedOutfits', id), {
        rating,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteSavedOutfit = async (id: string) => {
    const u = requireVerifiedUser();
    try {
      await deleteDoc(doc(db, 'users', u.uid, 'savedOutfits', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}/savedOutfits/${id}`);
    }
  };

  const toggleSaveProduct = async (
    product: Omit<SavedProduct, 'id' | 'userId' | 'createdAt'>
  ): Promise<boolean> => {
    const u = requireVerifiedUser();
    const existing = savedProducts.find((sp) => sp.productId === product.productId);
    if (existing) {
      try {
        await deleteDoc(doc(db, 'users', u.uid, 'savedProducts', existing.id));
        return false;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}/savedProducts/${existing.id}`);
      }
    } else {
      const id = makeId('prod');
      try {
        await setDoc(
          doc(db, 'users', u.uid, 'savedProducts', id),
          stripUndefined({
            ...product,
            id,
            userId: u.uid,
            createdAt: serverTimestamp(),
          })
        );
        return true;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}/savedProducts/${id}`);
      }
    }
  };

  const appendChatMessage = async (msg: Omit<ChatMessage, 'id' | 'userId' | 'createdAt'>) => {
    const u = requireVerifiedUser();
    const id = makeId('msg');
    try {
      await setDoc(
        doc(db, 'users', u.uid, 'chatMessages', id),
        stripUndefined({
          ...msg,
          id,
          userId: u.uid,
          content: (msg.content || '...').slice(0, 8000),
          suggestedProducts: msg.suggestedProducts ? msg.suggestedProducts.slice(0, 6) : undefined,
          createdAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}/chatMessages/${id}`);
    }
  };

  const clearChatHistory = async () => {
    const u = requireVerifiedUser();
    try {
      const snap = await getDocs(
        query(collection(db, 'users', u.uid, 'chatMessages'), where('userId', '==', u.uid))
      );
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}/chatMessages`);
    }
  };

  const saveTryOnResult = async (res: Omit<TryOnResult, 'id' | 'userId' | 'createdAt'>) => {
    const u = requireVerifiedUser();
    const id = makeId('tryon');
    try {
      await setDoc(doc(db, 'users', u.uid, 'tryOnResults', id), {
        ...res,
        id,
        userId: u.uid,
        garmentName: (res.garmentName || 'Selected Garment').slice(0, 160),
        garmentCategory: (res.garmentCategory || 'tops').slice(0, 60),
        resultImageUrl: res.resultImageUrl.slice(0, 350000),
        isVisualApproximation: true,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}/tryOnResults/${id}`);
    }
  };

  const deleteTryOnResult = async (id: string) => {
    const u = requireVerifiedUser();
    try {
      await deleteDoc(doc(db, 'users', u.uid, 'tryOnResults', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}/tryOnResults/${id}`);
    }
  };

  const saveReviewSummary = async (
    summary: Omit<ReviewSummaryResult, 'id' | 'userId' | 'createdAt'>
  ) => {
    const u = requireVerifiedUser();
    const id = makeId('rev');
    try {
      await setDoc(
        doc(db, 'users', u.uid, 'reviewSummaries', id),
        stripUndefined({
          id,
          userId: u.uid,
          productName: (summary.productName || 'Selected Product').slice(0, 180),
          summary: (summary.summary || 'Summary unavailable').slice(0, 2000),
          pros: summary.pros ? summary.pros.slice(0, 10) : undefined,
          cons: summary.cons ? summary.cons.slice(0, 10) : undefined,
          sizingWarning: summary.sizingWarning ? summary.sizingWarning.slice(0, 500) : undefined,
          sentiment: summary.sentiment ? summary.sentiment.slice(0, 60) : undefined,
          createdAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}/reviewSummaries/${id}`);
    }
  };

  const submitFeedback = async (
    targetType: string,
    targetId: string,
    sentiment: 'like' | 'dislike',
    notes?: string
  ) => {
    const u = requireVerifiedUser();
    const id = makeId('fb');
    try {
      await setDoc(
        doc(db, 'users', u.uid, 'feedback', id),
        stripUndefined({
          id,
          userId: u.uid,
          targetType,
          targetId,
          sentiment,
          notes,
          createdAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${u.uid}/feedback/${id}`);
    }
  };

  const removeAllUserData = async () => {
    const u = requireVerifiedUser();
    const subcollections = [
      'wardrobe',
      'savedOutfits',
      'savedProducts',
      'chatMessages',
      'tryOnResults',
      'reviewSummaries',
      'feedback',
    ];

    try {
      for (const sub of subcollections) {
        const snap = await getDocs(
          query(collection(db, 'users', u.uid, sub), where('userId', '==', u.uid))
        );
        if (!snap.empty) {
          const batch = writeBatch(db);
          snap.docs.forEach((d) => batch.delete(d.ref));
          await batch.commit();
        }
      }
      await deleteDoc(doc(db, 'users', u.uid));
      await signOut(auth);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${u.uid}`);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        profile,
        profileLoading,
        wardrobe,
        savedOutfits,
        savedProducts,
        chatMessages,
        tryOnResults,
        reviewSummaries,
        loginWithGoogle,
        registerWithEmail,
        loginWithEmail,
        resetPassword,
        resendVerification,
        logout,
        saveProfile,
        addWardrobeItem,
        updateWardrobeItem,
        deleteWardrobeItem,
        saveOutfit,
        rateSavedOutfit,
        deleteSavedOutfit,
        toggleSaveProduct,
        appendChatMessage,
        clearChatHistory,
        saveTryOnResult,
        deleteTryOnResult,
        saveReviewSummary,
        submitFeedback,
        removeAllUserData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
