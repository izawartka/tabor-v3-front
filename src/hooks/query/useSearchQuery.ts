import { useCallback, useEffect, useState } from 'react';
import {
    SEARCH_QUERY_PARAM_KEY,
    normalizeSearchQuery,
    shouldReplaceSearchQuery
} from '../../utils/search';
import { useUrlQueryParam } from './useUrlQueryParam';

interface UseSearchQueryOptions {
    queryParamKey?: string;
}

interface UseSearchQueryResult {
    query: string;
    setQuery: (nextQuery: string) => void;
}

interface SearchDraftState {
    query: string;
    observedUrlQuery: string;
    pendingUrlQueries: string[];
}

const SEARCH_URL_UPDATE_DELAY_MS = 150;

export const useSearchQuery = ({
    queryParamKey = SEARCH_QUERY_PARAM_KEY
}: UseSearchQueryOptions = {}): UseSearchQueryResult => {
    const [urlQuery, setUrlQuery] = useUrlQueryParam(queryParamKey);
    const [draft, setDraft] = useState<SearchDraftState>(() => ({
        query: urlQuery,
        observedUrlQuery: urlQuery,
        pendingUrlQueries: []
    }));

    if (urlQuery !== draft.observedUrlQuery) {
        const pendingUrlQueryIndex = draft.pendingUrlQueries.lastIndexOf(urlQuery);

        setDraft({
            query: pendingUrlQueryIndex === -1 ? urlQuery : draft.query,
            observedUrlQuery: urlQuery,
            pendingUrlQueries:
                pendingUrlQueryIndex === -1
                    ? []
                    : draft.pendingUrlQueries.slice(pendingUrlQueryIndex + 1)
        });
    }

    const { query } = draft;

    const setQuery = useCallback((nextQuery: string): void => {
        const normalizedQuery = normalizeSearchQuery(nextQuery);
        setDraft(current => ({
            ...current,
            query: nextQuery,
            pendingUrlQueries:
                normalizedQuery === current.observedUrlQuery
                    ? []
                    : [...current.pendingUrlQueries, normalizedQuery]
        }));
    }, []);

    useEffect((): (() => void) | undefined => {
        const normalizedQuery = normalizeSearchQuery(query);
        if (normalizedQuery === urlQuery) {
            return;
        }

        const replace = shouldReplaceSearchQuery(urlQuery, query);
        const timeoutId = window.setTimeout((): void => {
            setUrlQuery(query, {
                replace,
                normalizeValue: normalizeSearchQuery
            });
        }, SEARCH_URL_UPDATE_DELAY_MS);

        return (): void => {
            window.clearTimeout(timeoutId);
        };
    }, [query, setUrlQuery, urlQuery]);

    return {
        query,
        setQuery
    };
};
