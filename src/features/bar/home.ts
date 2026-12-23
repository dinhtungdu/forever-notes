// The ✱ Home button: a ribbon item, and a setting that makes it the last button of the phone's bottom bar.
import { PluginSettingTab, Setting } from "obsidian";
import type ForeverNotesPlugin from "../../main.ts";

const TITLE = "✱ Home";
/** The vault setting behind "Appearance › Quick access ribbon item": the id of a ribbon item. */
const QUICK_ITEM = "mobileQuickRibbonItem";

// `getConfig`, `setConfig` and the ribbon's `items` are not in Obsidian's public typings. Both are what Obsidian's own
// Appearance setting and bottom bar use (checked in Obsidian 1.15.1), so they are the only way to set it from a plugin.
// Either may be gone in a later Obsidian, so each is checked before use.
interface InternalApp {
	vault: { getConfig?: (key: string) => unknown; setConfig?: (key: string, value: unknown) => void };
	workspace: { leftRibbon?: { items?: { id: string; buttonEl: HTMLElement }[] } };
}

export function addHomeButton(plugin: ForeverNotesPlugin) {
	const button = plugin.addRibbonIcon("home", TITLE, () => void plugin.journal.openPlace({ kind: "home" }));
	plugin.addSettingTab(new HomeSettingTab(plugin, button));
}

class HomeSettingTab extends PluginSettingTab {
	constructor(
		private readonly plugin: ForeverNotesPlugin,
		private readonly button: HTMLElement,
	) {
		super(plugin.app, plugin);
	}

	display(): void {
		const { containerEl } = this;
		const app = this.plugin.app as unknown as InternalApp;
		// The ribbon item's id is made by Obsidian, so read it from the item that owns our button.
		const id = app.workspace.leftRibbon?.items?.find((item) => item.buttonEl === this.button)?.id;
		const { getConfig, setConfig } = app.vault;
		containerEl.empty();
		const setting = new Setting(containerEl).setName("✱ Home in the phone's bottom bar");
		// Obsidian 1.16's native interface (on by default on Android) puts this class on the body. Its bottom bar holds commands,
		// not ribbon items, and Obsidian hides the quick access setting.
		if (document.body.hasClass("has-native-chrome")) {
			setting.setDesc("Add the “Open ✱ Home” command to the bottom bar in Settings › Interface › Controls › Navigation.");
			return;
		}
		if (id === undefined || typeof getConfig !== "function" || typeof setConfig !== "function") {
			setting.setDesc("This version of Obsidian does not let Forever Notes set it. Pick ✱ Home by hand in Appearance › Quick access ribbon item.");
			return;
		}
		const isSet = getConfig.call(app.vault, QUICK_ITEM) === id;
		setting
			.setDesc("Makes ✱ Home the last button of the bottom bar on a phone. You can also pick it by hand in Appearance › Quick access ribbon item.")
			.addButton((button) => {
				button.setButtonText(isSet ? "✓ Set" : "Set as last button").setDisabled(isSet);
				if (!isSet) button.setCta();
				button.onClick(() => {
					setConfig.call(app.vault, QUICK_ITEM, id);
					this.display();
				});
			});
	}
}
