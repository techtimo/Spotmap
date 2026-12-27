import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { BoundsManager } from '../BoundsManager';
import type { SpotmapOptions } from '../types';

// ---------------------------------------------------------------------------
// leaflet-easybutton adds itself as a side effect to the L global at import
// time — mock it so ButtonManager can be imported without errors.
// ---------------------------------------------------------------------------
vi.mock( 'leaflet-easybutton', () => ( {} ) );

const mockFullScreenAddTo = vi.fn();
const MockFullScreen = vi.fn().mockImplementation( function () {
    return {
        addTo: mockFullScreenAddTo,
    };
} );
vi.mock( 'leaflet.fullscreen', () => ( {
    FullScreen: MockFullScreen,
    default: MockFullScreen,
} ) );

// ---------------------------------------------------------------------------
// Minimal Leaflet mock
// ---------------------------------------------------------------------------

type EventHandler = ( e?: unknown ) => void;

/** Creates a simple event emitter that also captures .on() calls. */
function createEventEmitter() {
    const listeners: Record< string, EventHandler[] > = {};
    return {
        on( event: string, handler: EventHandler ) {
            ( listeners[ event ] ??= [] ).push( handler );
            return this;
        },
        _fire( event: string, e?: unknown ) {
            listeners[ event ]?.forEach( ( h ) => h( e ) );
        },
    };
}

function invalidBounds() {
    return {
        isValid: () => false,
        extend: vi.fn().mockReturnThis(),
        toBBoxString: () => '0,0,0,0',
    };
}

let capturedGpxEmitter: ReturnType< typeof createEventEmitter > | null;

function buildLeafletMock() {
    capturedGpxEmitter = null;

    const mockPane = Object.assign( document.createElement( 'div' ), {
        style: { zIndex: '' },
    } );

    const mockMap = {
        scrollWheelZoom: { enable: vi.fn(), disable: vi.fn() },
        once: vi.fn(),
        fitBounds: vi.fn(),
        setView: vi.fn(),
        hasLayer: vi.fn().mockReturnValue( true ),
        getContainer: vi
            .fn()
            .mockReturnValue( document.createElement( 'div' ) ),
        invalidateSize: vi.fn(),
        removeLayer: vi.fn(),
        attributionControl: { setPrefix: vi.fn() },
        createPane: vi.fn(),
        getPane: vi.fn().mockReturnValue( mockPane ),
    };

    const mockLayerControl = {
        addBaseLayer: vi.fn().mockReturnThis(),
        addOverlay: vi.fn().mockReturnThis(),
        removeLayer: vi.fn().mockReturnThis(),
        addTo: vi.fn().mockReturnThis(),
    };

    const mockFeatureGroup = {
        addLayer: vi.fn().mockReturnThis(),
        addTo: vi.fn().mockReturnThis(),
        getBounds: vi.fn().mockReturnValue( invalidBounds() ),
    };

    return {
        mockMap,
        L: {
            map: vi.fn().mockReturnValue( mockMap ),
            control: {
                layers: vi.fn().mockReturnValue( mockLayerControl ),
                scale: vi.fn().mockReturnValue( { addTo: vi.fn() } ),
            },
            Control: {},
            tileLayer: Object.assign(
                vi.fn().mockReturnValue( { addTo: vi.fn().mockReturnThis() } ),
                {
                    wms: vi.fn().mockReturnValue( {
                        addTo: vi.fn().mockReturnThis(),
                    } ),
                }
            ),
            featureGroup: vi.fn().mockReturnValue( mockFeatureGroup ),
            latLngBounds: vi.fn().mockImplementation( () => invalidBounds() ),
            GPX: vi.fn().mockImplementation( function () {
                const emitter = createEventEmitter();
                capturedGpxEmitter = emitter;
                return Object.assign( emitter, {
                    addTo: vi.fn().mockReturnThis(),
                    get_distance: vi.fn().mockReturnValue( 0 ),
                    get_moving_time: vi.fn().mockReturnValue( 0 ),
                    get_total_time: vi.fn().mockReturnValue( 0 ),
                    get_elevation_gain: vi.fn().mockReturnValue( 0 ),
                    get_elevation_loss: vi.fn().mockReturnValue( 0 ),
                    get_elevation_max: vi.fn().mockReturnValue( 0 ),
                    get_elevation_min: vi.fn().mockReturnValue( 0 ),
                    get_elevation_data: vi.fn().mockReturnValue( [] ),
                    get_moving_speed: vi.fn().mockReturnValue( 0 ),
                    get_duration_string: vi.fn().mockReturnValue( '' ),
                    m_to_km: vi.fn().mockReturnValue( 0 ),
                } );
            } ),
            BeautifyIcon: {
                icon: vi.fn().mockReturnValue( {} ),
            },
            easyBar: vi
                .fn()
                .mockReturnValue( { addTo: vi.fn().mockReturnThis() } ),
            easyButton: vi
                .fn()
                .mockReturnValue( { addTo: vi.fn().mockReturnThis() } ),
            polyline: vi
                .fn()
                .mockReturnValue( { addTo: vi.fn().mockReturnThis() } ),
            canvas: vi.fn().mockReturnValue( {} ),
            svg: vi.fn().mockReturnValue( {} ),
        },
    };
}

function buildSpotmapjsobj() {
    return {
        ajaxUrl: 'http://localhost/wp-admin/admin-ajax.php',
        maps: {
            openstreetmap: {
                label: 'OpenStreetMap',
                url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
                options: {},
                wms: false,
            },
        },
        overlays: {},
        url: 'http://localhost/wp-content/plugins/spotmap/public/',
        feeds: [ 'timo' ],
        defaultValues: { color: 'blue', splitlines: '12' },
        marker: {},
    };
}

function mockFetch( data: unknown ) {
    global.fetch = vi.fn().mockResolvedValue( {
        ok: true,
        json: vi.fn().mockResolvedValue( data ),
    } ) as unknown as typeof fetch;
}

function makeOptions(
    overrides: Partial< SpotmapOptions > = {}
): SpotmapOptions {
    const el = document.createElement( 'div' );
    document.body.appendChild( el );
    return {
        mapElement: el,
        maps: [ 'openstreetmap' ],
        feeds: [ 'timo' ],
        gpx: [],
        styles: {},
        height: 500,
        mapcenter: 'all',
        filterPoints: 0,
        autoReload: false,
        debug: false,
        dateRange: { from: null, to: null },
        ...overrides,
    };
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach( () => {
    const { L } = buildLeafletMock();
    ( global as Record< string, unknown > ).L = L;
    ( global as Record< string, unknown > ).spotmapjsobj = buildSpotmapjsobj();
    MockFullScreen.mockClear();
    mockFullScreenAddTo.mockClear();
} );

afterEach( () => {
    delete ( global as Record< string, unknown > ).L;
    delete ( global as Record< string, unknown > ).spotmapjsobj;
    vi.restoreAllMocks();
} );

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe( 'Spotmap.initMap — error response handling', () => {
    it( 'resolves without throwing when AJAX returns an error response (regression: TypeError t is not iterable)', async () => {
        mockFetch( {
            error: true,
            title: 'timo not found in DB',
            message: "Change the 'devices' attribute of your Shortcode",
        } );
        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap( makeOptions() );
        await expect( s.initMap() ).resolves.toBeUndefined();
    } );

    it( 'calls fitBounds after GPX loaded event when feed returns an error (regression: no map tiles shown)', async () => {
        mockFetch( {
            error: true,
            title: 'timo not found in DB',
            message: "Change the 'devices' attribute of your Shortcode",
        } );

        const fitBoundsSpy = vi.spyOn( BoundsManager.prototype, 'fitBounds' );

        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap(
            makeOptions( {
                gpx: [
                    {
                        url: 'http://example.com/track.gpx',
                        name: 'My Track',
                        visible: true,
                    },
                ],
            } )
        );

        await s.initMap();

        // Before GPX loads: fitBounds was called once during initMap but
        // found no valid bounds (no points, GPX not yet loaded).
        const callsBeforeGpxLoad = fitBoundsSpy.mock.calls.length;

        // Simulate the GPX 'loaded' event firing asynchronously.
        expect( capturedGpxEmitter ).not.toBeNull();
        capturedGpxEmitter!._fire( 'loaded' );

        // fitBounds must have been called again after GPX loaded.
        expect( fitBoundsSpy.mock.calls.length ).toBeGreaterThan(
            callsBeforeGpxLoad
        );
        expect( fitBoundsSpy ).toHaveBeenCalledWith( 'all' );
    } );
} );

describe( 'Spotmap.initMap — multiple GPX tracks', () => {
    it( 'keeps every track in the bounds when names repeat', async () => {
        mockFetch( { error: true, title: 'no feed', message: '' } );
        const boundsOf = [ vi.fn(), vi.fn() ];
        boundsOf.forEach( ( getBounds ) => {
            getBounds.mockReturnValue( invalidBounds() );
        } );
        let created = 0;
        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap(
            makeOptions( {
                feeds: [],
                gpx: [
                    { url: 'a.gpx', name: 'GPX', visible: true },
                    { url: 'b.gpx', name: 'GPX', visible: true },
                ],
            } )
        );
        L.featureGroup = vi.fn().mockImplementation( () => ( {
            addLayer: vi.fn().mockReturnThis(),
            addTo: vi.fn().mockReturnThis(),
            getBounds: boundsOf[ created++ ] ?? boundsOf[ 1 ],
        } ) ) as unknown as typeof L.featureGroup;

        await s.initMap();
        boundsOf.forEach( ( getBounds ) => getBounds.mockClear() );
        capturedGpxEmitter!._fire( 'loaded' );

        expect( created ).toBe( 2 );
        expect( boundsOf[ 0 ] ).toHaveBeenCalled();
        expect( boundsOf[ 1 ] ).toHaveBeenCalled();
    } );
} );

describe( 'Spotmap.initMap — fullscreen button', () => {
    beforeEach( () => {
        mockFetch( { error: true, title: 'no feed', message: '' } );
    } );

    it( 'adds the fullscreen control by default', async () => {
        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap( makeOptions() );
        await s.initMap();
        expect( MockFullScreen ).toHaveBeenCalledTimes( 1 );
        expect( mockFullScreenAddTo ).toHaveBeenCalledTimes( 1 );
    } );

    it( 'adds the fullscreen control when fullscreenButton is true', async () => {
        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap( makeOptions( { fullscreenButton: true } ) );
        await s.initMap();
        expect( MockFullScreen ).toHaveBeenCalledTimes( 1 );
    } );

    it( 'omits the fullscreen control when fullscreenButton is false', async () => {
        const { Spotmap } = await import( '../Spotmap' );
        const s = new Spotmap( makeOptions( { fullscreenButton: false } ) );
        await s.initMap();
        expect( MockFullScreen ).not.toHaveBeenCalled();
    } );
} );
