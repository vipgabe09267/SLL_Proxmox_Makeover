# Proxmox Makeover v0.2-beta

New installations keep Proxmox’s native appearance. Choose the Southland preset during installation or select a presentation in Appearance. The editor now supports optional logo links, project and product names, portable appearance files and previewing a previous saved appearance. Updates shows installed versions, file watcher state and repair status. The watcher groups bursts of file changes so rapid editing and package replacement continue to trigger repair.

Login keys show origin eligibility and support renaming and password-confirmed removal. Removing the last enabled native security key explains the change to sign-in. Other native factor and realm requirements still apply.

The installer verifies a signed checksum, refuses staging while an uninstall is pending, and checks the restored backend version during rollback. Use the local cleanup command to review unused installer files. Existing settings and login credentials are retained on upgrade.

Rollback saves v0.2-only appearance settings under the local retained directory before converting to the older configuration. An empty logo link falls back to HTTPS localhost in the older release, which requires a URL.
