import { Menu, clipboard, type MenuItemConstructorOptions, type WebContents } from 'electron';

/** Electron has no right-click menu of its own. Sites that draw theirs are left alone. */
export function addContextMenu(contents: WebContents): void {
  contents.on('context-menu', (_event, params) => {
    const { editFlags, isEditable, linkURL, misspelledWord, selectionText } = params;
    const groups: MenuItemConstructorOptions[][] = [];

    if (isEditable && misspelledWord) {
      groups.push([
        ...params.dictionarySuggestions.map((word) => ({
          label: word,
          click: () => contents.replaceMisspelling(word),
        })),
        {
          label: 'Add to dictionary',
          click: () => contents.session.addWordToSpellCheckerDictionary(misspelledWord),
        },
      ]);
    }
    if (linkURL) {
      groups.push([{ label: 'Copy link address', click: () => clipboard.writeText(linkURL) }]);
    }
    if (isEditable) {
      groups.push([
        { label: 'Cut', enabled: editFlags.canCut, click: () => contents.cut() },
        { label: 'Copy', enabled: editFlags.canCopy, click: () => contents.copy() },
        { label: 'Paste', enabled: editFlags.canPaste, click: () => contents.paste() },
        {
          label: 'Paste as plain text',
          enabled: editFlags.canPaste,
          click: () => contents.pasteAndMatchStyle(),
        },
        { label: 'Select all', enabled: editFlags.canSelectAll, click: () => contents.selectAll() },
      ]);
    } else if (selectionText.trim()) {
      groups.push([{ label: 'Copy', click: () => contents.copy() }]);
    }

    if (groups.length === 0) return;
    const template = groups.flatMap((group, index) =>
      index === 0 ? group : [{ type: 'separator' as const }, ...group],
    );
    Menu.buildFromTemplate(template).popup();
  });
}
