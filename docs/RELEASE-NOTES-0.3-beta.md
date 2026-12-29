# Proxmox Makeover v0.3-beta

This beta adds support for the Proxmox VE mobile web interface. Open your
node on a phone or add `/?mobile=1` to its address. Tap the paintbrush on
the dashboard to preview edits and apply them to the node.

- Preview mobile login alongside desktop login and the dashboard in the full editor.
- Try Southland, Harbor, Paper or Orchid, then adjust colors, fonts, logo size and backdrop.
- Keep the native mobile theme independently of desktop branding.
- Sign in with a registered login passkey on its configured HTTPS origin.
- Check mobile installation health from Updates. Update protection covers both templates.
- Optionally hide the no-subscription reminder after sign-in under **Login**. This defaults to off and preserves the subscription status Proxmox reports.

The login footer now links to the project with **Powered by southlandlabs.dev**.
The organization footer remains editable. A desktop layout fix keeps the
password button accessible even when login passkeys are unavailable. Opening
the desktop UI from a phone also handles an empty Proxmox permission cache.
Mobile Apply and passkey login now refresh the page even when the browser
is already on the destination dashboard route.

## Upgrading

Use the [README installer](https://github.com/vipgabe09267/SLL_Proxmox_Makeover/blob/v0.3-beta/README.md#install)
over SSH. Close web consoles and wait for Proxmox tasks to finish. Activation
briefly restarts pvedaemon and pveproxy. Refresh existing browser tabs.
Your current appearance, update-protection preference and passkey records
stay on the node. Fresh installs retain the native appearance.

This beta targets pve-manager 9.3.1 and pve-yew-mobile-gui 0.8.0 on PVE 9.
Mobile support is for browsers. Use the full desktop editor for artwork,
history and account security. If your account requires an additional factor
after a login passkey, use desktop passkey sign-in or the native mobile
login form. Keep working password and MFA recovery access.

[Qualification results](https://github.com/vipgabe09267/SLL_Proxmox_Makeover/blob/v0.3-beta/qualification/0.3-beta.md)
