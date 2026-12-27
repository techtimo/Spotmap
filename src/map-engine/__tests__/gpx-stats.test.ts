import { describe, it, expect } from 'vitest';
import { getMovingStats, type TimedLatLng } from '../gpx-stats';

/**
 * Builds points on a line from [ seconds, metres ] pairs.
 *
 * @param pairs Time and position of each point.
 */
function segment( pairs: Array< [ number | null, number ] > ): TimedLatLng[] {
    return pairs.map( ( [ seconds, metres ] ) => ( {
        metres,
        distanceTo: ( other: unknown ) =>
            Math.abs( ( other as { metres: number } ).metres - metres ),
        meta: { time: seconds === null ? null : new Date( seconds * 1000 ) },
    } ) );
}

describe( 'getMovingStats', () => {
    it( 'counts driving when points are more than 15 seconds apart', () => {
        // 250 m every 25 s = 36 km/h
        const stats = getMovingStats( [
            segment( [
                [ 0, 0 ],
                [ 25, 250 ],
                [ 50, 500 ],
            ] ),
        ] );
        expect( stats.time ).toBe( 50_000 );
        expect( stats.speed ).toBeCloseTo( 36 );
    } );

    it( 'leaves out pauses', () => {
        const stats = getMovingStats( [
            segment( [
                [ 0, 0 ],
                [ 25, 250 ],
                [ 6025, 450 ], // 100 minutes, 200 m
                [ 6050, 700 ],
            ] ),
        ] );
        expect( stats.time ).toBe( 50_000 );
        expect( stats.speed ).toBeCloseTo( 36 );
    } );

    it( 'ignores the gap between segments', () => {
        const stats = getMovingStats( [
            segment( [
                [ 0, 0 ],
                [ 10, 100 ],
            ] ),
            segment( [
                [ 1000, 90_000 ],
                [ 1010, 90_100 ],
            ] ),
        ] );
        expect( stats.time ).toBe( 20_000 );
        expect( stats.speed ).toBeCloseTo( 36 );
    } );

    it( 'returns zero without usable timestamps', () => {
        const none = { time: 0, speed: 0 };
        expect( getMovingStats( [] ) ).toEqual( none );
        expect(
            getMovingStats( [
                segment( [
                    [ null, 0 ],
                    [ null, 100 ],
                ] ),
            ] )
        ).toEqual( none );
        // leaflet-gpx sets the same date for all points without a time
        expect(
            getMovingStats( [
                segment( [
                    [ 0, 0 ],
                    [ 0, 100 ],
                ] ),
            ] )
        ).toEqual( none );
    } );
} );
