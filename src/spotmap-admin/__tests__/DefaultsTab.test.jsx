import { render, screen } from '@testing-library/react';
import DefaultsTab from '../tabs/DefaultsTab';
import * as api from '../api';

vi.mock( '../api', () => ( {
    getDefaults: vi.fn(),
    updateDefaults: vi.fn(),
} ) );
vi.mock( '../../shared/components/MapsSortableControl', () => ( {
    default: () => null,
} ) );

describe( 'DefaultsTab', () => {
    it( 'renders the form with a save button', async () => {
        api.getDefaults.mockResolvedValue( { height: 500 } );
        render( <DefaultsTab onNoticeChange={ () => {} } /> );
        expect(
            await screen.findByRole( 'button', { name: 'Save Defaults' } )
        ).toBeInTheDocument();
    } );
} );
