import { beforeEach, describe, expect, it, vi } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import RecipientSelector from "../../../src/components/RecipientSelector.vue"

vi.mock("@/utils/vuex", () => ({
  mapModuleState: () => ({ userProfile: () => ({ id: 7 }) }),
}))
vi.mock("@/utils/showSpinner", () => ({
  showSpinnerMethod: () => (fn: unknown) => fn,
}))
vi.mock("@/utils/debounce", () => ({ debounceMethod: (fn: unknown) => fn }))

/**
 * The wallets of the user in one currency. The first one, without a name,
 * is the wallet paying; the last one is not active. With ``single``, the
 * user has that first wallet only.
 */
function makeWallets(single = false) {
  const backend: { userAccounts: Record<string, unknown> } = {
    userAccounts: {},
  }
  const make = (address: string, label?: string, active = true) => {
    const wallet = {
      internalId: `comchain:${address}`,
      ident: address,
      label,
      active,
      parent: backend,
    }
    backend.userAccounts[wallet.internalId] = wallet
    return wallet
  }
  const main = make("aaaa")
  if (single) return { main }
  return {
    main,
    shop: make("bbbb", "Shop"),
    savings: make("cccc", "Savings"),
    closed: make("dddd", "Closed", false),
  }
}

/** The wallet at ``address`` as the recipient lookup returns it. */
function makeRecipient(address: string, isAllowed = true) {
  return {
    name: "Alice",
    userAccountInternalId: `comchain:${address}`,
    isTransferAllowedByAdministrativeBackend: vi.fn(async () => isAllowed),
  }
}

async function mountSelector(
  options: {
    // The user has no other wallet than the one paying
    singleWallet?: boolean
    recipient?: ReturnType<typeof makeRecipient>
    qrCode?: Record<string, unknown>
    props?: Record<string, unknown>
    // The other people's wallets the search finds
    found?: { name: string; is_favorite: boolean }[]
  } = {}
) {
  const wallets = makeWallets(options.singleWallet)
  const recipient = options.recipient || makeRecipient("bbbb")
  const currency = {
    searchRecipients: async function* () {
      // Nobody else to pay, unless told
      yield* options.found || []
    },
    searchRecipientByUri: vi.fn(async (_uri: unknown) => recipient),
  }
  const msg = { error: vi.fn() }
  const wrapper = mount(RecipientSelector, {
    props: { currency, account: wallets.main, ...(options.props || {}) },
    global: {
      stubs: {
        RecipientItem: {
          props: ["recipient"],
          template: "<div class='recipient-row'>{{ recipient.name }}</div>",
        },
        Loading: true,
        "fa-icon": true,
      },
      mocks: {
        $gettext: (message: string, params: Record<string, string> = {}) =>
          message.replace(/%{\s*(\w+)\s*}/g, (_, key) => params[key]),
        $msg: msg,
        $qrCode: {
          isPermissionGranted: vi.fn(async () => true),
          prepare: vi.fn(async () => undefined),
          stopScan: vi.fn(),
          read: vi.fn(async () => ({
            hasContent: true,
            content: JSON.stringify(options.qrCode || {}),
          })),
        },
        $store: { getters: { activeVirtualAccounts: [] } },
      },
    },
  })
  // The list starts loading once the component is displayed
  await new Promise((resolve) => setTimeout(resolve))
  await flushPromises()
  const ownWalletNames = () =>
    wrapper.findAll(".own-wallet-name").map((name) => name.text())
  /** The titled groups of the list, from top to bottom. */
  const sections = () =>
    wrapper
      .findAll(".own-wallets, .recipient-section")
      .map((section) => [
        section.find(".recipient-section-title").exists()
          ? section.get(".recipient-section-title").text()
          : "",
        section
          .findAll(".own-wallet-name, .recipient-row")
          .map((row) => row.text()),
      ])
  const selected = () =>
    (wrapper.emitted("clickRecipient") || []).map(([config]) => config)
  return {
    wrapper,
    wallets,
    recipient,
    currency,
    msg,
    ownWalletNames,
    sections,
    selected,
  }
}

describe("RecipientSelector", () => {
  beforeEach(() => {
    // The component logs its list each time it is computed
    vi.spyOn(console, "log").mockImplementation(() => undefined)
  })

  describe("the user's other wallets", () => {
    it("are offered to pay them", async () => {
      const { wrapper, ownWalletNames } = await mountSelector()

      // Neither the wallet paying nor a wallet that is not active
      expect(ownWalletNames()).toEqual(["Shop", "Savings"])
      expect(wrapper.get(".own-wallets-title").text()).toBe("My wallets")
    })

    it("are not shown to a person with a single wallet", async () => {
      const { wrapper } = await mountSelector({ singleWallet: true })

      expect(wrapper.find(".own-wallets").exists()).toBe(false)
    })

    it("are not offered to choose who pays a payment request", async () => {
      const { wrapper } = await mountSelector({
        props: { purpose: "paymentRequest" },
      })

      expect(wrapper.find(".own-wallets").exists()).toBe(false)
    })

    it("follow the text typed like the other recipients", async () => {
      const { wrapper, ownWalletNames } = await mountSelector()

      await wrapper.get("input").setValue("sav")
      expect(ownWalletNames()).toEqual(["Savings"])

      await wrapper.get("input").setValue("Bob")
      expect(wrapper.find(".own-wallets").exists()).toBe(false)
    })

    it("are selected once the server allows the transfer", async () => {
      const { wrapper, currency, recipient, selected, msg } =
        await mountSelector()

      await wrapper.findAll(".own-wallet")[0].trigger("click")
      await flushPromises()

      // Looked up like a wallet whose QR code was scanned
      expect(currency.searchRecipientByUri).toHaveBeenCalledWith({
        rp: 7,
        rpb: "comchain:bbbb",
      })
      expect(
        recipient.isTransferAllowedByAdministrativeBackend
      ).toHaveBeenCalledOnce()
      expect(selected()).toEqual([{ recipient }])
      expect(msg.error).not.toHaveBeenCalled()
    })

    it("are refused when a rule forbids the transfer", async () => {
      const { wrapper, selected, msg } = await mountSelector({
        recipient: makeRecipient("bbbb", false),
      })

      await wrapper.findAll(".own-wallet")[0].trigger("click")
      await flushPromises()

      expect(selected()).toEqual([])
      expect(msg.error).toHaveBeenCalledWith(
        "This wallet is not allowed to send money to your wallet Shop"
      )
    })
  })

  describe("titles of the list", () => {
    const bob = { name: "Bob", is_favorite: true }
    const carol = { name: "Carol", is_favorite: false }
    const dan = { name: "Dan", is_favorite: true }

    it("gathers the favorite wallets under their title, before the others", async () => {
      const { sections } = await mountSelector({
        singleWallet: true,
        found: [bob, carol, dan],
      })

      expect(sections()).toEqual([
        ["Favorites", ["Bob", "Dan"]],
        ["Other recipients", ["Carol"]],
      ])
    })

    it("comes after the user's own wallets", async () => {
      const { sections } = await mountSelector({ found: [bob, carol] })

      expect(sections()).toEqual([
        ["My wallets", ["Shop", "Savings"]],
        ["Favorites", ["Bob"]],
        ["Other recipients", ["Carol"]],
      ])
    })

    it("titles the favorites listed alone", async () => {
      const { sections } = await mountSelector({
        singleWallet: true,
        found: [bob, dan],
      })

      expect(sections()).toEqual([["Favorites", ["Bob", "Dan"]]])
    })

    it("leaves a plain search result without a title", async () => {
      const { sections } = await mountSelector({
        singleWallet: true,
        found: [carol],
      })

      expect(sections()).toEqual([["", ["Carol"]]])
    })

    it("titles the others below the user's own wallets", async () => {
      const { sections } = await mountSelector({ found: [carol] })

      expect(sections()).toEqual([
        ["My wallets", ["Shop", "Savings"]],
        ["Other recipients", ["Carol"]],
      ])
    })

    it("moves a wallet when it becomes a favorite", async () => {
      const { wrapper, sections } = await mountSelector({
        singleWallet: true,
        found: [bob, { ...carol }],
      })
      const listed = (wrapper.vm as any).recipientBatchLoader.elements.value

      listed[1].is_favorite = true
      await wrapper.vm.$nextTick()

      expect(sections()).toEqual([["Favorites", ["Bob", "Carol"]]])
    })
  })

  describe("QR code of a wallet of the user", () => {
    const scan = async (mounted: Awaited<ReturnType<typeof mountSelector>>) => {
      await mounted.wrapper.get(".icon.is-small:not(.is-left)").trigger("click")
      await flushPromises()
    }

    it("selects another wallet of the user", async () => {
      const mounted = await mountSelector({
        qrCode: { rp: 7, rpb: "comchain:bbbb" },
      })
      await scan(mounted)

      expect(mounted.currency.searchRecipientByUri).toHaveBeenCalledWith({
        rp: 7,
        rpb: "comchain:bbbb",
      })
      expect(mounted.selected()).toMatchObject([
        { recipient: mounted.recipient },
      ])
      expect(mounted.msg.error).not.toHaveBeenCalled()
    })

    it("explains a refusal by a rule with the name of the wallet", async () => {
      const mounted = await mountSelector({
        recipient: makeRecipient("cccc", false),
        qrCode: { rp: 7, rpb: "comchain:cccc" },
      })
      await scan(mounted)

      expect(mounted.selected()).toEqual([])
      expect(mounted.msg.error).toHaveBeenCalledWith(
        "This wallet is not allowed to send money to your wallet Savings"
      )
    })

    it("never selects the wallet paying", async () => {
      const recipient = makeRecipient("aaaa")
      const mounted = await mountSelector({
        recipient,
        qrCode: { rp: 7, rpb: "comchain:aaaa" },
      })
      await scan(mounted)

      expect(mounted.selected()).toEqual([])
      expect(
        recipient.isTransferAllowedByAdministrativeBackend
      ).not.toHaveBeenCalled()
      expect(mounted.msg.error).toHaveBeenCalledWith(
        "You can not transfer money to the wallet you are paying from"
      )
    })

    it("keeps naming somebody else in a refusal", async () => {
      const mounted = await mountSelector({
        recipient: makeRecipient("eeee", false),
        qrCode: { rp: 8, rpb: "comchain:eeee" },
      })
      await scan(mounted)

      expect(mounted.selected()).toEqual([])
      expect(mounted.msg.error).toHaveBeenCalledWith(
        "You are not allowed to send money to Alice"
      )
    })
  })
})
