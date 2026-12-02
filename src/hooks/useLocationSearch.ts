import { useCallback, useEffect, useRef, useState } from 'react';
import { locationService } from '@/services/locationService';
import { LocationSuggestion } from '@/types/location';

export interface UseLocationSearchOptions {
  minLength?: number;
  debounceMs?: number;
  limit?: number;
  autocomplete?: boolean;
}

export function useLocationSearch(options?: UseLocationSearchOptions) {
  const minLength = options?.minLength ?? 3;
  const debounceMs = options?.debounceMs ?? 400;
  const limit = options?.limit ?? 6;
  const autocomplete = options?.autocomplete ?? true;

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [provider, setProvider] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cacheRef = useRef<Map<string, { provider: string; results: LocationSuggestion[] }>>(
    new Map()
  );
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestQueryRef = useRef<string>('');

  const executeSearch = useCallback(
    async (rawQuery: string) => {
      const normalized = rawQuery.trim().replace(/\s+/g, ' ');
      if (normalized.length < minLength) {
        setSuggestions([]);
        setError(null);
        setIsLoading(false);
        return;
      }

      const cacheKey = `${normalized.toLowerCase()}::${limit}::${autocomplete}`;
      const cached = cacheRef.current.get(cacheKey);
      if (cached) {
        setSuggestions(cached.results);
        setProvider(cached.provider);
        setError(null);
        setIsLoading(false);
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;
      latestQueryRef.current = normalized;

      setIsLoading(true);
      setError(null);

      try {
        const res = await locationService.geocode(normalized, {
          limit,
          autocomplete,
          signal: controller.signal,
        });
        if (latestQueryRef.current !== normalized) {
          return;
        }
        cacheRef.current.set(cacheKey, res);
        setProvider(res.provider);
        setSuggestions(res.results);
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          return;
        }
        if (latestQueryRef.current === normalized) {
          setError(err?.message || 'Unable to search address suggestions.');
          setSuggestions([]);
        }
      } finally {
        if (latestQueryRef.current === normalized) {
          setIsLoading(false);
        }
      }
    },
    [autocomplete, limit, minLength]
  );

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < minLength) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      executeSearch(trimmed);
    }, debounceMs);

    return () => {
      clearTimeout(timer);
    };
  }, [query, minLength, debounceMs, executeSearch]);

  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const retry = useCallback(() => {
    if (query.trim().length >= minLength) {
      const normalized = query.trim().replace(/\s+/g, ' ');
      const cacheKey = `${normalized.toLowerCase()}::${limit}::${autocomplete}`;
      cacheRef.current.delete(cacheKey);
      executeSearch(normalized);
    }
  }, [query, minLength, limit, autocomplete, executeSearch]);

  const clear = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setQuery('');
    setSuggestions([]);
    setError(null);
    setIsLoading(false);
  }, []);

  return {
    query,
    setQuery,
    suggestions,
    provider,
    isLoading,
    error,
    retry,
    clear,
    executeSearch,
  };
}
