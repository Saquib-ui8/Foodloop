import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, CheckCircle2, Search, ShieldCheck, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Logo } from '../components/Logo';
import type { Certificate } from '../types';

export const VerifyCertificatePage: React.FC = () => {
  const { certNumber } = useParams<{ certNumber?: string }>();
  const { verifyCertificateByNumber } = useApp();

  const [query, setQuery] = useState(certNumber || '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Certificate | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runVerify = async (code: string) => {
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    const res = await verifyCertificateByNumber(code);
    setLoading(false);
    if (res.certificate) setResult(res.certificate);
    else setError(res.error || 'Certificate not found.');
  };

  useEffect(() => {
    if (certNumber) runVerify(certNumber);
  }, [certNumber]);

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 space-y-6">
      <div className="foodloop-card p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="flex justify-center"><Logo size="md" showText={false} /></div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-[#ECFDF5] px-3 py-1 text-xs font-bold text-[#059669]">
            <ShieldCheck className="w-3.5 h-3.5" /> Public Certificate Verification
          </div>
          <h1 className="text-2xl font-extrabold text-[#FBF8F3] dark:text-white">
            Verify FoodLoop Impact Certificate
          </h1>
          <p className="text-xs text-[#525E55] dark:text-[#AAB5AD]">
            Enter a Certificate ID (e.g., <code className="font-mono">FL-20261214-...</code>) to confirm its authenticity without exposing private personal data.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVerify(query);
          }}
          className="flex gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#626E64] dark:text-[#96A299] absolute start-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              required
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Certificate ID..."
              className="input-field !ps-9 font-mono"
            />
          </div>
          <button type="submit" disabled={loading} className="btn-primary">
            {loading ? 'Checking...' : 'Verify'}
          </button>
        </form>

        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 p-4 flex items-center gap-3 text-xs font-bold text-rose-700 dark:text-rose-300">
            <XCircle className="w-5 h-5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="rounded-2xl border-2 border-[#10B981] bg-[#FFFDF7] dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#059669]">
                <CheckCircle2 className="w-4 h-4" /> VERIFIED AUTHENTIC CERTIFICATE
              </span>
              <span className="font-mono text-xs font-bold text-[#FF5A5F]">{result.certificate_number}</span>
            </div>
            <div>
              <div className="text-xs text-[#525E55] dark:text-[#AAB5AD] uppercase font-bold">
                {(result.recipient_role_template || 'donor').toUpperCase()} APPRECIATION
              </div>
              <div className="text-xl font-extrabold text-[#FBF8F3] dark:text-white mt-0.5">
                {result.recipient_name}
              </div>
              <p className="text-xs text-[#3D4A40] dark:text-[#C8D1CA] dark:text-slate-300 mt-1">
                Verified rescue contribution: <strong>{result.food_name}</strong>
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center text-xs bg-white dark:bg-slate-800 rounded-xl p-3 border border-[#E4DACE] dark:border-[#2F3732] dark:border-slate-700">
              <div>
                <div className="font-extrabold text-base text-[#059669]">{result.servings}</div>
                <div className="text-[#525E55] dark:text-[#AAB5AD]">Meals Rescued</div>
              </div>
              <div>
                <div className="font-extrabold text-base text-[#FBF8F3] dark:text-white">{result.quantity_kg} kg</div>
                <div className="text-[#525E55] dark:text-[#AAB5AD]">Food Saved</div>
              </div>
              <div>
                <div className="font-extrabold text-base text-[#FF5A5F]">
                  {(Number(result.quantity_kg) * 2.5).toFixed(1)} kg
                </div>
                <div className="text-[#525E55] dark:text-[#AAB5AD]">Est. CO₂e Prevented</div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#525E55] dark:text-[#AAB5AD] pt-1">
              <span className="flex items-center gap-1"><Award className="w-3.5 h-3.5 text-amber-500" /> Issued by FoodLoop India</span>
              <span>{new Date(result.issued_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            </div>
          </div>
        )}

        <div className="text-center pt-2">
          <Link to="/" className="text-xs font-bold text-[#FF5A5F] hover:underline">← Back to FoodLoop Home</Link>
        </div>
      </div>
    </div>
  );
};
