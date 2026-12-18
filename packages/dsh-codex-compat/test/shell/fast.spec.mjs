import {
  test,
  expect,
  openSeededSession,
  openSettings,
  dismissOnboarding,
  pluginSettings,
  setTheme,
} from '../../../../tests/real-ui/fixtures.mjs'

test.use({ configuredProvider: true })

// Real generated bundle, native slots, authenticated RPC, model projection and durable storage.
// No OAuth login, prompt submission or live provider calls. Screenshots are diagnostic, not baselines.
test('Fast choices persist and Codex reconnect remains available with the Fast integration off', async ({
  app: page,
}, testInfo) => {
  const fast = () => page.getByRole('button', { name: /^Fast mode:/ })
  await test.step('cycle the two-bolt control beside the native model picker', async () => {
    await openSeededSession(page)
    await setTheme(page, 'dark')
    await openSeededSession(page)
    await expect(fast()).toBeEnabled()
    await expect(fast()).toHaveAccessibleName('Fast mode: Off')
    const model = page.getByRole('button', { name: /GPT-6 Sol/ })
    // Prove election in input.right and adjacency to the native picker.
    const group = page.locator('[data-codex-fast-control]')
    await expect(group.getByRole('button')).toHaveCount(1)
    const controlBox = await group.boundingBox()
    const modelBox = await model.boundingBox()
    expect(modelBox.x - (controlBox.x + controlBox.width)).toBeGreaterThanOrEqual(0)
    expect(modelBox.x - (controlBox.x + controlBox.width)).toBeLessThan(24)
    expect(Math.abs(modelBox.y - controlBox.y)).toBeLessThan(12)
    await expect(fast()).toHaveAttribute('title', /2.5× included usage/)
    await fast().click()
    await expect(fast()).toHaveAccessibleName('Fast mode: Everything Fast')
    await page.screenshot({ path: testInfo.outputPath('fast-all.png') })
    await fast().click()
    await expect(fast()).toHaveAccessibleName('Fast mode: Main thread only')
    await page.screenshot({ path: testInfo.outputPath('fast-main.png') })
    await fast().click()
    await expect(fast()).toHaveAccessibleName('Fast mode: Off')
    await fast().click()
    await expect(fast()).toHaveAccessibleName('Fast mode: Everything Fast')
    await page.setViewportSize({ width: 390, height: 850 })
    await expect(fast()).toBeInViewport()
    await expect(model).toBeInViewport()
    const narrow = await group.boundingBox()
    expect(narrow.x).toBeGreaterThanOrEqual(0)
    expect(narrow.x + narrow.width).toBeLessThanOrEqual(390)
    await page.screenshot({ path: testInfo.outputPath('fast-all-narrow.png') })
    await page.setViewportSize({ width: 1100, height: 850 })
  })
  await test.step('reload and retain both the Everything Fast and Main only choices', async () => {
    await page.reload()
    await dismissOnboarding(page, { configuredProvider: true, previewAcknowledged: true })
    await openSeededSession(page)
    await expect(fast()).toHaveAccessibleName('Fast mode: Everything Fast')
    await fast().click()
    await expect(fast()).toHaveAccessibleName('Fast mode: Main thread only')
    await page.reload()
    await dismissOnboarding(page, { configuredProvider: true, previewAcknowledged: true })
    await openSeededSession(page)
    await expect(fast()).toHaveAccessibleName('Fast mode: Main thread only')
  })
  await test.step('disable only the integration from its native plugin configuration', async () => {
    const config = await pluginSettings(page, 'dark', '@local/dsh-codex-compat', 'local-codex-fast')
    const integration = config.getByRole('switch', { name: 'Codex Fast integration', exact: true })
    await expect(integration).toHaveAttribute('aria-checked', 'true')
    await integration.click()
    await expect(integration).toHaveAttribute('aria-checked', 'false')
    await expect(config.getByText(/Codex login and Standard inference do not depend/)).toBeVisible()
    await expect(integration).toBeEnabled()
  })
  await test.step('return to the composer with Fast off and native model selection intact', async () => {
    await page.getByRole('button', { name: 'Plugins', exact: true }).click()
    await openSeededSession(page)
    await expect(fast()).toHaveAccessibleName('Fast mode: Off')
    await page.getByRole('button', { name: /GPT-6 Sol/ }).click()
    const picker = page.getByRole('menu', { name: 'Model and reasoning effort', exact: true })
    await expect(picker).toBeVisible()
    await expect(
      picker.getByRole('menuitem', { name: 'Model GPT-6 Sol', exact: true }),
    ).toBeVisible()
    // pi-ai 1.9 declares this model's default effort, so the native row names
    // it instead of the provider-default label.
    await expect(picker.getByRole('menuitem', { name: 'Effort Off', exact: true })).toBeVisible()
    await page.keyboard.press('Escape')
    await setTheme(page, 'light')
    await page.screenshot({ path: testInfo.outputPath('fast-off.png') })
  })
  await test.step('turn off the Fast component and keep OAuth running', async () => {
    await page.getByRole('button', { name: 'Plugins', exact: true }).click()
    const panel = page.locator('[data-plugin-panel]')
    for (let depth = 0; depth < 2; depth++) {
      const back = panel.getByRole('button', { name: /^Back to/ }).first()
      if (!(await back.isVisible())) break
      await back.click()
    }
    await page
      .locator('[data-plugin-package="@local/dsh-codex-compat"]')
      .getByRole('button', { name: /^View/ })
      .click()
    const fastSwitch = panel.locator('[data-plugin-row$="local-codex-fast"]').getByRole('switch')
    await fastSwitch.click()
    await expect(fastSwitch).not.toBeChecked()
    await expect(panel.locator('[data-plugin-row$="local-codex-oauth"]')).toContainText('Running')
    await page.getByRole('button', { name: 'Plugins', exact: true }).click()
    await openSeededSession(page)
    await expect(fast()).toHaveCount(0)
  })
  await test.step('reconnect from the native Models card with Fast off', async () => {
    // Exercise the actual authenticated route before substituting provider responses.
    const receipt = await page.request.post(new URL('/codex-reconnect/status', page.url()).href, {
      data: {
        type: 'client-request',
        rpcId: 'reconnect-probe',
        method: 'status',
        payload: { id: 'missing' },
      },
    })
    expect(receipt.status()).toBe(200)
    expect((await receipt.json()).result.error.message).toBe(
      'This Codex sign-in attempt has ended.',
    )
    let authorized = false
    let choice
    const browserUrl =
      'https://auth.openai.com/oauth/authorize?redirect_uri=http%3A%2F%2Flocalhost%3A1455%2Fauth%2Fcallback&state=fixture'
    // Exercise the generated Client and native Models slot with fixture replies. No real OAuth.
    await page.route('**/codex-reconnect/**', async (route) => {
      const { rpcId, method, payload } = route.request().postDataJSON()
      if (method === 'start') choice = payload.method
      if (method === 'status') expect(payload).toEqual({ id: 'fixture-attempt' })
      const value =
        method === 'start'
          ? { id: 'fixture-attempt' }
          : authorized
            ? { phase: 'authorized' }
            : choice === 'browser'
              ? { phase: 'browser', url: browserUrl }
              : { phase: 'code', code: 'CODE-123' }
      await route.fulfill({ json: { type: 'server-response', rpcId, result: { ok: true, value } } })
    })

    await openSettings(page)
    await page.getByRole('button', { name: 'Models', exact: true }).click()
    const browser = page.getByRole('button', { name: 'Sign in with browser', exact: true })
    const reconnect = page.getByRole('button', { name: 'Sign in with device code', exact: true })
    await browser.click()
    await expect(page.getByRole('link', { name: 'Open OpenAI sign-in' })).toHaveAttribute(
      'href',
      browserUrl,
    )
    await expect(reconnect).toBeDisabled()
    authorized = true
    await expect(browser).toBeEnabled()
    authorized = false
    await expect(reconnect).toBeEnabled()
    await reconnect.click()
    await expect(page.getByText('CODE-123', { exact: true })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Open OpenAI sign-in' })).toHaveAttribute(
      'href',
      'https://auth.openai.com/codex/device',
    )
    await expect(page.getByRole('button', { name: 'Cancel sign-in' })).toBeEnabled()
    await page.screenshot({ path: testInfo.outputPath('codex-reconnect.png') })
    authorized = true
    await expect(page.getByText('Codex reconnected. You can retry your turn.')).toBeVisible()
    await expect(page.getByText('CODE-123', { exact: true })).toHaveCount(0)
    await expect(reconnect).toBeEnabled()
  })
})
