import { describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import TransactionItem from "../../../src/components/TransactionItem.vue"

vi.mock("vuex", () => ({
  mapGetters: () => ({
    numericFormat: () => (val: number) => val.toString(),
    relativeDateFormat: () => (date: string) => date,
    dateFormat: () => (date: string) => date,
  }),
}))

vi.mock("@/utils/vuex", () => ({
  mapModuleState: () => ({
    userProfile: () => ({ id: "user-1" }),
  }),
}))

const baseTransaction = {
  amount: "10",
  currency: "EUR",
  date: "2026-01-01T00:00:00Z",
  isTopUp: true,
  isReconversion: false,
  related: "Related Fallback",
  requester: { id: "user-2", name: "Alice Recipient" },
}

describe("TransactionItem.vue", () => {
  it("shows the related party for pending top-up approvals", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: baseTransaction,
        type: "topUpsPendingForApproval",
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    expect(wrapper.find("h4.custom-card-related").text()).toBe(
      "Related Fallback"
    )
  })

  it("marks a top-up in error of the administration list, named by its party", () => {
    const mountItem = (type: string) =>
      mount(TransactionItem, {
        props: { transaction: baseTransaction, type },
        global: {
          stubs: { WorkflowIndicator: true, "fa-icon": true },
          mocks: {
            $gettext: (msg: string) => msg,
            $config: {},
            $modal: { open: vi.fn() },
          },
        },
      })

    const inError = mountItem("topUpsInError")
    expect(inError.find("h4.custom-card-related").text()).toBe(
      "Related Fallback"
    )
    expect(inError.get(".top-up-state.error").text()).toBe("in error")
    expect(inError.find("fa-icon-stub[icon='check']").exists()).toBe(false)

    const pending = mountItem("topUpsPendingForApproval")
    expect(pending.find(".top-up-state").exists()).toBe(false)
  })

  it("opens a top-up in error on its reason", async () => {
    const open = vi.fn()
    const wrapper = mount(TransactionItem, {
      props: { transaction: baseTransaction, type: "topUpsInError" },
      global: {
        stubs: { WorkflowIndicator: true, "fa-icon": true },
        mocks: { $gettext: (msg: string) => msg, $config: {}, $modal: { open } },
      },
    })

    await wrapper.trigger("click")

    expect(open).toHaveBeenCalledWith(
      "ConfirmPaymentModal",
      expect.objectContaining({
        transaction: baseTransaction,
        type: "topUpsInError",
      })
    )
  })

  it("keeps generic top-up label in regular dashboard context", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: baseTransaction,
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    expect(wrapper.find(".custom-card-type").text()).toBe("Top-up")
  })

  it("names the wallet of the other party when it has a name", () => {
    const mountItem = (transaction: any) =>
      mount(TransactionItem, {
        props: { transaction },
        global: {
          stubs: { WorkflowIndicator: true, "fa-icon": true },
          mocks: {
            $gettext: (msg: string) => msg,
            $config: {},
            $modal: { open: vi.fn() },
          },
        },
      })
    const transfer = {
      amount: "-10",
      currency: "EUR",
      date: "2026-01-01T00:00:00Z",
      isTopUp: false,
      isReconversion: false,
      related: "Bob",
    }

    expect(
      mountItem({ ...transfer, relatedWalletLabel: "Shop" })
        .find("h4.custom-card-related")
        .text()
    ).toBe("Bob (Shop)")
    expect(mountItem(transfer).find("h4.custom-card-related").text()).toBe("Bob")
    expect(
      mountItem({
        ...transfer,
        isPaymentRequest: true,
        isSender: true,
        relatedWalletLabel: "Shop",
        state: "open",
      })
        .find("h4.custom-card-related")
        .text()
    ).toBe("to Bob (Shop)")
  })

  it("prefixes the receiver with to when the current account is the sender", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: {
          ...baseTransaction,
          isTopUp: false,
          isPaymentRequest: true,
          isSender: true,
          pending: false,
          state: "open",
          related: "Alice Recipient",
          description: "Payment request",
        },
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    expect(wrapper.find("h4.custom-card-related").text()).toBe(
      "to Alice Recipient"
    )
  })

  it("prefixes the sender with from when the current account is the receiver", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: {
          ...baseTransaction,
          isTopUp: false,
          isPaymentRequest: true,
          isSender: false,
          pending: false,
          state: "open",
          related: "Alice Recipient",
          description: "Payment request",
        },
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    expect(wrapper.find("h4.custom-card-related").text()).toBe(
      "from Alice Recipient"
    )
  })

  it("does not render false when a payment request has no description", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: {
          ...baseTransaction,
          isTopUp: false,
          isPaymentRequest: true,
          isSender: false,
          pending: false,
          state: "open",
          related: "Alice Recipient",
          description: false,
        },
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    expect(wrapper.find(".transaction-desc").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("false")
  })

  it("uses muted amount styling for a refused payment request", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: {
          ...baseTransaction,
          isTopUp: false,
          isPaymentRequest: true,
          isSender: true,
          pending: false,
          state: "refused",
          related: "Alice Recipient",
          description: false,
        },
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    const amount = wrapper.find("h3.custom-card-related")
    expect(amount.classes()).toContain("has-text-grey")
    expect(amount.classes()).not.toContain("has-text-danger")
    expect(wrapper.classes()).toContain("refused")
  })

  it("renders an outgoing recurring payment as a debit with its description", () => {
    const wrapper = mount(TransactionItem, {
      props: {
        transaction: {
          ...baseTransaction,
          isTopUp: false,
          isRecurrentContract: true,
          isSender: true,
          pending: false,
          nextExecutionDate: "2026-02-01T00:00:00Z",
          description: "Monthly membership",
        },
      },
      global: {
        stubs: {
          WorkflowIndicator: true,
          "fa-icon": true,
        },
        mocks: {
          $gettext: (msg: string) => msg,
          $config: {},
          $modal: { open: vi.fn() },
        },
      },
    })

    const amount = wrapper.find("h3.custom-card-related")
    expect(amount.classes()).toContain("has-text-danger")
    expect(amount.find("span.amount").text().trim()).toMatch(/^-/)
    expect(wrapper.get(".transaction-desc").text()).toBe("Monthly membership")
  })

  it("names another wallet of the user by its name alone", () => {
    // The user has an unnamed wallet "aaaa" and a wallet "Shop"
    const backend: Record<string, unknown> = {}
    const main = { internalId: "comchain:aaaa", ident: "aaaa", parent: backend }
    const shop = {
      internalId: "comchain:bbbb",
      ident: "bbbb",
      label: "Shop",
      parent: backend,
    }
    backend.userAccounts = { [main.internalId]: main, [shop.internalId]: shop }
    const render = (relatedIdent: string, parent: unknown = main) =>
      mount(TransactionItem, {
        props: {
          transaction: {
            ...baseTransaction,
            isTopUp: false,
            related: "Alice",
            relatedWalletLabel: "Shop",
            relatedIdent,
            parent,
          },
        },
        global: {
          stubs: { WorkflowIndicator: true, "fa-icon": true },
          mocks: {
            $gettext: (msg: string, params: Record<string, string> = {}) =>
              msg.replace(/%{\s*(\w+)\s*}/g, (_, key) => params[key]),
            $config: {},
            $modal: { open: vi.fn() },
          },
        },
      })
        .get("h4.custom-card-related")
        .text()

    // Neither the user's own name nor "My wallet" in a row of a list
    expect(render("bbbb")).toBe("Shop")
    expect(render("aaaa", shop)).toBe("main")
    // Somebody else whose wallet has the same name
    expect(render("eeee")).toBe("Alice (Shop)")
  })
})
