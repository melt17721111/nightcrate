#!/usr/bin/env python3
"""Builds the store's catalog from my-apps.json.

The store pages read four generated things under app/data/:

    catalog.js        every app's card: title, art, genres, dates
    pages/<ID>.json   its page: the summary, the paragraphs, the screenshots
    releases/<ID>.json  its downloads: link, format, size, what happens after
    formats.js        the formats each app offers, for the Browse filter

Edit my-apps.json, then run this from the repository's top folder:

    python tools/build_my_catalog.py            write the catalog
    python tools/build_my_catalog.py --check    only check my-apps.json

Every file it writes is replaced on each run, and pages/ and releases/ are emptied first, so an app
taken out of my-apps.json leaves the store too. Nothing here touches the network.
"""

import argparse
import datetime
import hashlib
import json
import pathlib
import re
import sys
import urllib.parse

HERE = pathlib.Path(__file__).resolve().parent.parent
SOURCE = HERE / "my-apps.json"
DATA = HERE / "app" / "data"

# The shapes the app checks (state/catalog-update.js and ps5-react's download-formats.js).
ID = re.compile(r"^[A-Z]{4}\d{5}$")
TINT = re.compile(r"^#[0-9a-fA-F]{6}$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
URL = re.compile(r"^https?://[a-z0-9.-]+(:\d{1,5})?([/?#][^\s\\]*)?$", re.I)
IMAGES = ["ffpkg", "exfat", "ffpfs", "ffpfsc"]
ARCHIVES = ["tar.gz", "tar.bz2", "tar.xz", "tar.zst", "tgz", "zip", "rar", "7z", "tar"]
PACKAGES = ["pkg", "fpkg"]
AFTER = ["keep", "unzip", "install"]
# The Browse filter's groups (state/formats.js GROUPS).
GROUPS = [("pkg", ["pkg", "fpkg", "ffpkg"]), ("exfat", ["exfat"]), ("ffpfs", ["ffpfs", "ffpfsc"]), ("archive", ["rar", "zip", "7z"])]


class Problem(Exception):
    pass


def text(value, field, limit, required=False, default=""):
    if value is None:
        if required:
            raise Problem(f"{field} is missing")
        return default
    if not isinstance(value, str):
        raise Problem(f"{field} must be text")
    value = value.strip()
    if required and not value:
        raise Problem(f"{field} is empty")
    if len(value) > limit:
        raise Problem(f"{field} is longer than {limit} characters")
    return value


def url(value, field, required=True):
    value = text(value, field, 8192, required=required)
    if value and not URL.match(value):
        raise Problem(f"{field} is not an http(s) address: {value}")
    return value


def text_list(value, field, limit=64, each=300):
    if value is None:
        return []
    if not isinstance(value, list) or len(value) > limit:
        raise Problem(f"{field} must be a list of at most {limit} entries")
    return [text(item, f"{field}[{index}]", each, required=True) for index, item in enumerate(value)]


def format_of(filename):
    """The format a file name declares, as link-download.js reads it: "binary" when it names none."""
    lower = filename.lower()
    for kind in IMAGES + PACKAGES + ARCHIVES:
        if lower.endswith("." + kind):
            return "pkg" if kind == "fpkg" else kind
    return "binary"


def file_name(address, app_id, version, index):
    """The file's name: the link's last path part, made safe, or one made from the app's id."""
    path = urllib.parse.urlsplit(address).path
    name = urllib.parse.unquote(path.rsplit("/", 1)[-1])
    name = re.sub(r"[\\/\x00-\x1f]", "_", name).strip()
    if name in ("", ".", "..") or re.search(r"\.(?:part\d*|\d{3})$", name, re.I):
        name = f"{app_id}-{version or index + 1}"
    if len(name) > 200:
        stem, dot, extension = name.rpartition(".")
        name = (stem[: 200 - len(extension) - 1] + "." + extension) if dot and len(extension) <= 8 else name[:200]
    return name


def folder(value, field):
    """A folder on the drive the user picks, written relative to it: "payloads" or "homebrew/tools"."""
    value = text(value, field, 300)
    if not value:
        return ""
    parts = value.strip("/").split("/")
    if value.startswith("/") or any(part in ("", ".", "..") or re.search(r"[\x00-\x1f\\:*?\"<>|]", part) for part in parts):
        raise Problem(f"{field} must be a folder inside the drive, like \"payloads\" or \"homebrew/tools\", with no \"..\"")
    return "/".join(parts)


def provider_of(address):
    host = urllib.parse.urlsplit(address).hostname or ""
    host = host.lower().removeprefix("www.")
    if host == "archive.org" or host.endswith(".archive.org"):
        return "archive.org"
    if host in ("github.com", "objects.githubusercontent.com", "raw.githubusercontent.com"):
        return "GitHub"
    return host


def release(app, raw, index, today):
    where = f"{app['id']}: downloads[{index}]"
    if not isinstance(raw, dict):
        raise Problem(f"{where} must be an object")
    address = url(raw.get("url"), f"{where}.url")
    version = text(raw.get("version"), f"{where}.version", 60, default=app["version"])
    filename = text(raw.get("filename"), f"{where}.filename", 200) or file_name(address, app["id"], version, index)
    if re.search(r"[\\/\x00-\x1f]", filename):
        raise Problem(f"{where}.filename must be a plain file name")
    kind = format_of(filename)
    declared = text(raw.get("format"), f"{where}.format", 20).lower()
    if declared and declared != kind and not (kind == "binary"):
        raise Problem(f"{where}: format \"{declared}\" does not match the file name {filename}")
    if declared and kind == "binary":
        raise Problem(f"{where}: give the file name its .{declared} ending instead of a format")
    archive = kind in ARCHIVES
    default_after = "keep" if kind == "binary" else "unzip" if archive and raw.get("folder") else "install"
    after = text(raw.get("after"), f"{where}.after", 10, default=default_after).lower()
    if after not in AFTER:
        raise Problem(f"{where}.after must be one of {', '.join(AFTER)}")
    if after == "unzip" and not archive:
        raise Problem(f"{where}: only an archive can unzip; {filename} is not one")
    target = folder(raw.get("folder"), f"{where}.folder")
    # Nothing installs from a file kept as it is: it goes where it is easy to find, Nightcrate's files
    # folder on the drive the player picks (app/state/store-folder.js).
    if after == "keep" and not target:
        target = "Nightcrate/files"
    if after == "unzip" and not target:
        target = "Nightcrate/extracted"
    size = raw.get("sizeBytes")
    if size is not None and (not isinstance(size, int) or isinstance(size, bool) or size <= 0):
        raise Problem(f"{where}.sizeBytes must be the file's exact size in bytes, or left out")
    sha256 = text(raw.get("sha256"), f"{where}.sha256", 64).lower()
    if sha256 and not re.fullmatch(r"[0-9a-f]{64}", sha256):
        raise Problem(f"{where}.sha256 must be 64 hexadecimal digits, or left out")
    password = raw.get("archivePassword")
    if password is not None and (not isinstance(password, str) or not password or len(password.encode()) > 1024 or "\0" in password):
        raise Problem(f"{where}.archivePassword must be the archive's password, or left out")
    if password is not None and not archive:
        raise Problem(f"{where}: only an archive has a password; {filename} is not one")
    label = text(raw.get("label"), f"{where}.label", 120) or (f"Version {version}" if version else filename)
    record = {
        "id": "r" + hashlib.sha1(f"{app['id']}|{address}".encode()).hexdigest()[:12],
        "format": kind,
        "filename": filename,
        "url": address,
        "requiresBrowser": False,
        "sizeBytes": size,
        "version": version,
        "category": "game",
        "provider": provider_of(address),
        "source": "my-apps",
        "flow": "direct",
        "label": label,
        "platform": app["platform"],
        "record": f"my-apps-{app['id']}-{index}",
        "health": "ok",
        "after": after,
    }
    if target:
        record["folder"] = target
    if sha256:
        record["sha256"] = sha256
    if password is not None:
        record["archivePassword"] = password
    return record


def entry(raw, index, today):
    if not isinstance(raw, dict):
        raise Problem(f"apps[{index}] must be an object")
    app_id = text(raw.get("id"), f"apps[{index}].id", 9, required=True)
    if not ID.match(app_id):
        raise Problem(f"apps[{index}].id \"{app_id}\" must be four capital letters and five digits, like MYAP00001 (a package's own title id works too)")
    where = app_id
    title = text(raw.get("title"), f"{where}.title", 300, required=True)
    platform = text(raw.get("platform"), f"{where}.platform", 3, default="ps5").lower()
    if platform not in ("ps5", "ps4"):
        raise Problem(f"{where}.platform must be ps5 or ps4")
    released = text(raw.get("releaseDate"), f"{where}.releaseDate", 10, default=today)
    if not DATE.match(released):
        raise Problem(f"{where}.releaseDate must look like 2026-12-24")
    added = text(raw.get("added"), f"{where}.added", 10, default=released)
    if not DATE.match(added):
        raise Problem(f"{where}.added must look like 2026-12-24")
    developer = text(raw.get("developer"), f"{where}.developer", 300)
    tint = text(raw.get("tint"), f"{where}.tint", 7, default="#2a2a2f")
    if not TINT.match(tint):
        raise Problem(f"{where}.tint must be a color like #2a4d6f")
    app = {"id": app_id, "platform": platform, "version": text(raw.get("version"), f"{where}.version", 60)}
    downloads = raw.get("downloads")
    if not isinstance(downloads, list) or not downloads:
        raise Problem(f"{where}.downloads must list at least one download")
    releases = [release(app, item, position, today) for position, item in enumerate(downloads)]
    if len({item["id"] for item in releases}) != len(releases):
        raise Problem(f"{where}: two downloads have the same url")
    art = {"cover": url(raw.get("cover"), f"{where}.cover", required=False) or None, "tint": tint}
    if raw.get("square", True):
        art["square"] = True
    hero = url(raw.get("hero"), f"{where}.hero", required=False)
    if hero:
        art["hero"] = hero
    logo = url(raw.get("logo"), f"{where}.logo", required=False)
    if logo:
        art["logo"] = logo
        aspect = raw.get("logoAspect", 1.778)
        if not isinstance(aspect, (int, float)) or isinstance(aspect, bool) or not 0.2 <= aspect <= 10:
            raise Problem(f"{where}.logoAspect must be the logo's width divided by its height")
        art["logoAspect"] = round(float(aspect), 3)
    sizes = [item["sizeBytes"] for item in releases if item["sizeBytes"]]
    card = {
        "id": app_id,
        "title": title,
        "platform": platform,
        "providers": sorted({item["provider"] for item in releases}),
        "direct": True,
        "developer": developer,
        "publisher": text(raw.get("publisher"), f"{where}.publisher", 300, default=developer),
        "releaseDate": released,
        "year": int(released[:4]),
        "genres": text_list(raw.get("genres"), f"{where}.genres", 8, 60) or ["Utilities"],
        "features": text_list(raw.get("features"), f"{where}.features", 16, 60),
        "recommendations": 0,
        "sizeGb": round(max(sizes) / 1e9, 2) if sizes else None,
        "art": art,
        "added": added,
        "source": "my-apps",
    }
    shots = []
    for position, shot in enumerate(text_list(raw.get("screenshots"), f"{where}.screenshots", 16, 8192)):
        url(shot, f"{where}.screenshots[{position}]")
        shots.append({"url": shot, "thumb": shot})
    page = {
        "about": text_list(raw.get("about"), f"{where}.about", 32, 4000),
        "shots": shots,
        "summary": text(raw.get("summary"), f"{where}.summary", 600),
    }
    return card, page, releases, bool(raw.get("featured"))


def groups_of(releases):
    found = {group for group, kinds in GROUPS for item in releases if item["format"] in kinds}
    return [group for group, _ in GROUPS if group in found]


def build(source, today):
    try:
        document = json.loads(source.read_text(encoding="utf-8"))
    except FileNotFoundError:
        raise Problem(f"{source.name} is missing: make it beside this repository's package.json")
    except json.JSONDecodeError as error:
        raise Problem(f"{source.name} is not valid JSON: line {error.lineno}, column {error.colno}: {error.msg}")
    apps = document.get("apps") if isinstance(document, dict) else None
    if not isinstance(apps, list):
        raise Problem(f"{source.name} must hold an \"apps\" list")
    built = [entry(raw, index, today) for index, raw in enumerate(apps)]
    ids = [card["id"] for card, *_ in built]
    duplicates = sorted({app_id for app_id in ids if ids.count(app_id) > 1})
    if duplicates:
        raise Problem(f"these ids are used twice: {', '.join(duplicates)}")
    return built


def write(built):
    for folder_name in ("pages", "releases"):
        directory = DATA / folder_name
        directory.mkdir(parents=True, exist_ok=True)
        for old in directory.glob("*.json"):
            old.unlink()
    cards, featured, formats = [], [], {}
    for card, page, releases, is_featured in built:
        cards.append(card)
        if is_featured:
            featured.append(card["id"])
        groups = groups_of(releases)
        if groups:
            formats[card["id"]] = groups
        (DATA / "pages" / f"{card['id']}.json").write_text(json.dumps(page, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
        (DATA / "releases" / f"{card['id']}.json").write_text(json.dumps(releases, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    features = sorted({feature for card in cards for feature in card["features"]})
    header = "// Generated by tools/build_my_catalog.py from my-apps.json: edit that file and run the tool again,\n// rather than changing this one.\n\n"
    catalog = (header
               + "  var games = " + json.dumps(cards, ensure_ascii=False, indent=2).replace("\n", "\n  ") + ";\n"
               + "  // Editions of another entry: none in this store.\n  var twins = [];\n"
               + "  var features = " + json.dumps(features, ensure_ascii=False) + ";\n"
               + "  // The apps marked \"featured\": the store front leads with them (browse/picks.js).\n"
               + "  var featured = " + json.dumps(featured) + ";\n\n"
               + "export { featured, features, games, twins };\n")
    (DATA / "catalog.js").write_text(catalog, encoding="utf-8", newline="\n")
    index = ("// Generated by tools/build_my_catalog.py: each app's package formats, as Browse's filter groups\n"
             "// them. An app left out offers none of them: the drawer calls it \"unknown\".\n\n"
             "var formats = " + json.dumps(formats, separators=(",", ":")) + ";\n\nexport { formats };\n")
    (DATA / "formats.js").write_text(index, encoding="utf-8", newline="\n")
    return len(cards)


def main():
    parser = argparse.ArgumentParser(description="Build the store's catalog from my-apps.json.")
    parser.add_argument("--check", action="store_true", help="only check my-apps.json, write nothing")
    parser.add_argument("--source", type=pathlib.Path, default=SOURCE, help="the apps file (default: my-apps.json)")
    options = parser.parse_args()
    today = datetime.date.today().isoformat()
    try:
        built = build(options.source, today)
    except Problem as problem:
        print(f"my-apps.json: {problem}", file=sys.stderr)
        return 1
    if options.check:
        print(f"my-apps.json is fine: {len(built)} apps")
        return 0
    count = write(built)
    print(f"Catalog written: {count} apps in app/data/")
    return 0


if __name__ == "__main__":
    sys.exit(main())
