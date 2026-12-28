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
- **Your own homebrew database.** Like Overdrive's Homebrew section, but with your apps: host one
  JSON file (see [Your own homebrew database](#your-own-homebrew-database)), or upload your files to
  an archive.org item, then paste its link. Its apps fill the **Homebrew** page, each with its own
  page and download, and you pick which ones to get. It is read again at every launch.
- **Pick a file on archive.org.** Press **+** at the top of the screen and archive.org opens in
  the PS5's browser. Find your file and press its download link: Nightcrate catches the link by
  itself, the way Overdrive catches an AkiraBox file, and you come back to Nightcrate.
- **Or paste a link.** The same box, and **Links and accounts** on the Downloads page, take any
  direct link (an archive.org download link, a GitHub release asset). A database's link (a `.json`
  file or an archive.org item) adds its apps instead.
- **A package from a link installs at once,** as in Overdrive: a `.pkg` or `.fpkg` downloads and
  installs with no questions. Any other file asks for its folder (the picker opens in
  `Nightcrate/files`, so one press of **Save here** is enough), and once it is down, what to do
  with it:
  - **Install**: a `.pkg` installs, and a game image moves to `homebrew/` for ShadowMount+.
  - **Unzip and install**: a zip, 7z or rar unzips. Its packages (`.pkg`, `.fpkg`) install, its
    game images go to `homebrew/`, and anything else (an `.iso`, say) stays in the folder it
    unzipped to.
  - **Unzip only**: the archive unzips and nothing in it installs.
  - **Keep in folder**: the file stays where it downloaded, as it is.
  - **Later**: the question waits on the Downloads page.

  A file nothing installs (a payload, a save) is simply kept. Downloads from your own catalog or
  database ask about packages too.
- **Archive.org sign-in.** Most archive.org files need no account. For one that does, Nightcrate
  asks for your archive.org email and password once, when you pick it; **Links and accounts** on
  the Downloads page keeps them. Signing in inside the PS5's browser is not enough on its own:
  Nightcrate never reads the browser's cookies.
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
| `Nightcrate/files/` | Every download that is not a package from a link, until you choose what to do with it, and what you keep. The easy place to find files, over FTP or in a file manager |
| `Nightcrate/packages/` | A package from a link, when it downloads here rather than in the PS5's own Downloads, and installs from here |
| `Nightcrate/extracted/` | What each zip, 7z or rar from `Nightcrate/files` unzipped to, a folder per archive. Its packages are installed from there and its game images moved to `homebrew/`; anything else stays |
| `homebrew/` | Game images (`.exfat`, `.ffpkg`) you chose to install, where ShadowMount+ looks for them |

The folder picker opens in `Nightcrate/files`, so one press of **Save here** does the usual thing.
Pick any other folder, or make a new one, for a file that belongs somewhere else: an archive in a
folder you picked unzips into a new folder there.

## Your own homebrew database

A homebrew database is one JSON file that lists apps and their downloads, the way the community
catalog behind Overdrive's Homebrew section does. Host it anywhere the console can reach (a GitHub
repository, using the file's **Raw** link, works well), then on the **Homebrew** page press **Add
database** and paste its link. [`database-example.json`](database-example.json) is a start:

```json
{
  "name": "My homebrew",
  "apps": [
    {
      "id": "my-tool",
      "title": "My Tool",
      "version": "1.2",
      "kind": "tool",
      "developer": "me",
      "cover": "https://example.com/my-tool.png",
      "summary": "One line about it.",
      "downloads": [
        { "url": "https://archive.org/download/my-homebrew/my-tool.zip" }
      ]
    }
  ]
}
```

Only `title` and a download's `url` are needed. Everything else is optional:

- `kind`: `app`, `game` or `tool`, for the Homebrew page's chips.
- `about`: a list of paragraphs for the app's page. `screenshots`: a list of image links.
- `releaseDate`: like `2026-12-25`. `category`, `genres`, `license`, `titleId`.
- A download's `filename`, `sizeBytes`, `sha256` (checked before anything installs), `label`, `version`
  and `archivePassword`. `folder` is where it downloads on the drive, like `payloads`.
- `after` (`install`, `unzip` or `keep`) only picks the button offered first when it is down.

An archive.org item is a database too: paste the item's link (`https://archive.org/details/<item>`)
and every file you uploaded to it becomes an app, named after the file. Put a `nightcrate.json` in
the item and that file is used instead, with your titles, covers and descriptions.

The page lists each database's apps under a chip of its own, with **Refresh** and **Remove**.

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

Once a download is down, Nightcrate asks whether to install it or keep it. A download's `after`
(`install`, `unzip` or `keep`) picks the button offered first, and its `folder` where it downloads,
`Nightcrate/files` when it names none.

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
