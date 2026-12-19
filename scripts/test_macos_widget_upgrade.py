"""Verify the shipped ZIP against the released updater's archive layout and install operations."""
import argparse
from pathlib import Path
import plistlib
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
CANONICAL = "Tasks Widgets.app"
LEGACY = "VerveTwoDo Widgets.app"


def run(*args):
    subprocess.run(args, check=True)


def info(app):
    return plistlib.loads((app / "Contents/Info.plist").read_bytes())


def check(archive, previous):
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary).resolve()
        payload = root / "payload"
        run("ditto", "-x", "-k", archive, payload)
        new, alias = payload / CANONICAL, payload / LEGACY
        assert new.is_dir() and not new.is_symlink() and alias.resolve() == new
        run("codesign", "--verify", "--deep", "--strict", alias)

        # Exercise the actual install routine with isolated Applications directories.
        driver = root / "main.swift"
        driver.write_text("""
import Foundation
let args = CommandLine.arguments.map { URL(fileURLWithPath: $0, isDirectory: true) }
let folder = BundleInstallation.folder(system: args[2], user: args[3])
do {
    let target = try BundleInstallation.install(from: args[1], in: folder)
    print(target.path)
} catch {
    exit(1)
}
""")
        install = root / "install"
        run("swiftc", "-module-cache-path", root / "swift-cache",
            ROOT / "native/macos/Companion/Sources/BundleInstallation.swift", driver, "-o", install)
        for placement in ("user", "system"):
            system, user = (root / placement / scope for scope in ("system", "user"))
            folder = system if placement == "system" else user
            run("ditto", "-x", "-k", previous, folder)
            old = folder / LEGACY
            # 1.0.13 ships the canonical app and a compatibility symlink.
            # Exercise that real layout for user installs and model the physical
            # old-name bundle separately for the pre-rename installer.
            if placement == "system" and old.is_symlink():
                assert old.resolve() == folder / CANONICAL
                old.unlink()
                (folder / CANONICAL).rename(old)
            old_info, new_info = info(old), info(new)
            assert old_info["CFBundleIdentifier"] == "studio.camille.vervetwodo.widgets"
            assert new_info["CFBundleIdentifier"] == "studio.camille.tasks.widgets"
            assert new_info["CFBundleExecutable"] == "TasksWidgets"
            assert new_info["CFBundleURLTypes"][0]["CFBundleURLSchemes"] == ["tasks-widgets"]
            assert int(old_info["CFBundleVersion"]) < int(new_info["CFBundleVersion"])
            plugin = "Contents/PlugIns/VerveWidgets.appex"
            assert info(new / plugin)["CFBundleIdentifier"] == "studio.camille.tasks.widgets.extension"
            if placement == "system":
                # 1.0.12's detached updater moves its old bundle aside, then uses ditto
                # on the old top-level name and relaunches that installed path.
                old.rename(folder / ".previous")
                run("ditto", alias, old)
                assert not old.is_symlink() and info(old) == new_info
                run("codesign", "--verify", "--deep", "--strict", old)
                inode = old.stat().st_ino
                source = old
            else:
                source = new  # A manual install over an existing per-user copy.
            assert subprocess.check_output([install, source, system, user], text=True).strip() == str(folder / CANONICAL)
            assert not old.exists() and info(folder / CANONICAL) == new_info
            if placement == "system":
                assert (folder / CANONICAL).stat().st_ino == inode
            # Reinstall over the new path. A foreign app at the old name is left alone.
            old.mkdir()
            (old / "sentinel").touch()
            run(install, new, system, user)
            assert (old / "sentinel").is_file()
            run("codesign", "--verify", "--deep", "--strict", folder / CANONICAL)
        # Fresh install defaults to the user's Applications folder and protects a name collision.
        system, user = root / "fresh-system", root / "fresh-user"
        foreign = user / CANONICAL
        foreign.mkdir(parents=True)
        assert subprocess.run([install, new, system, user], capture_output=True).returncode != 0
        assert foreign.is_dir() and not list(foreign.iterdir())
        foreign.rmdir()
        run(install, new, system, user)
        assert info(foreign) == info(new)
        print("Verified fresh install, legacy updater, user and system upgrades, reinstall and name collisions.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("previous", type=Path)
    args = parser.parse_args()
    check(args.archive, args.previous)
