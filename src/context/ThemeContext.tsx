import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { useLocation } from 'react-router-dom';

export type Theme = 'dark' | 'light';
export type BrandPresetKey = 'sage' | 'clay' | 'slate' | 'plum' | 'custom';

export interface BrandPresetOption {
  key: Exclude<BrandPresetKey, 'custom'>;
  label: string;
  hex: string;
  lightRgb: string;
  lightHoverRgb: string;
  lightDarkRgb: string;
  darkRgb: string;
  darkHoverRgb: string;
  darkDarkRgb: string;
}

export const BRAND_PRESETS: BrandPresetOption[] = [
  {
    key: 'sage',
    label: 'Matte Mineral Sage',
    hex: '#48635a',
    lightRgb: '72 99 90',
    lightHoverRgb: '58 81 73',
    lightDarkRgb: '46 66 59',
    darkRgb: '83 115 104',
    darkHoverRgb: '98 133 121',
    darkDarkRgb: '66 92 83',
  },
  {
    key: 'clay',
    label: 'Matte Dusty Clay',
    hex: '#8a4f44',
    lightRgb: '138 79 68',
    lightHoverRgb: '115 64 55',
    lightDarkRgb: '92 50 43',
    darkRgb: '156 92 80',
    darkHoverRgb: '173 107 95',
    darkDarkRgb: '130 73 63',
  },
  {
    key: 'slate',
    label: 'Matte Graphite Slate',
    hex: '#3b4454',
    lightRgb: '59 68 84',
    lightHoverRgb: '45 53 66',
    lightDarkRgb: '31 37 46',
    darkRgb: '79 91 112',
    darkHoverRgb: '95 109 133',
    darkDarkRgb: '62 72 89',
  },
  {
    key: 'plum',
    label: 'Matte Smoked Plum',
    hex: '#5d495e',
    lightRgb: '93 73 94',
    lightHoverRgb: '75 58 76',
    lightDarkRgb: '57 44 58',
    darkRgb: '110 88 112',
    darkHoverRgb: '127 103 130',
    darkDarkRgb: '89 70 91',
  },
];

function hexToRgbTriplet(hex: string): string | null {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r} ${g} ${b}`;
}

function adjustRgbTriplet(rgb: string, delta: number): string {
  return rgb
    .split(' ')
    .map((n) => Math.max(0, Math.min(255, Number(n) + delta)))
    .join(' ');
}

function getContrastForegroundTriplet(rgb: string): string {
  const [r, g, b] = rgb.split(' ').map(Number);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '17 24 39' : '255 255 255';
}

interface ThemeContextValue {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  isDark: boolean;
  isLight: boolean;
  brandPreset: BrandPresetKey;
  customAccentHex: string;
  setBrandPreset: (preset: BrandPresetKey) => void;
  setCustomAccentHex: (hex: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

const STORAGE_KEY_PUBLIC = 'rms_theme_public';
const STORAGE_KEY_DASHBOARD = 'rms_theme_dashboard';
const STORAGE_KEY_GLOBAL = 'rms_theme_override';
const STORAGE_KEY_PRESET = 'rms_brand_preset';
const STORAGE_KEY_CUSTOM_HEX = 'rms_brand_custom_hex';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();

  // Helper to determine if current route is a dashboard route
  const isDashboardRoute = (pathname: string) => {
    return pathname.startsWith('/customer') || pathname.startsWith('/admin');
  };

  const getSystemTheme = (): Theme => {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'dark';
  };

  const getInitialThemeForPath = (pathname: string): Theme => {
    if (typeof window === 'undefined') return 'dark';

    const isDashboard = isDashboardRoute(pathname);
    const storageKey = isDashboard ? STORAGE_KEY_DASHBOARD : STORAGE_KEY_PUBLIC;
    const saved = localStorage.getItem(storageKey);

    if (saved === 'dark' || saved === 'light') {
      return saved;
    }

    // Check if user set a universal global override
    const globalOverride = localStorage.getItem(STORAGE_KEY_GLOBAL);
    if (globalOverride === 'dark' || globalOverride === 'light') {
      return globalOverride;
    }

    // Default requirements:
    // Light Mode for customer and admin dashboards
    // Dark Mode for the public luxury landing page and login experience
    if (isDashboard) {
      return 'light';
    } else {
      return 'dark';
    }
  };

  const [theme, setCurrentTheme] = useState<Theme>(() => getInitialThemeForPath(location.pathname));
  const [brandPreset, setBrandPresetState] = useState<BrandPresetKey>(() => {
    if (typeof window === 'undefined') return 'sage';
    const saved = localStorage.getItem(STORAGE_KEY_PRESET) as BrandPresetKey | null;
    if (saved && (saved === 'custom' || BRAND_PRESETS.some((p) => p.key === saved))) {
      return saved;
    }
    return 'sage';
  });
  const [customAccentHex, setCustomAccentHexState] = useState<string>(() => {
    if (typeof window === 'undefined') return '#48635a';
    return localStorage.getItem(STORAGE_KEY_CUSTOM_HEX) || '#48635a';
  });

  const applyThemeToDOM = (newTheme: Theme) => {
    const root = document.documentElement;
    if (newTheme === 'dark') {
      root.classList.remove('light');
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.classList.add('light');
      root.setAttribute('data-theme', 'light');
      root.style.colorScheme = 'light';
    }
  };

  const applyBrandAccentToDOM = useCallback(
    (activeTheme: Theme, preset: BrandPresetKey, hex: string) => {
      const root = document.documentElement;
      if (preset === 'custom') {
        const rgb = hexToRgbTriplet(hex);
        if (rgb) {
          root.style.setProperty('--primary', rgb);
          root.style.setProperty('--primary-hover', adjustRgbTriplet(rgb, -18));
          root.style.setProperty('--primary-dark', adjustRgbTriplet(rgb, -36));
          root.style.setProperty('--primary-foreground', getContrastForegroundTriplet(rgb));
          return;
        }
      }
      const found = BRAND_PRESETS.find((p) => p.key === preset) || BRAND_PRESETS[0];
      const activeRgb = activeTheme === 'dark' ? found.darkRgb : found.lightRgb;
      root.style.setProperty('--primary', activeRgb);
      root.style.setProperty(
        '--primary-hover',
        activeTheme === 'dark' ? found.darkHoverRgb : found.lightHoverRgb
      );
      root.style.setProperty(
        '--primary-dark',
        activeTheme === 'dark' ? found.darkDarkRgb : found.lightDarkRgb
      );
      root.style.setProperty('--primary-foreground', getContrastForegroundTriplet(activeRgb));
    },
    []
  );

  // Sync with DOM on mount and theme change
  useEffect(() => {
    applyThemeToDOM(theme);
    applyBrandAccentToDOM(theme, brandPreset, customAccentHex);
  }, [theme, brandPreset, customAccentHex, applyBrandAccentToDOM]);

  // Adjust theme on route change if user hasn't explicitly set conflicting manual choice
  useEffect(() => {
    const isDashboard = isDashboardRoute(location.pathname);
    const storageKey = isDashboard ? STORAGE_KEY_DASHBOARD : STORAGE_KEY_PUBLIC;
    const saved = localStorage.getItem(storageKey);

    if (saved === 'dark' || saved === 'light') {
      if (saved !== theme) {
        setCurrentTheme(saved);
      }
    } else {
      // Apply the section default
      const defaultForSection: Theme = isDashboard ? 'light' : 'dark';
      if (defaultForSection !== theme) {
        setCurrentTheme(defaultForSection);
      }
    }
  }, [location.pathname]);

  const setTheme = useCallback(
    (newTheme: Theme) => {
      setCurrentTheme(newTheme);
      applyThemeToDOM(newTheme);

      const isDashboard = isDashboardRoute(location.pathname);
      const storageKey = isDashboard ? STORAGE_KEY_DASHBOARD : STORAGE_KEY_PUBLIC;
      localStorage.setItem(storageKey, newTheme);
      localStorage.setItem(STORAGE_KEY_GLOBAL, newTheme);
    },
    [location.pathname]
  );

  const toggleTheme = useCallback(() => {
    const nextTheme: Theme = theme === 'dark' ? 'light' : 'dark';
    setTheme(nextTheme);
  }, [theme, setTheme]);

  const setBrandPreset = useCallback((preset: BrandPresetKey) => {
    setBrandPresetState(preset);
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_PRESET, preset);
    }
  }, []);

  const setCustomAccentHex = useCallback((hex: string) => {
    setCustomAccentHexState(hex);
    setBrandPresetState('custom');
    if (typeof window !== 'undefined') {
      localStorage.setItem(STORAGE_KEY_CUSTOM_HEX, hex);
      localStorage.setItem(STORAGE_KEY_PRESET, 'custom');
    }
  }, []);

  const value = useMemo(
    () => ({
      theme,
      toggleTheme,
      setTheme,
      isDark: theme === 'dark',
      isLight: theme === 'light',
      brandPreset,
      customAccentHex,
      setBrandPreset,
      setCustomAccentHex,
    }),
    [theme, toggleTheme, setTheme, brandPreset, customAccentHex, setBrandPreset, setCustomAccentHex]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

