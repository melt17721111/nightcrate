<p align="center">
  <img src="app/sce_sys/icon0.png" alt="Nightcrate" width="160">
</p>

<h1 align="center">Nightcrate</h1>

<p align="center">
  <b>A homebrew store and downloader for the PS5.</b><br>
  Your own apps in a store front, and any file from a link, downloaded straight to the console.
</p>

Nightcrate is built from [Overdrive](https://github.com/MyLuxy/overdrive), used with its developer's
permission, with the game catalog replaced by your own list of apps. It installs and runs next to
Overdrive without touching it (see [Next to Overdrive](#next-to-overdrive)).

## What it does

- **A store front of your own apps.** The catalog page, its rails, search and filters list the apps
  in [`my-apps.json`](my-apps.json): homebrew, payloads, tools, anything you host.
- **Add a link from anywhere.** Press **+** at the top of the screen, paste or type a file's link
  (an archive.org download link, a GitHub release asset, any direct link) and it downloads.
- **Packages install, archives unzip, everything else is kept.** A `.pkg` installs once it is
  down. A zip, 7z or rar unzips into `Nightcrate/extracted`: the packages in it (`.pkg`, `.fpkg`)
  install, its game images go to `homebrew/` for ShadowMount+, and anything else (an `.iso`, say)
  stays in the folder it unzipped to. Any other file is kept in `Nightcrate/files`. The folder
  picker lets you pick another folder, or keep an archive as it is, or unzip it without installing.
- **Archive.org sign-in.** On the Downloads page, **Links and accounts** signs in to your
  Archive.org account, for files that need a signed-in account to download.
- **Downloads pick up where they stopped,** on the internal storage or a USB drive.

## Install in four steps

You need a PS5 running **[ShadowMount+](https://github.com/drakmor/ShadowMountPlus)**, which installs
`.exfat` images by itself, and **[kstuff](https://github.com/EchoStretch/kstuff-lite)**.

1. **Get `Nightcrate.exfat`**: build it (see [Build it](#build-it)) or take it from wherever you
   publish it. Leave it as it is: don't unzip it or rename the `.exfat` at the end.
2. **Copy it into a folder called `homebrew`** at the top of an exFAT USB drive, or onto the
   console's internal storage with FTP:

   ```text
   USB drive                      or   /data/homebrew/Nightcrate.exfat
   └── homebrew
       └── Nightcrate.exfat
   ```

3. **Plug the drive in.** ShadowMount+ finds Nightcrate, mounts it and installs it, and a
   notification tells you when it is done.
4. **Open Nightcrate from the home screen.**

To update it, copy the new `Nightcrate.exfat` over the old one, then restart the console. To
remove it, delete `Nightcrate.exfat` from `homebrew` first, then its icon from the home screen: in
the other order ShadowMount+ finds the file again and puts the icon back.

## Where files go

Everything Nightcrate downloads is in its own folder on the drive you pick in Settings
(`/data` is the internal storage, `/mnt/usb0` the first USB drive):

| Folder | What is in it |
| --- | --- |
| `Nightcrate/files/` | Files that are not packages or archives: payloads, saves, anything you keep as it is. The easy place to find them, over FTP or in a file manager |
| `Nightcrate/extracted/` | What each zip, 7z or rar unzipped to, a folder per archive. Its packages are installed from there and its game images moved to `homebrew/`; anything else stays |
| `Nightcrate/packages/` | `.pkg` files, installed from there |
| `Nightcrate/archives/` | Archives from the catalog, until they unzip |
| `homebrew/` | Game images (`.exfat`, `.ffpkg`), where ShadowMount+ looks for them |

The folder picker opens in `Nightcrate/extracted` for an archive and in `Nightcrate/files` for
anything else, so one press of **Save here** does the usual thing. Pick any other folder, or make
a new one, for a file that belongs somewhere else.

## Next to Overdrive

Both apps can be installed and used at the same time:

| | Overdrive | Nightcrate |
| --- | --- | --- |
| Title id | `PPSA99058` | `PPSA99427` |
| Image | `Overdrive.exfat` | `Nightcrate.exfat` (volume label `NIGHTCRATE`) |
| Downloads | `downloads/` on each drive | `Nightcrate/` on each drive |
| App data and download list | `/data/ps5-react/PPSA99058/` | `/data/ps5-react/PPSA99427/` |
| Background service | its own folder and lock | its own folder and lock |

Neither app writes, moves or deletes the other's files. The only place they share is the drive's
`homebrew/` folder, which belongs to ShadowMount+ and holds each app's own images under their own
names. Nightcrate does not use Overdrive's game list, its update feed, its CDN or its
phone-connection site.

## Add your own apps

The catalog is [`my-apps.json`](my-apps.json): an `apps` list, each with an id (four capital letters
and five digits, like `MYAP00001`), a title, a summary and its downloads. Its `_help` list explains
every field. Then build the catalog the app ships with:

```sh
python3 tools/build_my_catalog.py --check   # checks my-apps.json, writes nothing
python3 tools/build_my_catalog.py           # writes app/data/
```

Each download says what happens once it is down, with `after`:

- `install`, the default for a `.pkg`: installed.
- `keep`, the default for anything else: kept as it is, in `Nightcrate/files` unless its `folder`
  names another place on the drive.
- `unzip`: an archive is unzipped there, and nothing in it is installed.

Covers are optional: without one, an app shows its title on its tint colour.

## Build it

The PS5 build runs on Linux, or on Windows in WSL (Ubuntu): install WSL once from an
administrator PowerShell with `wsl --install`, restart, and open **Ubuntu** from the Start menu.
Then, in the repository:

```sh
npm run setup        # once: LLVM 18, cmake, ninja, nasm, exfatprogs, Pillow, Node; asks for sudo
npm run build        # builds the app and packs it as Nightcrate.exfat
npm test             # the framework's tests
npm run test:app     # the app's own tests (python3 tools/test_app.py)
npm run dev          # the app in a window on your PC, rebuilt on every save under app/
```

The home-screen art (`app/sce_sys/icon0.png`, `pic0.dds`, `pic1.dds`) is drawn by
`python3 tools/make_art.py`, with nothing to install; its colours are at the top of the file.

## Credits and licence

- **[Overdrive](https://github.com/MyLuxy/overdrive)** by [MyLuxy](https://github.com/MyLuxy), the
  store this one is built from.
- **PS5 React — created by half144 and PS5 React contributors.**
  https://github.com/half144/ps5-react
- **[ShadowMount+](https://github.com/drakmor/ShadowMountPlus)** by drakmor, which installs it.
- **[kstuff](https://github.com/EchoStretch/kstuff-lite)** by EchoStretch.
- **[PS5 Homebrew Catalog](https://github.com/darkxex/ps5-homebrew-catalog)** by darkxex, behind the
  Homebrew section, and every developer listed in it.

`ps5-react/` is GPL-3.0-or-later and carries its own `LICENSE`, `LICENSE-ATTRIBUTION` and `NOTICE`;
every dependency notice is copied into `notices/` inside the built app, and
`ps5-react/docs/DEPENDENCIES.md` lists them with their sources.

Only add files you have the right to share. Nightcrate is an unofficial homebrew project and is not
affiliated with or endorsed by Sony Interactive Entertainment. PlayStation and PS5 are trademarks of
Sony Interactive Entertainment.
