import { describe, expect, it, vi } from "vitest"
import { mount, type VueWrapper } from "@vue/test-utils"
import { createStore } from "vuex"
import InspectRecipientModal from "@/components/InspectRecipientModal.vue"
import TheBankAccountList from "@/components/TheBankAccountList.vue"
import { lokapiStoreFactory } from "@/store/lokapi"

vi.mock("@/utils/showSpinner", async () => ({
  ...(await vi.importActual<any>("@/utils/showSpinner")),
  showSpinnerMethod: () => (fn: any) => fn,
}))

function wallet(id: string, active: boolean) {
  return {
    id,
    active,
    status: active ? "active" : "inactive",
    isActiveAccount: active,
    isActiveAccountSupported: true,
    _obj: { internalId: id },
    name: () => id,
  }
}

async function inspect(active: boolean, recipientId = "shop") {
  const accounts = () => ({
    virtualAccountTree: [wallet("shop", active), wallet("office", false)],
    allMoneyAccounts: [],
    errors: [],
  })
  const api = {
    flushBackendCaches: vi.fn(),
    buildVirtualAccountTree: vi.fn(async () => accounts()),
  }
  const store = createStore({ modules: { lokapi: lokapiStoreFactory(api, {}) } })
  store.commit("setAccounts", accounts())
  store.commit("setAccountsLoading", false)
  const currency = {
    parent: { userAccounts: { shop: { internalId: "shop" } } },
  }
  const recipient = {
    userAccountInternalId: recipientId,
    updateAccount: vi.fn(async ({ status }) => {
      active = status
    }),
  }
  const global = {
    plugins: [store],
    mocks: {
      $gettext: (s: string) => s,
      $config: { accountsRefreshInterval: -1 },
      $msg: { success: vi.fn() },
      $modal: { step: { value: 2 }, args: { value: [{ currency }] } },
    },
    stubs: {
      BankAccountItem: true,
      RecipientInfo: {
        template: "<div />",
        methods: { refreshAll: vi.fn() },
      },
    },
  }
  const modal = mount(InspectRecipientModal, { global })
  await modal.setData({
    recipient,
    accountForm: { status: !active },
  })
  return { modal, recipient, api, global }
}

describe("account status changes in the admin panel", () => {
  it.each([
    { change: "reactivation", wasActive: false, count: "(1)", active: ["shop"] },
    { change: "deactivation", wasActive: true, count: "(2)", active: [] },
  ])(
    "shows the updated dashboard list and count after $change",
    async ({ wasActive, count, active }) => {
      const { modal, global } = await inspect(wasActive)
      await (modal.vm as any).handleSaveAccountChanges()
      modal.unmount()

      const list = mount(TheBankAccountList, { global })
      expect(list.get("#inactive-accounts .foldable-section-count").text()).toBe(
        count
      )
      const items: VueWrapper<any>[] = list
        .get(".active")
        .findAllComponents({ name: "BankAccountItem" })
      expect(items.map((item) => item.props("account").id)).toEqual(active)
      list.unmount()
    }
  )

  it("does not reload personal wallets when editing another user's wallet", async () => {
    const { modal, api } = await inspect(false, "other")
    await (modal.vm as any).handleSaveAccountChanges()
    expect(api.buildVirtualAccountTree).not.toHaveBeenCalled()
    modal.unmount()
  })

  it("does not refresh the list on a failed save", async () => {
    const { modal, api, recipient } = await inspect(false)
    recipient.updateAccount.mockRejectedValueOnce(new Error("Update failed"))
    await expect((modal.vm as any).handleSaveAccountChanges()).rejects.toThrow(
      "An error occured while updating account"
    )
    expect(api.buildVirtualAccountTree).not.toHaveBeenCalled()
    modal.unmount()
  })
})
