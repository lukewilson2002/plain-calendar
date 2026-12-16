import { setIcon } from 'obsidian';
import type { Component } from 'obsidian';
import type { ShowChoices } from './noteSources';

let menuCount = 0;

/**
 * Adds the Show button and its menu of checkboxes.
 * Unlike Obsidian's Menu, it stays open while boxes are ticked.
 */
export function addShowMenu(
	parent: HTMLElement, owner: Component, choices: () => ShowChoices, onChange: (choices: ShowChoices) => void,
): void {
	const wrapper = parent.createDiv('pc-show');
	const id = `plain-calendar-show-${++menuCount}`;
	const button = wrapper.createEl('button', {
		cls: 'pc-plain pc-show-button', text: 'Show', attr: { 'aria-expanded': 'false', 'aria-controls': id },
	});
	// The chevron sets it apart from the view buttons beside it.
	setIcon(button.createSpan('pc-show-chevron'), 'chevron-down');
	const menu = wrapper.createDiv({ cls: 'pc-show-menu', attr: { id, role: 'group', 'aria-label': 'Show' } });

	const option = (container: HTMLElement, type: 'checkbox' | 'radio', label: string) => {
		const row = container.createEl('label', { cls: 'pc-show-option' });
		const input = row.createEl('input', { type, attr: type === 'radio' ? { name: `${id}-by` } : {} });
		row.appendText(label);
		return input;
	};
	const daily = option(menu, 'checkbox', 'Daily notes');
	const all = option(menu, 'checkbox', 'All notes');
	const by = menu.createDiv({ cls: 'pc-show-by', attr: { role: 'radiogroup', 'aria-label': 'All notes by' } });
	const created = option(by, 'radio', 'Created date');
	const modified = option(by, 'radio', 'Modified date');
	const mentions = option(menu, 'checkbox', 'Date mentions');

	const sync = () => {
		const current = choices();
		daily.checked = current.daily;
		all.checked = current.all;
		created.checked = current.allBy === 'created';
		modified.checked = current.allBy === 'modified';
		mentions.checked = current.mentions;
		created.disabled = modified.disabled = !current.all;
		by.toggleClass('is-disabled', !current.all);
	};
	sync();
	menu.addEventListener('change', () => {
		onChange({
			daily: daily.checked, all: all.checked, allBy: modified.checked ? 'modified' : 'created', mentions: mentions.checked,
		});
		sync();
	});

	makePopup(wrapper, button, owner, sync);
}

/**
 * Opens and closes the menu from its button.
 * It closes on Escape or a click outside.
 * It listens on the calendar's document as it is when opened, so it keeps working if the calendar moves to a pop-out window.
 */
function makePopup(wrapper: HTMLElement, button: HTMLElement, owner: Component, onOpen: () => void): void {
	let openDoc: Document | null = null;
	const onKeyDown = (evt: KeyboardEvent) => {
		if (evt.key !== 'Escape') return;
		close();
		button.focus();
	};
	const onPointerDown = (evt: PointerEvent) => {
		if (!wrapper.contains(evt.target as Node)) close();
	};
	const close = () => {
		wrapper.removeClass('is-open');
		button.setAttribute('aria-expanded', 'false');
		openDoc?.removeEventListener('keydown', onKeyDown, true);
		openDoc?.removeEventListener('pointerdown', onPointerDown, true);
		openDoc = null;
	};
	button.addEventListener('click', () => {
		if (openDoc) return close();
		onOpen();
		openDoc = wrapper.ownerDocument;
		wrapper.addClass('is-open');
		button.setAttribute('aria-expanded', 'true');
		openDoc.addEventListener('keydown', onKeyDown, true);
		openDoc.addEventListener('pointerdown', onPointerDown, true);
	});
	owner.register(close);
}
