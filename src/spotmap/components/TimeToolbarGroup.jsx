import { useState, useEffect } from '@wordpress/element';
import {
    Button,
    DatePicker,
    DateTimePicker,
    Modal,
    Notice,
    ToolbarButton,
    ToolbarGroup,
    SelectControl,
    __experimentalToggleGroupControl as ToggleGroupControl,
    __experimentalToggleGroupControlOption as ToggleGroupControlOption,
    __experimentalUnitControl as UnitControl,
} from '@wordpress/components';
import { calendar } from '@wordpress/icons';
import { __ } from '@wordpress/i18n';

const TIME_UNITS = [
    { value: 'hours', label: __( 'hours', 'spotmap' ) },
    { value: 'days', label: __( 'days', 'spotmap' ) },
    { value: 'weeks', label: __( 'weeks', 'spotmap' ) },
    { value: 'months', label: __( 'months', 'spotmap' ) },
    { value: 'years', label: __( 'years', 'spotmap' ) },
];

const PRESETS = [
    { value: 'today', label: __( 'Today', 'spotmap' ) },
    { value: 'last-12-hours', label: __( 'Last 12 hours', 'spotmap' ) },
    { value: 'last-3-days', label: __( 'Last 3 days', 'spotmap' ) },
    { value: 'this-week', label: __( 'This week', 'spotmap' ) },
    { value: 'last-2-weeks', label: __( 'Last 2 weeks', 'spotmap' ) },
    { value: 'this-month', label: __( 'This month', 'spotmap' ) },
    { value: 'last-month', label: __( 'Last month', 'spotmap' ) },
    { value: 'this-year', label: __( 'This year', 'spotmap' ) },
    { value: 'configurable', label: __( 'Configurable time span', 'spotmap' ) },
];

// Normalize legacy singular/non-plural unit strings from old presets.
const UNIT_ALIASES = {
    hour: 'hours',
    minute: 'hours',
    minutes: 'hours',
    day: 'days',
    week: 'weeks',
    month: 'months',
    year: 'years',
};
const normalizeUnit = ( u ) =>
    UNIT_ALIASES[ u ] ??
    ( TIME_UNITS.find( ( o ) => o.value === u ) ? u : 'hours' );

/**
 * Split a UnitControl value string (e.g. "5hours") into amount and unit parts.
 * Returns { amount: string, unit: string }.
 *
 * @param {string|number} v The raw UnitControl value.
 */
const splitUCValue = ( v ) => {
    if ( ! v && v !== 0 ) {
        return { amount: '', unit: 'hours' };
    }
    const str = String( v );
    const numPart = str.match( /^(\d*)/ )?.[ 1 ] ?? '';
    const unitPart = str.slice( numPart.length );
    return { amount: numPart, unit: normalizeUnit( unitPart ) || 'hours' };
};

/**
 * Parse a stored from/to value back to local state shape.
 * Returns { type: 'none'|'relative'|'specific', relAmount: string, relUnit: string, specific: string }
 *
 * @param {string} value The stored from/to string.
 */
const parseEndpoint = ( value ) => {
    if ( ! value ) {
        return { type: 'none', relAmount: '1', relUnit: 'hours', specific: '' };
    }
    if ( value.startsWith( 'last-' ) ) {
        const parts = value.slice( 5 ).split( '-' );
        const amount = parts[ 0 ] || '1';
        const unit = normalizeUnit( parts.slice( 1 ).join( '-' ) || 'hours' );
        return {
            type: 'relative',
            relAmount: amount,
            relUnit: unit,
            specific: '',
        };
    }
    return {
        type: 'specific',
        relAmount: '1',
        relUnit: 'hours',
        specific: value,
    };
};

/**
 * Build the stored value string from local endpoint state. Returns null if invalid.
 *
 * @param {Object} state The endpoint state object.
 */
const buildEndpoint = ( state ) => {
    if ( state.type === 'none' ) {
        return '';
    }
    if ( state.type === 'relative' ) {
        if ( ! state.relAmount ) {
            return null; // invalid — empty amount
        }
        return `last-${ state.relAmount }-${ state.relUnit }`;
    }
    return state.specific || '';
};

/**
 * Detect single-day mode purely from stored from/to values.
 * True when from = "YYYY-MM-DD 00:00:00" and to = "YYYY-MM-DD 23:59:59" with the same date.
 *
 * @param {string} from The stored "from" datetime string.
 * @param {string} to   The stored "to" datetime string.
 */
const isSingleDayRange = ( from, to ) => {
    if ( ! from || ! to ) {
        return false;
    }
    const fromMatch = from.match( /^(\d{4}-\d{2}-\d{2}) 00:00:00$/ );
    const toMatch = to.match( /^(\d{4}-\d{2}-\d{2}) 23:59:59$/ );
    return !! ( fromMatch && toMatch && fromMatch[ 1 ] === toMatch[ 1 ] );
};

const formatShort = ( value ) => {
    if ( ! value ) {
        return '';
    }
    if ( value.startsWith( 'last-' ) ) {
        const parts = value.slice( 5 ).split( '-' );
        return `last ${ parts[ 0 ] } ${ parts.slice( 1 ).join( ' ' ) }`;
    }
    try {
        const d = new Date( value );
        if ( ! isNaN( d ) ) {
            return d.toLocaleDateString( undefined, { dateStyle: 'short' } );
        }
    } catch {
        // fall through
    }
    return value;
};

const getButtonLabel = ( dateRange ) => {
    const from = dateRange?.from || '';
    const to = dateRange?.to || '';
    if ( ! from && ! to ) {
        return __( 'Time' );
    }
    if ( isSingleDayRange( from, to ) ) {
        return from.split( ' ' )[ 0 ];
    }
    const parts = [];
    if ( from ) {
        parts.push( formatShort( from ) );
    }
    if ( to ) {
        parts.push( formatShort( to ) );
    }
    return parts.join( ' – ' ) || __( 'Time' );
};

// ─── Scoped styles ───────────────────────────────────────────────────────────

const UNIT_CONTROL_STYLES = `
.spotmap-unit-control .components-input-control__input {
    flex: 1 1 auto !important;
}
.spotmap-unit-control .components-input-control__suffix {
    flex: 0 0 40px !important;
}
.spotmap-unit-control .components-unit-control__select {
    width: 40px !important;
    min-width: 40px !important;
}
.spotmap-time-filter input[type="radio"] {
    width: 16px !important;
    height: 16px !important;
    min-width: 16px !important;
    margin: 0 !important;
    flex-shrink: 0;
}
`;

// ─── Sub-components ─────────────────────────────────────────────────────────

/**
 * One endpoint (from/to) inside the date-range section.
 *
 * When advancedRelative is true the "relative" option is hidden behind an
 * "Advanced" disclosure (used for the "to" endpoint, which is a rare case).
 *
 * @param {Object}   props
 * @param {string}   props.label            Section heading.
 * @param {Object}   props.state            Endpoint state.
 * @param {Function} props.onChange         Called with updated state.
 * @param {boolean}  [props.advancedRelative=false]
 */
function EndpointSection( {
    label,
    state,
    onChange,
    advancedRelative = false,
    onPresetSelect,
} ) {
    const [ showAdvanced, setShowAdvanced ] = useState(
        () => advancedRelative && state.type === 'relative'
    );
    const [ showPresetSelect, setShowPresetSelect ] = useState( false );
    const idPrefix = label.toLowerCase().replace( /\s+/g, '-' );
    const set = ( type ) => onChange( { ...state, type } );
    const clear = () => {
        setShowPresetSelect( false );
        onChange( {
            type: 'none',
            relAmount: '1',
            relUnit: 'hours',
            specific: '',
        } );
    };

    // When user clicks the relative radio we first show the presets dropdown.
    const onRelativeClicked = () => {
        set( 'relative' );
        setShowPresetSelect( true );
    };

    const relativeOption = (
        <>
            <label
                htmlFor={ `${ idPrefix }-relative` }
                style={ {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '4px',
                    cursor: 'pointer',
                } }
            >
                <input
                    id={ `${ idPrefix }-relative` }
                    type="radio"
                    checked={ state.type === 'relative' }
                    onChange={ onRelativeClicked }
                />
                { advancedRelative
                    ? __( 'Relative to now — exclude the last N…' )
                    : __( 'Relative (last N…)' ) }
            </label>

            { /* Show presets dropdown immediately after choosing Relative. Once a preset
                 is applied we switch to the UnitControl for fine-tuning. */ }
            { state.type === 'relative' && showPresetSelect && (
                <div style={ { marginLeft: '24px', marginBottom: '6px' } }>
                    <SelectControl
                        label={ __( 'Quick presets' ) }
                        value=""
                        options={ PRESETS }
                        onChange={ ( v ) => {
                            if ( ! v ) return;
                            if ( typeof onPresetSelect === 'function' ) {
                                onPresetSelect( v );
                            }
                            setShowPresetSelect( false );
                        } }
                    />
                </div>
            ) }

            { state.type === 'relative' && ! showPresetSelect && (
                <div
                    className="spotmap-unit-control"
                    style={ { marginBottom: '6px', marginLeft: '24px' } }
                >
                    <UnitControl
                        label={ label }
                        hideLabelFromVision
                        __next40pxDefaultSize
                        value={ `${ state.relAmount }${ state.relUnit }` }
                        units={ TIME_UNITS }
                        min={ 1 }
                        onChange={ ( v ) => {
                            const { amount, unit } = splitUCValue( v );
                            onChange( {
                                ...state,
                                relAmount: amount,
                                relUnit: unit,
                            } );
                        } }
                    />
                </div>
            ) }
        </>
    );

    return (
        <div>
            <div
                style={ {
                    display: 'flex',
                    alignItems: 'baseline',
                    justifyContent: 'space-between',
                    marginBottom: '8px',
                } }
            >
                <span
                    style={ {
                        fontWeight: 600,
                        fontSize: '11px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em',
                    } }
                >
                    { label }
                </span>
                { state.type !== 'none' && (
                    <Button isSmall variant="tertiary" onClick={ clear }>
                        { __( 'Reset' ) }
                    </Button>
                ) }
            </div>

            { ! advancedRelative && relativeOption }

            <label
                htmlFor={ `${ idPrefix }-specific` }
                style={ {
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '4px',
                    cursor: 'pointer',
                } }
            >
                <input
                    id={ `${ idPrefix }-specific` }
                    type="radio"
                    checked={ state.type === 'specific' }
                    onChange={ () => set( 'specific' ) }
                />
                { __( 'Specific date and time' ) }
            </label>
            { state.type === 'specific' && (
                <div style={ { marginLeft: '24px' } }>
                    { state.specific && isNaN( new Date( state.specific ) ) ? (
                        <div
                            style={ {
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                            } }
                        >
                            <div style={ { fontSize: '13px' } }>
                                { __( 'Saved keyword:' ) }{ ' ' }
                                <strong>{ state.specific }</strong>
                            </div>
                        </div>
                    ) : (
                        <DateTimePicker
                            currentDate={
                                state.specific ||
                                ( () => {
                                    const d = new Date();
                                    d.setHours( 0, 0, 0, 0 );
                                    return d.toISOString();
                                } )()
                            }
                            onChange={ ( date ) =>
                                onChange( { ...state, specific: date } )
                            }
                        />
                    ) }
                </div>
            ) }

            { advancedRelative && (
                <div style={ { marginTop: '8px' } }>
                    <Button
                        variant="link"
                        onClick={ () => setShowAdvanced( ! showAdvanced ) }
                        style={ { fontSize: '12px' } }
                    >
                        { showAdvanced
                            ? __( '▾ Advanced' )
                            : __( '▸ Advanced' ) }
                    </Button>
                    { showAdvanced && (
                        <div style={ { marginTop: '8px' } }>
                            { relativeOption }
                        </div>
                    ) }
                </div>
            ) }
        </div>
    );
}

// ─── Main component ──────────────────────────────────────────────────────────

const UNIT_MS = {
    hours: 3600 * 1000,
    days: 24 * 3600 * 1000,
    weeks: 7 * 24 * 3600 * 1000,
    months: 30 * 24 * 3600 * 1000,
    years: 365 * 24 * 3600 * 1000,
};

const resolveMs = ( state ) => {
    if ( state.type === 'none' ) {
        return null;
    }
    if ( state.type === 'specific' ) {
        const d = new Date( state.specific );
        return isNaN( d ) ? null : d.getTime();
    }
    const ms = UNIT_MS[ state.relUnit ];
    return ms && state.relAmount
        ? Date.now() - parseInt( state.relAmount ) * ms
        : null;
};

// Helpers to produce storage-format datetimes: "YYYY-MM-DD HH:MM:SS"
const pad = ( n ) => String( n ).padStart( 2, '0' );
const formatForStorage = ( d ) => {
    if ( ! ( d instanceof Date ) ) return '';
    return (
        d.getFullYear() +
        '-' +
        pad( d.getMonth() + 1 ) +
        '-' +
        pad( d.getDate() ) +
        ' ' +
        pad( d.getHours() ) +
        ':' +
        pad( d.getMinutes() ) +
        ':' +
        pad( d.getSeconds() )
    );
};

const startOfDay = ( d ) => {
    const x = new Date( d );
    x.setHours( 0, 0, 0, 0 );
    return x;
};

const endOfDay = ( d ) => {
    const x = new Date( d );
    x.setHours( 23, 59, 59, 0 );
    return x;
};

/**
 * Toolbar group for selecting the date range filter.
 *
 * @param {Object}   props
 * @param {Object}   props.dateRange         { from: string, to: string }
 * @param {Function} props.onChangeDateRange Called with new { from, to } object.
 */
export default function TimeToolbarGroup( { dateRange, onChangeDateRange } ) {
    const [ isOpen, setIsOpen ] = useState( false );
    const [ showErrors, setShowErrors ] = useState( false );

    const from = dateRange?.from || '';
    const to = dateRange?.to || '';

    const [ localMode, setLocalMode ] = useState( 'range' );
    const [ singleDay, setSingleDay ] = useState( '' );
    const [ fromState, setFromState ] = useState( () => parseEndpoint( '' ) );
    const [ toState, setToState ] = useState( () => parseEndpoint( '' ) );

    // Sync local state from prop whenever modal opens.
    useEffect( () => {
        if ( ! isOpen ) {
            return;
        }
        setShowErrors( false );

        if ( isSingleDayRange( from, to ) ) {
            setLocalMode( 'single-day' );
            setSingleDay( from.split( ' ' )[ 0 ] );
            setFromState( parseEndpoint( '' ) );
            setToState( parseEndpoint( '' ) );
        } else {
            setLocalMode( 'range' );
            setSingleDay( '' );
            setFromState( parseEndpoint( from ) );
            setToState( parseEndpoint( to ) );
        }
    }, [ isOpen ] ); // eslint-disable-line react-hooks/exhaustive-deps

    // Collect all current errors (shown only after first Apply attempt).
    const errors = [];
    if ( localMode === 'range' ) {
        if ( fromState.type === 'relative' && ! fromState.relAmount ) {
            errors.push( __( '"From": enter an amount.' ) );
        }
        if ( toState.type === 'relative' && ! toState.relAmount ) {
            errors.push( __( '"To": enter an amount.' ) );
        }
        if ( ! errors.length ) {
            const fromMs = resolveMs( fromState );
            const toMs = resolveMs( toState );
            if ( fromMs !== null && toMs !== null && toMs - fromMs <= 1000 ) {
                errors.push(
                    __( '"To" must be more than 1 second after "From".' )
                );
            }
        }
    }

    const applyFilter = () => {
        if ( errors.length ) {
            setShowErrors( true );
            return;
        }
        if ( localMode === 'single-day' ) {
            if ( singleDay ) {
                onChangeDateRange( {
                    from: `${ singleDay } 00:00:00`,
                    to: `${ singleDay } 23:59:59`,
                } );
            } else {
                onChangeDateRange( { from: '', to: '' } );
            }
        } else {
            onChangeDateRange( {
                from: buildEndpoint( fromState ),
                to: buildEndpoint( toState ),
            } );
        }
        setIsOpen( false );
    };

    const clearFilter = () => {
        onChangeDateRange( { from: '', to: '' } );
        setIsOpen( false );
    };

    // Apply a preset to a specific endpoint ('from' or 'to').
    const applyPresetFor = ( which, val ) => {
        if ( ! val ) return;
        const now = new Date();
        const setState = which === 'from' ? setFromState : setToState;

        if ( val === 'configurable' ) {
            setLocalMode( 'range' );
            setState( {
                type: 'relative',
                relAmount: '1',
                relUnit: 'hours',
                specific: '',
            } );
            return;
        }
        if ( val === 'today' ) {
            setLocalMode( 'range' );
            setState( {
                type: 'specific',
                specific: 'today',
                relAmount: '1',
                relUnit: 'hours',
            } );
            return;
        }
        if ( val === 'this-week' ) {
            setLocalMode( 'range' );
            setState( {
                type: 'specific',
                specific: 'this-week',
                relAmount: '1',
                relUnit: 'hours',
            } );
            return;
        }

        if ( val === 'this-month' ) {
            const start = startOfDay(
                new Date( now.getFullYear(), now.getMonth(), 1 )
            );
            setLocalMode( 'range' );
            if ( which === 'from' ) {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( start ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            } else {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( now ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            }
            return;
        }

        if ( val === 'last-month' ) {
            const start = startOfDay(
                new Date( now.getFullYear(), now.getMonth() - 1, 1 )
            );
            const end = endOfDay(
                new Date( now.getFullYear(), now.getMonth(), 0 )
            );
            setLocalMode( 'range' );
            if ( which === 'from' ) {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( start ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            } else {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( end ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            }
            return;
        }

        if ( val === 'this-year' ) {
            const start = startOfDay( new Date( now.getFullYear(), 0, 1 ) );
            setLocalMode( 'range' );
            if ( which === 'from' ) {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( start ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            } else {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( now ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            }
            return;
        }

        if ( val === 'last-year' ) {
            const start = startOfDay( new Date( now.getFullYear() - 1, 0, 1 ) );
            const end = endOfDay( new Date( now.getFullYear() - 1, 11, 31 ) );
            setLocalMode( 'range' );
            if ( which === 'from' ) {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( start ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            } else {
                setState( {
                    type: 'specific',
                    specific: formatForStorage( end ),
                    relAmount: '1',
                    relUnit: 'hours',
                } );
            }
            return;
        }

        // Relative last-N presets
        const relMatch = val.match( /^last-(\d+)-([a-z-]+)$/ );
        if ( relMatch ) {
            const amt = relMatch[ 1 ];
            const unit = normalizeUnit( relMatch[ 2 ] );
            setLocalMode( 'range' );
            setState( {
                type: 'relative',
                relAmount: String( amt ),
                relUnit: unit,
                specific: '',
            } );
            return;
        }
    };

    return (
        <ToolbarGroup>
            <ToolbarButton
                label={ __( 'Time filter' ) }
                icon={ calendar }
                onClick={ () => setIsOpen( true ) }
                isPressed={ isOpen }
            >
                { getButtonLabel( dateRange ) }
            </ToolbarButton>

            { isOpen && (
                <Modal
                    title={ __( 'Time filter' ) }
                    onRequestClose={ () => setIsOpen( false ) }
                    size="medium"
                >
                    <style>{ UNIT_CONTROL_STYLES }</style>
                    <div
                        className="spotmap-time-filter"
                        style={ {
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '20px',
                        } }
                    >
                        { /* Mode toggle */ }
                        <ToggleGroupControl
                            __nextHasNoMarginBottom
                            hideLabelFromVision
                            isBlock
                            label={ __( 'Filter mode' ) }
                            value={ localMode }
                            onChange={ ( mode ) => {
                                setLocalMode( mode );
                                setShowErrors( false );
                            } }
                        >
                            <ToggleGroupControlOption
                                value="single-day"
                                label={ __( 'Single Day' ) }
                            />
                            <ToggleGroupControlOption
                                value="range"
                                label={ __( 'Date Range' ) }
                            />
                        </ToggleGroupControl>

                        { localMode === 'single-day' && (
                            <div>
                                <p style={ { margin: '0 0 8px' } }>
                                    { __( 'Show only points from this day:' ) }
                                </p>
                                { /* min-height reserves space for a 6-row month so
                                     the buttons below never shift when cycling months */ }
                                <div style={ { minHeight: '272px' } }>
                                    <DateTimePicker
                                        currentDate={
                                            singleDay
                                                ? `${ singleDay }T00:00:00`
                                                : ( () => {
                                                      const d = new Date();
                                                      d.setHours( 0, 0, 0, 0 );
                                                      return d.toISOString();
                                                  } )()
                                        }
                                        onChange={ ( date ) =>
                                            setSingleDay(
                                                date.split( 'T' )[ 0 ]
                                            )
                                        }
                                    />
                                </div>
                            </div>
                        ) }

                        { localMode === 'range' && (
                            <>
                                <EndpointSection
                                    label={ __( 'Show points from' ) }
                                    state={ fromState }
                                    onChange={ ( s ) => {
                                        setFromState( s );
                                        setShowErrors( false );
                                    } }
                                    onPresetSelect={ ( v ) =>
                                        applyPresetFor( 'from', v )
                                    }
                                />
                                <hr
                                    style={ {
                                        margin: '0',
                                        borderColor: '#ddd',
                                    } }
                                />
                                <EndpointSection
                                    label={ __( 'Show points to' ) }
                                    state={ toState }
                                    onChange={ ( s ) => {
                                        setToState( s );
                                        setShowErrors( false );
                                    } }
                                    onPresetSelect={ ( v ) =>
                                        applyPresetFor( 'to', v )
                                    }
                                    advancedRelative
                                />
                            </>
                        ) }

                        { showErrors && errors.length > 0 && (
                            <Notice status="warning" isDismissible={ false }>
                                { errors.map( ( e, i ) => (
                                    <div key={ i }>{ e }</div>
                                ) ) }
                            </Notice>
                        ) }

                        <div
                            style={ {
                                display: 'flex',
                                justifyContent: 'space-between',
                                gap: '8px',
                                marginTop: '8px',
                            } }
                        >
                            <Button
                                variant="tertiary"
                                isDestructive
                                onClick={ clearFilter }
                            >
                                { __( 'Clear filter' ) }
                            </Button>
                            <div style={ { display: 'flex', gap: '8px' } }>
                                <Button
                                    variant="secondary"
                                    onClick={ () => setIsOpen( false ) }
                                >
                                    { __( 'Cancel' ) }
                                </Button>
                                <Button
                                    variant="primary"
                                    onClick={ applyFilter }
                                >
                                    { __( 'Apply' ) }
                                </Button>
                            </div>
                        </div>
                    </div>
                </Modal>
            ) }
        </ToolbarGroup>
    );
}
