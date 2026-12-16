import { afterEach, describe, expect, it, vi } from "vitest"
import {
  enableAutoUnmount,
  mount,
  flushPromises,
  RouterLinkStub,
} from "@vue/test-utils"
import { createStore } from "vuex"
import { createGettext } from "vue3-gettext"
import TheNavBar from "@/components/TheNavBar.vue"

enableAutoUnmount(afterEach)

function renderNav(isLog = false, singleLanguage = false) {
  const availableLanguages: Record<string, string> = { "en-US": "English (US)" }
  if (!singleLanguage) availableLanguages["fr-FR"] = "Français (France)"
  const gettext = createGettext({
    availableLanguages,
    defaultLanguage: "en-US",
    translations: { "fr-FR": { "Sign in": "Se connecter" } },
  })
  gettext.muted = ["en-US", "fr-FR"]
  const switchLocale = vi.fn((_context, locale) => {
    gettext.current = locale
  })
  const store = createStore({
    state: { lokapi: { isLog }, prefs: { componentDefs: [] } },
    getters: {
      hasUnconfiguredBackend: () => () => false,
      getOdooUrl: () => () => "",
      hasAnyAdminRights: () => false,
    },
    actions: { switchLocale },
  })
  const save = vi.fn()
  const errorHandler = vi.fn()
  const wrapper = mount(TheNavBar, {
    global: {
      plugins: [store, gettext],
      stubs: { RouterLink: RouterLinkStub },
      config: { errorHandler },
      mocks: {
        $config: {},
        $appInfo: { appName: "Monujo" },
        $localSettings: { load: async () => ({ biometryEnabled: true }), save },
      },
    },
  })
  return { wrapper, save, switchLocale, errorHandler }
}

describe("Signed-out language selection", () => {
  it("stays visible outside the mobile menu and updates the saved language", async () => {
    const { wrapper, save } = renderNav()
    const button = wrapper.get(".navbar-brand .nav-language button")
    expect(wrapper.find("select").exists()).toBe(false)
    expect(button.attributes("aria-label")).toContain("Language settings")
    expect(button.text()).toBe("EN")
    await wrapper.get(".navbar-burger").trigger("click")
    await button.trigger("click")
    expect(wrapper.get(".navbar-menu").classes()).not.toContain("is-active")
    expect(button.attributes("aria-expanded")).toBe("true")
    const items = wrapper.findAll(".nav-language .dropdown-item")
    expect(items.map((item) => item.text())).toEqual([
      "English (US)",
      "Français (France)",
    ])
    expect(items[0].attributes("aria-checked")).toBe("true")
    await items[1].trigger("click")
    await flushPromises()
    expect(button.attributes("aria-expanded")).toBe("false")
    expect(wrapper.get(".navbar-menu").text()).toContain("Se connecter")
    expect(button.text()).toBe("FR")
    expect(items[1].attributes("aria-checked")).toBe("true")
    expect(save).toHaveBeenCalledWith({
      biometryEnabled: true,
      language: "fr-FR",
    })
  })

  it("does not override automatic language detection for the current language", async () => {
    const { wrapper, save, switchLocale } = renderNav()
    await wrapper.get(".nav-language button").trigger("click")
    await wrapper.get(".nav-language .dropdown-item").trigger("click")
    expect(switchLocale).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  })

  it("keeps the previous selection if the translation cannot be loaded", async () => {
    const { wrapper, save, switchLocale, errorHandler } = renderNav()
    switchLocale.mockRejectedValueOnce(new Error("Unavailable translation"))
    const button = wrapper.get(".nav-language button")
    await button.trigger("click")
    await wrapper.findAll(".nav-language .dropdown-item")[1].trigger("click")
    await flushPromises()
    expect(errorHandler).toHaveBeenCalled()
    expect(button.text()).toBe("EN")
    expect(wrapper.get(".nav-language").attributes("aria-busy")).toBe("false")
    expect(save).not.toHaveBeenCalled()
  })

  it("leaves language selection in Settings once signed in", () => {
    expect(renderNav(true).wrapper.find(".nav-language").exists()).toBe(false)
  })

  it("hides the selector when only one language is configured", () => {
    const { wrapper } = renderNav(false, true)
    expect(wrapper.find(".nav-language").exists()).toBe(false)
  })
})
