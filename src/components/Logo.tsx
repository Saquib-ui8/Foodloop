import React from 'react';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'hero';
  showText?: boolean;
  showTagline?: boolean;
  /** Use light text when the Logo itself sits on an Ink Black / dark surface (Navbar, Footer, Hero card). */
  onDark?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'h-7 sm:h-8 w-auto',
  md: 'h-9 sm:h-10 w-auto',
  lg: 'h-12 sm:h-14 w-auto',
  hero: 'h-40 sm:h-48 lg:h-56 w-auto max-w-full',
};

const WRAPPER_CLASSES: Record<NonNullable<LogoProps['size']>, string> = {
  sm: 'p-1.5 rounded-xl bg-[#141715]',
  md: 'p-2 rounded-xl bg-[#141715]',
  lg: 'p-2.5 rounded-2xl bg-[#141715]',
  hero: 'p-4 rounded-3xl bg-transparent',
};

/** Clean FoodLoop wordmark (no infinity symbol, strictly exact brand name). */
export const FoodLoopWordmark: React.FC<{ onDark?: boolean; className?: string }> = ({
  onDark = false,
  className = 'text-lg sm:text-xl',
}) => (
  <span
    className={`inline-flex items-center font-extrabold tracking-tight leading-none whitespace-nowrap select-none ${
      onDark ? 'text-white' : 'text-[#FBF8F3] dark:text-white'
    } ${className}`}
  >
    <span>Food</span>
    <span className="text-[#C65D32]">Loop</span>
  </span>
);

export const Logo: React.FC<LogoProps> = ({
  className = '',
  size = 'sm',
  showText = true,
  showTagline = false,
  onDark = false,
}) => {
  return (
    <div className={`inline-flex items-center gap-2 sm:gap-2.5 shrink-0 whitespace-nowrap select-none bg-transparent ${className}`}>
      <div className={`inline-flex items-center justify-center shrink-0 ${WRAPPER_CLASSES[size]}`}>
        <img
          src="/images/foodloop-logo.png"
          alt="FOODLOOP Official Logo"
          className={`${SIZE_CLASSES[size]} object-contain shrink-0 bg-transparent border-0 shadow-none`}
        />
      </div>
      {showText && (
        <div className="leading-none shrink-0 whitespace-nowrap">
          <FoodLoopWordmark onDark={onDark} />
          {showTagline && (
            <p className={`text-[10px] font-medium mt-0.5 ${onDark ? 'text-neutral-300' : 'text-neutral-500 dark:text-neutral-400'}`}>
              Turning Surplus Food Into Smiles.
            </p>
          )}
        </div>
      )}
    </div>
  );
};
