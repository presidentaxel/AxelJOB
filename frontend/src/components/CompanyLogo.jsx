import { useState } from 'react';
import { HiBuildingOffice2 } from 'react-icons/hi2';

function getCompanyLogoUrl(companyName) {
  if (!companyName || typeof companyName !== 'string') return null;
  try {
    const base = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
    const path = `/api/company-logo?company=${encodeURIComponent(companyName.trim())}`;
    return base ? `${base}${path}` : path;
  } catch {
    return null;
  }
}

export default function CompanyLogo({ companyName, className, size = 40 }) {
  const [failed, setFailed] = useState(false);
  const url = getCompanyLogoUrl(companyName);
  const trimmed = (companyName || '').trim();
  // Initiales (lettres ou chiffres) ; entreprise inconnue : icône neutre, jamais « ? » (AXE-1571).
  const monogram = trimmed
    .split(/\s+/)
    .map((w) => w.match(/[\p{L}\p{N}]/u)?.[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();
  if (failed || !url) {
    return (
      <div
        className={`company-logo-fallback ${className || ''}`}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
        aria-hidden
      >
        {monogram || <HiBuildingOffice2 size="60%" />}
      </div>
    );
  }
  return (
    <img
      src={url}
      alt=""
      className={className}
      width={size}
      height={size}
      onError={() => setFailed(true)}
      style={{ width: size, height: size, objectFit: 'contain' }}
    />
  );
}
