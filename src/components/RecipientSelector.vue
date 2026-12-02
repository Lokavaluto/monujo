<template>
  <div class="recipient-selector-container">
    <div class="search-area">
      <div
        class="
          mt-4
          is-flex is-justify-content-space-evenly is-align-items-center
          custom-search-bar
        "
      >
        <span class="search-bar-container">
          <p class="control has-icons-left custom-search-bar">
            <input
              v-model="recipientsSearchString"
              @input="
                (e) => {
                  ;(recipientsSearchString = e.target.value),
                    recipientsSearchString.length === 0 ||
                    recipientsSearchString.length >= 3
                      ? recipientBatchLoader.newGen(recipientsSearchString)
                      : null
                }
              "
              class="input"
              type="text"
              :placeholder="
                $gettext('Name, wallet name, email address or phone number')
              "
              ref="searchRecipient"
            />
            <span class="icon is-small is-left">
              <fa-icon icon="search" />
            </span>
          </p>
        </span>
        <span v-if="showQrCode" class="icon is-small" @click="startScan"
          ><fa-icon class="qrcode-icon" icon="qrcode" />
        </span>
      </div>
      <div class="container is-fluid custom-heavy-line-separator"></div>
    </div>
    <section
      class="modal-card-body"
      ref="recipientsContainer"
      @scroll="recipientBatchLoader.getNextElements"
    >
      <div
        class="
          custom-card
          is-flex-direction-column
          is-align-items-center
          is-justify-content-space-between
        "
      >
        <!-- A person can pay their other wallets: they are not in the
             search, which is for others -->
        <div v-if="ownWallets.length" class="own-wallets">
          <h2 class="recipient-section-title own-wallets-title is-size-6">
            {{ $gettext("My wallets") }}
          </h2>
          <div
            class="own-wallet is-clickable py-2 is-flex"
            :key="wallet.internalId"
            v-for="{ wallet, name } in ownWallets"
            @click="handleClickOwnWallet(wallet, name)"
          >
            <!-- Centered on the line of the name, like the favorite star -->
            <div class="mr-2 is-align-items-center is-flex">
              <span class="icon">
                <fa-icon icon="wallet" />
              </span>
            </div>
            <div class="own-wallet-name is-size-5">{{ name }}</div>
          </div>
        </div>
        <!-- The favorite wallets, then the others, each under its title -->
        <div
          class="recipient-section"
          :class="`recipient-section-${section.id}`"
          :key="section.id"
          v-for="section in recipientSections"
        >
          <h2 v-if="section.title" class="recipient-section-title is-size-6">
            {{ section.title }}
          </h2>
          <div
            class="is-clickable py-2"
            :key="index"
            v-for="(recipient, index) in section.recipients"
          >
            <RecipientItem
              :recipient="recipient"
              @mousedown.prevent="
                &quot;// on some android, input gets a change event&quot;
              "
              @select="handleClickRecipient(recipient)"
            />
          </div>
        </div>
        <loading
          v-if="recipientBatchLoader.isNewBatchLoading.value"
          v-model:active="recipientBatchLoader.isNewBatchLoading.value"
          :can-cancel="false"
          :is-full-page="false"
          :width="30"
          :height="30"
          class="loader-container"
        />
        <div
          v-if="
            recipientBatchLoader?.hasNoMoreElements.value &&
            ownCurrenciesRecipients.length === 0 &&
            ownWallets.length === 0
          "
          class="is-flex is-align-items-center is-justify-content-center"
        >
          {{ $gettext("No recipients found") }}
        </div>
      </div>
    </section>
  </div>
</template>
<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import { mapModuleState } from "@/utils/vuex"

  import "vue-loading-overlay/dist/css/index.css"
  import Loading from "vue-loading-overlay"
  import RecipientItem from "@/components/RecipientItem.vue"
  import { UIError } from "../exception"

  import UseBatchLoading from "@/services/UseBatchLoading"
  import applyDecorators from "@/utils/applyDecorators"
  import { showSpinnerMethod } from "@/utils/showSpinner"
  import { debounceMethod } from "@/utils/debounce"
  import {
    getPayableOwnWallets,
    getUserAccountWalletName,
  } from "@/utils/account"
  import { getOwnWalletOfRecipient } from "@/utils/recipient"

  @Options({
    name: "RecipientSelector",
    components: {
      RecipientItem,
      Loading,
    },
    props: {
      showAll: Boolean,
      currency: Object,
      // The wallet of the user that pays, for a transfer: the user's
      // other wallets are then offered
      account: Object,
      purpose: {
        type: String,
        default: "transfer",
      },
      showQrCode: {
        type: Boolean,
        default: true,
      },
    },
    data() {
      return {
        recipientsSearchString: "",
        base: null,
      }
    },
    created() {
      this.base = this.$lokapi
      // If currency is provided, limit the search for recipients
      // to this currency's backend
      if (this.currency) {
        this.base = this.currency
      }

      const searchRecipients = this.showAll
        ? this.base.searchAllRecipients
        : this.base.searchRecipients
      this.recipientBatchLoader = UseBatchLoading({
        genFactory: searchRecipients.bind(this.base),
        needMorePredicate: () => {
          const div = this.$refs.recipientsContainer
          if (!div) return false
          return div.scrollHeight - (div.scrollTop + div.offsetHeight) <= 50
        },
        onError: (e) => {
          this.$msg.error(
            this.$gettext(
              "An unexpected issue occured while downloading recipient list"
            )
          )
          console.error(e)
        },
      })
    },
    mounted() {
      this.setFocus("searchRecipient")
      this.recipientBatchLoader.newGen("")
      ;(this.$el as HTMLElement).focus()
    },
    computed: {
      ...mapModuleState("lokapi", ["userProfile"]),
      ownCurrenciesRecipients(): Array<any> {
        let currencyIds = this.$store.getters.activeVirtualAccounts.map(
          (a: any) => a.currencyId
        )
        console.log(
          "ownCurrenciesRecipients",
          this.recipientBatchLoader.elements
        )
        return this.recipientBatchLoader.elements.value.filter((p: any) => {
          return currencyIds.indexOf(p.backendId) > -1
        })
      },
      getRecipients(): Array<any> {
        const recipients = this.recipientBatchLoader.elements.value
        return recipients
      },
      /**
       * The recipients listed, the favorite wallets first under their
       * title. The others are titled only below another section: alone,
       * they are the plain result of the search.
       */
      recipientSections(): Array<{
        id: string
        title: string
        recipients: any[]
      }> {
        const recipients = this.getRecipients || []
        const favorites = recipients.filter((r: any) => r.is_favorite)
        const others = recipients.filter((r: any) => !r.is_favorite)
        const sections = []
        if (favorites.length) {
          sections.push({
            id: "favorites",
            title: this.$gettext("Favorites"),
            recipients: favorites,
          })
        }
        if (others.length) {
          sections.push({
            id: "others",
            title:
              favorites.length || this.ownWallets.length
                ? this.$gettext("Other recipients")
                : "",
            recipients: others,
          })
        }
        return sections
      },
      /**
       * The user's other wallets that the paying wallet may pay, with
       * their names; those matching the text typed, when there is one.
       */
      ownWallets(): Array<{ wallet: any; name: string }> {
        if (this.purpose !== "transfer") return []
        const search = this.recipientsSearchString.trim().toLowerCase()
        return getPayableOwnWallets(this.account)
          .map((wallet: any) => ({
            wallet,
            name: getUserAccountWalletName(wallet, this.$gettext),
          }))
          .filter(({ name }) => name.toLowerCase().includes(search))
      },
    },
    methods: {
      startScan: applyDecorators(
        [showSpinnerMethod(".modal-card-body")],
        async function (this: any) {
          const scanPermission = await this.$qrCode.isPermissionGranted()
          if (!scanPermission) {
            this.$qrCode.stopScan()
            return
          }

          // rajouter un try catch
          try {
            await this.$qrCode.prepare()
          } catch (err: any) {
            throw new UIError(
              this.$gettext("An error occured during the scan process"),
              err
            )
          }

          let result = null
          try {
            result = await this.$qrCode.read()
          } catch (err: any) {
            throw new UIError(
              this.$gettext("An error occured during the scan process"),
              err
            )
          }
          let resultData
          if (!result.hasContent) {
            this.$msg.error(this.$gettext("Unable to read QR code"))
            return
          }

          try {
            resultData = JSON.parse(result.content)
          } catch (err) {
            throw new UIError(
              this.$gettext("Invalid QR code content format"),
              err
            )
          }
          if (resultData.amount != null) {
            resultData.amount = parseFloat(resultData.amount).toFixed(2)
          }
          const { rp, rpb } = resultData
          if (
            this.purpose !== "transfer" &&
            (resultData.amount ||
              resultData.senderMemo ||
              resultData.recipientMemo)
          ) {
            this.$msg.error(
              this.$gettext(
                "This QR code is for a payment request, not a wallet identifier"
              )
            )
            return
          }
          let recipient
          try {
            recipient = await this.base.searchRecipientByUri({
              rp,
              rpb,
            })
          } catch (err) {
            this.$msg.error(
              this.$gettext("An error occured while searching recipient")
            )
            throw err
          }

          if (this.purpose === "transfer") {
            const ownWallet = getOwnWalletOfRecipient(recipient, this.account)
            if (ownWallet?.internalId === this.account?.internalId) {
              this.$msg.error(
                this.$gettext(
                  "You can not transfer money to the wallet you are paying from"
                )
              )
              return
            }
            const refusal = ownWallet
              ? this.getOwnWalletRefusal(
                  getUserAccountWalletName(ownWallet, this.$gettext)
                )
              : this.$gettext(
                  "You are not allowed to send money to %{ recipientName }",
                  { recipientName: recipient.name }
                )
            if (!(await this.isTransferAllowed(recipient, refusal))) return
          }
          this.$emit("clickRecipient", {
            recipient,
            amount: resultData.amount,
            senderMemo: resultData.senderMemo,
            recipientMemo: resultData.recipientMemo,
          })
        }
      ),

      handleClickRecipient(recipient: any): void {
        this.$emit("clickRecipient", {
          recipient,
        })
      },

      /**
       * Select the user's wallet ``wallet`` as recipient. It is looked up
       * and checked like a wallet whose QR code was scanned, so that the
       * same rules apply.
       */
      handleClickOwnWallet: applyDecorators(
        [debounceMethod, showSpinnerMethod(".modal-card-body")],
        async function (this: any, wallet: any, name: string): Promise<void> {
          let recipient
          try {
            recipient = await this.base.searchRecipientByUri({
              rp: this.userProfile.id,
              rpb: wallet.internalId,
            })
          } catch (err) {
            this.$msg.error(
              this.$gettext("An error occured while searching recipient")
            )
            throw err
          }
          if (
            !(await this.isTransferAllowed(
              recipient,
              this.getOwnWalletRefusal(name)
            ))
          ) {
            return
          }
          this.$emit("clickRecipient", { recipient })
        }
      ),

      getOwnWalletRefusal(name: string): string {
        return this.$gettext(
          "This wallet is not allowed to send money to your wallet %{ name }",
          { name }
        )
      },

      /**
       * Ask the administrative backend whether the paying wallet may pay
       * ``recipient``. A refusal is explained to the user with ``refusal``.
       */
      async isTransferAllowed(
        recipient: any,
        refusal: string
      ): Promise<boolean> {
        let isTransactionAllowed = null
        try {
          isTransactionAllowed =
            await recipient.isTransferAllowedByAdministrativeBackend()
        } catch (err) {
          this.$msg.error(
            this.$gettext(
              "An unexpected error occured while verifying transaction authorizations."
            )
          )
          console.log(
            "Exception while verifying transaction authorizations:",
            err
          )
          return false
        }
        if (!isTransactionAllowed) {
          this.$msg.error(refusal)
          return false
        }
        return true
      },

      setFocus(refLabel: string) {
        this.$nextTick(() => {
          if (!this.$refs[refLabel]) return
          const ref = this.$refs[refLabel]
          ref.focus()
          ref.select()
        })
      },
    },
  })
  export default class RecipientSelector extends Vue {}
</script>
<style lang="scss" scoped>
  @import "@/assets/custom-variables";
  .recipient-selector-container {
    background: #f0faf9;
  }
  .search-area {
    background: #f0faf9;
  }
  .modal-card-body {
    min-height: 120px;
    max-height: 30em;
  }
  .loader-container {
    position: relative;
    height: 80px;
  }
  .own-wallets,
  .recipient-section {
    width: 100%;
  }
  .own-wallets,
  .recipient-section:not(:last-of-type) {
    margin-bottom: 0.5em;
    padding-bottom: 0.5em;
    border-bottom: 1px solid #e8e8e8;
  }
  .recipient-section-title {
    font-weight: 500;
    color: #7a7a7a;
  }
  .own-wallet-name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .custom-search-bar {
    margin: auto;
  }
  .search-bar-container {
    width: 75%;
  }
  .custom-search-bar input {
    background: #ffffff;
    border: 1px solid #e8e8e8;
    border-radius: 24px;
    width: 100% !important;
  }
</style>
