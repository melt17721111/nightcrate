// Adding a download from a link, wherever it starts: the header's Add button opens archive.org in the
// console's browser and catches the file pressed there (ArchiveBrowser.jsx), and the Downloads page's
// "Links and accounts" card opens the link box, which that box offers too. A package (.pkg, .fpkg)
// installs as soon as it is down, as in Overdrive. Any other file asks where it goes, starting in
// Nightcrate's files folder on the drive (store-folder.js), so one press of Save here is enough; once
// it is down Nightcrate asks whether to install it or keep it (ChoicePrompt.jsx).
// A homebrew database's link (a .json file, or an Archive.org item) adds its apps to the Homebrew
// section instead (state/databases.js).

import '../assets/Inter-Regular.ttf';
import {useState} from 'react';
import {useT} from '../i18n/index.js';
import {downloadQueue, storageRoots} from '../state/downloads.js';
import {downloadRoot} from '../state/download-root.js';
import {addDatabase} from '../state/databases.js';
import {isDatabaseLink} from '../state/database-format.js';
import {addLink, fileNameOf, formatOf, linkInput} from '../state/link-download.js';
import {kindOf} from '../state/link-folder.js';
import {ArchiveBrowser} from './ArchiveBrowser.jsx';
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

export function useLinkAdder({onAdded, onDatabase} = {}) {
  const t = useT();
  // null, {kind: 'archive'}, {kind: 'paste'} or {kind: 'folder', file}
  const [dialog, setDialog] = useState(null);
  const closeIf = kind => setDialog(current => current && current.kind === kind ? null : current);
  // "install" is only the button the question offers first once the file is down: nothing installs
  // until the user says so (download-queue.js decide).
  const queue = (file, {root, folder}) => {
    const id = addLink(downloadQueue(), {url: file.url, filename: file.filename, headers: file.headers, sizeBytes: file.sizeBytes, title: file.filename, root, folder, after: 'install'});
    setDialog(null);
    if (onAdded) onAdded(id);
    return id;
  };
  // A package installs as soon as it is down, on the drive Settings names, with no question: a
  // refusal from the queue (already downloaded, no room) shows in the box it came from. Any other
  // file opens the folder picker, where such a refusal shows.
  const choose = file => {
    if (kindOf(formatOf(file.filename || fileNameOf(file.url))) === 'package') {
      const id = addLink(downloadQueue(), {url: file.url, filename: file.filename, headers: file.headers, sizeBytes: file.sizeBytes, title: file.filename, root: chosenRoot()}, {ask: false});
      setDialog(null);
      if (onAdded) onAdded(id);
      return id;
    }
    setDialog({kind: 'folder', file});
    return null;
  };
  // A database is read before the box closes, so a link that is not one says why in it.
  const submit = async value => {
    const parsed = linkInput(value);
    if (parsed.kind === 'magnet') throw new Error(t('add.noMagnets'));
    if (isDatabaseLink(parsed.value)) {
      const added = await addDatabase(parsed.value);
      setDialog(null);
      if (onDatabase) onDatabase(added);
      return;
    }
    choose({url: parsed.value, filename: parsed.name});
  };
  const paste = () => setDialog({kind: 'paste'});
  const browse = () => setDialog({kind: 'archive'});
  const dialogs = <>
    {dialog && dialog.kind === 'archive' ? <ArchiveBrowser onFile={choose} onPaste={paste} onClose={() => closeIf('archive')}/> : null}
    {dialog && dialog.kind === 'paste' ? <URLDialog title={t('add.linkTitle')} detail={t('add.linkBody')} initial="https://archive.org/download/"
      submit={submit} onClose={() => closeIf('paste')}/> : null}
    {dialog && dialog.kind === 'folder' ? <FolderPicker filename={dialog.file.filename || dialog.file.url} initialRoot={chosenRoot()}
      onPick={pick => queue(dialog.file, pick)} onClose={() => closeIf('folder')}/> : null}
  </>;
  return {browse, paste, choose, dialogs};
}
