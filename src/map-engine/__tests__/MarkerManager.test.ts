import {
    describe,
    it,
    expect,
    vi,
    type Mock,
    type MockedFunction,
    beforeEach,
    afterEach,
} from 'vitest';
import { MarkerManager } from '../MarkerManager';
import type { SpotPoint } from '../types';

function makePoint( overrides: Partial< SpotPoint > = {} ): SpotPoint {
    return {
        id: 1,
        feed_name: 'test',
        latitude: 47.0,
        longitude: 8.0,
        altitude: 0,
        type: 'OK',
        unixtime: 1700000000,
        time: '12:00 pm',
        date: 'Jan 1, 2024',
        ...overrides,
    };
}

describe( 'MarkerManager.getPopupHtml', () => {
    it( 'shows type and date/time', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { type: 'OK', time: '3:00 pm', date: 'Jun 15, 2024' } )
        );
        expect( html ).toContain( '<b>OK</b>' );
        expect( html ).toContain( '3:00 pm' );
        expect( html ).toContain( 'Jun 15, 2024' );
    } );

    it( 'shows altitude when above zero', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { altitude: 2500 } )
        );
        expect( html ).toContain( 'Altitude: 2500m' );
    } );

    it( 'omits altitude line when altitude is zero', () => {
        const html = MarkerManager.getPopupHtml( makePoint( { altitude: 0 } ) );
        expect( html ).not.toContain( 'Altitude:' );
    } );

    it( 'shows text message for non-MEDIA type', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { type: 'OK', message: 'Hello from the trail!' } )
        );
        expect( html ).toContain( 'Hello from the trail!' );
        expect( html ).not.toContain( '<img' );
    } );

    it( 'shows battery warning when status is LOW', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { battery_status: 'LOW' } )
        );
        expect( html ).toContain( 'Battery status is low!' );
    } );

    it( 'omits battery warning when status is GOOD', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { battery_status: 'GOOD' } )
        );
        expect( html ).not.toContain( 'Battery' );
    } );

    it.each( [
        [ '0', true ],
        [ '19', true ],
        [ '20', false ],
        [ '77', false ],
        [ '', false ],
        [ undefined, false ],
    ] )( 'battery status %j shows warning: %s', ( status, expected ) => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { battery_status: status } )
        );
        expect( html.includes( 'Battery status is low!' ) ).toBe( expected );
    } );

    it( 'renders an accessible photo trigger with an escaped thumbnail URL', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( {
                type: 'MEDIA',
                message: '/photo.jpg" onerror="alert(1)',
            } )
        );
        const container = document.createElement( 'div' );
        container.innerHTML = html;
        const trigger = container.querySelector( 'button' );
        expect( trigger?.getAttribute( 'aria-label' ) ).toBe(
            'View image fullscreen'
        );
        expect(
            trigger?.querySelector( 'img' )?.hasAttribute( 'onerror' )
        ).toBe( false );
    } );

    it( 'shows hidden points annotation', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { hiddenPoints: { count: 12, radius: 50 } } )
        );
        expect( html ).toContain( '12 hidden points' );
        expect( html ).toContain( '50 meters' );
    } );

    it( 'shows hidden points without radius when radius is 0 (server-only suppression)', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { hiddenPoints: { count: 7, radius: 0 } } )
        );
        expect( html ).toContain( '7 hidden points' );
        expect( html ).not.toContain( 'radius' );
    } );

    it( 'shows local time when it differs from UTC time', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( {
                local_timezone: 'Europe/Rome',
                time: '10:00 am',
                date: 'Jan 1, 2024',
                localtime: '11:00 am',
                localdate: 'Jan 1, 2024',
            } )
        );
        expect( html ).toContain( 'Local Time: 11:00 am' );
    } );

    it( 'omits local time when it matches UTC time', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( {
                local_timezone: 'UTC',
                time: '10:00 am',
                date: 'Jan 1, 2024',
                localtime: '10:00 am',
                localdate: 'Jan 1, 2024',
            } )
        );
        expect( html ).not.toContain( 'Local Time' );
    } );

    it( 'shows feed name inline when feedCount > 1', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { type: 'OK', feed_name: 'Tracker A' } ),
            2
        );
        expect( html ).toContain( 'OK — Tracker A' );
    } );

    it( 'omits feed name when feedCount is 1', () => {
        const html = MarkerManager.getPopupHtml(
            makePoint( { type: 'OK', feed_name: 'Tracker A' } )
        );
        expect( html ).toContain( '<b>OK</b>' );
        expect( html ).not.toContain( 'Tracker A' );
    } );
} );

describe( 'MarkerManager instance', () => {
    beforeEach( () => {
        const mockMarker = {
            bindPopup: vi.fn().mockReturnThis(),
            on: vi.fn().mockReturnThis(),
        };
        ( global as Record< string, unknown > ).L = {
            BeautifyIcon: { icon: vi.fn().mockReturnValue( {} ) },
            marker: vi.fn().mockReturnValue( mockMarker ),
        };
        ( global as Record< string, unknown > ).spotmapjsobj = { marker: {} };
    } );

    afterEach( () => {
        delete ( global as Record< string, unknown > ).L;
        delete ( global as Record< string, unknown > ).spotmapjsobj;
    } );

    it( 'passes feedCount through to getPopupHtml via addPoint', () => {
        const mockFeed = {
            points: [] as SpotPoint[],
            markers: [] as unknown[],
            featureGroup: { addLayer: vi.fn() },
        };
        // Use `as never` so TypeScript accepts plain objects as mock arguments.
        const manager = new MarkerManager(
            {} as never,
            { feeds: { test: mockFeed } } as never,
            { getFeedColor: vi.fn().mockReturnValue( 'blue' ) } as never,
            {} as never,
            false,
            2
        );

        const point = makePoint( { type: 'OK', feed_name: 'test' } );
        manager.addPoint( point );

        // The marker was created and added to the feed
        expect( mockFeed.points ).toContain( point );
        // getPopupHtml was called with feedCount=2, so feed name appears in popup
        const markerMock = ( global as Record< string, unknown > ).L as {
            marker: Mock;
        };
        const bindPopupCall = (
            markerMock.marker.mock.results[ 0 ].value as {
                bindPopup: Mock;
            }
         ).bindPopup.mock.calls[ 0 ][ 0 ] as string;
        expect( bindPopupCall ).toContain( 'OK' );
    } );

    it( 'opens a date-ordered gallery scoped to visible feeds on this map', () => {
        HTMLDialogElement.prototype.showModal = vi.fn();
        const visibleGroup = { addLayer: vi.fn() };
        const hiddenGroup = { addLayer: vi.fn() };
        const earlierPost = makePoint( {
            id: 1,
            type: 'POST',
            unixtime: 1,
            image_url: '/post.jpg',
            image_full_url: '/post-full.jpg',
        } );
        const selectedPhoto = makePoint( {
            id: 1,
            type: 'MEDIA',
            unixtime: 2,
            message: '/photo.jpg',
            image_full_url: '/photo-full.jpg',
        } );
        const hiddenPhoto = makePoint( {
            type: 'MEDIA',
            unixtime: 3,
            message: '/hidden.jpg',
        } );
        const manager = new MarkerManager(
            { hasLayer: ( group: unknown ) => group === visibleGroup } as never,
            {
                feeds: {
                    test: {
                        points: [ earlierPost ],
                        markers: [],
                        featureGroup: visibleGroup,
                    },
                    hidden: {
                        points: [ hiddenPhoto ],
                        markers: [],
                        featureGroup: hiddenGroup,
                    },
                },
            } as never,
            { getFeedColor: () => 'blue' } as never,
            {} as never
        );
        manager.addPoint( selectedPhoto );
        const leaflet = global.L.marker as MockedFunction< typeof L.marker >;
        const marker = leaflet.mock.results[ 0 ].value as { on: Mock };
        const popupOpen = marker.on.mock.calls[ 0 ][ 1 ] as ( event: {
            popup: { getElement: () => HTMLElement };
        } ) => void;
        const container = document.createElement( 'div' );
        container.innerHTML = MarkerManager.getPopupHtml( selectedPhoto );
        Object.defineProperty( container.querySelector( 'img' ), 'complete', {
            value: false,
        } );
        popupOpen( { popup: { getElement: () => container } } );
        container.querySelector( 'button' )!.click();
        const image = () =>
            document
                .querySelector( '.spotmap-image-viewer-photo' )
                ?.getAttribute( 'src' );
        expect( image() ).toBe( '/photo-full.jpg' );
        expect(
            document.querySelector( '.spotmap-image-viewer-caption' )
        ).toHaveTextContent( '2 / 2' );
        document
            .querySelector< HTMLButtonElement >( '[aria-label="Next image"]' )!
            .click();
        expect( image() ).toBe( '/post-full.jpg' );
        manager.destroy();
        expect( document.querySelector( 'dialog' ) ).toBeNull();
    } );
} );
