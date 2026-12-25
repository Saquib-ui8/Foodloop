import React from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { AboutPage, ContactPage, HowItWorksPage } from './pages/PublicInfoPages';
import { CompleteProfilePage, LoginPage, SignUpPage } from './pages/AuthPages';
import { DonateFoodPage } from './pages/DonateFoodPage';
import { FindFoodPage } from './pages/FindFoodPage';
import { FoodDetailsPage } from './pages/FoodDetailsPage';
import { DashboardPage } from './pages/DashboardPage';
import { VolunteerPage } from './pages/VolunteerPage';
import { AdminPage } from './pages/AdminPage';
import { RewardsPage } from './pages/RewardsPage';
import { CommunityPage } from './pages/CommunityPage';
import { VerifyCertificatePage } from './pages/VerifyCertificatePage';

const AppShell: React.FC = () => {
  const { currentUser, authLoading } = useApp();
  const location = useLocation();

  if (authLoading) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center gap-6 bg-gradient-to-b from-[#0E1310] via-[#141A16] to-[#0E1310] px-4"
        role="status"
        aria-live="polite"
        aria-label="Loading FoodLoop"
      >
        <div className="relative flex h-36 w-36 items-center justify-center">
          <div
            className="absolute inset-0 rounded-full border border-[#2F3732]"
            aria-hidden="true"
          />
          <div
            className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#10A66A] border-e-[#C65D32] animate-spin"
            style={{ animationDuration: '1.15s' }}
            aria-hidden="true"
          />
          <div className="relative flex h-28 w-28 items-center justify-center rounded-3xl bg-[#0B0F0D] border border-[#2F3732]/80 p-3.5 shadow-[0_16px_40px_-10px_rgba(0,0,0,0.75)]">
            <img
              src="/images/foodloop-logo.png"
              alt="FoodLoop"
              className="h-full w-full object-contain drop-shadow-[0_2px_8px_rgba(255,255,255,0.08)]"
            />
          </div>
        </div>
        <div className="text-center space-y-2">
          <div className="text-2xl font-extrabold tracking-tight text-[#FBF8F3]">
            Food<span className="text-[#C65D32]">Loop</span>
          </div>
          <div className="flex items-center justify-center gap-1.5" aria-hidden="true">
            <span className="h-1.5 w-1.5 rounded-full bg-[#10A66A] animate-pulse" />
            <span className="h-1.5 w-1.5 rounded-full bg-[#C65D32] animate-pulse" style={{ animationDelay: '180ms' }} />
            <span className="h-1.5 w-1.5 rounded-full bg-[#DCE7DF]/70 animate-pulse" style={{ animationDelay: '360ms' }} />
          </div>
        </div>
      </div>
    );
  }

  // Force first-time Google OAuth users to select their public role & complete profile before using role features
  const needsOnboarding =
    currentUser &&
    currentUser.role !== 'admin' &&
    currentUser.onboarding_completed === false &&
    location.pathname !== '/complete-profile';

  if (needsOnboarding) {
    return <Navigate to="/complete-profile" replace />;
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/complete-profile" element={<CompleteProfilePage />} />
          <Route path="/donate" element={<DonateFoodPage />} />
          <Route path="/find-food" element={<FindFoodPage />} />
          <Route path="/food/:id" element={<FoodDetailsPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/volunteer" element={<VolunteerPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/rewards" element={<RewardsPage />} />
          <Route path="/community" element={<CommunityPage />} />
          <Route path="/verify-certificate" element={<VerifyCertificatePage />} />
          <Route path="/verify-certificate/:certNumber" element={<VerifyCertificatePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <AppShell />
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
