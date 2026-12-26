/**
 * Asks before something that can't be taken back, in the app's own sheet
 * (lib/ui/ConfirmSheet.tsx, shown by Root), instead of the browser's confirm()
 * box, which looks like an error and says "meetbry.com says".
 *
 *     if (!(await ask(t('Delete this comment?'), { confirm: t('Delete'), danger: true }))) return;
 */
import { Store } from '#lib/store.js';

export type Question = {
	question: string;
	/** The button that goes ahead, e.g. "Delete". */
	confirm: string;
	/** Red, for things that remove or block. */
	danger?: boolean;
};

class Confirm extends Store {
	current: Question | null = null;
	#answer: ((yes: boolean) => void) | undefined;

	ask(question: string, options: Omit<Question, 'question'>): Promise<boolean> {
		this.#answer?.(false); // Only one question at a time; a new one replaces the old.
		this.current = { question, ...options };
		this.changed();
		return new Promise((resolve) => (this.#answer = resolve));
	}

	answer(yes: boolean) {
		const answer = this.#answer;
		this.#answer = undefined;
		this.current = null;
		this.changed();
		answer?.(yes);
	}
}

export const confirmation = new Confirm();
export const ask = (question: string, options: Omit<Question, 'question'>) => confirmation.ask(question, options);
