import React, { useState } from 'react';
import { ArrowRight, Check, ChevronDown, ChevronUp } from 'lucide-react';

interface LandingPageProps {
  onGetStarted: () => void;
  onLogin: () => void;
}

const FEATURES_LIST = [
  {
    num: '01',
    title: 'AI Outfit Generator',
    desc: 'Build complete top, bottom, footwear, layer, and accessory combinations tailored to occasion, weather, and budget.',
  },
  {
    num: '02',
    title: 'Virtual Try-On Previews',
    desc: 'Submit consented photos and garment images to fal.ai for visual approximation previews before shopping.',
  },
  {
    num: '03',
    title: 'Personal Digital Wardrobe',
    desc: 'Catalog your existing Western and ethnic garments with photos, brands, sizes, and searchable filters.',
  },
  {
    num: '04',
    title: 'Style My Existing Clothes',
    desc: 'Generate fresh outfit pairings directly from pieces already hanging in your closet—no purchase required.',
  },
  {
    num: '05',
    title: 'Transparent Compatibility Score',
    desc: 'Inspect factor-by-factor scoring across style, color, occasion, budget, comfort, and supplied size charts.',
  },
  {
    num: '06',
    title: 'Personal Color Analysis',
    desc: 'Analyze visible undertones and contrast from natural-light photos, then refine and save your ideal palette.',
  },
  {
    num: '07',
    title: 'AI Fashion Chatbot',
    desc: 'Ask natural-language styling questions grounded in your saved profile, wardrobe, and available catalogue items.',
  },
  {
    num: '08',
    title: 'Budget-Based Outfit Planner',
    desc: 'Set a hard ceiling such as ₹2,000 or ₹5,000 and receive complete looks with itemized pricing and remaining balance.',
  },
  {
    num: '09',
    title: 'Occasion-Based Complete Look',
    desc: 'Dress effortlessly for college, office, interviews, weddings, festivals, travel, and formal evenings.',
  },
  {
    num: '10',
    title: 'Customer Review Summarizer',
    desc: 'Paste customer feedback to extract fabric quality, sizing consistency, comfort notes, and fit warnings.',
  },
];

const SAMPLE_TESTIMONIALS = [
  {
    name: 'Aarav Mehta',
    role: 'Product Designer, Bengaluru · Sample Testimonial',
    quote:
      'Having one place that pairs my existing black trousers with budget-friendly layers saved me from buying duplicate basics every season.',
  },
  {
    name: 'Priya Nair',
    role: 'Graduate Student, Kochi · Sample Testimonial',
    quote:
      'The transparent compatibility breakdown tells me clearly when a retailer size chart is missing instead of guessing my fit.',
  },
  {
    name: 'Rohan Kulkarni',
    role: 'Operations Lead, Pune · Sample Testimonial',
    quote:
      'Switching between office wear and festive silk kurtas in the same planner feels natural and respectful of how I actually dress.',
  },
];

const FAQS = [
  {
    q: 'Does StyleMate AI guarantee physical garment fit from a photograph?',
    a: 'No. Exact body measurements cannot be determined from ordinary photos due to lighting, camera angle, pose, and fabric drape. Compatibility scores reflect styling alignment, and virtual try-on outputs are visual approximations only.',
  },
  {
    q: 'Are my photos or personal measurements stored without permission?',
    a: 'Never. Photo analysis and virtual try-on require explicit consent before processing. You can review, edit, or permanently erase every record and image reference at any time from Settings.',
  },
  {
    q: 'Where do the clothing products and prices come from?',
    a: 'StyleMate AI uses modular store adapters designed for authorized partner feeds and catalogues. Where live retailer feeds are not yet connected, items are clearly labelled as Sample Catalogue demonstration data.',
  },
  {
    q: 'Do I have to buy new clothes to use StyleMate AI?',
    a: 'Not at all. Use the Digital Wardrobe and Style My Existing Clothes tools to build complete outfits strictly from garments you already own.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({ onGetStarted, onLogin }) => {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#141413]">
      {/* Top Bar Contract: 3 zones separated cleanly */}
      <header className="sticky top-0 z-30 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E5E0D8]">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#home"
            className="font-editorial text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
          >
            StyleMate AI
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5852]">
            <a href="#home" className="hover:text-[#141413] transition-colors whitespace-nowrap shrink-0">
              Home
            </a>
            <a href="#features" className="hover:text-[#141413] transition-colors whitespace-nowrap shrink-0">
              Explore Features
            </a>
            <a href="#how-it-works" className="hover:text-[#141413] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <button
              type="button"
              onClick={onLogin}
              className="hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Login
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onGetStarted}
              className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-xs font-medium rounded-lg hover:bg-[#2C2A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section id="home" className="max-w-[1200px] mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-2 space-y-8">
            <div className="space-y-5">
              <p className="text-xs font-medium tracking-wider text-[#6E5A44]">
                Your Personal AI Fashion Stylist, Everywhere You Shop.
              </p>
              <h1
                className="font-editorial font-semibold text-[#141413] leading-[1.06] tracking-tight"
                style={{ fontSize: 'clamp(2.5rem, 4.2vw, 3.85rem)', textWrap: 'balance' }}
              >
                Discover Your Style. Dress With Confidence.
              </h1>
              <p className="text-base text-[#524E48] leading-relaxed max-w-prose">
                Your personal AI fashion stylist that understands your preferences, creates outfits and helps you discover clothes you&apos;ll love.
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-[#141413] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2C2A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Sign Up Free</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLogin}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-white border border-[#D9D3C9] text-[#141413] text-sm font-medium rounded-lg hover:bg-[#F3F1ED] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Login to Account
                </button>
              </div>
              <p className="text-xs text-[#6B665E]">
                Inclusive across all genders, body proportions, budgets, ethnic silhouettes, and Western wear.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full min-h-[320px] rounded-xl overflow-hidden border border-[#E5E0D8] bg-[#F3F1ED]">
              <img
                src="/src/assets/images/hero_editorial_fashion_1796105332203.jpg"
                alt="Editorial fashion models in tailored ivory and sand linen attire"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Explore Features */}
      <section id="features" className="border-t border-[#E5E0D8] bg-white py-20">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-medium tracking-wider text-[#6E5A44]">Complete Styling Suite</p>
              <h2 className="font-editorial text-3xl lg:text-4xl font-semibold tracking-tight text-[#141413]">
                Ten integrated tools built around your real wardrobe and budget
              </h2>
              <p className="text-sm text-[#524E48] leading-relaxed">
                Every recommendation blends deterministic compatibility filtering with natural-language styling guidance—never fabricating prices, measurements, or stock.
              </p>
            </div>
            <div className="lg:col-span-6">
              <div className="rounded-xl overflow-hidden border border-[#E5E0D8] aspect-[4/3] bg-[#F3F1ED]">
                <img
                  src="/src/assets/images/editorial_style_curation_1796105332502.jpg"
                  alt="Curated minimalist garment rack with blazers, shirts, and silk kurtas"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8 pt-4">
            {FEATURES_LIST.map((feat) => (
              <div key={feat.num} className="pt-5 border-t border-[#E5E0D8] space-y-2">
                <div className="text-xs font-mono-num text-[#6E5A44]">{feat.num}</div>
                <h3 className="text-base font-semibold text-[#141413]">{feat.title}</h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-t border-[#E5E0D8] bg-[#FAF9F6] py-20">
        <div className="max-w-[1200px] mx-auto px-6 space-y-12">
          <div className="max-w-2xl space-y-3">
            <p className="text-xs font-medium tracking-wider text-[#6E5A44]">How It Works</p>
            <h2 className="font-editorial text-3xl lg:text-4xl font-semibold tracking-tight">
              From personal preferences to a ready-to-wear look in four steps
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                step: 'Step 01',
                title: 'Define Your Profile',
                body: 'Share your favorite styles, colors, comfort needs, budget range, and optional measurements—skip anything you prefer.',
              },
              {
                step: 'Step 02',
                title: 'Analyze Color & Closet',
                body: 'Run optional natural-light color analysis and add clothing items you already own to your digital wardrobe.',
              },
              {
                step: 'Step 03',
                title: 'Generate & Score Outfits',
                body: 'Create complete outfits for any occasion or budget with transparent 100-point compatibility breakdowns.',
              },
              {
                step: 'Step 04',
                title: 'Preview & Shop Confidently',
                body: 'Test virtual try-on previews with explicit consent, summarize reviews, and open retailer pages directly.',
              },
            ].map((item) => (
              <div key={item.step} className="bg-white border border-[#E5E0D8] rounded-xl p-6 space-y-3">
                <div className="text-xs font-mono-num text-[#6E5A44]">{item.step}</div>
                <h3 className="text-base font-semibold">{item.title}</h3>
                <p className="text-sm text-[#5C5852] leading-relaxed">{item.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Benefits & Sample Testimonials */}
      <section className="border-t border-[#E5E0D8] bg-white py-20">
        <div className="max-w-[1200px] mx-auto px-6 space-y-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            <div className="lg:col-span-5 space-y-4">
              <p className="text-xs font-medium tracking-wider text-[#6E5A44]">Why StyleMate AI</p>
              <h2 className="font-editorial text-3xl font-semibold tracking-tight">
                Thoughtful wardrobe guidance without pressure or body bias
              </h2>
              <ul className="space-y-3 pt-2 text-sm text-[#3D3A36]">
                {[
                  'Supports every gender identity, body proportion, and cultural wardrobe.',
                  'Zero body-shaming language—recommendations celebrate comfort and confidence.',
                  'Deterministic pricing & availability checks prevent hallucinated deals.',
                  'One-click permanent data removal puts you in complete control.',
                ].map((b) => (
                  <li key={b} className="flex items-start gap-2.5">
                    <Check className="w-4 h-4 text-[#6E5A44] mt-0.5 shrink-0" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-7 space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium tracking-wider text-[#6E5A44]">
                  Sample Testimonials (Demonstration Copy)
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {SAMPLE_TESTIMONIALS.map((t) => (
                  <div key={t.name} className="bg-[#FAF9F6] border border-[#E5E0D8] rounded-xl p-5 flex flex-col justify-between gap-4">
                    <p className="text-sm text-[#3D3A36] leading-relaxed">&ldquo;{t.quote}&rdquo;</p>
                    <div className="pt-3 border-t border-[#E5E0D8]">
                      <div className="text-sm font-semibold text-[#141413]">{t.name}</div>
                      <div className="text-xs text-[#6B665E] mt-0.5">{t.role}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="border-t border-[#E5E0D8] bg-[#FAF9F6] py-20">
        <div className="max-w-[900px] mx-auto px-6 space-y-8">
          <div className="space-y-2">
            <p className="text-xs font-medium tracking-wider text-[#6E5A44]">Frequently Asked Questions</p>
            <h2 className="font-editorial text-3xl font-semibold">Clear answers on privacy, sizing, and sources</h2>
          </div>

          <div className="divide-y divide-[#E5E0D8] border-y border-[#E5E0D8]">
            {FAQS.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={faq.q} className="py-4">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left py-1 cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[#141413]">{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#5C5852] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#5C5852] shrink-0" />
                    )}
                  </button>
                  {isOpen && <p className="mt-2.5 text-sm text-[#5C5852] leading-relaxed">{faq.a}</p>}
                </div>
              );
            })}
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white border border-[#E5E0D8] rounded-xl p-6">
            <div>
              <h3 className="text-base font-semibold">Ready to curate your personal style profile?</h3>
              <p className="text-sm text-[#5C5852]">Create your private account in seconds and explore all 10 styling tools.</p>
            </div>
            <button
              type="button"
              onClick={onGetStarted}
              className="px-5 py-2.5 bg-[#141413] text-[#FAF9F6] text-sm font-medium rounded-lg hover:bg-[#2C2A28] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Get Started
            </button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E5E0D8] bg-white py-10">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B665E]">
          <div>
            <span className="font-editorial text-base font-semibold text-[#141413] mr-3">StyleMate AI</span>
            <span>Your Personal AI Fashion Stylist, Everywhere You Shop.</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:text-[#141413]">Features</a>
            <a href="#how-it-works" className="hover:text-[#141413]">How It Works</a>
            <a href="#faq" className="hover:text-[#141413]">FAQ</a>
            <span>&copy; {new Date().getFullYear()} StyleMate AI</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
