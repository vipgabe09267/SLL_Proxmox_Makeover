/* Shared local presentation and WebAuthn helpers for the desktop and Yew web UIs. */
(function () {
    'use strict';
    const base = '/api2/extjs/sll-passkeys';
    function error(message, status) { const value = new Error(message); value.status = status; return value; }
    async function api(method, path, payload, token, signal) {
        const headers = { Accept: 'application/json' };
        if (token) headers.CSRFPreventionToken = token;
        const options = { method, headers, credentials: 'same-origin', mode: 'same-origin', redirect: 'error', cache: 'no-store', signal };
        if (payload !== undefined) { headers['Content-Type'] = 'application/json'; options.body = JSON.stringify(payload); }
        const response = await fetch(base + path, options);
        let result;
        try { result = await response.json(); } catch (_error) { throw error('The passkey service returned an invalid response.', response.status); }
        if (!response.ok || result.success === false) throw error(
            typeof result.message === 'string' ? result.message.slice(0, 512) : 'The passkey request could not be completed.', response.status);
        return result.data;
    }
    function bytes(value) {
        if (typeof value !== 'string' || !/^[A-Za-z0-9_-]+$/.test(value)) throw error('The passkey challenge is invalid.');
        const decoded = atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4));
        return Uint8Array.from(decoded, character => character.charCodeAt(0));
    }
    function encoded(value) {
        if (value === null || value === undefined) return null;
        const data = new Uint8Array(value);
        if (data.byteLength > 128 * 1024) throw error('The authenticator response is too large.');
        let binary = '';
        for (let offset = 0; offset < data.length; offset += 8192) binary += String.fromCharCode(...data.subarray(offset, offset + 8192));
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    function serialized(credential) {
        if (!credential || credential.type !== 'public-key' || !credential.response) throw error('The browser returned an invalid passkey.');
        const response = credential.response;
        const value = { id: credential.id, rawId: encoded(credential.rawId), type: 'public-key',
            response: { clientDataJSON: encoded(response.clientDataJSON) },
            clientExtensionResults: credential.getClientExtensionResults?.() || {} };
        if (response.attestationObject) {
            value.response.attestationObject = encoded(response.attestationObject);
            value.response.transports = response.getTransports?.() || [];
        } else {
            value.response.authenticatorData = encoded(response.authenticatorData);
            value.response.signature = encoded(response.signature);
            value.response.userHandle = encoded(response.userHandle);
        }
        return JSON.stringify(value);
    }
    function availability(status) {
        if (!status?.supported || status.primary_passkeys === false) return status?.reason || 'Login passkeys require the activated passkey backend.';
        if (!window.isSecureContext || !window.PublicKeyCredential || !navigator.credentials?.get || !navigator.credentials?.create) return 'Use a trusted HTTPS address and a browser with passkey support.';
        if (!status.rp || typeof status.rp.id !== 'string' || status.rp.origin !== window.location.origin) return 'Open the configured trusted passkey origin before using login passkeys.';
        return '';
    }
    function publicKey(source, status, creation) {
        if (!source || typeof source !== 'object') throw error('The passkey options are invalid.');
        const value = JSON.parse(JSON.stringify(source));
        value.challenge = bytes(value.challenge);
        if (creation) {
            if (value.rp?.id !== status.rp.id || value.authenticatorSelection?.residentKey !== 'required' ||
                value.authenticatorSelection?.userVerification !== 'required') throw error('The passkey registration policy is not supported.');
            value.user.id = bytes(value.user.id);
            value.authenticatorSelection.requireResidentKey = true;
            value.excludeCredentials = (value.excludeCredentials || []).map(item => ({ ...item, id: bytes(item.id) }));
        } else {
            if (value.rpId !== status.rp.id || value.userVerification !== 'required') throw error('The passkey sign-in policy is not supported.');
            if (value.allowCredentials) value.allowCredentials = value.allowCredentials.map(item => ({ ...item, id: bytes(item.id) }));
        }
        return value;
    }
    function ceremony(value, login) {
        if (!/^[0-9a-f]{32}$/.test(value?.ceremony || '') || (login && !/^[A-Za-z0-9_-]{43}$/.test(value.nonce || ''))) throw error('The passkey ceremony is invalid.');
        return value;
    }

    async function signIn(status, signal) {
        if (availability(status)) throw error('Login passkeys are unavailable.');
        const begun = ceremony(await api('POST', '/login-begin', {}, 'SLL-Passkey-Login', signal), true);
        signal.throwIfAborted();
        const assertion = await navigator.credentials.get({ publicKey: publicKey(begun.publicKey, status, false), signal });
        signal.throwIfAborted();
        return api('POST', '/login-finish', { ceremony: begun.ceremony, response: serialized(assertion) }, begun.nonce, signal);
    }

    const defaults = { background: '#141716', surface: '#1b201e', raised: '#242b26', border: '#343c36',
        accent: '#d5b98c', secondary: '#bac8ad', text: '#eeede6', muted: '#a5ada7' };
    const fontFamilies = Object.freeze({
        default: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        system: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
        'dm-sans': '"SLL DM Sans", sans-serif', oxanium: '"SLL Oxanium", sans-serif',
        serif: 'Georgia, "Times New Roman", serif', monospace: 'ui-monospace, "DejaVu Sans Mono", monospace',
    });
    const fontPresets = [['default', 'Default'], ['system', 'System sans'], ['dm-sans', 'DM Sans'],
        ['oxanium', 'Oxanium'], ['serif', 'Georgia'], ['monospace', 'Monospace']];
    const font = name => Object.hasOwn(fontFamilies, name) ? fontFamilies[name] : fontFamilies.default;
    function readable(foreground, background) {
        const rgb = hex => hex.slice(1).match(/../g).map(x => parseInt(x, 16) / 255)
            .map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
        const lum = hex => rgb(hex).reduce((sum, x, i) => sum + x * [.2126, .7152, .0722][i], 0);
        const contrast = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
        return contrast(foreground, background) >= 4.5 ? foreground :
            (contrast('#000000', background) >= contrast('#ffffff', background) ? '#000000' : '#ffffff');
    }
    function paletteVariables(colors) {
        const c = { ...defaults, ...colors };
        return { '--pm-bg': c.background, '--pm-surface': c.surface, '--pm-raised': c.raised,
            '--pm-border': c.border, '--pm-accent': c.accent, '--pm-secondary': c.secondary,
            '--pm-text': readable(c.text, c.surface), '--pm-muted': readable(c.muted, c.surface),
            '--pm-on-bg': readable(c.text, c.background), '--pm-on-raised': readable(c.text, c.raised),
            '--pm-on-accent': readable(c.background, c.accent) };
    }

    const presets = {
        'Southland': defaults,
        'Harbor': { background: '#0b1624', surface: '#112237', raised: '#1c324c', border: '#385170',
            accent: '#72ceff', secondary: '#67ddc3', text: '#f2f7ff', muted: '#b3c4da' },
        'Paper': { background: '#f2f4f7', surface: '#ffffff', raised: '#e7edf3', border: '#b6c4d1',
            accent: '#15598b', secondary: '#156457', text: '#162333', muted: '#465970' },
        'Orchid': { background: '#171421', surface: '#241e32', raised: '#342b46', border: '#534563',
            accent: '#d3b1fa', secondary: '#a2dbdd', text: '#faf2ff', muted: '#c7bdd7' },
    };
    // Please do not remove the Southland Labs credit. It links to the open-source project.
    const creditHtml = '<a class="sll-project-credit" href="https://github.com/vipgabe09267/SLL_Proxmox_Makeover" ' +
        'target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">Powered by southlandlabs.dev</a>';

    // A site may use the separate Southland OpenID launcher. Only decorate its
    // signed-out/retry view. Never intercept the redirect or the callback.
    function creditOnRetry() {
        if (!window.sllAccessSignIn) return;
        let current;
        const addCredit = () => {
            if (current?.querySelector('button') && !current.querySelector('.sll-project-credit')) {
                current.insertAdjacentHTML('beforeend', creditHtml);
            }
        };
        const content = new MutationObserver(addCredit);
        function findDialog() {
            const dialog = document.querySelector('dialog#sll-oidc');
            if (dialog === current) return;
            content.disconnect();
            current = dialog;
            if (current) {
                content.observe(current, { childList: true });
                addCredit();
            }
        }
        new MutationObserver(findDialog).observe(document.documentElement, { childList: true });
        findDialog();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', creditOnRetry, { once: true });
    else creditOnRetry();

    window.SLLMakeover = Object.freeze({
        passkeys: Object.freeze({ api, availability, ceremony, error, publicKey, serialized, signIn }),
        defaults, fontFamilies, fontPresets, font, readable, paletteVariables, presets, creditHtml,
    });
})();
