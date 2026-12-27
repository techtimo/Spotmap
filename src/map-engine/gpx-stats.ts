/** Slower than this between two track points counts as a pause. */
const MIN_MOVING_SPEED_KMH = 1;

export interface TimedLatLng {
    distanceTo: ( other: L.LatLng ) => number;
    meta?: { time?: Date | null };
}

export interface MovingStats {
    /** Milliseconds */
    time: number;
    /** km/h, 0 when unknown */
    speed: number;
}

/**
 * Moving time and average moving speed of a GPX track.
 *
 * leaflet-gpx treats every gap of 15 seconds or more as a pause, which breaks
 * for devices that record less often. Pauses are detected by speed instead.
 *
 * @param segments Points of each track segment; gaps between segments are ignored.
 */
export function getMovingStats( segments: TimedLatLng[][] ): MovingStats {
    let time = 0;
    let metres = 0;

    for ( const points of segments ) {
        for ( let i = 1; i < points.length; i++ ) {
            const from = points[ i - 1 ];
            const to = points[ i ];
            const duration =
                ( to.meta?.time?.getTime() ?? NaN ) -
                ( from.meta?.time?.getTime() ?? NaN );
            if ( ! ( duration > 0 ) ) {
                continue;
            }
            const distance = from.distanceTo( to as unknown as L.LatLng );
            // metres per millisecond × 3600 = km/h
            if ( ( distance / duration ) * 3600 >= MIN_MOVING_SPEED_KMH ) {
                time += duration;
                metres += distance;
            }
        }
    }

    return { time, speed: time > 0 ? ( metres / time ) * 3600 : 0 };
}
