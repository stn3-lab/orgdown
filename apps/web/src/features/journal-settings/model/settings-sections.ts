/**
 * The sections a settings page is read in (`ADR-0279`).
 *
 * Settings used to be one long sheet: every decision in the order it was
 * written, with nothing saying where one subject ended and the next began. The
 * page now has a margin of names and shows **one section at a time** — the
 * arrangement the prototype uses, and the one a short list of subjects asks
 * for. The chosen name is carried in the address (`?section=…`), so a section
 * can be linked to and survives a reload.
 *
 * The ids are both the margin's value and the element's anchor: one list, so a
 * name that the margin offers always has a panel behind it.
 */
export interface SettingsSection {
  /** The section's address, and the element the panel draws. */
  readonly id: string;
  /** What the section is called in the margin. */
  readonly label: string;
}

/** Every section, in the order the margin lists them. */
export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
  { id: 'settings-workspace', label: '工作区' },
  { id: 'settings-appearance', label: '外观' },
  { id: 'settings-editing', label: '编辑' },
  { id: 'settings-startup', label: '启动' },
  { id: 'settings-journal', label: '时间线' },
  { id: 'settings-capture', label: '采集' },
  { id: 'settings-intelligence', label: '智能' },
  { id: 'settings-export', label: '数据与导出' },
  { id: 'settings-transcriber', label: '转写' },
  { id: 'settings-plugins', label: '插件' },
];
