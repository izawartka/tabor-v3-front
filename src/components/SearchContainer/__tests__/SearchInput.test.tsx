import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { JSX } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SEARCH_INPUT_ARIA_LABEL, SearchInput } from '../SearchInput';
import { renderWithTheme } from '../../../test/renderWithTheme';
import { useSearchQuery } from '../../../hooks/query/useSearchQuery';

const StatefulSearchInput = ({ onChange }: { onChange: (query: string) => void }): JSX.Element => {
    const [query, setQuery] = useState('x');

    return (
        <SearchInput
            query={query}
            onChange={nextQuery => {
                onChange(nextQuery);
                setQuery(nextQuery);
            }}
            placeholder="Szukaj"
        />
    );
};

const SearchInputWithUrlQuery = (): JSX.Element => {
    const { query, setQuery } = useSearchQuery();
    const [searchParams, setSearchParams] = useSearchParams();

    return (
        <>
            <SearchInput query={query} onChange={setQuery} placeholder="Szukaj" />
            <output data-testid="search-params">{searchParams.toString()}</output>
            <button onClick={(): void => setSearchParams({ q: 'external' })}>
                Navigate externally
            </button>
        </>
    );
};

describe('SearchInput', (): void => {
    it('renders with aria label and propagates changes', async (): Promise<void> => {
        const onChange = vi.fn();
        renderWithTheme(<StatefulSearchInput onChange={onChange} />);

        const input = screen.getByRole('searchbox', { name: SEARCH_INPUT_ARIA_LABEL });
        expect(input).toHaveAttribute('placeholder', 'Szukaj');

        await userEvent.clear(input);
        await userEvent.type(input, 'ET22');

        expect(onChange).toHaveBeenLastCalledWith('ET22');
    });

    it('keeps rapid typing immediate while synchronizing the URL after typing pauses', async (): Promise<void> => {
        const user = userEvent.setup();
        renderWithTheme(<SearchInputWithUrlQuery />);

        const input = screen.getByRole('searchbox', { name: SEARCH_INPUT_ARIA_LABEL });
        await user.type(input, 'ET22ABC123');

        expect(input).toHaveValue('ET22ABC123');
        expect(screen.getByTestId('search-params')).toHaveTextContent('');

        await screen.findByText('q=ET22ABC123', { selector: 'output' });
        expect(input).toHaveValue('ET22ABC123');

        await user.click(screen.getByRole('button', { name: 'Navigate externally' }));
        await waitFor((): void => {
            expect(input).toHaveValue('external');
        });
    });
});
