// The download formats every part of the app plans with: the framework's, with each download in
// Nightcrate's own folder on its drive and a link's in the folder picked for it (link-folder.js).

import { DownloadFormats } from '@ps5-react/core';
import { folderFormats } from './link-folder.js';

  var storeFormats = folderFormats(DownloadFormats);

export { storeFormats };
