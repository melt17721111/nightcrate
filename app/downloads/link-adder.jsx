// Adding a download from a link, wherever it starts: the header's Add button opens the link box at
// once, and the Downloads page's "Links and accounts" card opens the same one. A package installs
// straight away; anything else asks where it goes, starting in Nightcrate's files folder on the
// drive (store-folder.js) and keeping the file as it is, so one press of Save here is enough.

import '../assets/Inter-Regular.ttf';
import {useState} from 'react';
import {useT} from '../i18n/index.js';
import {downloadQueue, storageRoots} from '../state/downloads.js';
import {downloadRoot} from '../state/download-root.js';
import {addLink, formatOf, isItemPage, linkInput} from '../state/link-download.js';
import {kindOf} from '../state/link-folder.js';
import {FolderPicker} from './FolderPicker.jsx';
import {URLDialog} from './URLDialog.jsx';

// Where a pasted link is saved: the drive chosen in Settings, when it is still there.
export function chosenRoot() {
  try {
    const roots = storageRoots();
    const remembered = downloadRoot();
    return remembered && roots.includes(remembered) ? remembered : roots[0] ?? '/data';
  } catch {
    return '/data';
  }
}

export function useLinkAdder({onAdded} = {}) {
  const t = useT();
  // null, {kind: 'paste'} or {kind: 'folder', file}
  const [dialog, setDialog] = useState(null);
  const closeIf = kind => setDialog(current => current && current.kind === kind ? null : current);
  const queue = (file, {root, folder, after}) => {
    const id = addLink(downloadQueue(), {url: file.url, filename: file.filename, headers: file.headers, sizeBytes: file.sizeBytes, title: file.filename, root, folder, after});
    setDialog(null);
    if (onAdded) onAdded(id);
    return id;
  };
  // A link that names a package installs at once from Nightcrate's packages folder. Any other file
  // opens the folder picker; a refusal from the queue (already downloaded, no room) is thrown back to
  // the box the link was typed in.
  const choose = file => {
    if (kindOf(formatOf(file.filename || file.url)) === 'package') return queue(file, {root: chosenRoot(), after: 'install'});
    setDialog({kind: 'folder', file});
    return null;
  };
  const submit = value => {
    const parsed = linkInput(value);
    if (parsed.kind === 'magnet') throw new Error(t('add.noMagnets'));
    if (isItemPage(parsed.value)) throw new Error(t('add.itemPage'));
    choose({url: parsed.value, filename: parsed.name});
  };
  const paste = () => setDialog({kind: 'paste'});
  const dialogs = <>
    {dialog && dialog.kind === 'paste' ? <URLDialog title={t('add.linkTitle')} detail={t('add.linkBody')} initial="https://archive.org/download/"
      submit={submit} onClose={() => closeIf('paste')}/> : null}
    {dialog && dialog.kind === 'folder' ? <FolderPicker filename={dialog.file.filename || dialog.file.url} initialRoot={chosenRoot()}
      onPick={pick => queue(dialog.file, pick)} onClose={() => closeIf('folder')}/> : null}
  </>;
  return {paste, choose, dialogs};
}
