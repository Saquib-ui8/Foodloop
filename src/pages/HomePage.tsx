import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChefHat,
  Heart,
  HeartHandshake,
  Hotel,
  Leaf,
  Mail,
  MessageSquareHeart,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Logo } from '../components/Logo';
import { DonationCard } from '../components/DonationCard';
import { ImpactCalculatorWidget } from '../components/ImpactCalculatorWidget';

const FAQS = [
  {
    q: 'Who can donate food on FOODLOOP?',
    a: 'Approved restaurants, hotels, caterers, NGOs, and verified individual households across India can share safe, hygienically prepared surplus food.',
  },
  {
    q: 'How does Organisation Approval work?',
    a: 'Restaurants, hotels, and NGOs submit an application upon signup. Super Admin reviews and approves organisations before restricted donation or distribution features unlock.',
  },
  {
    q: 'How are delivery times estimated?',
    a: 'FoodLoop provides transparent, approximate delivery windows and milestone updates from request acceptance to volunteer delivery, without inventing fake GPS routes.',
  },
  {
    q: 'How do volunteers and donors earn certificates?',
    a: 'Points and A4 Gratitude Certificates with QR verification are awarded only after verified delivery completion, with database protections preventing duplicate rewards.',
  },
];

const CATEGORY_TILES = [
  { key: 'cooked_meals', emoji: '🍛' },
  { key: 'rice_and_grains', emoji: '🍚' },
  { key: 'bakery_products', emoji: '🥐' },
  { key: 'fruits', emoji: '🥭' },
  { key: 'vegetables', emoji: '🥬' },
  { key: 'packaged_food', emoji: '📦' },
];

export const HomePage: React.FC = () => {
  const { t, stats, donations, organisations, reviews, communityPosts } = useApp();

  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [contactSent, setContactSent] = useState(false);
  const [contactForm, setContactForm] = useState({
    name: '',
    email: '',
    message: '',
  });

  const availableDonations = donations
    .filter((d) => d.status === 'available')
    .slice(0, 3);

  const verifiedOrgs = organisations.filter(
    (o) => o.verified_status === 'verified'
  );

  const featuredStories = communityPosts
    .filter((p) => !p.is_hidden)
    .slice(0, 2);

  const rolesShowcase = [
    {
      icon: ChefHat,
      key: 'role.restaurant',
      desc: 'Share unsold fresh kitchen dishes & earn CSR certificates.',
    },
    {
      icon: Hotel,
      key: 'role.hotel',
      desc: 'List bulk banquet surplus safely with automated hygiene checks.',
    },
    {
      icon: Building2,
      key: 'role.ngo',
      desc: 'Request verified meals, coordinate distribution & volunteers.',
    },
    {
      icon: Truck,
      key: 'role.volunteer',
      desc: 'Accept pickup assignments, upload proof & earn rescue badges.',
    },
    {
      icon: Heart,
      key: 'role.individual_donor',
      desc: 'Donate home event surplus safely in under 60 seconds.',
    },
    {
      icon: UtensilsCrossed,
      key: 'role.recipient',
      desc: 'Browse local available food & track delivery timelines.',
    },
  ];

  const handleQuickContact = (e: React.FormEvent) => {
    e.preventDefault();
    setContactSent(true);
    setContactForm({ name: '', email: '', message: '' });
  };

  const headingClass = 'font-extrabold text-[#252B26] dark:text-[#F5F0E8]';
  const bodyClass = 'text-[#626B63] dark:text-[#C0CBC2]';
  const mutedClass = 'text-[#737C74] dark:text-[#AAB5AD]';

  return (
    <div className="space-y-24 pb-12">

      {/* 1. PREMIUM HERO SECTION */}
    <section className="relative overflow-hidden bg-gradient-to-br from-[#F7F2E9] via-[#FFFCF6] to-[#E4F0E7] dark:from-[#141715] dark:via-[#1B221E] dark:to-[#143D2B] pt-10 pb-16 lg:pt-16 lg:pb-24 border-b border-[#E4DACE] dark:border-[#2F3732]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">

            <div className="lg:col-span-6 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E4F0E7] dark:bg-[#143D2B]/70 border border-[#C9DCCB] dark:border-[#1E563E] px-4 py-1.5 text-xs font-extrabold text-[#143D2B] dark:text-[#DCE7DF] shadow-xs">
                <Sparkles className="w-3.5 h-3.5 text-[#C65D32]" />
                {t('hero.badge')} • Founded by Saquib Chougle
              </div>

              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#252B26] dark:text-[#FBF8F3] leading-[1.06]">
                {t('hero.headline')}
              </h1>

             <p className="text-base sm:text-lg text-[#626B63] dark:text-[#D0D9D1] leading-relaxed max-w-xl">
                {t('hero.subtext')}
              </p>

             <div className="flex flex-wrap gap-3 pt-1 relative z-50">
                <Link
                  to="/donate"
                  className="btn-primary !px-6 !py-3.5 !text-base shadow-lg shadow-[#C65D32]/20"
                >
                  <HeartHandshake className="w-5 h-5" />
                  {t('hero.donateBtn')}
                </Link>

                <Link
  to="/find-food"
  style={{
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    backgroundColor: '#143D2B',
    color: '#FBF8F3',
    border: '2px solid #143D2B',
    borderRadius: '12px',
    padding: '14px 24px',
    fontSize: '16px',
    fontWeight: 700,
    opacity: 1,
    visibility: 'visible',
    position: 'relative',
    zIndex: 10
  }}
>
  {t('hero.findBtn')}
  <ArrowRight className="w-4 h-4" />
</Link>
               <Link
  to="/how-it-works"
  className="inline-flex items-center justify-center rounded-xl border-2 border-[#C65D32] bg-[#C65D32] px-5 py-3.5 text-base font-bold !text-white hover:bg-[#A94B28] hover:border-[#A94B28] shadow-lg shadow-[#C65D32]/20 transition-all duration-200"
>
  {t('hero.learnMoreBtn')}
</Link>              </div>

            <div className="flex flex-wrap items-center gap-5 pt-2 text-xs font-semibold text-[#626B63] dark:text-[#D0D9D1]">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF]" />
                  Approved Orgs &amp; Hygiene Checks
                </span>

                <span className="flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-[#C65D32]" />
                  13 Indian Languages
                </span>

                <span className="flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#143D2B] dark:text-[#DCE7DF]" />
                  Verified QR Certificates
                </span>
              </div>
            </div>

            {/* OFFICIAL LOGO SHOWCASE */}
            <div className="lg:col-span-6 reveal-up reveal-delay-2">
             <div className="rounded-3xl bg-gradient-to-br from-[#20251F] via-[#143D2B] to-[#20251F] dark:from-[#181816] dark:via-[#143D2B] dark:to-[#181816] p-6 sm:p-10 lg:p-12 shadow-2xl border border-[#2F3732] flex flex-col items-center text-center space-y-5">

                <div className="float-subtle">
                  <Logo
                    size="hero"
                    showText={false}
                    onDark
                    className="justify-center"
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                    Food<span className="text-[#C65D32]">Loop</span> India
                  </div>

                  <p className="text-xs sm:text-sm text-[#FBF8F3] dark:text-[#DCE7DF] max-w-md">
                    Connecting surplus kitchens, approved NGOs, and community volunteers with honest delivery milestones.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-3 w-full pt-3 border-t border-white/15 text-white">
                  <div>
                    <div className="text-lg font-extrabold text-[#C65D32]">
                      {stats.totalDonations}
                    </div>
                    <div className="text-[11px] text-[#FBF8F3] dark:text-[#DCE7DF]/90">                      {t('stats.donations')}
                    </div>
                  </div>

                  <div>
                  <div className="text-lg font-extrabold text-[#FBF8F3] dark:text-[#FBF8F3]">
                      {stats.mealsRescued.toLocaleString('en-IN')}
                    </div>
                    <div className="text-[11px] !text-[#FBF8F3] dark:!text-[#DCE7DF]/90">
                      {t('stats.meals')}
                    </div>
                  </div>

                  <div>
                    <div className="text-lg font-extrabold text-[#C65D32]">
                      {stats.kgSaved} kg
                    </div>
                   <div className="text-[11px] !text-[#FBF8F3] dark:!text-[#DCE7DF]/90">
  {t('stats.kgSaved')}
</div>                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* LIVE IMPACT STATISTICS */}
          <div className="mt-14 space-y-2.5">
            <div className="flex items-center justify-end">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${
                  stats.isSampleData
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                }`}
              >
                {stats.isSampleData
                  ? t('stats.sampleLabel')
                  : t('stats.liveLabel')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              {[
                {
                  label: t('stats.donations'),
                  value: stats.totalDonations,
                  color: 'text-[#C65D32] dark:text-[#F08A5D]',
                },
                {
                  label: t('stats.meals'),
                  value: stats.mealsRescued.toLocaleString('en-IN'),
                  color: 'text-emerald-700 dark:text-emerald-400',
                },
                {
                  label: t('stats.kgSaved'),
                  value: `${stats.kgSaved} kg`,
                  color: 'text-[#252B26] dark:text-[#F5F0E8]',
                },
                {
                  label: t('stats.ngos'),
                  value: stats.activeNgos,
                  color: 'text-emerald-700 dark:text-emerald-400',
                },
                {
                  label: t('stats.volunteers'),
                  value: stats.activeVolunteers,
                  color: 'text-amber-700 dark:text-amber-400',
                },
              ].map((s) => (
                <div key={s.label} className="foodloop-card p-5 text-center">
                  <div className={`text-2xl sm:text-3xl font-extrabold ${s.color}`}>
                    {s.value}
                  </div>
                  <div className={`mt-1 text-xs font-semibold ${mutedClass}`}>
                    {s.label}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 2. HOW FOODLOOP WORKS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">

          <div className="lg:col-span-5">
            <img
              src="/images/community-sharing.jpg"
              alt="Indian restaurant chef handing over surplus food to a FoodLoop volunteer"
              className="rounded-3xl shadow-xl w-full h-80 object-cover border border-[#E6DED1] dark:border-[#2F3732]"
            />
          </div>

          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E4F0E7] dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Leaf className="w-3.5 h-3.5" />
              Safe, Transparent &amp; Fast
            </span>

            <h2 className={`text-3xl ${headingClass}`}>
              {t('home.aboutTitle')}
            </h2>

            <p className={`${bodyClass} leading-relaxed`}>
              {t('home.aboutSub')}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">

              <div className="foodloop-card p-4">
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 mb-2" />
                <h3 className={`text-sm font-bold ${headingClass}`}>
                  Verified Organisations
                </h3>
                <p className={`text-xs ${mutedClass} mt-1`}>
                  Super Admin verifies restaurants, hotels, and NGOs before restricted access.
                </p>
              </div>

              <div className="foodloop-card p-4">
                <Truck className="w-5 h-5 text-[#C65D32] dark:text-[#F08A5D] mb-2" />
                <h3 className={`text-sm font-bold ${headingClass}`}>
                  Honest Delivery ETA
                </h3>
                <p className={`text-xs ${mutedClass} mt-1`}>
                  Clear step-by-step milestones &amp; approximate delivery windows.
                </p>
              </div>

              <div className="foodloop-card p-4">
                <Award className="w-5 h-5 text-amber-600 dark:text-amber-400 mb-2" />
                <h3 className={`text-sm font-bold ${headingClass}`}>
                  Verified Rewards
                </h3>
                <p className={`text-xs ${mutedClass} mt-1`}>
                  Duplicate-proof points, streaks, badges &amp; QR gratitude certificates.
                </p>
              </div>

            </div>
          </div>
        </div>
      </section>

      {/* 3. FOOD CATEGORIES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className={`text-2xl sm:text-3xl ${headingClass}`}>
              Explore Food Categories
            </h2>
            <p className={`text-sm ${mutedClass}`}>
              Hygiene-checked surplus meals, grains, bakery items, and fresh produce.
            </p>
          </div>

          <Link
            to="/find-food"
            className="text-sm font-bold text-[#C65D32] dark:text-[#F08A5D] hover:underline"
          >
            Browse All →
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          {CATEGORY_TILES.map((cat) => (
            <Link
              key={cat.key}
              to="/find-food"
              className="foodloop-card foodloop-card-hover p-5 text-center space-y-2"
            >
              <div className="text-3xl">{cat.emoji}</div>
              <div className={`text-xs font-bold ${headingClass}`}>
                {t(`cat.${cat.key}`)}
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 4. FEATURED FOOD DONATIONS */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className={`text-3xl ${headingClass}`}>
              {t('home.availableTitle')}
            </h2>
            <p className={`${bodyClass} mt-1`}>
              {t('home.availableSub')}
            </p>
          </div>

          <Link to="/find-food" className="btn-outline shrink-0">
            {t('home.viewAllFood')}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {availableDonations.length === 0 ? (
          <div className={`foodloop-card p-10 text-center text-sm ${bodyClass}`}>
            No live available donations right now.{' '}
            <Link
              to="/donate"
              className="text-[#C65D32] dark:text-[#F08A5D] font-bold underline"
            >
              Share surplus food
            </Link>.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {availableDonations.map((d) => (
              <DonationCard key={d.id} donation={d} />
            ))}
          </div>
        )}
      </section>

      {/* 5. SIX USER ROLES */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <span className="glass-pill text-[#C65D32] dark:text-[#F08A5D]">
            Six Connected Roles
          </span>

          <h2 className={`text-3xl ${headingClass}`}>
            Every Participant Has a Clear Role
          </h2>

          <p className={`text-sm ${mutedClass}`}>
            Dedicated workflows, organisation approvals, and role dashboards.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {rolesShowcase.map((r) => (
            <Link
              key={r.key}
              to="/signup"
              className="foodloop-card foodloop-card-hover p-5 flex items-start gap-4"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl shrink-0 bg-[#F8E8DF] dark:bg-[#492B20] text-[#C65D32] dark:text-[#F08A5D]">
                <r.icon className="w-6 h-6" />
              </div>

              <div>
                <h3 className={`font-bold ${headingClass}`}>
                  {t(r.key)}
                </h3>
                <p className={`text-xs ${mutedClass} mt-1 leading-relaxed`}>
                  {r.desc}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* 6. COMMUNITY STORIES */}
      {featuredStories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className={`text-3xl ${headingClass}`}>
                FoodLoop Community Stories
              </h2>
              <p className={`text-sm ${mutedClass} mt-1`}>
                Real rescue milestones and founder updates.
              </p>
            </div>

            <Link to="/community" className="btn-outline shrink-0">
              <MessageSquareHeart className="w-4 h-4 text-[#C65D32] dark:text-[#F08A5D]" />
              Join Community
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {featuredStories.map((post) => (
              <Link
                key={post.id}
                to="/community"
                className="foodloop-card foodloop-card-hover p-5 flex gap-4 items-start"
              >
                {post.photo_url && (
                  <img
                    src={post.photo_url}
                    alt={post.title}
                    className="w-24 h-24 rounded-2xl object-cover shrink-0"
                  />
                )}

                <div className="space-y-1.5">
                  <span className="rounded-full bg-[#F8E8DF] dark:bg-[#492B20] px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#A94D29] dark:text-[#F08A5D]">
                    {post.category}
                  </span>

                  <h3 className={`font-bold line-clamp-1 ${headingClass}`}>
                    {post.title}
                  </h3>

                  <p className={`text-xs ${bodyClass} line-clamp-2`}>
                    {post.content}
                  </p>

                  <div className={`text-[11px] font-semibold ${mutedClass}`}>
                    By {post.author_name}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 7. VERIFIED PARTNERS */}
      {verifiedOrgs.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className={`text-3xl ${headingClass}`}>
              {t('home.partnersTitle')}
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {verifiedOrgs.slice(0, 6).map((org) => (
              <div
                key={org.id}
                className="foodloop-card p-5 flex items-start gap-4"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F8E8DF] dark:bg-[#492B20] text-[#C65D32] dark:text-[#F08A5D] shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>

                <div>
                  <div className="flex items-center gap-1.5">
                    <h3 className={`font-bold ${headingClass}`}>
                      {org.name}
                    </h3>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>

                  <p className={`text-xs font-semibold uppercase tracking-wider ${mutedClass} mt-0.5`}>
                    {org.type} • {org.city}
                  </p>

                  <p className={`text-xs ${bodyClass} mt-1`}>
                    {org.address}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 8. VOLUNTEER CTA */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="rounded-3xl bg-gradient-to-r from-[#20251F] via-[#143D2B] to-[#1D4B35] p-8 sm:p-12 text-white shadow-xl flex flex-col lg:flex-row items-center justify-between gap-8 border border-[#2F3732]">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-bold text-[#F08A5D]">
              <Users className="w-3.5 h-3.5" />
              Volunteer Network
            </div>

     <h2 className="text-3xl font-extrabold text-white">
              {t('home.volunteerTitle')}
            </h2>

            <p className="text-[#D0D9D1] text-sm sm:text-base leading-relaxed">
              {t('home.volunteerSub')}
            </p>
          </div>

          <div className="flex flex-wrap gap-3 shrink-0">
            <Link
              to="/volunteer"
              className="btn-primary !px-6 !py-3"
            >
              View Pickup Tasks
            </Link>

            <Link
              to="/signup"
              className="rounded-xl border border-white/40 px-6 py-3 text-sm font-bold text-white hover:bg-white/10 transition-colors"
            >
              Register as Volunteer
            </Link>
          </div>
        </div>
      </section>

      {/* 9. IMPACT CALCULATOR */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <ImpactCalculatorWidget />
      </section>

      {/* 10. TESTIMONIALS */}
      {reviews.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className={`text-3xl ${headingClass}`}>
              {t('home.testimonialsTitle')}
            </h2>

            {stats.isSampleData && (
              <p className="text-xs text-amber-700 dark:text-amber-400 font-semibold mt-1">
                Sample Community Testimonials
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {reviews.map((rev) => (
              <div
                key={rev.id}
                className="foodloop-card p-6 flex flex-col justify-between space-y-4"
              >
                <div className="flex gap-1 text-amber-500">
                  {Array.from({ length: rev.rating }).map((_, idx) => (
                    <Star key={idx} className="w-4 h-4 fill-current" />
                  ))}
                </div>

                <p className={`text-sm ${bodyClass} leading-relaxed`}>
                  “{rev.comment}”
                </p>

                <div>
                  <div className={`font-bold text-sm ${headingClass}`}>
                    {rev.author_name}
                  </div>

                  <div className={`text-xs ${mutedClass}`}>
                    {rev.author_role} • {rev.city}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 11. FAQ */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 space-y-6">
        <h2 className={`text-3xl text-center ${headingClass}`}>
          {t('home.faqTitle')}
        </h2>

        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;

            return (
              <div key={item.q} className="foodloop-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className={`w-full px-5 py-4 text-start flex items-center justify-between gap-4 font-bold text-sm sm:text-base ${headingClass} cursor-pointer`}
                >
                  <span>{item.q}</span>

                  <ChevronDown
                    className={`w-4 h-4 ${mutedClass} transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isOpen && (
                  <div className={`px-5 pb-4 text-sm ${bodyClass} leading-relaxed`}>
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 12. CONTACT DESK */}
      <section className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        <div className="foodloop-card p-6 sm:p-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">

          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#E4F0E7] dark:bg-emerald-950/60 px-3 py-1 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <Mail className="w-3.5 h-3.5" />
              Partner &amp; Support Desk
            </div>

            <h2 className={`text-2xl ${headingClass}`}>
              {t('home.contactTitle')}
            </h2>

            <p className={`text-sm ${bodyClass}`}>
              Have surplus banquet meals, want to onboard an NGO, or need safety support? Write to our India operations team.
            </p>
          </div>

          <form onSubmit={handleQuickContact} className="space-y-3">
            <input
              type="text"
              required
              placeholder="Your Name / Organisation"
              value={contactForm.name}
              onChange={(e) =>
                setContactForm((p) => ({ ...p, name: e.target.value }))
              }
              className="input-field"
            />

            <input
              type="email"
              required
              placeholder="Email Address"
              value={contactForm.email}
              onChange={(e) =>
                setContactForm((p) => ({ ...p, email: e.target.value }))
              }
              className="input-field"
            />

            <textarea
              rows={3}
              required
              placeholder="How can we help?"
              value={contactForm.message}
              onChange={(e) =>
                setContactForm((p) => ({ ...p, message: e.target.value }))
              }
              className="input-field"
            />

            {contactSent && (
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Thank you! Your inquiry was received.
              </p>
            )}

            <button type="submit" className="btn-primary w-full">
              <Send className="w-4 h-4" />
              Send Message
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};