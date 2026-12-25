// Nightcrate's own folder on every drive: everything it downloads is in it, apart from what
// ShadowMount mounts from the drive's homebrew folder. Overdrive keeps its own in "downloads", so the
// two apps never share a file. Files that are not packages are kept in its "files" folder, where
// they are easy to find over FTP or in a file manager: /data/Nightcrate/files, /mnt/usb0/Nightcrate/files.
// No imports: the background service and the USB mover read it too.

export const STORE_FOLDER = "Nightcrate";
export const filesFolder = (root) => `${String(root).replace(/\/+$/, "")}/${STORE_FOLDER}/files`;
// What a zip, 7z or rar unzips to: the packages in it install from there, game images move on to
// the homebrew folder, and anything else (an .iso, say) stays there.
export const extractedFolder = (root) => `${String(root).replace(/\/+$/, "")}/${STORE_FOLDER}/extracted`;
