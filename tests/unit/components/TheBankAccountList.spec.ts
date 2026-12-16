import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount } from "@vue/test-utils"
import { reactive } from "vue"
import TheBankAccountList from "@/components/TheBankAccountList.vue"

let getters: Record<string, any>
let moduleState: Record<string, any>

vi.mock("vuex", () => ({
  mapGetters: (names: string[]) => {
    const res: Record<string, any> = {}
    names.forEach((name) => {
      res[name] = () => getters[name]
    })
    return res
  },
  mapState: () => ({}),
}))

vi.mock("@/utils/vuex", () => ({
  mapModuleState: (_module: string, names: string[]) => {
    const res: Record<string, any> = {}
    names.forEach((name) => {
      res[name] = () => moduleState[name]
    })
    return res
  },
}))

const createStoreMock = (virtualAccountTreeLength: number) => ({
  state: {
    lokapi: {
      virtualAccountTree: new Array(virtualAccountTreeLength),
    },
  },
  dispatch: vi.fn(),
})

const mountComponent = (account: any = undefined) =>
  mount(TheBankAccountList, {
    props: { account },
    global: {
      stubs: {
        BankAccountItem: true,
        Loading: true,
        "fa-icon": true,
      },
      mocks: {
        $gettext: (msg: string) => msg,
        $config: { accountsRefreshInterval: -1 },
        $router: { push: vi.fn() },
        $store: createStoreMock(1),
      },
    },
  })

describe("TheBankAccountList.vue - pathological accounts", () => {
  beforeEach(() => {
    getters = {
      availableVirtualAccounts: [],
      activeVirtualAccounts: [],
      pendingVirtualAccounts: [],
      inactiveVirtualAccounts: [],
      pathologicalVirtualAccounts: [],
      getBackends: () => [],
      getCreatableBackends: () => [],
    }

    moduleState = {
      accountsLoading: false,
      accountsLoadingErrors: [],
    }
  })

  const makeAccount = (id: string, overrides: Record<string, any> = {}) => ({
    active: true,
    status: "active",
    isActiveAccount: true,
    isActiveAccountSupported: true,
    _obj: { internalId: id },
    name: () => id,
    ...overrides,
  })

  it("offers wallet creation for an existing wallet and opens the creation page", async () => {
    const account = makeAccount("existing")
    getters.activeVirtualAccounts = [account]
    getters.getCreatableBackends = () => ["comchain:Test"]
    const wrapper = mountComponent(account)
    const button = wrapper.get("#create-wallet")
    expect(button.attributes("aria-label")).toBe("New Wallet")
    expect(button.text()).toBe("New Wallet")
    await button.trigger("click")
    expect((wrapper.vm as any).$router.push).toHaveBeenCalledWith("/create-account")
    wrapper.unmount()
  })

  it("also offers creation while the first wallet is pending activation", () => {
    getters.pendingVirtualAccounts = [makeAccount("pending", { active: false, status: "to_confirm" })]
    getters.getCreatableBackends = () => ["comchain:Test"]
    const wrapper = mountComponent()
    expect(wrapper.find("#create-wallet").exists()).toBe(true)
    wrapper.unmount()
  })

  it("hides creation when no currency supports it", () => {
    getters.activeVirtualAccounts = [makeAccount("existing")]
    const wrapper = mountComponent()
    expect(wrapper.find("#create-wallet").exists()).toBe(false)
    wrapper.unmount()
  })

  it("shows 'your accounts' when active accounts exist and no pathological accounts", () => {
    const activeAccount = makeAccount("A")
    getters.availableVirtualAccounts = [activeAccount]
    getters.activeVirtualAccounts = [activeAccount]
    getters.pathologicalVirtualAccounts = []

    const wrapper = mountComponent(activeAccount)

    expect(wrapper.text()).toContain("your accounts")
    expect(wrapper.text()).not.toContain("Disabled accounts")
  })

  it("shows both 'your accounts' and 'Disabled accounts' sections when both active and pathological accounts exist", () => {
    const activeAccount = makeAccount("A")
    const pathologicalAccount = makeAccount("Broken", {
      status: "active",
      isActiveAccount: false,
    })
    getters.availableVirtualAccounts = [activeAccount]
    getters.activeVirtualAccounts = [activeAccount]
    getters.pathologicalVirtualAccounts = [pathologicalAccount]

    const wrapper = mountComponent(activeAccount)

    expect(wrapper.text()).toContain("your accounts")
    expect(wrapper.text()).toContain("Disabled accounts")
  })

  it("shows only 'Disabled accounts' section when only pathological accounts exist", () => {
    const pathologicalAccount = makeAccount("Broken", {
      status: "active",
      isActiveAccount: false,
    })
    getters.availableVirtualAccounts = []
    getters.activeVirtualAccounts = []
    getters.pathologicalVirtualAccounts = [pathologicalAccount]

    const wrapper = mountComponent()

    expect(wrapper.text()).toContain("Disabled accounts")
    expect(wrapper.text()).not.toContain("your accounts")
  })

  it("renders correct number of BankAccountItems for both active and pathological accounts", async () => {
    const activeAccounts = [makeAccount("Active")]
    const pathologicalAccounts = [
      makeAccount("Broken 1", { status: "active", isActiveAccount: false }),
      makeAccount("Broken 2", { status: "active", isActiveAccount: false }),
    ]
    getters.availableVirtualAccounts = activeAccounts
    getters.activeVirtualAccounts = activeAccounts
    getters.pathologicalVirtualAccounts = pathologicalAccounts

    const wrapper = mountComponent()
    await wrapper.get("#disabled-accounts button").trigger("click")

    const accountItems = wrapper.findAllComponents({ name: "BankAccountItem" })
    expect(accountItems.length).toBe(activeAccounts.length + pathologicalAccounts.length)
  })

  it("shows 'your pending accounts' section for to_confirm accounts", () => {
    const pendingAccount = makeAccount("Pending", {
      active: false,
      status: "to_confirm",
      isActiveAccount: false,
    })
    getters.pendingVirtualAccounts = [pendingAccount]

    const wrapper = mountComponent()

    expect(wrapper.text()).toContain("your pending accounts")
  })

  it("shows 'Inactive accounts' section for inactive/blocked accounts", async () => {
    const inactiveAccount = makeAccount("Inactive", {
      active: false,
      status: "inactive",
      isActiveAccount: false,
    })
    getters.inactiveVirtualAccounts = [inactiveAccount]

    const wrapper = mountComponent()
    await wrapper.get("#inactive-accounts button").trigger("click")

    expect(wrapper.text()).toContain("Inactive accounts")
    expect(wrapper.text()).toContain("These accounts were disabled")
  })

  it("shows all three sections when accounts span pending, inactive, and pathological", () => {
    const activeAccount = makeAccount("A")
    const pendingAccount = makeAccount("Pending", {
      active: false,
      status: "to_confirm",
    })
    const inactiveAccount = makeAccount("Blocked", {
      active: false,
      status: "blocked",
      isActiveAccount: false,
    })
    const pathologicalAccount = makeAccount("Desync", {
      status: "active",
      isActiveAccount: false,
    })

    getters.availableVirtualAccounts = [activeAccount]
    getters.activeVirtualAccounts = [activeAccount]
    getters.pendingVirtualAccounts = [pendingAccount]
    getters.inactiveVirtualAccounts = [inactiveAccount]
    getters.pathologicalVirtualAccounts = [pathologicalAccount]

    const wrapper = mountComponent(activeAccount)

    expect(wrapper.text()).toContain("your accounts")
    expect(wrapper.text()).toContain("your pending accounts")
    expect(wrapper.text()).toContain("Inactive accounts")
    expect(wrapper.text()).toContain("Disabled accounts")
  })
})

describe("TheBankAccountList.vue - folding of the disabled wallets", () => {
  beforeEach(() => {
    // Reactive, like the store: a test can refresh the wallets
    getters = reactive({
      availableVirtualAccounts: [],
      activeVirtualAccounts: [],
      pendingVirtualAccounts: [],
      inactiveVirtualAccounts: [],
      pathologicalVirtualAccounts: [],
      getBackends: () => [],
      getCreatableBackends: () => [],
    })
    moduleState = {
      accountsLoading: false,
      accountsLoadingErrors: [],
    }
  })

  const makeDisabledAccount = (id: string, overrides: Record<string, any> = {}) => ({
    id,
    active: false,
    status: "inactive",
    isActiveAccount: false,
    isActiveAccountSupported: true,
    _obj: { internalId: id },
    name: () => id,
    ...overrides,
  })
  const walletItems = (section: any) =>
    section.findAllComponents({ name: "BankAccountItem" })

  // The two sections of disabled wallets, with the getter filling each
  const sections = [
    ["#inactive-accounts", "inactiveVirtualAccounts", "Inactive accounts"],
    ["#disabled-accounts", "pathologicalVirtualAccounts", "Disabled accounts"],
  ]

  it.each(sections)("does not show %s without wallets", (selector) => {
    const wrapper = mountComponent()

    expect(wrapper.find(selector).exists()).toBe(false)
    wrapper.unmount()
  })

  it.each(sections)("shows %s folded, with the number of wallets", (selector, getter, title) => {
    getters[getter] = [makeDisabledAccount("One"), makeDisabledAccount("Two")]

    const wrapper = mountComponent()
    const section = wrapper.get(selector)

    expect(section.get("h2").text().replace(/\s+/g, " ")).toBe(`${title} (2)`)
    expect(section.get("button").attributes("aria-expanded")).toBe("false")
    expect(walletItems(section)).toHaveLength(0)
    expect(section.find("p").exists()).toBe(false)
    // Still drawn as disabled wallets
    expect(section.classes()).toContain("inactive")
    wrapper.unmount()
  })

  it.each(sections)("unfolds and folds %s back from its title", async (selector, getter) => {
    getters[getter] = [makeDisabledAccount("One"), makeDisabledAccount("Two")]
    const wrapper = mountComponent()
    const section = wrapper.get(selector)

    await section.get("button").trigger("click")
    expect(section.get("button").attributes("aria-expanded")).toBe("true")
    expect(walletItems(section)).toHaveLength(2)
    expect(section.find("p").exists()).toBe(true)

    await section.get("button").trigger("click")
    expect(section.get("button").attributes("aria-expanded")).toBe("false")
    expect(walletItems(section)).toHaveLength(0)
    wrapper.unmount()
  })

  it("unfolds one section without unfolding the other", async () => {
    getters.inactiveVirtualAccounts = [makeDisabledAccount("Blocked", { status: "blocked" })]
    getters.pathologicalVirtualAccounts = [
      makeDisabledAccount("Desync", { active: true, status: "active" }),
    ]
    const wrapper = mountComponent()

    await wrapper.get("#inactive-accounts button").trigger("click")

    expect(walletItems(wrapper.get("#inactive-accounts"))).toHaveLength(1)
    expect(walletItems(wrapper.get("#disabled-accounts"))).toHaveLength(0)
    wrapper.unmount()
  })

  it("keeps a section unfolded when the wallets are refreshed", async () => {
    getters.inactiveVirtualAccounts = [makeDisabledAccount("One")]
    const wrapper = mountComponent()
    await wrapper.get("#inactive-accounts button").trigger("click")

    // A refresh rebuilds the wallets as new objects
    getters.inactiveVirtualAccounts = [makeDisabledAccount("One"), makeDisabledAccount("Two")]
    await wrapper.vm.$nextTick()

    const section = wrapper.get("#inactive-accounts")
    expect(section.get("button").attributes("aria-expanded")).toBe("true")
    expect(walletItems(section)).toHaveLength(2)
    expect(section.get("h2").text().replace(/\s+/g, " ")).toBe("Inactive accounts (2)")
    wrapper.unmount()
  })

  it("leaves the wallets in use and the pending ones unfolded", () => {
    getters.activeVirtualAccounts = [makeDisabledAccount("Active", { active: true, status: "active", isActiveAccount: true })]
    getters.pendingVirtualAccounts = [makeDisabledAccount("Pending", { status: "to_confirm" })]

    const wrapper = mountComponent()

    expect(walletItems(wrapper)).toHaveLength(2)
    wrapper.unmount()
  })
})
