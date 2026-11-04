// src/lib/api.ts
import { createClient } from '@/lib/supabase/client';

// ===== Session Cache =====
// Supabase getSession() adds ~50-100ms per call. We cache it for 50s
// (well within the 1hr token lifetime) to avoid redundant round-trips.
let _sessionCache: { token: string; expiresAt: number } | null = null;

async function getCachedToken(): Promise<string | null> {
    const now = Date.now();
    if (_sessionCache && now < _sessionCache.expiresAt) {
        return _sessionCache.token;
    }
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
        _sessionCache = null;
        return null;
    }
    _sessionCache = { token: session.access_token, expiresAt: now + 50_000 };
    return _sessionCache.token;
}

/** Call this on logout to clear the cached session token. */
export function clearSessionCache() {
    _sessionCache = null;
}

/**
 * Error API yang tetap instanceof Error sehingga caller dapat membaca
 * pesan backend via err.message, plus status/errors untuk handling spesifik.
 */
export class ApiError extends Error {
    status: number
    errors?: unknown

    constructor(status: number, message: string, errors?: unknown) {
        super(message)
        this.name = 'ApiError'
        this.status = status
        this.errors = errors
    }
}

/**
 * Custom fetch wrapper that automatically attaches the user's Supabase JWT
 * to the Authorization header when calling the backend API.
 */
export async function apiFetch<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = await getCachedToken();

    const headers = new Headers(options.headers);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    // Set default content type if not provided
    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    // Path relatif: browser memakai origin halaman yang sedang dibuka, jadi
    // localhost:3000 dan hostname tunnel sama-sama jalan lewat rewrite /api/v1.
    // NEXT_PUBLIC_API_URL hanya untuk saat backend sengaja diarahkan ke host lain.
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    // Ensure endpoint starts with a slash
    const url = `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const response = await fetch(url, {
        ...options,
        headers,
    });

    // If 401, token may have been rotated — clear cache and retry once
    if (response.status === 401) {
        _sessionCache = null;
        const freshToken = await getCachedToken();
        if (freshToken) {
            headers.set('Authorization', `Bearer ${freshToken}`);
            const retryResponse = await fetch(url, { ...options, headers });
            const retryData = await retryResponse.json().catch(() => null);
            if (!retryResponse.ok) {
                throw new ApiError(
                    retryResponse.status,
                    retryData?.message || retryResponse.statusText,
                    retryData?.errors
                );
            }
            return retryData as T;
        }
        // No fresh token available — session truly expired, throw so callers can redirect
        throw new ApiError(401, 'Sesi Anda telah berakhir. Silakan login kembali.');
    }

    const data = await response.json().catch(() => null);

    if (!response.ok) {
        throw new ApiError(
            response.status,
            data?.message || response.statusText,
            data?.errors
        );
    }

    return data as T;
}

export function getApiErrorMessage(error: unknown, fallback: string): string {
    if (
        error &&
        typeof error === 'object' &&
        'message' in error &&
        typeof error.message === 'string' &&
        error.message
    ) {
        return error.message
    }
    return fallback
}
