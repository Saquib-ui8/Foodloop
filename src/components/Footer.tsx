import React from 'react';
import { Link } from 'react-router-dom';
import { Heart, Mail, MapPin, Phone } from 'lucide-react';
import { Logo } from './Logo';
import { useApp } from '../context/AppContext';

export const Footer: React.FC = () => {
  const { t } = useApp();

  return (
    <footer className="border-t border-neutral-800 bg-[#141715] text-[#FBF8F3] mt-16">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-4">
          <div className="space-y-3">
            <Logo showTagline onDark />
            <p className="text-sm text-neutral-300 leading-relaxed">
              {t('hero.subtext')}
            </p>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-[#1F2421] border border-neutral-700 px-3 py-1 text-xs font-semibold text-[#C65D32]">
              <Heart className="w-3.5 h-3.5 fill-current" /> Made for India • INR ₹ Impact Network
            </div>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">Platform</h3>
            <ul className="space-y-2 text-sm text-neutral-300">
              <li><Link to="/find-food" className="hover:text-[#C65D32] transition-colors">{t('nav.findFood')}</Link></li>
              <li><Link to="/donate" className="hover:text-[#C65D32] transition-colors">{t('nav.donateFood')}</Link></li>
              <li><Link to="/community" className="hover:text-[#C65D32] transition-colors">{t('nav.community')}</Link></li>
              <li><Link to="/volunteer" className="hover:text-[#C65D32] transition-colors">{t('nav.volunteer')}</Link></li>
              <li><Link to="/rewards" className="hover:text-[#C65D32] transition-colors">{t('nav.rewards')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">Company</h3>
            <ul className="space-y-2 text-sm text-neutral-300">
              <li><Link to="/how-it-works" className="hover:text-[#C65D32] transition-colors">{t('nav.howItWorks')}</Link></li>
              <li><Link to="/about" className="hover:text-[#C65D32] transition-colors">{t('nav.aboutUs')}</Link></li>
              <li><Link to="/contact" className="hover:text-[#C65D32] transition-colors">{t('nav.contact')}</Link></li>
              <li><Link to="/signup" className="hover:text-[#C65D32] transition-colors">{t('nav.signUp')}</Link></li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-bold text-white mb-3">FoodLoop India Desk</h3>
            <ul className="space-y-2.5 text-sm text-neutral-300">
              <li className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#C65D32] shrink-0 mt-0.5" />
                <span>Lower Parel, Mumbai, Maharashtra 400013</span>
              </li>
              <li className="flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#C65D32] shrink-0" />
                <span>+91 22 4890 1122</span>
              </li>
              <li className="flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#C65D32] shrink-0" />
                <span>care@foodloop.in</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-neutral-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-400">
          <p>© {new Date().getFullYear()} FoodLoop India. {t('brand.tagline')}</p>
          <p>Strict Food Safety &amp; Hygiene First • 13 Indian Languages</p>
        </div>
      </div>
    </footer>
  );
};
