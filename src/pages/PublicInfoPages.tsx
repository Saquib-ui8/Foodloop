import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, ClipboardCheck, HeartHandshake, Mail, MapPin, Phone, ShieldCheck, Truck, Utensils } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ImpactCalculatorWidget } from '../components/ImpactCalculatorWidget';

export const HowItWorksPage: React.FC = () => {
  const { t } = useApp();
 
  const steps = [
    {
      num: '01',
      icon: Utensils,
      tag: 'Share',
      title: 'List Surplus Food in 60 Seconds',
      desc: 'Restaurants, hotels, or households enter dish details, servings, preparation time, best-before time, allergens, and upload a photo.',
    },
    {
      num: '02',
      icon: ShieldCheck,
      tag: 'Verify',
      title: 'Automated Safety & Admin Verification',
      desc: 'Our food safety engine validates shelf life, storage temperature, and hygiene checks. Suspicious or bulk items go to Admin verification.',
    },
    {
      num: '03',
      icon: HeartHandshake,
      tag: 'Connect',
      title: 'NGOs & Recipients Request Food',
      desc: 'Verified NGOs and recipients browse real-time available meals by city and category, submitting duplicate-protected requests.',
    },
    {
      num: '04',
      icon: Truck,
      tag: 'Deliver',
      title: 'Volunteer Pickup & Delivery',
      desc: 'Nearby FoodLoop volunteers claim open rescue tasks, navigate to the pickup kitchen, and confirm safe delivery.',
    },
    {
      num: '05',
      icon: Award,
      tag: 'Celebrate',
      title: 'Verified Impact & Gratitude Certificates',
      desc: 'Upon confirmed delivery, donors and volunteers earn tamper-proof reward points, achievement badges, and downloadable certificates.',
    },
  ];

  return (
    <div className="bg-[#F7F2E9] dark:bg-[#141715]">
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-16">
        {/* Editorial Header */}
        <header className="text-center max-w-3xl mx-auto space-y-4 reveal-up">
          <div className="inline-flex items-center gap-2 rounded-full bg-[#143D2B]/80 border border-[#1E563E] px-4 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.2em] text-[#DCE7DF]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C65D32]" aria-hidden="true" />
            The FoodLoop Journey
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-[#20251F] dark:text-[#FBF8F3] leading-[1.06]">
            Good Food. <span className="text-[#143D2B] dark:text-[#DCE7DF]">Greater Good.</span>
          </h1>
          <p className="text-base sm:text-lg text-[#444E46] dark:text-neutral-300 max-w-2xl mx-auto leading-relaxed">
            From surplus kitchen trays to smiling community tables — safe, traceable, and fast.
          </p>
        </header>

        {/* Connected Five-Stage Timeline */}
        <section className="relative" aria-label="Five-stage FoodLoop journey">
          {/* Vertical connecting spine (mobile: start-6, desktop: centered) */}
          <div
            className="pointer-events-none absolute top-4 bottom-4 start-6 md:start-1/2 md:-translate-x-1/2 w-[2px] bg-gradient-to-b from-[#143D2B] via-[#C65D32] to-[#143D2B] opacity-35 dark:opacity-50"
            aria-hidden="true"
          />

          <ol className="space-y-8 md:space-y-12">
            {steps.map((s, idx) => {
              const isEven = idx % 2 === 1;
              return (
                <li
                  key={s.num}
                  className={`relative grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-12 items-center reveal-up ${
                    idx === 1 ? 'reveal-delay-1' : idx === 2 ? 'reveal-delay-2' : idx >= 3 ? 'reveal-delay-3' : ''
                  }`}
                >
                  {/* Timeline Node */}
                  <div
                    className="absolute top-6 start-6 md:top-1/2 md:start-1/2 -translate-x-1/2 rtl:translate-x-1/2 md:-translate-y-1/2 z-10 flex h-12 w-12 items-center justify-center rounded-full bg-[#143D2B] text-[#FBF8F3] border-4 border-[#FBF8F3] dark:border-[#141715] shadow-md text-xs font-extrabold tracking-wider"
                    aria-hidden="true"
                  >
                    {s.num}
                  </div>

                  {/* Step Card */}
                  <div
                    className={`ps-16 md:ps-0 ${
                      isEven ? 'md:col-start-2' : 'md:col-start-1'
                    }`}
                  >
                    <article className="group relative rounded-3xl bg-[#FFFFFF] dark:bg-[#1F2421] border border-[#E4DACE] dark:border-[#2F3732] dark:border-[#2F3732] p-6 sm:p-8 shadow-[0_12px_36px_-16px_rgba(20,61,43,0.12)] transition-all duration-300 hover:-translate-y-1.5 hover:border-[#C65D32]/50 hover:shadow-[0_24px_48px_-18px_rgba(20,61,43,0.22)] focus-within:border-[#C65D32]">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFFCF6] dark:bg-[#1F2421] dark:bg-[#143D2B]/60 text-[#DCE7DF] dark:text-[#DCE7DF] transition-all duration-300 group-hover:bg-[#C65D32] group-hover:text-white group-hover:scale-105 shrink-0">
                          <s.icon className="w-6 h-6 transition-transform duration-300 group-hover:-rotate-6" />
                        </div>
                        <span className="text-4xl sm:text-5xl font-black tracking-tighter text-[#143D2B] dark:text-[#DCE7DF] dark:text-[#2F3732] select-none transition-colors duration-300 group-hover:text-[#C65D32]/30">
                          {s.num}
                        </span>
                      </div>

                      <div className="mt-5 space-y-2">
                        <span className="inline-block text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#C65D32]">
                          Stage {s.num} • {s.tag}
                        </span>
                        <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#20251F] dark:text-[#FBF8F3] leading-snug">
                          {s.title}
                        </h2>
                        <p className="text-sm sm:text-[15px] text-[#20251F] dark:text-[#FBF8F3]/80 dark:text-neutral-300 leading-relaxed">
                          {s.desc}
                        </p>
                      </div>
                    </article>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>

        {/* Closing Statement & Actions */}
        <section className="rounded-3xl bg-[#143D2B] text-[#FBF8F3] px-6 py-12 sm:px-12 sm:py-16 text-center space-y-6 shadow-xl reveal-up">
          <div className="mx-auto h-1 w-12 rounded-full bg-[#C65D32]" aria-hidden="true" />
          <p className="text-2xl sm:text-3xl font-extrabold tracking-tight max-w-2xl mx-auto leading-snug">
            “Every Meal Has a Story. Help Us Make It a Better One.”
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <Link to="/donate" className="btn-primary !px-6 !py-3">
              {t('nav.donateFood')}
            </Link>
           <Link
  to="/find-food"
  className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-[#FBF8F3] bg-[#FBF8F3] px-6 py-3 text-sm font-bold !text-[#143D2B] hover:bg-white hover:border-white transition-all"
>
  {t('nav.findFood')}
</Link>    </div>
        </section>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => {
 
  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
        <div className="space-y-4">
       <div className="space-y-3">
  <h1 className="text-3xl sm:text-4xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
    About Us
  </h1>
 <div className="h-1.5 w-41 rounded-full bg-[#C65D32]" />
</div>
          <p className="text-[#3D4A40] dark:text-[#C8D1CA] dark:text-slate-300 leading-relaxed">
            <strong>FOODLOOP</strong> was built to tackle India’s twin challenge of urban food surplus and community hunger.
            By equipping hotels, restaurants, NGOs, individual donors, recipients, and volunteers with one unified food rescue platform, safe surplus meals reach people who need them before spoilage.
          </p>
          <ul className="space-y-2 text-sm text-[#143D2B] dark:text-[#DCE7DF] dark:text-slate-200">
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#10B981]" /> Strict hygiene &amp; expiry enforcement</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#10B981]" /> Role-based access control &amp; audit logs</li>
            <li className="flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-[#10B981]" /> Multilingual support (English, हिन्दी, मराठी)</li>
          </ul>
        </div>
        <img
          src="/images/bakery-fruits.jpg"
          alt="Fresh bakery bread and fruits in clean rescue crates"
          className="rounded-3xl shadow-lg w-full h-72 object-cover"
        />
      </div>

      <ImpactCalculatorWidget />
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { t, currentUser, submitComplaint } = useApp();
  const [name, setName] = useState(currentUser?.full_name ?? '');
  const [email, setEmail] = useState(currentUser?.email ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentUser) {
      await submitComplaint({
        target_type: 'donation',
        target_id: '00000000-0000-0000-0000-000000000000',
        subject: subject || 'General Support Inquiry',
        description: message,
      });
    }
    setStatusMsg('Message received! Our FoodLoop India support team will respond shortly.');
    setSubject('');
    setMessage('');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="space-y-5">
<div className="space-y-3">
  <h1 className="text-3xl sm:text-4xl font-extrabold text-[#20251F] dark:text-[#FBF8F3]">
    Contact Us
  </h1>
  <div className="h-1.5 w-50 rounded-full bg-[#C65D32]" /></div>        <p className="text-sm text-[#3D4A40] dark:text-[#C8D1CA] dark:text-slate-300">
          Reach out for NGO onboarding, hospitality partnerships, food safety escalations, or volunteer coordination.
        </p>
        <div className="foodloop-card p-5 space-y-3 text-sm">
          <div className="flex items-center gap-3"><MapPin className="w-4 h-4 text-[#FF5A5F]" /> Lower Parel, Mumbai 400013</div>
          <div className="flex items-center gap-3"><Phone className="w-4 h-4 text-[#10B981]" /> +91 22 4890 1122</div>
          <div className="flex items-center gap-3"><Mail className="w-4 h-4 text-[#FF5A5F]" /> care@foodloop.in</div>
          <div className="flex items-center gap-3"><ClipboardCheck className="w-4 h-4 text-amber-500" /> 24×7 Food Safety Escalation Desk</div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="foodloop-card p-6 space-y-4">
        <h2 className="text-lg font-bold">Send Us a Message</h2>
        <input type="text" required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
        <input type="email" required placeholder="Email Address" value={email} onChange={(e) => setEmail(e.target.value)} className="input-field" />
        <input type="text" required placeholder="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="input-field" />
        <textarea rows={4} required placeholder="Your message or safety report..." value={message} onChange={(e) => setMessage(e.target.value)} className="input-field" />
        {statusMsg && <p className="text-xs font-semibold text-[#10B981]">{statusMsg}</p>}
        <button type="submit" className="btn-primary w-full">{t('common.submit')}</button>
      </form>
    </div>
  );
};
