import { queryCache } from './queryCache';
// src/lib/api.ts
import { createClient } from '@/lib/supabase/client';

// Cache sesi selama 50 detik (di bawah masa aktif token 1 jam) untuk menghemat ~50-100ms per request.
let _sessionCache: { token: string; expiresAt: number } | null = null;
let _pendingTokenPromise: Promise<string | null> | null = null;

let sessionVersion = 0;

async function getCachedToken(): Promise<string | null> {
    const now = Date.now();
    if (_sessionCache && now < _sessionCache.expiresAt) {
        return _sessionCache.token;
    }
    if (_pendingTokenPromise) {
        return _pendingTokenPromise;
    }
    const version = sessionVersion;
    _pendingTokenPromise = (async () => {
        try {
            const supabase = createClient();
            const { data: { session } } = await supabase.auth.getSession();
            if (version !== sessionVersion) return null;
            if (!session?.access_token) {
                _sessionCache = null;
                return null;
            }
            _sessionCache = { token: session.access_token, expiresAt: Date.now() + 50_000 };
            return _sessionCache.token;
        } finally {
            if (version === sessionVersion) _pendingTokenPromise = null;
        }
    })();
    return _pendingTokenPromise;
}

/** Call this on logout to clear the cached session token. */
export function clearSessionCache() {
    sessionVersion++;
    _sessionCache = null;
    _pendingTokenPromise = null;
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

export async function apiFetch<T = unknown>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const invalidateWrites = () => {
        if (!options.method || options.method.toUpperCase() === 'GET' || endpoint === '/staff-alat/scan-deadlines') return;
        const root = '/' + endpoint.replace(/^\//, '').split(/[/?]/)[0];
        queryCache.invalidate(root, true);
        if (root === '/admin' || root === '/rbac') queryCache.invalidate('/users', true);
        if (root === '/inventaris') queryCache.invalidate('/staff-alat/dashboard/stats', true);
        if (root === '/staff-alat') queryCache.invalidate('/inventaris', true);
    };
    const version = sessionVersion;
    const token = await getCachedToken();

    const headers = new Headers(options.headers);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
        headers.set('Content-Type', 'application/json');
    }

    // Path relatif memakai origin halaman yang sedang dibuka lewat rewrite /api/v1.
    const baseUrl = process.env.NEXT_PUBLIC_API_URL || '/api/v1';
    const url = `${baseUrl}${endpoint.startsWith('/') ? '' : '/'}${endpoint}`;

    const response = await fetch(url, {
        ...options,
        headers,
    });

    // If 401, token may have been rotated — clear cache and retry once
    if (response.status === 401 && version === sessionVersion) {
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
            invalidateWrites();
            return retryData as T;
        }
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

    invalidateWrites();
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
