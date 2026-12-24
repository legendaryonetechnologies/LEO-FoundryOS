import React, { useState } from 'react';
import { Flame } from 'lucide-react';

interface BrandLogoProps {
  logoUrl?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  logoUrl = 'https://www.legendaryone.in/logo.png',
  size = 'md',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);
  const dim = size === 'sm' ? 'h-7 w-7' : size === 'lg' ? 'h-11 w-11' : 'h-8 w-8';

  if (failed) {
    return (
      <div
        className={`flex shrink-0 items-center justify-center rounded-md bg-copper-600 text-white dark:bg-copper-500 dark:text-foundry-charcoal ${dim} ${className}`}
        aria-label="Legendary One"
      >
        <Flame className={size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} />
      </div>
    );
  }

  return (
    <img
      src={logoUrl}
      alt="Legendary One Logo"
      onError={() => setFailed(true)}
      className={`shrink-0 rounded-md object-contain ${dim} ${className}`}
    />
  );
};
