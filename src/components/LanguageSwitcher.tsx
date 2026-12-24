import React from 'react';
import { Globe } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../lib/i18n.ts';
import type { Lang } from '../lib/math.ts';

interface LanguageSwitcherProps {
  lang: Lang;
  onChange: (lang: Lang) => void;
  compact?: boolean;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ lang, onChange, compact }) => {
  return (
    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap">
      <Globe className="w-3.5 h-3.5 shrink-0 text-slate-500" />
      <select
        aria-label="Select language"
        value={lang}
        onChange={(e) => onChange(e.target.value as Lang)}
        className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
      >
        {SUPPORTED_LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} className="text-slate-900 bg-white">
            {compact ? `${l.label} · ${l.nativeName}` : `${l.nativeName}${l.dir === 'rtl' ? ' (RTL)' : ''}`}
          </option>
        ))}
      </select>
    </label>
  );
};
