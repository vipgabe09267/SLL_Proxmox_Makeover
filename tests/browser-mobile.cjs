/* Real locally-installed Yew/WASM and ExtJS with only fixture data and loopback APIs. */
const assert = require('node:assert/strict');
const { startFixture, launchBrowser } = require('./browser-fixture.cjs');

const project = 'https://github.com/vipgabe09267/SLL_Proxmox_Makeover';
const domains = [{ realm: 'pam', type: 'pam', default: 1 }, { realm: 'test-oidc', type: 'openid' }];
const hostile = '<img onerror=alert(1) src="https://invalid.example/x">';
const phones = [[320, 568], [390, 844], [844, 390], [768, 1024], [360, 340]];
const failures = [];
const engine = process.env.MOBILE_BROWSER || 'chromium';

async function credit(page) {
    const link = page.getByRole('link', {name: 'Powered by southlandlabs.dev', exact: true});
    await link.waitFor();
    assert.equal(await link.count(), 1);
    assert.equal(await link.getAttribute('href'), project);
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.equal(await link.getAttribute('referrerpolicy'), 'no-referrer');
    assert.match(await link.getAttribute('rel'), /noopener noreferrer/);
    await link.click({ trial: true });
}

async function openEditor(page, fixture, suffix = '') {
    await page.goto(fixture.url + '/?mobile=1' + suffix);
    await page.getByRole('button', { name: 'Continue', exact: true }).tap();
    await page.getByRole('button', { name: 'Proxmox Makeover', exact: true }).tap();
    await page.locator('.sll-editor form').waitFor();
}

async function loginTests(page, fixture) {
    await page.goto(fixture.url + '/login?mobile=1');
    const form = page.locator('form[data-sll-login]');
    await form.waitFor();
    assert.equal(await form.locator('h1').textContent(), hostile);
    assert.equal(await form.locator('h1 img').count(), 0);
    assert.equal(await page.locator('.sll-launch').count(), 0);
    for (const [width, height] of phones) {
        await page.setViewportSize({ width, height });
        await page.waitForTimeout(130);
        const layout = await form.evaluate(node => {
            const box = node.getBoundingClientRect();
            return { fits: box.left >= 0 && box.right <= innerWidth + 1 && box.bottom <= innerHeight + 1,
                scrolls: node.scrollWidth > node.clientWidth + 1, controls: Array.from(node.querySelectorAll('.pwt-input,button[type=submit]'), el => el.getBoundingClientRect().height) };
        });
        assert.ok(layout.fits && !layout.scrolls, JSON.stringify({ width, height, layout }));
        assert.ok(layout.controls.every(value => value >= 44));
        await form.locator('input[type="password"]').fill('fixture');
        await form.locator('button[type=submit]').tap({ trial: true });
        await credit(page);
    }
    await page.setViewportSize({width: 390, height: 844});
    for (const realm of ['test-oidc', 'pam', 'test-oidc', 'pam']) {
        await form.locator('input[role=combobox]').tap();
        await page.getByText(realm, {exact: true}).first().tap();
        await form.locator('input[type=password]').waitFor({state: realm === 'pam' ? 'visible' : 'detached'});
        assert.equal(await form.locator('.sll-intro').count(), 1);
        await credit(page);
    }
    assert.equal(await page.locator('.sll-passkey').count(), 0, 'Unavailable passkeys do not displace the native form');
    await page.goto(fixture.url + '/login?mobile=1&sls-branding=off');
    await page.locator('input[type=password]').waitFor();
    assert.equal(await page.locator('[data-sll-mobile], [data-sll-login], .sll-intro').count(), 0);
    assert.equal(fixture.writes.length, 0);
}

async function editorTests(page, fixture) {
    await openEditor(page, fixture);
    const apply = page.locator('.sll-save');
    const editor = page.locator('dialog.sll-editor');
    assert.ok(await apply.isDisabled());
    assert.equal(await editor.locator('[name*="credit"]').count(), 0);
    assert.equal(await editor.locator('.sll-full').getAttribute('href'), fixture.url + '/?mobile=0&sll-customs=1');
    await editor.getByRole('button', {name: 'Harbor'}).tap();
    await editor.locator('input[name=login_heading]').fill('Mobile preview');
    await editor.locator('select[name=login_logo]').selectOption('hidden');
    await editor.locator('select[name=login_backdrop]').selectOption('grid');
    await editor.getByRole('button', {name: 'Preview', exact: true}).tap();
    assert.equal(await editor.locator('.sll-editor-body').evaluate(element => element.scrollTop), 0);
    assert.equal(await editor.getByRole('button', {name: 'Harbor'}).getAttribute('aria-pressed'), 'true');
    assert.equal(await editor.locator('.sll-mini h3').innerText(), 'Mobile preview');
    assert.equal(await editor.locator('.sll-mini img').count(), 0);
    assert.equal(await editor.locator('.sll-mini').getAttribute('data-backdrop'), 'grid');
    await credit(page);
    assert.equal(fixture.writes.length, 0);
    await editor.getByRole('button', { name: 'Reset edits' }).tap();
    assert.ok(await apply.isDisabled());
    for (const [width, height] of phones) {
        await page.setViewportSize({ width, height });
        assert.equal(await editor.evaluate(el => el.scrollWidth > el.clientWidth + 1 ||
            el.querySelector('.sll-editor-body').scrollWidth > el.clientWidth + 1), false);
        await editor.locator('input[name=footer_text]').fill('Edited on mobile');
        await apply.tap({trial: true});
    }
    await page.setViewportSize({width: 390, height: 844});
    await editor.getByRole('button', {name: 'Paper'}).tap();
    await editor.locator('input[name=mobile_branding]').uncheck();
    assert.equal(await editor.locator('.sll-intro').count(), 0);
    await credit(page);
    const [reload] = await Promise.all([page.waitForNavigation(), apply.tap()]);
    assert.ok(reload?.ok(), 'Applying with a Yew URL fragment must fetch a fresh dashboard');
    assert.equal(await page.evaluate(() => SLLMakeoverConfig.footer_text), 'Edited on mobile');
    await page.getByRole('button', {name:'Continue', exact:true}).tap();
    await page.locator('.sll-launch').waitFor();
    assert.equal(await editor.count(), 0);
    assert.equal(fixture.writes.length, 1);
    const { csrf, payload } = fixture.writes[0];
    assert.equal(csrf, 'offline-fixture');
    assert.equal(payload.expected_revision, 'offline-revision-1');
    const config = JSON.parse(payload.config_json);
    assert.equal(config.colors.accent, '#15598b');
    assert.equal(config.footer_text, 'Edited on mobile');
    assert.equal(config.mobile_branding, false);
    assert.equal(config.update_safe, true);
    assert.equal(Object.hasOwn(config, 'show_credit'), false);
    await page.goto(fixture.url + '/login?mobile=1');
    await credit(page);
    assert.equal(await page.locator('.sll-intro, .sll-identity').count(), 0);
    await openEditor(page, fixture, '&readonly=1');
    assert.ok(await editor.locator('input[name=company_name]').isDisabled());
    assert.ok(await apply.isDisabled());
    await editor.getByRole('button', {name: 'Close'}).tap();
    await openEditor(page, fixture);
    await editor.getByRole('button', {name: 'Southland'}).tap();
    await page.route('**/sll-customs/apply', route => route.fulfill({status: 409, json: {data:null}}), {times:1});
    await apply.tap();
    await editor.getByText(/Settings changed on the node/).waitFor();
    assert.equal(await editor.getByRole('button', {name: 'Southland'}).getAttribute('aria-pressed'), 'true');
    assert.ok(await apply.isEnabled());
    await page.context().clearCookies();
    await apply.tap();
    await editor.getByText(/session changed/).waitFor();
    assert.equal(fixture.writes.length, 1, 'Stale session cannot save edits');
    await editor.getByRole('button', {name: 'Reset edits'}).tap();
    await editor.getByRole('button', {name: 'Close'}).tap();
    await editor.waitFor({state: 'detached'});
    await page.route('**/sll-customs/config', route => route.fulfill({status:403, json:{data:null}}), {times:1});
    await page.locator('.sll-launch').tap();
    await editor.getByText(/requires Sys.Audit/).waitFor();
    assert.equal(await editor.locator('form, .sll-save').count(), 0);
    assert.ok(await editor.locator('.sll-full').isVisible());
    await editor.getByRole('button', {name: 'Close'}).tap();
}

async function signInTests(page, fixture, auth) {
    await page.addInitScript(() => {
        Object.defineProperty(window, 'PublicKeyCredential', { value: class {}, configurable: true });
        Object.defineProperty(navigator, 'credentials', { value: {
            create() { throw Error('Unexpected registration'); },
            async get({publicKey}) {
                if (!window.allowKey) throw new DOMException('Canceled', 'NotAllowedError');
                if (publicKey.userVerification !== 'required') throw Error('Bad policy');
                return { id: 'AQ', rawId: Uint8Array.of(1), type: 'public-key',
                    response: {clientDataJSON: [1], signature: [2], authenticatorData: [3], userHandle: [4]} };
            },
        }, configurable: true });
    });
    const go = async () => {
        await Promise.all([page.waitForResponse(response => response.url().endsWith('sll-passkeys/status')),
            page.goto(fixture.url + '/login?mobile=1&login=local')]);
        await page.locator('form[data-sll-login]').waitFor();
    };
    auth.origin = 'https://other.example';
    await go();
    assert.equal(await page.locator('.sll-passkey').count(), 0);
    auth.origin = fixture.url;
    await go();
    const use = page.getByRole('button', {name:'Sign in with passkey', exact:true});
    await use.tap();
    await page.getByText(/Passkey canceled/).waitFor();
    assert.deepEqual(auth.sent, ['login-begin']);
    assert.ok(await use.isEnabled());
    await page.evaluate(() => { window.allowKey = true; });
    for (const ticket of [{ticket: 'PVE:!tfa!fixture'}, {NeedTFA: 1, ticket: 'PVE:preview@pam:partial'}]) {
        auth.reply = { username: 'preview@pam', CSRFPreventionToken: 'fixture', ...ticket };
        await use.tap();
        await page.getByText(/Additional verification/).waitFor();
        assert.equal(await page.locator('.sll-actions a').getAttribute('href'), fixture.url + '/?mobile=0&login=local');
        assert.equal((await page.context().cookies()).find(item => item.name === 'PVEAuthCookie')?.value || '', '');
    }
    assert.deepEqual(auth.sent, ['login-begin', 'login-begin', 'login-finish', 'login-begin', 'login-finish']);
    await page.locator('input[type=password]').fill('still available');
    await page.locator('form button[type=submit]').tap({trial:true});
    auth.origin = '';
}

async function desktopTests(page, fixture) {
    // A fresh desktop session has no cached permissions after mobile login.
    // Delay the first ticket refresh to expose premature or duplicate prompts.
    await openEditor(page, fixture, '&login=local');
    await page.route('**/access/ticket*', async route => {
        await new Promise(resolve => setTimeout(resolve, 800));
        await route.continue();
    }, {times:1});
    await Promise.all([page.waitForNavigation(), page.locator('.sll-full').tap()]);
    await page.waitForFunction(() => window.Ext?.ComponentQuery.query('sllMakeoverWindow')[0]?.ready);
    assert.equal(await page.evaluate(() => Ext.ComponentQuery.query('window[sllLoginPasskeysWindow=true]').length), 0);
    assert.equal(await page.evaluate(() => Ext.ComponentQuery.query('sllMakeoverWindow').length), 1);
    await page.evaluate(() => Ext.ComponentQuery.query('sllMakeoverWindow')[0].close());
    await page.waitForURL(url => url.pathname === '/');
    assert.equal(new URL(page.url()).searchParams.has('sll-customs'), false);
    assert.equal(new URL(page.url()).searchParams.get('login'), 'local');
    assert.equal(new URL(page.url()).searchParams.get('mobile'), '0');
    await page.setViewportSize({width: 1280, height: 900});
    await page.goto(fixture.url + '/login');
    await credit(page);
    await page.goto(fixture.url + '/');
    await page.waitForFunction(() => window.Ext?.ComponentQuery.query('sllMakeoverWindow')[0]?.ready);
    await page.getByRole('button', {name:'Preview mobile', exact:true}).click();
    const preview = page.locator('.pm-sample-phone:visible');
    await preview.waitFor();
    await page.getByRole('button', {name:'Use Orchid palette'}).click();
    await page.evaluate(() => {
        const win = Ext.ComponentQuery.query('sllMakeoverWindow')[0];
        win.down('[name=mobile_branding]').setValue(true);
        win.down('[name=login_logo]').setValue('compact');
        win.down('[name=login_backdrop]').setValue('grid');
    });
    assert.equal(await preview.locator('.pm-sample-login').getAttribute('data-logo'), 'compact');
    assert.equal(await preview.locator('.pm-sample-login').getAttribute('data-backdrop'), 'grid');
    assert.equal(await preview.locator('h3').textContent(), hostile);
    assert.equal(await preview.locator('h3 img').count(), 0);
    assert.equal(await preview.locator('a.sll-project-credit').getAttribute('href'), project);
    assert.equal(await page.locator('.sll-makeover-window [name*="credit"]').count(), 0);
    assert.equal(fixture.writes.length, 1, 'Desktop preview does not write settings');
}

async function missingDependencyTests(page, fixture) {
    await page.route('**/beta/makeover-common.js*', route => route.abort());
    for (const mobile of [1, 0]) {
        await page.goto(fixture.url + '/login?mobile=' + mobile);
        const password = page.locator('input[type=password]:visible').first();
        await password.fill('fixture');
        assert.equal(await page.locator('.sll-project-credit, .sll-passkey, .sls-login-window').count(), 0);
        if (!mobile) assert.equal(await page.locator('#sls-base-theme, #sls-branding-css').count(), 0);
    }
    await page.unroute('**/beta/makeover-common.js*');
}

async function run() {
    const browser = engine === 'chromium' ? await launchBrowser() :
        await require(process.env.PLAYWRIGHT_MODULE || 'playwright')[engine].launch();
    const auth = {origin: '', sent: []};
    const fixture = await startFixture({mobileTools: true, domains, config: {login_heading: hostile},
        passkeys: async ({endpoint, headers}) => {
            if (endpoint === '/status') return {data:{supported: !!auth.origin, primary_passkeys: !!auth.origin,
                rp: {id:'127.0.0.1', origin:auth.origin}}};
            auth.sent.push(endpoint.slice(1));
            if (endpoint === '/login-begin' && headers.csrfpreventiontoken === 'SLL-Passkey-Login') {
                return {data: {ceremony:'a'.repeat(32), nonce:'b'.repeat(43), publicKey: {
                    challenge:'AQ', rpId:'127.0.0.1', userVerification:'required'}}};
            }
            if (endpoint === '/login-finish' && headers.csrfpreventiontoken === 'b'.repeat(43)) return {data:auth.reply};
            return {status:403};
        }});
    try {
        const page = await browser.newPage({ viewport: {width: 390, height: 844}, isMobile: engine !== 'firefox', hasTouch: true });
        page.setDefaultTimeout(12000);
        let nativeWarnings = 0;
        page.on('pageerror', error => {
            // Also emitted by the stock Yew bundle during realm and dashboard changes in WebKit.
            if (engine === 'webkit' && new URL(page.url()).searchParams.get('mobile') === '1' &&
                error.message === 'ResizeObserver loop completed with undelivered notifications.') {
                nativeWarnings++;
            } else failures.push(error.message);
        });
        page.on('dialog', async dialog => { failures.push(dialog.type()); await dialog.dismiss(); });
        await page.route('**/*', route => {
            const url = new URL(route.request().url());
            if (url.origin === fixture.url) return route.continue();
            failures.push(url.origin);
            return route.abort();
        });
        await loginTests(page, fixture);
        await signInTests(page, fixture, auth);
        await editorTests(page, fixture);
        await missingDependencyTests(page, fixture);
        await desktopTests(page, fixture);
        if (nativeWarnings) console.warn('WebKit Yew resize notifications:', nativeWarnings);
        assert.ok(nativeWarnings < 20, 'Repeated resize loop');
        assert.deepEqual(failures, []);
        console.log('PASS mobile Yew login, realm switching, credit, scrolling, editor, CSRF, session loss, permissions and desktop preview');
    } finally {
        await browser.close();
        await fixture.close();
    }
}
run().catch(error => { console.error(error); process.exitCode = 1; });
