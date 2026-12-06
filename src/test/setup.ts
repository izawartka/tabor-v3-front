import '@testing-library/jest-dom/vitest';

const jsdomWindow = (window as Window & { jsdom?: { window: Window } }).jsdom?.window;

if (jsdomWindow) {
    Object.defineProperty(window, 'localStorage', {
        configurable: true,
        value: jsdomWindow.localStorage
    });
}

Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn()
    }))
});
