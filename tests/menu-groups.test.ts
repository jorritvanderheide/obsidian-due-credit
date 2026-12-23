import { describe, expect, it } from 'vitest';
import { GROUPS, slotFor, useGroup, type Group } from '../src/core/menu-groups';

// The groups of a note's menu in the file explorer, as Obsidian 1.15 lists them.
const explorer = () => ['title', 'open', 'action-primary', 'action', 'info', 'info.copy', 'view', 'system', '', 'danger'];

const fakeMenu = (sections: unknown = explorer(), submenus = true) => {
	const configs: Record<string, unknown> = {};
	return {
		sections,
		configs,
		...(submenus
			? {
					setSectionSubmenu(this: { configs: Record<string, unknown> }, section: string, config: unknown) {
						this.configs[section] = config;
						return this;
					},
				}
			: {}),
	};
};

describe('slotFor', () => {
	it('puts a group right after Obsidian\'s own actions', () => {
		expect(slotFor(explorer(), 'filing')).toBe(4);
		expect(slotFor(explorer(), 'output.publish')).toBe(4);
	});

	it('puts a group after the nearest one before it that is there', () => {
		const sections = ['open', 'action', 'filing', 'output', 'view'];
		expect(slotFor(sections, 'reading')).toBe(3);
		expect(slotFor(sections, 'output.export')).toBe(4);
	});

	// Obsidian splits some of its groups with a dot, such as "action.sort".
	it('comes after a group\'s own dotted parts, but between ours', () => {
		expect(slotFor(['title', 'action', 'action.changeType', '', 'danger'], 'filing')).toBe(3);
		expect(slotFor(['action', 'output', 'output.publish'], 'output.export')).toBe(2);
	});

	// Its own menus, and anything a theme or another plugin builds: no place to
	// come after, so no group.
	it('has no place in a menu without Obsidian\'s actions', () => {
		expect(slotFor(['', 'danger'], 'filing')).toBeNull();
		expect(slotFor([], 'output')).toBeNull();
	});
});

describe('useGroup', () => {
	const added: Group[] = ['filing', 'reading', 'output', 'output.export', 'output.publish'];

	it('gives the groups one order, whichever plugin adds its own first', () => {
		const orders: Group[][] = [added, [...added].reverse(), ['output.export', 'filing', 'output.publish', 'output', 'reading']];
		for (const order of orders) {
			const menu = fakeMenu();
			for (const group of order) expect(useGroup(menu, group)).toBe(group);
			expect(menu.sections).toEqual(['title', 'open', 'action-primary', ...GROUPS, 'info', 'info.copy', 'view', 'system', '', 'danger']);
		}
	});

	it('keeps that order with only some of the plugins installed', () => {
		const menu = fakeMenu();
		useGroup(menu, 'output.publish');
		useGroup(menu, 'filing');
		expect(menu.sections).toEqual(['title', 'open', 'action-primary', 'action', 'filing', 'output.publish', 'info', 'info.copy', 'view', 'system', '', 'danger']);
	});

	it('adds a group once, however many plugins ask for it', () => {
		const menu = fakeMenu();
		useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' });
		useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' });
		expect((menu.sections as string[]).filter((section) => section === 'output.export')).toHaveLength(1);
	});

	it('folds a group into a submenu', () => {
		const menu = fakeMenu();
		expect(useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' })).toBe('output.export');
		expect(menu.configs).toEqual({ 'output.export': { title: 'Export', icon: 'file-output' } });
	});

	// What the caller falls back on: its items as they were, in Obsidian's own group.
	it('answers null, and changes nothing, on an Obsidian without the list of groups', () => {
		for (const sections of [null, 'action', [1, 2], {}]) {
			const before = structuredClone(sections);
			const menu = fakeMenu(sections);
			expect(useGroup(menu, 'filing')).toBeNull();
			expect(menu.sections).toEqual(before);
		}
	});

	// What a later Obsidian might do to the two things this leans on. Each has
	// to end in the menu as it was, never in an error or a group under Delete.
	it('answers null on a list that can\'t be added to', () => {
		const menu = fakeMenu(Object.freeze(explorer()));
		expect(useGroup(menu, 'filing')).toBeNull();
		expect(useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' })).toBeNull();
		expect(menu.sections).toEqual(explorer());
	});

	it('answers null on a menu that hands out a copy of its list', () => {
		const menu = {
			get sections() {
				return explorer();
			},
		};
		expect(useGroup(menu, 'filing')).toBeNull();
	});

	it('answers null, with the list untouched, when the menu refuses a submenu', () => {
		const menu = {
			sections: explorer(),
			setSectionSubmenu() {
				throw new Error('not any more');
			},
		};
		expect(useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' })).toBeNull();
		expect(menu.sections).toEqual(explorer());
	});

	it('answers null, and changes nothing, for a submenu on an Obsidian that has none', () => {
		const menu = fakeMenu(explorer(), false);
		expect(useGroup(menu, 'output.export', { title: 'Export', icon: 'file-output' })).toBeNull();
		expect(menu.sections).toEqual(explorer());
		// A plain group still works there.
		expect(useGroup(menu, 'output')).toBe('output');
	});

	it('answers null, and changes nothing, on a menu without Obsidian\'s actions', () => {
		const menu = fakeMenu(['', 'danger']);
		expect(useGroup(menu, 'reading')).toBeNull();
		expect(menu.sections).toEqual(['', 'danger']);
	});
});
