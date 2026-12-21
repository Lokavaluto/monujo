import { describe, it, expect, vi, beforeEach } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import BankAccountItem from "@/components/BankAccountItem.vue"

// Mock vuex
vi.mock("vuex", () => ({
  mapGetters: () => ({
    numericFormat: () => (val: number) => val.toFixed(2),
    numericPlaceholder: () => (val: number) => "-".repeat(String(val).length),
  }),
}))

vi.mock("@/utils/vuex", () => ({
  mapModuleState: () => ({
    isMultiCurrency: () => false,
  }),
}))

vi.mock("@lokavaluto/lokapi-browser", () => ({
  e: {
    BackendUnavailableTransient: class BackendUnavailableTransient {},
  },
}))

const globalMocks = {
  stubs: {
    Badge: true,
    DropdownMenu: true,
  },
  mocks: {
    $config: { disableBadges: true },
    $gettext: (msg: string) => msg,
  },
}

describe("BankAccountItem.vue", () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe("barter limits fetching", () => {
    it("fetches getLowLimit and getHighLimit in parallel", async () => {
      const callOrder: string[] = []
      let resolveLow: (val: string) => void
      let resolveHigh: (val: string) => void

      const getLowLimit = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            callOrder.push("getLowLimit called")
            resolveLow = (val) => {
              callOrder.push("getLowLimit resolved")
              resolve(val)
            }
          })
      )

      const getHighLimit = vi.fn(
        () =>
          new Promise<string>((resolve) => {
            callOrder.push("getHighLimit called")
            resolveHigh = (val) => {
              callOrder.push("getHighLimit resolved")
              resolve(val)
            }
          })
      )

      const account = {
        isBarter: true,
        _obj: { getLowLimit, getHighLimit },
        active: true,
        bal: "100",
        curr: "EUR",
      }

      mount(BankAccountItem, {
        props: { account },
        global: globalMocks,
      })

      // Wait for mounted hook to start executing
      await vi.waitFor(() => {
        expect(getLowLimit).toHaveBeenCalled()
        expect(getHighLimit).toHaveBeenCalled()
      })

      // Both should be called BEFORE either resolves (parallel execution)
      // With sequential code, it would be: call low, resolve low, call high, resolve high
      // With parallel code, it should be: call low, call high, then resolves
      expect(callOrder).toContain("getLowLimit called")
      expect(callOrder).toContain("getHighLimit called")
      expect(callOrder).not.toContain("getLowLimit resolved")
      expect(callOrder).not.toContain("getHighLimit resolved")

      // Now resolve both
      resolveLow!("-500")
      resolveHigh!("1000")

      await flushPromises()

      // Verify both calls happened before any resolution
      const lowCallIndex = callOrder.indexOf("getLowLimit called")
      const highCallIndex = callOrder.indexOf("getHighLimit called")
      const lowResolveIndex = callOrder.indexOf("getLowLimit resolved")
      const highResolveIndex = callOrder.indexOf("getHighLimit resolved")

      // Both calls should happen before both resolves
      expect(lowCallIndex).toBeLessThan(lowResolveIndex)
      expect(highCallIndex).toBeLessThan(highResolveIndex)
      // Critical: both should be called before either resolves (proves parallelism)
      expect(lowCallIndex).toBeLessThan(lowResolveIndex)
      expect(highCallIndex).toBeLessThan(lowResolveIndex)
    })

    it("catches and logs errors from getLowLimit without crashing", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {})

      const testError = new Error("Network error")
      const account = {
        isBarter: true,
        _obj: {
          getLowLimit: vi.fn().mockRejectedValue(testError),
          getHighLimit: vi.fn().mockResolvedValue("1000"),
        },
        active: true,
        bal: "100",
        curr: "EUR",
      }

      const wrapper = mount(BankAccountItem, {
        props: { account },
        global: globalMocks,
      })

      await flushPromises()

      // Should have logged the error
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "An unexpected server error occurred while fetching barter limits",
        testError
      )

      // Component should not crash and limits should show placeholders
      expect(wrapper.find(".barter-limits .min").text()).toBe("-----")
      expect(wrapper.find(".barter-limits .max").text()).toBe("----")
    })

    it("catches and logs errors from getHighLimit without crashing", async () => {
      const consoleErrorSpy = vi
        .spyOn(console, "error")
        .mockImplementation(() => {})

      const testError = new Error("Server error")
      const account = {
        isBarter: true,
        _obj: {
          getLowLimit: vi.fn().mockResolvedValue("-500"),
          getHighLimit: vi.fn().mockRejectedValue(testError),
        },
        active: true,
        bal: "100",
        curr: "EUR",
      }

      const wrapper = mount(BankAccountItem, {
        props: { account },
        global: globalMocks,
      })

      await flushPromises()

      // Should have logged the error
      expect(consoleErrorSpy).toHaveBeenCalledWith(
        "An unexpected server error occurred while fetching barter limits",
        testError
      )

      // Component should not crash and limits should show placeholders
      expect(wrapper.find(".barter-limits .min").text()).toBe("-----")
      expect(wrapper.find(".barter-limits .max").text()).toBe("----")
    })
  })
})

describe("Dashboard wallet selection", () => {
  const account = {
    id: "personal",
    active: true,
    isActiveAccount: true,
    bal: "1250",
    curr: "G",
  }

  it("expands only the selected wallet without remounting its balances or menu", async () => {
    const wallet = {
      ...account,
      subAccounts: [{ ...account, id: "converted", name: () => "Converted" }],
    }
    const parent = mount(
      {
        components: { BankAccountItem },
        data: () => ({ wallet, selected: false }),
        template: `<BankAccountItem :account="wallet" selectable showSubAccounts
          :isAccountSelected="selected" @accountSelected="selected = true">
          <template #name>Personal</template>
        </BankAccountItem>`,
      },
      { global: globalMocks }
    )
    const wrapper = parent.getComponent(BankAccountItem)
    const button = wrapper.get("button")
    const total = wrapper.get(".account-bal").element
    const sub = wrapper.get(".subaccount").element
    const details = wrapper.get(".wallet-details")
    const menu = wrapper.getComponent({ name: "DropdownMenu" })

    expect(button.attributes("aria-pressed")).toBe("false")
    expect(button.attributes("aria-expanded")).toBe("false")
    expect(details.attributes("inert")).toBeDefined()
    expect(wrapper.classes()).not.toContain("selected")
    expect(wrapper.get(".subaccount").text()).toContain("Converted")
    expect(menu.element.parentElement?.classList.contains("hide")).toBe(true)

    await button.trigger("click")
    expect(wrapper.emitted("accountSelected")).toEqual([[wallet]])
    expect(button.attributes("aria-pressed")).toBe("true")
    expect(button.attributes("aria-expanded")).toBe("true")
    expect(details.attributes("inert")).toBeUndefined()
    expect(wrapper.classes()).toContain("selected")
    expect(wrapper.get(".account-bal").element).toBe(total)
    expect(wrapper.get(".subaccount").element).toBe(sub)
    expect(menu.element.parentElement?.classList.contains("hide")).toBe(false)
    await button.trigger("click")
    expect(wrapper.emitted("accountSelected")).toHaveLength(1)

    await parent.setData({ selected: false })
    expect(button.attributes("aria-expanded")).toBe("false")
    expect(details.attributes("inert")).toBeDefined()
    await wrapper.get(".account-bal").trigger("click")
    expect(wrapper.emitted("accountSelected")).toEqual([[wallet], [wallet]])
  })

  it("does not advertise a breakdown on a wallet without subaccounts", () => {
    const wrapper = mount(BankAccountItem, {
      props: { account, selectable: true, showSubAccounts: true },
      global: globalMocks,
    })
    expect(wrapper.get("button").attributes("aria-expanded")).toBeUndefined()
    expect(wrapper.find(".wallet-details").exists()).toBe(false)
  })

  it("keeps the breakdown accessible outside the wallet selector", () => {
    const wrapper = mount(BankAccountItem, {
      props: {
        account: {
          ...account,
          subAccounts: [{ ...account, name: () => "Converted" }],
        },
        showSubAccounts: true,
      },
      global: globalMocks,
    })
    expect(wrapper.get(".wallet-details").attributes("inert")).toBeUndefined()
    expect(wrapper.get(".subaccount").text()).toContain("Converted")
  })

  it("keeps a recipient's wallet non-selectable even when its menu is enabled", () => {
    const wrapper = mount(BankAccountItem, {
      props: { account, isAccountSelected: true, showSubAccounts: true },
      global: globalMocks,
    })
    expect(wrapper.find("button").exists()).toBe(false)
    expect(wrapper.classes()).not.toContain("selected")
    expect(wrapper.findComponent({ name: "DropdownMenu" }).exists()).toBe(true)
  })
})
