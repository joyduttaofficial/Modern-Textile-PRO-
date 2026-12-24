import { generateSafeId } from './math.ts';
import type { VisitorEventType } from './types.ts';

const VISITOR_SESSION_KEY = 'fabricos_visitor_session_v1';
const SIGNUP_ATTRIBUTION_KEY = 'fabricos_signup_attr_v1';
const ANALYTICS_CONSENT_KEY = 'fabricos_analytics_consent_v1';

export type AnalyticsConsentState = 'granted' | 'declined' | 'unset';

export interface VisitorTelemetry {
  sessionId: string;
  eventType: VisitorEventType;
  path: string;
  referrer: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  deviceType: 'desktop' | 'mobile' | 'tablet';
  browser: string;
  os: string;
  language: string;
  timezone: string;
  countryHint: string;
  screenSize: string;
}

export function getAnalyticsConsent(): AnalyticsConsentState {
  try {
    const val = localStorage.getItem(ANALYTICS_CONSENT_KEY);
    if (val === 'granted' || val === 'declined') return val;
    return 'unset';
  } catch {
    return 'unset';
  }
}

export function setAnalyticsConsent(state: 'granted' | 'declined'): void {
  try {
    localStorage.setItem(ANALYTICS_CONSENT_KEY, state);
  } catch {
    // Ignore storage errors
  }
}

export function getOrCreateVisitorSessionId(): string {
  try {
    const existing = sessionStorage.getItem(VISITOR_SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing;
    const created = generateSafeId('vs');
    sessionStorage.setItem(VISITOR_SESSION_KEY, created);
    return created;
  } catch {
    return generateSafeId('vs');
  }
}

export function detectDeviceType(): 'desktop' | 'mobile' | 'tablet' {
  if (typeof navigator === 'undefined') return 'desktop';
  const ua = navigator.userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua) || (window.innerWidth >= 768 && window.innerWidth <= 1024)) {
    return 'tablet';
  }
  if (/mobi|android|iphone|ipod/.test(ua) || window.innerWidth < 768) {
    return 'mobile';
  }
  return 'desktop';
}

export function detectBrowser(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent;
  if (/Edg\//i.test(ua)) return 'Edge';
  if (/OPR\//i.test(ua) || /Opera/i.test(ua)) return 'Opera';
  if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) return 'Chrome';
  if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) return 'Safari';
  if (/Firefox\//i.test(ua)) return 'Firefox';
  return 'Other';
}

export function detectOS(): string {
  if (typeof navigator === 'undefined') return 'Unknown';
  const ua = navigator.userAgent;
  if (/Windows NT/i.test(ua)) return 'Windows';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
  if (/Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

export function guessCountryFromTimezone(tz: string): string {
  const map: Record<string, string> = {
    'Asia/Dhaka': 'BD',
    'Asia/Kolkata': 'IN',
    'Asia/Calcutta': 'IN',
    'Asia/Karachi': 'PK',
    'Asia/Kathmandu': 'NP',
    'Asia/Colombo': 'LK',
    'Asia/Dubai': 'AE',
    'Asia/Riyadh': 'SA',
    'Asia/Kuala_Lumpur': 'MY',
    'Europe/London': 'GB',
    'America/New_York': 'US',
    'America/Los_Angeles': 'US',
    'America/Chicago': 'US',
  };
  return map[tz] || 'GLOBAL';
}

export function classifyTrafficSource(referrer: string, utmSource?: string): string {
  if (utmSource) {
    if (utmSource === 'staff_invite') return 'Referral';
    return 'Campaign';
  }
  const r = (referrer || 'direct').toLowerCase();
  if (!r || r === 'direct' || r === 'internal') return 'Direct';
  if (/google|bing|yahoo|duckduckgo|yandex/.test(r)) return 'Search';
  if (/facebook|instagram|linkedin|twitter|x\.com|tiktok|youtube|whatsapp/.test(r)) return 'Social';
  return 'Referral';
}

export function captureVisitorTelemetry(
  eventType: VisitorEventType,
  pathOverride?: string
): VisitorTelemetry {
  const params = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
  let referrer = 'direct';
  if (typeof document !== 'undefined' && document.referrer) {
    try {
      const refUrl = new URL(document.referrer);
      if (refUrl.host !== window.location.host) {
        referrer = refUrl.host.slice(0, 120);
      } else {
        referrer = 'internal';
      }
    } catch {
      referrer = 'direct';
    }
  }

  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const utmSource = (params.get('utm_source') || '').trim().slice(0, 60);
  const utmMedium = (params.get('utm_medium') || '').trim().slice(0, 60);
  const utmCampaign = (params.get('utm_campaign') || '').trim().slice(0, 80);

  const telemetry: VisitorTelemetry = {
    sessionId: getOrCreateVisitorSessionId(),
    eventType,
    path: (pathOverride || (typeof window !== 'undefined' ? window.location.pathname : '/')).slice(0, 120),
    referrer: (referrer || 'direct').slice(0, 120),
    utmSource: utmSource || (params.get('invite') ? 'staff_invite' : ''),
    utmMedium,
    utmCampaign,
    deviceType: detectDeviceType(),
    browser: detectBrowser(),
    os: detectOS(),
    language: (params.get('lang') || (typeof navigator !== 'undefined' ? navigator.language.slice(0, 10) : 'en')).slice(0, 16),
    timezone: tz.slice(0, 60),
    countryHint: guessCountryFromTimezone(tz),
    screenSize: typeof window !== 'undefined' ? `${window.innerWidth}x${window.innerHeight}`.slice(0, 20) : '',
  };

  if (eventType === 'pageview') {
    try {
      if (!localStorage.getItem(SIGNUP_ATTRIBUTION_KEY)) {
        const attr = telemetry.utmSource
          ? `${telemetry.utmSource}${telemetry.utmCampaign ? `/${telemetry.utmCampaign}` : ''}`
          : telemetry.referrer;
        localStorage.setItem(SIGNUP_ATTRIBUTION_KEY, attr.slice(0, 100));
      }
    } catch {
      // Ignore storage errors
    }
  }

  return telemetry;
}

export function getSavedSignupSource(): string {
  try {
    return (localStorage.getItem(SIGNUP_ATTRIBUTION_KEY) || 'direct').slice(0, 100);
  } catch {
    return 'direct';
  }
}

export function hasLoggedSessionPageview(): boolean {
  try {
    return sessionStorage.getItem('fabricos_pv_logged_v1') === '1';
  } catch {
    return false;
  }
}

export function markSessionPageviewLogged(): void {
  try {
    sessionStorage.setItem('fabricos_pv_logged_v1', '1');
  } catch {
    // Ignore
  }
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const esc = (val: string | number) => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
