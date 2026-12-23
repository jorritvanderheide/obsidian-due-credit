// Where this plugin's items go on a note's right-click menu.
//
// Loose Ends, Paper Trail, Due Credit, Take the Floor and In the Open each add
// to that menu. Left to Obsidian's own "action" group they ran together with
// Make a copy and with each other, in the order the plugins happened to load.
// So each puts its items in a group of its own, and this list says the order
// the groups come in, after Obsidian's "action". The same file is in all five
// plugins: change it in one, change it in all.
//
// A name with a dot is part of the group before the dot, drawn without a line
// in between. "output" is Present, then the Export and Publish submenus.
//
// Obsidian's plugin API has no way to add a group in a set place, or to fold
// one into a submenu. Its menus do both for themselves (Copy path is such a
// submenu), through a list of group names and a function on the menu. Both
// are looked for before they're used, and without them `useGroup` answers
// null and the caller adds its items the way it did before.
//
// Pure: it takes anything shaped like a menu, so it's tested with plain
// objects.

export const GROUPS = ['action', 'filing', 'reading', 'output', 'output.export', 'output.publish'] as const;

/** A group one of the five plugins adds. "action" is Obsidian's, and only marks where they start. */
export type Group = Exclude<(typeof GROUPS)[number], 'action'>;

/** The row a group is folded behind, when it is a submenu. */
export interface Submenu {
	title: string;
	icon: string;
}

/** The row the exports sit behind: Due Credit's formats, and Take the Floor's slides. */
export const EXPORT_SUBMENU: Submenu = { title: 'Export', icon: 'file-output' };

/** The row In the Open's actions sit behind. */
export const PUBLISH_SUBMENU: Submenu = { title: 'Publish', icon: 'send' };

/**
 * Where in a menu's list of groups a group goes: right after the nearest group
 * before it in `GROUPS` that the menu already has. That gives one order however
 * many of the plugins are installed and whichever adds its group first.
 *
 * Null when the menu has none of them, not even "action": it isn't a note's
 * menu as Obsidian builds it, and a group with no place would end up under
 * Delete.
 */
export function slotFor(sections: readonly string[], group: Group): number | null {
	const earlier = GROUPS.slice(0, GROUPS.indexOf(group));
	for (let i = earlier.length - 1; i >= 0; i--) {
		const at = sections.indexOf(earlier[i]!);
		if (at !== -1) return at + 1;
	}
	return null;
}

/**
 * Makes room for a group on a menu, and says what to pass to `setSection`.
 *
 * Null when this menu can't take it, and then nothing was changed: an Obsidian
 * without the list of groups, a menu with no "action" to come after, or, for a
 * submenu, an Obsidian that can't fold a group into one.
 */
export function useGroup(menu: object, group: Group, submenu?: Submenu): Group | null {
	const { sections, setSectionSubmenu } = menu as { sections?: unknown; setSectionSubmenu?: unknown };
	if (!Array.isArray(sections) || !sections.every((section) => typeof section === 'string')) return null;
	if (submenu && typeof setSectionSubmenu !== 'function') return null;

	if (!sections.includes(group)) {
		const at = slotFor(sections, group);
		if (at === null) return null;
		sections.splice(at, 0, group);
	}
	if (submenu) (setSectionSubmenu as (section: string, config: Submenu) => unknown).call(menu, group, submenu);
	return group;
}
