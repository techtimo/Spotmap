import {
    beforeEach,
    afterEach,
    describe,
    expect,
    it,
    jest,
} from '@jest/globals';
import { ImageViewer, getGalleryImage } from '../ImageViewer';
import type { SpotPoint } from '../types';

const photo: SpotPoint = {
    id: 1,
    feed_name: 'media',
    latitude: 47,
    longitude: 8,
    altitude: 0,
    type: 'MEDIA',
    unixtime: 1,
    time: '12:00',
    date: 'Jan 1, 2024',
    message: '/thumbnail.jpg',
    image_full_url: '/full.jpg',
};
const post: SpotPoint = {
    ...photo,
    id: 2,
    type: 'POST',
    message: 'Trip report',
    image_url: '/post-thumbnail.jpg',
    image_full_url: '/post-full.jpg',
};

describe( 'ImageViewer', () => {
    let viewer: ImageViewer;

    beforeEach( () => {
        HTMLDialogElement.prototype.showModal = jest.fn( function (
            this: HTMLDialogElement
        ) {
            this.open = true;
        } );
        HTMLDialogElement.prototype.close = jest.fn( function (
            this: HTMLDialogElement
        ) {
            this.open = false;
            this.dispatchEvent( new Event( 'close' ) );
        } );
        viewer = new ImageViewer( () => [ photo, post ] );
    } );

    afterEach( () => {
        viewer.destroy();
        document.body.innerHTML = '';
        document.body.style.overflow = '';
    } );

    const currentImage = () =>
        document.querySelector< HTMLImageElement >(
            '.spotmap-image-viewer-photo'
        )!;
    const button = ( label: string ) =>
        document.querySelector< HTMLButtonElement >(
            `[aria-label="${ label }"]`
        )!;

    it( 'opens the selected full-size image and wraps in both directions', () => {
        viewer.open( post );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/post-full.jpg' );
        button( 'Next image' ).click();
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/full.jpg' );
        document
            .querySelector( 'dialog' )!
            .dispatchEvent(
                new KeyboardEvent( 'keydown', { key: 'ArrowLeft' } )
            );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/post-full.jpg' );
    } );

    it( 'supports horizontal swipes but ignores short and vertical gestures', () => {
        viewer.open( photo );
        const dialog = document.querySelector( 'dialog' )!;
        const swipe = ( x: number, y: number ) => {
            const start = new Event( 'touchstart' );
            Object.defineProperty( start, 'touches', {
                value: [ { clientX: 150, clientY: 100 } ],
            } );
            dialog.dispatchEvent( start );
            const end = new Event( 'touchend' );
            Object.defineProperties( end, {
                changedTouches: { value: [ { clientX: x, clientY: y } ] },
                touches: { value: [] },
            } );
            dialog.dispatchEvent( end );
        };
        swipe( 125, 100 );
        swipe( 140, 200 );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/full.jpg' );
        swipe( 50, 110 );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/post-full.jpg' );
        swipe( 250, 100 );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/full.jpg' );
    } );

    it( 'reports failed images and ignores late events from the previous slide', () => {
        viewer.open( photo );
        const oldImage = currentImage();
        button( 'Next image' ).click();
        oldImage.dispatchEvent( new Event( 'error' ) );
        expect( document.querySelector( '[role="status"]' ) ).toHaveTextContent(
            'Loading image...'
        );
        currentImage().dispatchEvent( new Event( 'error' ) );
        expect( document.querySelector( '[role="status"]' ) ).toHaveTextContent(
            'could not be loaded'
        );
        button( 'Next image' ).click();
        currentImage().dispatchEvent( new Event( 'load' ) );
        expect( currentImage().hidden ).toBe( false );
        expect(
            document.querySelector( '[role="status"]' )
        ).toBeEmptyDOMElement();
    } );

    it( 'restores scroll and focus on close, and removes the modal on destroy', () => {
        const opener = document.createElement( 'button' );
        document.body.appendChild( opener );
        opener.focus();
        document.body.style.overflow = 'auto';
        viewer.open( photo );
        expect( document.body.style.overflow ).toBe( 'hidden' );
        button( 'Close gallery' ).click();
        expect( document.querySelector( 'dialog' ) ).toBeNull();
        expect( document.body.style.overflow ).toBe( 'auto' );
        expect( opener.ownerDocument.activeElement ).toBe( opener );
        viewer.open( photo );
        viewer.destroy();
        expect( document.querySelector( 'dialog' ) ).toBeNull();
        expect( document.body.style.overflow ).toBe( 'auto' );
    } );

    it( 'hides navigation for a single image and falls back to the thumbnail', () => {
        const point = { ...photo, image_full_url: undefined };
        viewer = new ImageViewer( () => [ point ] );
        viewer.open( point );
        expect( currentImage().getAttribute( 'src' ) ).toBe( '/thumbnail.jpg' );
        expect( button( 'Next image' ).hidden ).toBe( true );
        expect( getGalleryImage( { ...photo, type: 'OK' } ) ).toBeUndefined();
        expect(
            getGalleryImage( { ...post, image_url: undefined } )
        ).toBeUndefined();
    } );
} );
