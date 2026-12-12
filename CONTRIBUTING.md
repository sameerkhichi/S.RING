# Contributing to S.RING

Thanks for your interest in helping improve S.RING! Whether you're reporting a bug, suggesting a feature, or opening a pull request, all contributions are welcome.

## Reporting Bugs & Suggesting Features

- Use the [Issues](https://github.com/sameerkhichi/S.RING/issues) tab to report bugs or pitch ideas.
- For Bluetooth, sync, or export issues, please include your ring model, phone/OS version, and any helpful lines from the in-app **Debug** screen.

## Making Code Changes

1. **Fork** this repository and clone your fork locally.
2. **Create a branch** for your change (`git checkout -b fix/my-change`).
3. **Install dependencies:**
   ```bash
   npm install
   ```
4. **Make your changes** and keep them focused on one fix or feature per PR when possible.
5. **Run the checks** before pushing:
   ```bash
   npm run typecheck
   npm test
   ```
6. **Open a Pull Request** against `main` with a quick summary of what changed and why.

## Building on a Physical Device

Because S.RING uses native Bluetooth (`@sfourdrinier/react-native-ble-plx`) and OS background tasks, it won't run inside Expo Go. If you want to build your own version on your phone, create a native Expo dev build and update the bundle identifier, package name, and Expo/EAS project fields in `app.json` to your own (just leave those personal build IDs out of any PR back to this repo).

## Documentation

If your change updates how calculations, background sync, ring settings, or JSON export payloads work, please update `docs/S-RING.txt` (and `README.md` if relevant) so the docs stay accurate.
