// The one place the plugin asks what time it is. Never call `new Date()` or `Date.now()` for "now" anywhere else.
// A `--test` build can set the time (see `plugin.test.clock`), so e2e runs on a fixed day.

export class Clock {
	private fixed: Date | undefined;

	/** The current time, or the time set by `set`. Always a new object, so callers can change it. */
	now(): Date {
		return this.fixed ? new Date(this.fixed) : new Date();
	}

	/** Freezes the clock at this time. Pass nothing to run on real time again. Used by tests only. */
	set(time?: Date | string | number): void {
		this.fixed = time === undefined ? undefined : new Date(time);
	}
}
