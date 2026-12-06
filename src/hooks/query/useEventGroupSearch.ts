import { useCallback, useEffect, useState } from 'react';
import { ApiError, HTTP_ERROR_GENERIC_MESSAGE } from '../../services/httpService';
import type { ApiSearchResponse } from '../../types/api';
import { isSearchQueryActive, normalizeSearchQuery } from '../../utils/search';

interface UseEventGroupSearchOptions {
    query: string;
    minQueryLength: number;
    loader: (query: string, signal?: AbortSignal) => Promise<ApiSearchResponse>;
}

interface UseEventGroupSearchResult {
    normalizedQuery: string;
    isActive: boolean;
    data: ApiSearchResponse | null;
    isLoading: boolean;
    error: string | null;
    reload: () => void;
}

type SearchStatus = 'idle' | 'loading' | 'success' | 'error';

interface SearchState {
    query: string;
    isActive: boolean;
    reloadToken: number;
    loader: (query: string, signal?: AbortSignal) => Promise<ApiSearchResponse>;
    status: SearchStatus;
    data: ApiSearchResponse | null;
    error: string | null;
}

const SEARCH_REQUEST_DELAY_MS = 150;

const toErrorMessage = (error: unknown): string => {
    if (error instanceof ApiError) {
        return error.message;
    }

    return HTTP_ERROR_GENERIC_MESSAGE;
};

export const useEventGroupSearch = ({
    query,
    minQueryLength,
    loader
}: UseEventGroupSearchOptions): UseEventGroupSearchResult => {
    const normalizedQuery = normalizeSearchQuery(query);
    const isActive = isSearchQueryActive(normalizedQuery, minQueryLength);
    const [reloadToken, setReloadToken] = useState<number>(0);
    const [state, setState] = useState<SearchState>(() => ({
        query: normalizedQuery,
        isActive,
        reloadToken,
        loader,
        status: isActive ? 'loading' : 'idle',
        data: null,
        error: null
    }));

    if (
        state.query !== normalizedQuery ||
        state.isActive !== isActive ||
        state.reloadToken !== reloadToken ||
        state.loader !== loader
    ) {
        setState({
            query: normalizedQuery,
            isActive,
            reloadToken,
            loader,
            status: isActive ? 'loading' : 'idle',
            data: null,
            error: null
        });
    }

    useEffect((): (() => void) | undefined => {
        if (!isActive) {
            return;
        }

        const controller = new AbortController();
        const timeoutId = window.setTimeout((): void => {
            const run = async (): Promise<void> => {
                try {
                    const response = await loader(normalizedQuery, controller.signal);
                    if (!controller.signal.aborted) {
                        setState(current =>
                            current.query === normalizedQuery &&
                            current.isActive &&
                            current.reloadToken === reloadToken &&
                            current.loader === loader
                                ? { ...current, status: 'success', data: response, error: null }
                                : current
                        );
                    }
                } catch (err) {
                    if (!controller.signal.aborted) {
                        setState(current =>
                            current.query === normalizedQuery &&
                            current.isActive &&
                            current.reloadToken === reloadToken &&
                            current.loader === loader
                                ? { ...current, status: 'error', error: toErrorMessage(err) }
                                : current
                        );
                    }
                }
            };

            void run();
        }, SEARCH_REQUEST_DELAY_MS);

        return (): void => {
            window.clearTimeout(timeoutId);
            controller.abort();
        };
    }, [isActive, loader, normalizedQuery, reloadToken]);

    const reload = useCallback((): void => {
        setReloadToken(current => current + 1);
    }, []);

    return {
        normalizedQuery,
        isActive,
        data: state.data,
        isLoading: state.status === 'loading',
        error: state.error,
        reload
    };
};
