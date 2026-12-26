import '@testing-library/jest-dom/vitest';

// Required by @wordpress/components
global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
};

// Provide spotmapAdminData before any module reads it at import time.
window.spotmapAdminData = {
    restUrl: 'http://localhost/wp-json/spotmap/v1/',
    REDACTED: '__REDACTED__',
};

// jsdom lacks matchMedia; the WordPress Jest preset used to provide it.
window.matchMedia = ( query ) => ( {
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
} );
