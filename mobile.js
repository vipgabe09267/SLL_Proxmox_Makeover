/* Enhance the native PVE Yew web app. Keep its form, routing and WASM in charge. */
(function () {
    'use strict';
    const config = window.SLLMakeoverConfig;
    const ui = window.SLLMakeover;
    const query = new URLSearchParams(location.search);
    if (!window.Proxmox || !config || !ui || query.get('sls-branding') === 'off' ||
        query.has('console') || window.top !== window.self) return;

    // Older browsers without :has() should continue with unmodified Yew controls.
    if (!window.CSS?.supports?.('selector(:has(*))')) return;
    const root = document.documentElement;
    const version = encodeURIComponent(new URL(document.currentScript.src).searchParams.get('v') || 'local');
    const logo = '/pve2/images/sll-mobile-logo.png?v=' + version;
    const icon = '/pve2/images/sll-mobile-icon.png?v=' + version;
    const branded = config.mobile_branding && config.appearance_mode !== 'native';
    const custom = branded && config.appearance_mode === 'branded';
    const loginSelector = 'form.pwt-form:has(input[role="combobox"][readonly]):has(button[type="submit"].pwt-my-4):has([role="combobox"] input[type="hidden"])';
    const authCookie = () => document.cookie.split(';').find(pair => pair.trimStart().startsWith('PVEAuthCookie='))?.trim() || '';
    const localLogin = query.get('login') === 'local';
    const dashboardUrl = mobile => {
        const url = new URL('/', location.origin);
        url.searchParams.set('mobile', mobile ? '1' : '0');
        if (localLogin) url.searchParams.set('login', 'local');
        if (mobile) url.hash = location.hash;
        return url;
    };
    const editorUrl = mobile => {
        const url = dashboardUrl(mobile);
        url.searchParams.set('sll-customs', '1');
        return url;
    };
    function reloadDashboard() {
        // Replacing a URL that already ends in the current Yew route (#/)
        // can perform a fragment navigation and leave stale page data in use.
        const url = dashboardUrl(true);
        if (url.href === location.href) location.reload();
        else location.replace(url);
    }

    function element(tag, cls, text) {
        const node = document.createElement(tag);
        if (cls) node.className = cls;
        if (text !== undefined) node.textContent = text;
        return node;
    }
    function button(label, cls, handler) {
        const node = element('button', cls, label);
        node.type = 'button';
        node.addEventListener('click', handler);
        return node;
    }
    function image(src, alt) {
        const node = element('img');
        node.src = src;
        node.alt = alt;
        return node;
    }
    function palette(target, colors) {
        const variables = ui.paletteVariables(colors);
        for (const [name, value] of Object.entries(variables)) target.style.setProperty(name, value);
        target.style.setProperty('--pm-accent-text', ui.readable(colors.accent, colors.surface));
        target.style.setProperty('--pm-on-secondary', ui.readable(colors.background, colors.secondary));
        // Yew ships black resource icons and inverts them for the native dark
        // theme. The selected palette can differ from the device setting.
        target.style.setProperty('--pm-icon-filter', ui.readable('#000000', colors.background) === '#000000' ? 'none' : 'invert(1)');
    }

    // Preserve the vendor palette for previews when switching away from a custom theme.
    const nativePreview = {};
    if (custom) {
        const theme = getComputedStyle(root);
        for (const key of ['surface', 'on-surface', 'primary', 'on-primary', 'neutral', 'border']) {
            const name = '--pwt-color-' + key;
            const value = theme.getPropertyValue(name);
            if (value) nativePreview[name] = value;
        }
    }
    if (branded) {
        root.dataset.sllMobile = config.appearance_mode;
        root.style.setProperty('--pm-dashboard-font', ui.font(config.fonts.dashboard));
        root.style.setProperty('--pm-login-font', ui.font(config.fonts.login));
        root.style.setProperty('--pm-heading-font', ui.font(config.fonts.login === 'default' ? 'serif' : config.fonts.login));
        document.title = config.page_title;
        for (const rel of ['icon', 'apple-touch-icon']) {
            const link = element('link');
            link.rel = rel;
            link.href = icon;
            document.head.append(link);
        }
        if (custom) {
            palette(root, config.colors);
            const meta = element('meta');
            meta.name = 'theme-color';
            meta.content = config.colors.background;
            document.head.append(meta);
        }
    }

    let login, editor;
    let requestedEditor = query.get('sll-customs') === '1';
    function branding(banner) {
        if (!branded || banner.querySelector('.sll-identity')) return;
        const vendor = banner.querySelector(':scope > img.pwt-navbar-brand');
        if (!vendor?.nextElementSibling?.querySelector('.pwt-font-title-small')) return;
        const label = element('div', 'sll-identity');
        const text = element('div');
        text.append(element('strong', '', config.company_name), element('span', '', config.product_label));
        label.append(image(icon, ''), text);
        vendor.before(label);
        banner.setAttribute('aria-label', config.company_name + ' · ' + config.product_label);
    }

    function introduction(settings, preview = false) {
        const intro = element('div', 'sll-intro');
        if (settings.login_logo !== 'hidden') {
            const wordmark = image(logo, settings.company_name);
            wordmark.className = settings.login_logo === 'compact' ? 'sll-small-logo' : 'sll-logo';
            if (settings.website_url && !preview) {
                const link = element('a');
                link.href = settings.website_url;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                link.append(wordmark);
                intro.append(link);
            } else intro.append(wordmark);
        }
        intro.append(element('span', 'sll-eyebrow', settings.login_eyebrow),
            element(preview ? 'h3' : 'h1', '', settings.login_heading),
            element('p', '', settings.login_subtitle));
        return intro;
    }

    async function offerPasskey(form, mount, signal) {
        const { api, availability, signIn } = ui.passkeys;
        let status;
        try { status = await api('GET', '/status', undefined, undefined, signal); }
        catch { return; }
        if (signal.aborted || availability(status) || !mount.isConnected) return;
        const message = element('p', 'sll-auth-note');
        message.setAttribute('role', 'status');
        let pending;
        form.addEventListener('submit', () => {
            pending?.abort();
            message.textContent = '';
        }, { capture: true, signal });
        const useKey = button('Sign in with passkey', 'sll-passkey', async () => {
            if (useKey.disabled || signal.aborted) return;
            const initial = authCookie();
            const attempt = new AbortController();
            pending = attempt;
            const stop = () => attempt.abort();
            signal.addEventListener('abort', stop, { once: true });
            useKey.disabled = true;
            message.textContent = 'Waiting for your passkey…';
            try {
                const session = await signIn(status, attempt.signal);
                if (attempt.signal.aborted || !form.isConnected || initial !== authCookie()) return;
                if (session?.NeedTFA !== undefined || session?.ticket?.startsWith('PVE:!tfa!')) {
                    message.textContent = 'Additional verification is required. Use the login form above or continue with your passkey in the desktop web UI.';
                    const link = element('a', '', 'Open desktop login');
                    link.href = dashboardUrl(false);
                    message.append(' ', link);
                    return;
                }
                // Hand the complete native ticket back to pveproxy. It validates
                // the session and supplies fresh page data on the next request.
                if (!/^.+@(pam|pve)$/.test(session?.username) || typeof session.ticket !== 'string' ||
                    !session.ticket.startsWith('PVE:' + session.username + ':') || !session.CSRFPreventionToken ||
                    location.protocol !== 'https:' || Proxmox.Setup.auth_cookie_name !== 'PVEAuthCookie') throw Error();
                const pair = 'PVEAuthCookie=' + encodeURIComponent(session.ticket);
                document.cookie = pair + '; Path=/; Secure; SameSite=Lax';
                if (authCookie() !== pair) throw Error();
                reloadDashboard();
            } catch (failure) {
                if (attempt.signal.aborted) return;
                message.textContent = failure.name === 'NotAllowedError' || failure.name === 'AbortError'
                    ? 'Passkey canceled. Try again or use the login form above.'
                    : 'Could not sign in with this passkey. Use the login form above.';
            } finally {
                signal.removeEventListener('abort', stop);
                pending = null;
                useKey.disabled = false;
            }
        });
        const glyph = element('i', 'fa fa-key');
        glyph.setAttribute('aria-hidden', 'true');
        useKey.prepend(glyph);
        mount.append(useKey, message);
    }

    function enhanceLogin(form) {
        const submit = form.querySelector('button[type="submit"].pwt-my-4');
        const controls = submit.parentElement;
        if (!controls.matches('.pwt-flex-direction-column') || !controls.firstElementChild.matches('.pwt-flex-fill')) return;
        const controller = new AbortController();
        login = { form, controller };
        form.dataset.sllLogin = custom ? config.login_backdrop : 'plain';
        if (branded) controls.firstElementChild.after(introduction(config));
        const actions = element('div', 'sll-actions');
        submit.after(actions);
        const footer = element('footer', 'sll-footer');
        if (branded) footer.append(element('span', '', config.footer_text));
        footer.insertAdjacentHTML('beforeend', ui.creditHtml);
        controls.append(footer);
        offerPasskey(form, actions, controller.signal);
    }

    function openEditor() {
        if (editor || login) return;
        if (!Proxmox.UserName || !Proxmox.CSRFPreventionToken || Proxmox.CSRFPreventionToken === 'null') {
            // Yew sign-in can complete without a page reload. Ask pveproxy
            // for the authenticated page before accessing any settings.
            if (authCookie()) location.assign(editorUrl(true));
            return;
        }
        const ticket = authCookie();
        const csrf = Proxmox.CSRFPreventionToken;
        const dialog = element('dialog', 'sll-editor');
        dialog.setAttribute('aria-label', 'Proxmox Makeover');
        const abort = new AbortController();
        const valid = () => dialog.open && ticket === authCookie() && !login;
        const heading = element('header');
        const close = button('Close', 'sll-quiet', () => dialog.requestClose ? dialog.requestClose() : cancel());
        const body = element('div', 'sll-editor-body');
        const jump = button('Preview', 'sll-quiet', () => {
            body.querySelector('.sll-mini')?.focus({preventScroll:true});
            body.scrollTop = 0;
        });
        jump.hidden = true;
        heading.append(element('h2', '', 'Proxmox Makeover'), jump, close);
        const message = element('p', 'sll-editor-note', 'Loading appearance…');
        message.setAttribute('role', 'status');
        const actions = element('footer');
        const full = element('a', 'sll-full', 'Full editor and passkeys');
        full.href = editorUrl(false);
        dialog.append(heading, body, message, actions);
        body.append(full);
        document.body.append(dialog);
        editor = dialog;
        let busy = false, changed = false;
        function cancel(event) {
            event?.preventDefault();
            if (!busy && (!changed || confirm('Discard your appearance edits?'))) dialog.close();
        }
        function unload(event) {
            if (changed) { event.preventDefault(); event.returnValue = ''; }
        }
        window.addEventListener('beforeunload', unload);
        dialog.addEventListener('cancel', cancel);
        dialog.addEventListener('close', () => {
            window.removeEventListener('beforeunload', unload);
            abort.abort();
            dialog.remove();
            editor = null;
        }, { once: true });
        dialog.showModal();

        async function request(path, payload) {
            if (!valid()) throw Error('Your session changed. Reopen Makeover.');
            const response = await fetch('/api2/json/sll-customs/' + path, {
                method: payload ? 'PUT' : 'GET', mode: 'same-origin', credentials: 'same-origin',
                cache: 'no-store', redirect: 'error', signal: abort.signal,
                headers: payload ? { 'Content-Type': 'application/json', CSRFPreventionToken: csrf } : {},
                body: payload ? JSON.stringify(payload) : undefined,
            });
            if (response.status === 403) throw Error('Appearance access requires Sys.Audit. Use the full editor for your login passkeys.');
            if (response.status === 401 || !valid()) throw Error('Your session changed. Sign in again.');
            if (response.status === 409) throw Error('Settings changed on the node. Close and reopen Makeover to review them.');
            if (!response.ok) throw Error('Could not complete the request. Check the node and try again.');
            const result = await response.json();
            if (!result?.data || !valid()) throw Error('Reload Proxmox to check the saved settings.');
            return result.data;
        }
        function showError(error) {
            message.textContent = error instanceof TypeError || error instanceof SyntaxError
                ? 'Connection interrupted. Reopen Makeover to check the saved settings.' : error.message;
        }
        function render(state) {
            if (!state.mobile_tools || !state.config || !state.revision) throw Error('Activate the matching Makeover version on this node.');
            const draft = JSON.parse(JSON.stringify(state.config));
            const editable = state.can_modify === true;
            const preview = element('section', 'sll-mini');
            preview.tabIndex = -1;
            jump.hidden = false;
            preview.setAttribute('aria-label', 'Mobile login preview');
            const form = element('form', 'sll-settings');
            const fields = element('fieldset');
            const reset = button('Reset edits', 'sll-quiet', () => {
                if (!busy) { body.replaceChildren(full); actions.replaceChildren(); render(state); }
            });
            const apply = button('Apply', 'sll-save', () => form.requestSubmit());
            function refresh() {
                changed = JSON.stringify(draft) !== JSON.stringify(state.config);
                reset.disabled = apply.disabled = busy || !editable || !changed;
                message.textContent = !editable ? 'Read only. Applying changes requires Sys.Modify.' :
                    changed ? 'Apply saves this theme for everyone on this node.' : '';
                for (const [name, colors] of Object.entries(ui.presets)) {
                    const selected = draft.appearance_mode === 'branded' &&
                        Object.entries(colors).every(([key, value]) => value === draft.colors[key]);
                    swatches.querySelector('[data-palette="' + name + '"]').setAttribute('aria-pressed', String(selected));
                }
                preview.replaceChildren();
                const showBrand = draft.mobile_branding && draft.appearance_mode !== 'native';
                const showColor = showBrand && draft.appearance_mode === 'branded';
                preview.dataset.mode = showColor ? 'branded' : 'native';
                preview.dataset.backdrop = showColor ? draft.login_backdrop : 'plain';
                preview.removeAttribute('style');
                if (showColor) palette(preview, draft.colors);
                else for (const [key, value] of Object.entries(nativePreview)) preview.style.setProperty(key, value);
                preview.style.setProperty('--pm-heading-font', ui.font(draft.fonts.login === 'default' ? 'serif' : draft.fonts.login));
                preview.style.fontFamily = ui.font(showBrand ? draft.fonts.login : 'system');
                const card = element('div', 'sll-mini-card');
                card.append(showBrand ? introduction(draft, true) : element('strong', '', 'Proxmox Virtual Environment'));
                card.append(element('div', 'sll-example', 'Login'));
                if (showBrand) card.append(element('span', '', draft.footer_text));
                card.insertAdjacentHTML('beforeend', ui.creditHtml);
                preview.append(card);
                if (!showBrand) preview.append(element('small', '', draft.mobile_branding ?
                    'Select a branded theme or palette to show your logo and login text.' :
                    'Mobile branding is off. Your changes can still affect desktop users.'));
            }

            function field(key, name, options, target = draft) {
                const row = element('label', 'sll-field', name);
                let control;
                if (Array.isArray(options)) {
                    control = element('select');
                    for (const [value, text] of options) control.add(new Option(text, value));
                } else {
                    control = element('input');
                    control.type = typeof options === 'number' ? 'text' : options;
                    if (control.type === 'text') {
                        control.required = true;
                        control.maxLength = options;
                    }
                }
                const checkbox = control.type === 'checkbox';
                control.name = key;
                if (checkbox) control.checked = target[key];
                else control.value = target[key];
                control.addEventListener('input', () => {
                    if (!editable || busy) return;
                    target[key] = checkbox ? control.checked : control.value;
                    refresh();
                });
                row.append(control);
                fields.append(row);
                return control;
            }

            fields.append(element('legend', '', 'Appearance'));
            const mode = field('appearance_mode', 'Theme', [['native', 'Native Proxmox'], ['follow', 'Branding with native theme'], ['branded', 'Branding with custom colors']]);
            field('mobile_branding', 'Use branding on mobile', 'checkbox');
            const swatches = element('div', 'sll-swatches');
            for (const [name, colors] of Object.entries(ui.presets)) {
                const choice = button(name, 'sll-preset', () => {
                    mode.value = draft.appearance_mode = 'branded';
                    for (const [key, value] of Object.entries(colors)) {
                        draft.colors[key] = value;
                        form.elements.namedItem(key).value = value;
                    }
                    refresh();
                });
                choice.dataset.palette = name;
                choice.style.setProperty('--swatch', colors.accent);
                swatches.append(choice);
            }
            fields.append(swatches);
            const colors = element('details');
            colors.append(element('summary', '', 'Custom colors'));
            fields.append(colors);
            for (const [key, text] of Object.entries({accent: 'Accent', secondary: 'Secondary', background: 'Background', surface: 'Panels',
                raised: 'Raised panels', border: 'Borders', text: 'Text', muted: 'Muted text'})) {
                const picker = field(key, text, 'color', draft.colors);
                picker.addEventListener('input', () => { mode.value = draft.appearance_mode = 'branded'; refresh(); });
                colors.append(picker.parentElement);
            }
            field('company_name', 'Company', 80);
            field('dashboard', 'Dashboard font', ui.fontPresets, draft.fonts);
            fields.append(element('h3', '', 'Login'));
            if (typeof draft.hide_subscription_notice === 'boolean') {
                field('hide_subscription_notice', 'Hide the no-subscription reminder after sign-in', 'checkbox');
            }
            field('login', 'Login font', ui.fontPresets, draft.fonts);
            field('login_logo', 'Logo', [['standard', 'Standard'], ['compact', 'Compact'], ['hidden', 'Hidden']]);
            field('login_backdrop', 'Backdrop', [['glow', 'Soft glow'], ['plain', 'Solid'], ['grid', 'Grid']]);
            field('login_eyebrow', 'Small label', 100);
            field('login_heading', 'Heading', 100);
            field('login_subtitle', 'Message', 240);
            field('footer_text', 'Footer', 120);
            fields.disabled = !editable;
            form.append(fields);
            form.addEventListener('submit', async event => {
                event.preventDefault();
                if (!editable || !changed || busy) return;
                busy = true;
                fields.disabled = reset.disabled = apply.disabled = close.disabled = true;
                message.textContent = 'Applying appearance…';
                try {
                    const saved = await request('apply', { expected_revision: state.revision, config_json: JSON.stringify(draft) });
                    changed = false;
                    if (saved.warnings?.length) alert('Appearance saved. Check Updates in the full editor for warnings.');
                    reloadDashboard();
                } catch (error) {
                    busy = false;
                    fields.disabled = close.disabled = reset.disabled = apply.disabled = false;
                    showError(error);
                }
            });
            body.prepend(preview, form);
            actions.append(reset, apply);
            refresh();
            body.scrollTop = 0;
        }
        request('config').then(render).catch(showError);
    }

    // Use the native Continue action. Never replace fetch, alter a node's
    // subscription level or remove a dashboard card or unrelated dialog.
    const suppressNotice = config.hide_subscription_notice === true;
    const acknowledged = new WeakSet();
    function dismissNotice() {
        const dialog = document.querySelector('dialog.pwt-outer-dialog[open][aria-modal="true"]');
        if (!dialog || acknowledged.has(dialog) || dialog.querySelector('input, select, textarea, form')) return;
        const title = dialog.querySelector('.pwt-panel-header-text')?.textContent.trim();
        const buttons = dialog.querySelectorAll('button');
        const button = buttons[0];
        if (!title || dialog.getAttribute('aria-label') !== title || buttons.length !== 1 ||
            !button.matches('.pwt-toolbar button.pwt-button[type="button"][autofocus]:enabled') ||
            !dialog.querySelector('.pwt-message-sign .fa-exclamation-triangle') ||
            !dialog.querySelector('a[href="https://www.proxmox.com"], a[href="https://www.proxmox.com/"]')) return;
        const labels = config.mobile_notice_labels || [
            ['No valid subscription', 'Continue'],
            ['You have at least one node without subscription.', 'Continue'],
        ];
        if (!labels.some(([heading, action]) => heading === title && action === button.textContent.trim())) return;
        acknowledged.add(dialog);
        button.click();
    }

    function sync() {
        if (suppressNotice) dismissNotice();
        const form = document.querySelector(loginSelector);
        if (login && login.form !== form) {
            login.controller.abort();
            login = null;
        }
        if (form) {
            editor?.close();
            if (!login) enhanceLogin(form);
        }
        const banner = document.querySelector('.pwt-page-visible .pwt-navbar[role="banner"]:has(img.pwt-navbar-brand)');
        if (!banner) return;
        branding(banner);
        const dashboard = !form && document.querySelector('.pwt-page-visible .pwt-navigation-bar');
        const launch = banner.querySelector('.sll-launch');
        if (!dashboard) { launch?.remove(); return; }
        if (!launch) {
            const tools = banner.querySelector(':scope > .pwt-flex-fill');
            if (!tools) return;
            const open = button('', 'sll-launch', openEditor);
            open.title = 'Proxmox Makeover';
            open.setAttribute('aria-label', open.title);
            open.append(element('i', 'fa fa-paint-brush'));
            tools.after(open);
        }
        if (requestedEditor && Proxmox.UserName) {
            requestedEditor = false;
            history.replaceState(history.state, '', dashboardUrl(true));
            openEditor();
        }
    }

    // Yew replaces the contents of body at boot and swaps pages on navigation.
    // Batch structural changes and ignore metric text updates and our own edits.
    let frame = 0;
    const structural = '.pwt-viewport, .pwt-page-container, .pwt-navbar, .pwt-navigation-bar, form.pwt-form, button[type="submit"]' +
        (suppressNotice ? ', dialog.pwt-outer-dialog, .pwt-dialog' : '');
    const relevant = node => node.nodeType === 1 && (node.matches(structural) || node.querySelector(structural));
    new MutationObserver(records => {
        if (frame) return;
        if (records.some(record => [...record.addedNodes, ...record.removedNodes].some(relevant))) {
            frame = requestAnimationFrame(() => { frame = 0; sync(); });
        }
    }).observe(document.body, { childList: true, subtree: true });
    sync();
})();
