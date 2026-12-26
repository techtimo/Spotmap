import type { SpotPoint } from './types';
import { buildView } from './popup-templates';

export interface GalleryImage {
    point: SpotPoint;
    url: string;
    caption: string;
}

export function getGalleryImage( point: SpotPoint ): GalleryImage | undefined {
    const thumbnail = buildView( point ).imageUrl;
    if ( ! thumbnail ) {
        return undefined;
    }
    return {
        point,
        url: point.image_full_url || thumbnail,
        caption: [
            point.type === 'POST' ? point.message : point.feed_name,
            point.date,
        ]
            .filter( Boolean )
            .join( ' - ' ),
    };
}

/** A native modal stays above Leaflet, including a fullscreen map. */
export class ImageViewer {
    private dialog: HTMLDialogElement | null = null;
    private previousOverflow = '';

    constructor( private readonly getPoints: () => SpotPoint[] ) {}

    open( point: SpotPoint ): void {
        const images = this.getPoints()
            .map( getGalleryImage )
            .filter( ( image ) => image !== undefined );
        let index = images.findIndex( ( image ) => image.point === point );
        if ( index < 0 ) {
            throw new Error(
                'Spotmap: selected image is not in the map gallery.'
            );
        }
        this.destroy();

        const dialog = document.createElement( 'dialog' );
        const opener = dialog.ownerDocument.activeElement;
        dialog.className = 'spotmap-image-viewer';
        dialog.setAttribute( 'aria-label', 'Map photo gallery' );
        // Placeholder; render() swaps in a new element for each slide.
        let photo = document.createElement( 'img' );
        const status = document.createElement( 'p' );
        status.className = 'spotmap-image-viewer-status';
        status.setAttribute( 'role', 'status' );
        const caption = document.createElement( 'p' );
        caption.className = 'spotmap-image-viewer-caption';
        caption.setAttribute( 'aria-live', 'polite' );

        const makeButton = (
            className: string,
            label: string,
            symbol: string,
            action: () => void
        ) => {
            const button = document.createElement( 'button' );
            button.type = 'button';
            button.className = `spotmap-image-viewer-button ${ className }`;
            button.setAttribute( 'aria-label', label );
            button.textContent = symbol;
            button.addEventListener( 'click', action );
            return button;
        };
        const render = () => {
            const current = images[ index ];
            status.textContent = 'Loading image...';
            caption.textContent = `${ index + 1 } / ${ images.length } - ${
                current.caption
            }`;
            // A new element prevents a late load/error from a previous slide.
            const nextImage = document.createElement( 'img' );
            nextImage.className = 'spotmap-image-viewer-photo';
            nextImage.alt = current.caption;
            nextImage.hidden = true;
            nextImage.draggable = false;
            nextImage.addEventListener( 'load', () => {
                if ( nextImage.isConnected ) {
                    nextImage.hidden = false;
                    status.textContent = '';
                }
            } );
            nextImage.addEventListener( 'error', () => {
                if ( nextImage.isConnected ) {
                    status.textContent =
                        'This image could not be loaded. Try another photo.';
                }
            } );
            photo.replaceWith( nextImage );
            photo = nextImage;
            nextImage.src = current.url;
        };
        const move = ( direction: number ) => {
            index = ( index + direction + images.length ) % images.length;
            render();
        };
        const close = makeButton(
            'spotmap-image-viewer-close',
            'Close gallery',
            '\u00d7',
            () => dialog.close()
        );
        const previous = makeButton(
            'spotmap-image-viewer-previous',
            'Previous image',
            '\u2039',
            () => move( -1 )
        );
        const next = makeButton(
            'spotmap-image-viewer-next',
            'Next image',
            '\u203a',
            () => move( 1 )
        );
        previous.hidden = next.hidden = images.length < 2;
        dialog.append( photo, status, caption, close, previous, next );
        dialog.addEventListener( 'keydown', ( event ) => {
            if ( event.key === 'ArrowLeft' || event.key === 'ArrowRight' ) {
                event.preventDefault();
                event.stopPropagation();
                move( event.key === 'ArrowLeft' ? -1 : 1 );
            }
        } );
        dialog.addEventListener( 'click', ( event ) => {
            if ( event.target === dialog ) {
                dialog.close();
            }
        } );
        let touchStart: { x: number; y: number } | null = null;
        dialog.addEventListener(
            'touchstart',
            ( event ) => {
                touchStart =
                    event.touches.length === 1
                        ? {
                              x: event.touches[ 0 ].clientX,
                              y: event.touches[ 0 ].clientY,
                          }
                        : null;
            },
            { passive: true }
        );
        dialog.addEventListener(
            'touchend',
            ( event ) => {
                if (
                    touchStart &&
                    event.changedTouches.length === 1 &&
                    event.touches.length === 0
                ) {
                    const dx = event.changedTouches[ 0 ].clientX - touchStart.x;
                    const dy = event.changedTouches[ 0 ].clientY - touchStart.y;
                    if (
                        Math.abs( dx ) >= 50 &&
                        Math.abs( dx ) > Math.abs( dy )
                    ) {
                        move( dx < 0 ? 1 : -1 );
                    }
                }
                touchStart = null;
            },
            { passive: true }
        );
        dialog.addEventListener( 'touchcancel', () => {
            touchStart = null;
        } );
        dialog.addEventListener( 'close', () => {
            if ( this.dialog === dialog ) {
                this.destroy();
                if ( opener instanceof HTMLElement && opener.isConnected ) {
                    opener.focus( { preventScroll: true } );
                }
            }
        } );
        document.body.appendChild( dialog );
        this.dialog = dialog;
        this.previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        render();
        dialog.showModal();
        close.focus();
    }

    destroy(): void {
        if ( this.dialog ) {
            this.dialog.remove();
            this.dialog = null;
            document.body.style.overflow = this.previousOverflow;
        }
    }
}
