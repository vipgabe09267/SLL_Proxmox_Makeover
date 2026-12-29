# Proxmox Makeover

<p align="center"><img src="assets/proxmox-makeover-logo.png" alt="Proxmox Makeover" width="240"></p>

A local appearance editor and optional passkey sign-in for Proxmox VE, by Southland Labs.

Change your logo, login text, fonts and colors from the Proxmox header. Preview
the desktop login, mobile login or dashboard before applying. Update protection
is on by default and can be turned off.

![Appearance editor and preview](docs/preview-desktop.png)

## Install

Run as **root over SSH** on a **Proxmox VE 9** node. Close Proxmox consoles and
wait for running tasks to finish first.

```sh
bash -o pipefail -c 'curl -fsSL --proto =https --proto-redir =https https://raw.githubusercontent.com/vipgabe09267/SLL_Proxmox_Makeover/v0.3-beta/bootstrap.sh | bash'
```

Fresh installations keep the native Proxmox appearance. To start with the Southland Labs preset, pass `--southland` to the bootstrap (`bash -s -- --southland` in place of the final `bash`). Existing settings take precedence.

The installer downloads `v0.3-beta`, verifies the Ed25519 signature on its checksum and checks the archive SHA-256, installs missing
prerequisites from your configured APT repositories, and activates Makeover.
Activation briefly restarts `pvedaemon` and `pveproxy`. It refuses to interrupt
active Proxmox tasks or consoles. It does not reboot the host or guests.

Refresh Proxmox, then click **Proxmox Makeover** in the header or tap the
paintbrush on the mobile dashboard.

For manual installation, extract the [release](https://github.com/vipgabe09267/SLL_Proxmox_Makeover/releases/tag/v0.3-beta)
and run `bash install.sh`. This stages a local copy and prints the activation
command. Use `bash install.sh --activate` to install and activate together.
The installer reports any missing prerequisites before activation.

## Uninstall

Run this on the same node as root with Proxmox tasks and consoles closed.

```sh
proxmox-makeover uninstall --activate
```

Uninstall uses the installed local files. It downloads nothing and retains your
configuration, backups and passkey records. It restores managed originals while
preserving later external edits. It briefly restarts the two Proxmox web services.
An installation adopted from the older Southland foundation restores that foundation.

## Mobile web UI

Proxmox opens its mobile web UI on phones. You can also add `/?mobile=1` to the
node's address. Use `/?mobile=0` for the desktop interface.

<p><img src="docs/preview-mobile.png" alt="Mobile login with password and passkey actions" width="280"> <img src="docs/preview-mobile-editor.png" alt="Mobile theme editor with a Harbor palette preview" width="280"></p>

Tap the paintbrush to adjust text, fonts, colors, logo size and backdrop.
**Preview** jumps back to the login sample. **Apply** saves the shared
appearance for this node. To keep the native mobile theme, turn off **Use
branding on mobile**. For artwork uploads, history, update protection and
passkey management, open **Full editor and passkeys**.

## Customize

- Choose native appearance, branding with the native PVE theme, or a custom palette.
- Set the company, project and product labels, logo and favicon. Leave the website empty to remove the custom logo link.
- Under **Import, export and history**, export a saved appearance, or preview an import or earlier snapshot. Apply saves the preview. The destination keeps its update protection and subscription reminder settings.
- Choose separate login and dashboard fonts. DM Sans and Oxanium ship with the project.
- Start with Southland, Harbor, Paper or Orchid. Drag the desktop color wheel or enter hex colors.
- Edit the login message and footer. Choose a standard, compact or hidden logo and a glow, solid or grid backdrop.
- The separate **Powered by southlandlabs.dev** link opens this project. Theme settings and imports leave it in place.
- Show or hide the storage card in node Summary.
- Apply to save, or discard to return to the loaded settings.

PNG uploads stay on the node. Each can be up to 3 MiB and 64–4096 pixels per dimension.
Viewing appearance settings requires `Sys.Audit`. Changing them requires
`Sys.Modify` on `/`. Each account can manage its own passkeys.

### Subscription reminder

In **Proxmox Makeover → Login**, check **Hide the no-subscription reminder
after sign-in** and choose **Apply**. The box is off by default. It applies to
everyone signing in to this node on desktop or mobile. Uncheck it and apply
again to restore the native reminder.

Subscription status, repository warnings and access to updates stay unchanged.
The **Updates** tab flags known standalone patches from Community Scripts.
Those patches operate independently, so they can still hide the reminder
when the box is off.

## Passkeys

Password sign-in remains available. Local `pve` and `pam` accounts can add a
login passkey through the account menu → **Login passkeys**, or Makeover →
**Security**. Setup asks for your current password and device confirmation.
Signing in with that passkey does not ask for your username or password.

Configure native WebAuthn under **Datacenter → Options → WebAuthn Settings**.
For `https://pve.example.com:8006`, use RP ID `pve.example.com` and origin
`https://pve.example.com:8006`. Use the hostname and port you actually visit.
Changing the RP ID or origin requires new enrollment.

The per-user **Use passkeys for 2FA** switch controls their role.

| Setting | Sign-in behavior |
| --- | --- |
| Off | A login passkey or normal login credentials. Other required verification still applies. |
| On | Password plus native extra verification. Passkey-only login is blocked. |

Changing the setting requires your current password, including for root.
Native two-factor keys and login passkeys are separate registrations. Enroll
the required type once. Both lists have a **Remove** action. Removing a login key requires your current password. Login keys can be renamed. Keys registered at a previous origin remain listed for removal. Switching the role
retains registrations and preserves other factors and required realm policy.

Mobile sign-in offers a login passkey on the configured HTTPS origin. If Proxmox
still requires a second factor, use the native sign-in form or start again in
the desktop web UI to finish the passkey flow.

Login passkeys are **node-local**. Install and enroll separately on each node.
Use this Makeover version or newer on every node offering its passkey login.
Changing/resetting a password, including a native password-hash upgrade,
invalidates existing login passkeys. Keep password/MFA recovery access.
See [passkey recovery](docs/PASSKEY-RECOVERY.md).

## Updates and recovery

The Updates tab shows the installed versions, current drift and the last automatic check. Use the local `proxmox-makeover cleanup` command to list unreferenced installation history, then add `--apply` to remove it.

Update protection reapplies your saved appearance to the current vendor files
after package changes. Turn it off in Makeover to apply changes manually.
It does not install Proxmox updates. Unsupported vendor changes are rejected and
future compatibility is not guaranteed.

```sh
proxmox-makeover status
proxmox-makeover apply
proxmox-makeover rollback --activate
```

For temporary native appearance, append `/?sls-branding=off&mobile=0` or
`/?sls-branding=off&mobile=1` to your Proxmox hostname. Native authentication
remains required.

**Beta scope** includes PVE 9 with `pve-manager` 9.3.1 and the optional
`pve-yew-mobile-gui` 0.8.0 package. Use a current browser. The native Android
and iOS apps, PVE 8/10 and nonlocal realms for primary passkeys are outside
the tested scope.

[Security](SECURITY.md) · [Testing](docs/DEVELOPMENT.md) · [Release notes](docs/RELEASE-NOTES-0.3-beta.md) · [v0.3 qualification](https://github.com/vipgabe09267/SLL_Proxmox_Makeover/blob/v0.3-beta/qualification/0.3-beta.md)

## License

[GNU AGPL version 3 only](LICENSE) (`AGPL-3.0-only`). Supplied fonts retain their
[SIL Open Font Licenses](assets/fonts/). See [NOTICE](NOTICE) for dependency and
trademark notices. This community project is not affiliated with Proxmox.
