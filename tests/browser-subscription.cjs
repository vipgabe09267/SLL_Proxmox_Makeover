/* Exercise stock ExtJS and Yew with the loopback fixture only. */
const assert = require('node:assert/strict');
const { startFixture, launchBrowser } = require('./browser-fixture.cjs');

const key = 'hide_subscription_notice';
const engine = process.env.MOBILE_BROWSER || 'chromium';
const label = 'Hide the no-subscription reminder after sign-in';
const mobileTitle = 'You have at least one node without subscription.';

async function desktopCheck(page, hidden) {
    const calls = await page.evaluate(() => {
        const api = Proxmox.Utils.API2Request;
        const urls = [];
        try {
            Proxmox.Utils.API2Request = options => { urls.push(options.url); };
            Proxmox.Utils.checked_command(Ext.emptyFn);
            const login = urls.length;
            Proxmox.Utils.checked_command(() => {});
            Proxmox.Utils.checked_command(Ext.emptyFn, { other: true });
            return {login, urls};
        } finally {
            Proxmox.Utils.API2Request = api;
        }
    });
    assert.equal(calls.login, hidden ? 0 : 1);
    assert.deepEqual(calls.urls, Array(calls.login + 2).fill('/nodes/localhost/subscription'));
}

async function editor(page, fixture, readonly) {
    await page.goto(fixture.url + (readonly ? '/?readonly=1' : '/'));
    await page.waitForFunction(() => window.Ext?.ComponentQuery.query('sllMakeoverWindow')[0]?.ready);
    await page.evaluate(() => {
        const win = Ext.ComponentQuery.query('sllMakeoverWindow')[0];
        win.tabs.setActiveTab(win.down('#loginTab'));
    });
    const state = await page.evaluate(key => {
        const field = Ext.ComponentQuery.query('sllMakeoverWindow')[0].query('field').find(f => f.name === key);
        return {disabled: field.disabled, checked: field.getValue()};
    }, key);
    assert.deepEqual(state, {disabled: readonly, checked: false});
    await desktopCheck(page, false);
}

(async () => {
    const browser = engine === 'chromium' ? await launchBrowser() :
        await require(process.env.PLAYWRIGHT_MODULE || 'playwright')[engine].launch();
    const fixture = await startFixture({mobileTools:true});
    const failures = [];
    let resizeWarnings = 0;
    try {
        const desktop = await browser.newPage({viewport:{width:1440, height:1000}});
        const phone = await browser.newPage({viewport:{width:390, height:844}, hasTouch:true, isMobile:engine !== 'firefox'});
        for (const p of [desktop, phone]) {
            p.setDefaultTimeout(9000);
            p.on('pageerror', err => {
                if (engine === 'webkit' && /^ResizeObserver loop/.test(err.message)) resizeWarnings++;
                else failures.push(err.message);
            });
        }
        const notice = phone.getByRole('dialog', {name:mobileTitle, exact:true});
        const mobile = fixture.url + '/?mobile=1';
        await phone.goto(mobile + '&readonly=1');
        await notice.getByText('Continue', {exact:true}).tap();
        await phone.locator('.sll-launch').tap();
        const field = phone.locator('input[name=' + key + ']');
        await field.waitFor();
        assert.ok(await field.isDisabled());
        assert.ok(!(await field.isChecked()));
        await editor(desktop, fixture, true);
        await editor(desktop, fixture, false);
        await desktop.getByText(label,{exact:true}).click();
        assert.equal(fixture.writes.length, 0);
        await desktop.getByRole('button',{name:'Apply',exact:true}).click();
        await desktop.getByText('Appearance applied',{exact:true}).waitFor();
        assert.equal(JSON.parse(fixture.writes[0].payload.config_json)[key], true);
        await desktop.goto(fixture.url + '/login');
        await desktopCheck(desktop, true);
        await desktop.goto(fixture.url + '/login?sls-branding=off');
        await desktopCheck(desktop, false);
        await phone.goto(mobile + '&sls-branding=off');
        await notice.waitFor();
        await phone.addInitScript(() => {
            window.continued = [];
            document.addEventListener('click', event => {
                const button = event.target.closest('dialog.pwt-outer-dialog button');
                if (button) window.continued.push(button.closest('dialog').getAttribute('aria-label'));
            }, true);
        });
        await phone.goto(mobile);
        await phone.waitForFunction(() => window.continued.length > 0);
        await notice.waitFor({state:'detached'});
        // A similarly shaped warning with a different title must stay open.
        await phone.evaluate(() => {
            const dialog = document.createElement('dialog');
            dialog.className = 'pwt-outer-dialog';
            dialog.setAttribute('aria-modal', 'true');
            dialog.setAttribute('aria-label', 'Separate warning');
            dialog.innerHTML = '<div class="pwt-dialog"><div class="pwt-panel-header-text">Separate warning</div>' +
                '<span class="pwt-message-sign"><i class="fa-exclamation-triangle"></i></span>' +
                '<a href="https://www.proxmox.com">www.proxmox.com</a><div class="pwt-toolbar">' +
                '<button type="button" class="pwt-button" autofocus>Continue</button></div></div>';
            document.body.append(dialog);
            dialog.showModal();
        });
        await phone.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.deepEqual(await phone.evaluate(() => window.continued), [mobileTitle]);
        await phone.getByRole('dialog',{name:'Separate warning'}).evaluate(el => el.remove());
        await phone.locator('.sll-launch').tap();
        assert.ok(await field.isChecked());
        await field.uncheck();
        const [reload] = await Promise.all([phone.waitForNavigation(), phone.locator('.sll-save').tap()]);
        assert.ok(reload?.ok());
        assert.equal(await phone.evaluate(() => SLLMakeoverConfig.hide_subscription_notice), false);
        await notice.waitFor();
        assert.equal(fixture.writes.length, 2);
        assert.equal(JSON.parse(fixture.writes[1].payload.config_json)[key], false);
        fixture.writes.forEach(({payload,csrf}, index) => {
            assert.equal(payload.expected_revision, 'offline-revision-' + (index+1));
            assert.equal(csrf, 'offline-fixture');
        });
        await desktop.goto(fixture.url + '/login');
        await desktopCheck(desktop, false);
        await phone.route('**/api2/extjs/nodes*', route => route.fulfill({json:{success:true,
            data:[{id:'node/preview', type:'node', node:'preview', status:'online'}]}}));
        await phone.goto(mobile);
        await phone.getByRole('dialog', {name:'No valid subscription', exact:true}).getByText('Continue', {exact:true}).tap();
        await phone.locator('.sll-launch').tap();
        await field.check();
        await Promise.all([phone.waitForNavigation(), phone.locator('.sll-save').tap()]);
        await phone.waitForFunction(() => window.continued.length === 1);
        assert.deepEqual(await phone.evaluate(() => window.continued), ['No valid subscription']);
        await phone.locator('.sll-launch').tap();
        assert.ok(await field.isChecked());
        if (resizeWarnings) console.warn('WebKit Yew resize notifications:', resizeWarnings);
        assert.ok(resizeWarnings < 20, 'Repeated resize loop');
        assert.deepEqual(failures, []);
        console.log('PASS reminder default, read-only access, desktop opt-in, mobile opt-out, native controls, other warnings and branding bypass');
    } finally {
        await browser.close();
        await fixture.close();
    }
})().catch(error => { console.error(error); process.exitCode=1; });
