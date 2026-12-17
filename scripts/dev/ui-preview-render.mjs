import { render } from 'svelte/server';
import { components, fixtures } from './ui-preview-fixtures.mjs';
export function renderFixtures() {
	return new Map(Object.entries(fixtures).map(([name, fixture]) => [name, render(components[fixture.route], { props: fixture.props }).body]));
}
