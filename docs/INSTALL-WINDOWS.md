# Install Aether on Windows (unsigned personal build)

This is a personal build. It is not signed, so Windows will warn you. It never updates itself from a signed feed.

## Download

1. Sign in to GitHub and open the repository's **Actions** tab.
2. Open the latest green **CI** run for the commit you were told to use.
3. At the bottom of the run page, under **Artifacts**, download **aether-windows-x64-unsigned**. Artifacts are kept for 14 days.
4. Unzip the download. It holds the installer (`Aether-<version>-win-x64-Setup.exe`), a portable `.zip`, and `SHA256SUMS.txt`.

## Check the download

In PowerShell, in the folder you unzipped to:

```powershell
Get-FileHash .\Aether-*-win-x64-Setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

The two hashes must match. If they don't, delete the files and download again.

## Install and start

1. Before you install, open SkyFall, turn **Start at login** off, and quit it.
2. Double-click the Setup file. SmartScreen says "Windows protected your PC" because the file has no paid signature and Windows hasn't seen it before. Click **More info**, then **Run anyway**.
3. Aether installs for your user only and starts. It installs beside SkyFall, so both can exist, but run only one at a time. Uninstall SkyFall afterwards from **Settings > Apps**.

The `.zip` is a portable copy: unzip it to a folder of your own and double-click `Aether.exe`. It warns the same way.

## Start from a source clone instead

```powershell
git clone --branch claude/clever-bell-vd6zqr https://github.com/Gfrfaa/SkyFall.git
cd SkyFall
node scripts/check-lockfile.js
npm ci --ignore-scripts
npm start
```

This needs Node.js 24 and Git for Windows. See [FIRST-HOUR.md](FIRST-HOUR.md) for the test kit.
