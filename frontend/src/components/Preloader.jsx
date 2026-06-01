import React, { useEffect, useState } from 'react';

const Preloader = ({ onComplete }) => {
  const [isFadingOut, setIsFadingOut] = useState(false);

  useEffect(() => {
    // Length of time the preloader stays visible
    const timer = setTimeout(() => {
      setIsFadingOut(true);
      // Wait for fade-out transition to complete before unmounting
      const unmountTimer = setTimeout(() => {
        if (onComplete) onComplete();
      }, 600); 
      return () => clearTimeout(unmountTimer);
    }, 3200);

    return () => clearTimeout(timer);
  }, [onComplete]);

  return (
    <div
      className={`fixed inset-0 z-50 bg-[#080810] flex flex-col items-center justify-center transition-all duration-700 ease-in-out ${
        isFadingOut ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        
        {/* Animated Graduation Cap Logo */}
        <svg
          className="w-24 h-24 md:w-32 md:h-32 mb-6 overflow-visible"
          viewBox="0 0 36 36"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="bursaGrad" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
              <stop offset="0%"   stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
          </defs>

          {/* 1. OUTER ROUNDED BOX */}
          <rect className="animate-logo-stroke" width="36" height="36" rx="10" stroke="url(#bursaGrad)" strokeWidth="0.5" fill="none" />
          <rect className="animate-logo-fill" width="36" height="36" rx="10" fill="url(#bursaGrad)" />

          {/* 2. CAP TOP */}
          <path className="animate-logo-stroke" d="M18 8 L28 13 L28 14.5 L18 19.5 L8 14.5 L8 13 Z" stroke="white" strokeWidth="0.5" strokeLinejoin="round" fill="none" />
          <path className="animate-logo-fill" d="M18 8 L28 13 L28 14.5 L18 19.5 L8 14.5 L8 13 Z" fill="white" fillOpacity="0.95" />

          {/* 3. CAP BOTTOM (SKULL) */}
          <path className="animate-logo-stroke" d="M13 16.2 L13 23 Q13 26 18 27 Q23 26 23 23 L23 16.2 L18 19 Z" stroke="white" strokeWidth="0.5" fill="none" />
          <path className="animate-logo-fill" d="M13 16.2 L13 23 Q13 26 18 27 Q23 26 23 23 L23 16.2 L18 19 Z" fill="white" fillOpacity="0.7" />

          {/* 4. TASSEL LINE */}
          <rect className="animate-logo-stroke" x="26" y="14" width="2" height="7" rx="1" stroke="white" strokeWidth="0.5" fill="none" />
          <rect className="animate-logo-fill" x="26" y="14" width="2" height="7" rx="1" fill="white" fillOpacity="0.6" />

          {/* 5. TASSEL BEAD */}
          <circle className="animate-logo-stroke" cx="27" cy="22.5" r="1.5" stroke="white" strokeWidth="0.5" fill="none" />
          <circle className="animate-logo-fill" cx="27" cy="22.5" r="1.5" fill="white" fillOpacity="0.6" />
        </svg>

        {/* Text Treatment below logo */}
        <div className="overflow-hidden h-6 flex items-center justify-center">
          <span className="text-white font-mono text-xs tracking-[0.4em] uppercase opacity-0 animate-[fadeInFill_1s_ease-out_2s_forwards]">
            BURSA
          </span>
        </div>
      </div>
    </div>
  );
};

export default Preloader;