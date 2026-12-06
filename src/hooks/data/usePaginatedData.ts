import { useCallback, useEffect, useRef, useState } from 'react';
import type {
    ApiPaginatedResponse,
    ApiPaginatedResponseFirstPage,
    ApiPaginationInfo
} from '../../types/api';
import { ApiError, HTTP_ERROR_GENERIC_MESSAGE } from '../../services/httpService';

export interface UsePaginatedDataOptions<ItemT, MetaT> {
    enabled: boolean;
    loader: (page: number, signal?: AbortSignal) => Promise<ApiPaginatedResponse<ItemT, MetaT>>;
    isPageCached?: (page: number) => boolean;
}

export interface UsePaginatedDataResult<ItemT, MetaT> {
    meta: MetaT | null;
    items: ItemT[];
    hasMore: boolean;
    isInitialLoading: boolean;
    isLoadingMore: boolean;
    initialError: string | null;
    loadingMoreError: string | null;
    loadMore: () => void;
    reload: () => void;
}

interface PaginatedState<ItemT, MetaT> {
    enabled: boolean;
    reloadToken: number;
    loader: UsePaginatedDataOptions<ItemT, MetaT>['loader'];
    isPageCached: UsePaginatedDataOptions<ItemT, MetaT>['isPageCached'];
    meta: MetaT | null;
    paginationInfo: ApiPaginationInfo | null;
    items: ItemT[];
    page: number;
    isInitialLoading: boolean;
    isLoadingMore: boolean;
    initialError: string | null;
    loadingMoreError: string | null;
}

const toErrorMessage = (error: unknown): string => {
    if (error instanceof ApiError) {
        return error.message;
    }

    return HTTP_ERROR_GENERIC_MESSAGE;
};

const createInitialState = <ItemT, MetaT>(
    enabled: boolean,
    reloadToken: number,
    loader: UsePaginatedDataOptions<ItemT, MetaT>['loader'],
    isPageCached: UsePaginatedDataOptions<ItemT, MetaT>['isPageCached']
): PaginatedState<ItemT, MetaT> => ({
    enabled,
    reloadToken,
    loader,
    isPageCached,
    meta: null,
    paginationInfo: null,
    items: [],
    page: 0,
    isInitialLoading: enabled,
    isLoadingMore: false,
    initialError: null,
    loadingMoreError: null
});

export const usePaginatedData = <ItemT, MetaT>({
    enabled,
    loader,
    isPageCached
}: UsePaginatedDataOptions<ItemT, MetaT>): UsePaginatedDataResult<ItemT, MetaT> => {
    const [reloadToken, setReloadToken] = useState<number>(0);
    const [state, setState] = useState<PaginatedState<ItemT, MetaT>>(() =>
        createInitialState(enabled, reloadToken, loader, isPageCached)
    );
    const requestControllerRef = useRef<AbortController | null>(null);
    const requestIdRef = useRef<number>(0);

    if (
        state.enabled !== enabled ||
        state.reloadToken !== reloadToken ||
        state.loader !== loader ||
        state.isPageCached !== isPageCached
    ) {
        setState(createInitialState(enabled, reloadToken, loader, isPageCached));
    }

    const isCurrentState = useCallback(
        (current: PaginatedState<ItemT, MetaT>): boolean =>
            current.enabled === enabled &&
            current.reloadToken === reloadToken &&
            current.loader === loader &&
            current.isPageCached === isPageCached,
        [enabled, isPageCached, loader, reloadToken]
    );

    const loadPage = useCallback(
        async (targetPage: number): Promise<void> => {
            requestControllerRef.current?.abort();

            const controller = new AbortController();
            requestControllerRef.current = controller;
            const requestId = requestIdRef.current + 1;
            requestIdRef.current = requestId;

            if (targetPage > 0) {
                setState(current =>
                    isCurrentState(current)
                        ? { ...current, isLoadingMore: true, loadingMoreError: null }
                        : current
                );
            }

            try {
                const response = await loader(targetPage, controller.signal);

                if (controller.signal.aborted || requestId !== requestIdRef.current) {
                    return;
                }

                if (targetPage === 0) {
                    const firstPageResponse = response as ApiPaginatedResponseFirstPage<
                        ItemT,
                        MetaT
                    >;
                    const pageCount = firstPageResponse.pagination_info.page_count;
                    let lastLoadedPage = 0;
                    let mergedItems = response.items;

                    for (let nextPage = 1; nextPage < pageCount; nextPage += 1) {
                        if (!isPageCached?.(nextPage)) {
                            break;
                        }

                        const cachedPageResponse = await loader(nextPage, controller.signal);

                        if (controller.signal.aborted || requestId !== requestIdRef.current) {
                            return;
                        }

                        mergedItems = [...mergedItems, ...cachedPageResponse.items];
                        lastLoadedPage = nextPage;
                    }

                    setState(current =>
                        isCurrentState(current)
                            ? {
                                  ...current,
                                  meta: firstPageResponse.meta,
                                  paginationInfo: firstPageResponse.pagination_info,
                                  items: mergedItems,
                                  page: lastLoadedPage
                              }
                            : current
                    );
                } else {
                    setState(current =>
                        isCurrentState(current)
                            ? {
                                  ...current,
                                  items: [...current.items, ...response.items],
                                  page: targetPage
                              }
                            : current
                    );
                }
            } catch (error) {
                if (controller.signal.aborted || requestId !== requestIdRef.current) {
                    return;
                }

                const message = toErrorMessage(error);
                setState(current =>
                    isCurrentState(current)
                        ? targetPage === 0
                            ? { ...current, initialError: message }
                            : { ...current, loadingMoreError: message }
                        : current
                );
            } finally {
                if (requestId === requestIdRef.current) {
                    requestControllerRef.current = null;
                    setState(current =>
                        isCurrentState(current)
                            ? targetPage === 0
                                ? { ...current, isInitialLoading: false }
                                : { ...current, isLoadingMore: false }
                            : current
                    );
                }
            }
        },
        [isCurrentState, isPageCached, loader]
    );

    useEffect((): (() => void) | undefined => {
        if (!enabled) {
            requestControllerRef.current?.abort();
            requestIdRef.current += 1;
            requestControllerRef.current = null;
            return;
        }

        let isCurrentEffect = true;
        void Promise.resolve().then((): void => {
            if (isCurrentEffect) {
                void loadPage(0);
            }
        });

        return (): void => {
            isCurrentEffect = false;
            requestControllerRef.current?.abort();
            requestIdRef.current += 1;
            requestControllerRef.current = null;
        };
    }, [enabled, loadPage]);

    const { isInitialLoading, isLoadingMore, paginationInfo, page } = state;

    const loadMore = useCallback((): void => {
        if (!enabled || isInitialLoading || isLoadingMore) {
            return;
        }

        if (paginationInfo === null) {
            return;
        }

        const nextPage = page + 1;
        if (nextPage >= paginationInfo.page_count) {
            return;
        }

        void loadPage(nextPage);
    }, [enabled, isInitialLoading, isLoadingMore, loadPage, page, paginationInfo]);

    const reload = useCallback((): void => {
        setReloadToken(current => current + 1);
    }, []);

    const hasMore = state.paginationInfo ? state.page + 1 < state.paginationInfo.page_count : false;

    return {
        meta: state.meta,
        items: state.items,
        hasMore,
        isInitialLoading: state.isInitialLoading,
        isLoadingMore: state.isLoadingMore,
        initialError: state.initialError,
        loadingMoreError: state.loadingMoreError,
        loadMore,
        reload
    };
};
