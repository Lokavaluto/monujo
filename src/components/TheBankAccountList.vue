<template>
  <div class="accounts card custom-card custom-card-padding">
    <loading
      v-if="!activeVirtualAccounts.length"
      v-model:active="accountsLoading"
      :can-cancel="false"
      :is-full-page="false"
    />

    <div class="active" v-if="!accountsLoading || activeVirtualAccounts.length">
      <div class="account-actions is-pulled-right">
        <button
          v-if="totalAccountsLoaded > 0 && getCreatableBackends().length > 0"
          id="create-wallet"
          type="button"
          class="button is-default is-rounded"
          :title="$gettext('New Wallet')"
          :aria-label="$gettext('New Wallet')"
          @click="createImportWallet"
        >
          <span>{{ $gettext("New Wallet") }}</span>
          <span class="icon is-small" aria-hidden="true">
            <fa-icon icon="plus-circle" />
          </span>
        </button>
        <button
          type="button"
          @click="refreshBalance(), refreshTransactions()"
          :title="$gettext('Refresh balance and transaction list')"
          class="button is-default is-rounded refresh"
          :class="{
            'active-refresh-button':
              accountsLoading || isAccountsLoadingRetrying,
          }"
        >
          <span :class="{ hide: accountsLoading || isAccountsLoadingRetrying }">
            {{ $gettext("Refresh") }}
          </span>
          <span class="icon is-small">
            <fa-icon
              :class="{
                refreshing: accountsLoading || isAccountsLoadingRetrying,
              }"
              icon="sync"
            />
          </span>
        </button>
      </div>
      <div
        class="notification is-danger is-light"
        v-if="accountsLoadingErrors.length > 0"
      >
        <p class="mb-4">
          {{
            $gettext(
              "An unexpected issue occurred while loading your " +
                "wallet information. Sorry for the inconvenience."
            )
          }}
        </p>
        <p class="mb-4">
          {{
            $gettext(
              "You can try to refresh the page, if the issue " +
                "persists, you may want to contact your " +
                "administrator"
            )
          }}
        </p>
      </div>
      <div
        class="notification is-default notification-no-accounts"
        v-else-if="
          accountsLoadingErrors.length == 0 &&
          totalAccountsLoaded === 0 &&
          getCreatableBackends().length === 0
        "
      >
        {{ $gettext("You don't have any wallet yet.") }}
      </div>
      <div
        class="notification is-default notification-no-accounts"
        v-else-if="
          accountsLoadingErrors.length == 0 &&
          totalAccountsLoaded === 0 &&
          getCreatableBackends().length > 0
        "
      >
        <div class="no-wallet">
          {{ $gettext("You don't have any wallet yet.") }}
        </div>
        <div class="flex mt-3">
          <a
            @click="createImportWallet"
            class="button is-default is-rounded create-import-wallet-btn"
          >
            <span
              :class="{ hide: accountsLoading || isAccountsLoadingRetrying }"
            >
              <span v-if="!$config.disableImportWallet">{{
                $gettext("Create or import my wallet")
              }}</span>
              <span v-else>
                {{ $gettext("Create my wallet") }}
              </span>
            </span>
          </a>
        </div>
      </div>
      <div class="section-card" v-else-if="activeVirtualAccounts.length !== 0">
        <h2 class="custom-card-title title-card">
          {{ $gettext("your accounts") }}
        </h2>
        <BankAccountItem
          v-for="(a, index) in activeVirtualAccounts"
          :key="a?.id ?? index"
          class="mb-5"
          :class="{
            selected:
              a?.active && a?._obj?.internalId === account?._obj?.internalId,
          }"
          @accountSelected="$emit('accountSelected', a)"
          :isAccountSelected="
            a?.active && a._obj.internalId === account?._obj?.internalId
          "
          :account="a"
          :showSubAccounts="true"
          @refreshTransaction="refreshTransactions()"
          @refreshAccounts="refreshBalance"
        >
          <template v-slot:name>{{
            a.name ? a.name() : $gettext("Unavailable")
          }}</template>
        </BankAccountItem>
      </div>
    </div>

    <div class="inactive section-card" v-if="pendingVirtualAccounts.length > 0">
      <h2 class="custom-card-title">
        {{ $gettext("your pending accounts") }}
      </h2>
      <p>
        {{
          $gettext(
            "The accounts listed below have been subjected to " +
              "a creation request. Once the creation request is" +
              " approved, these accounts will become usable."
          )
        }}
      </p>
      <BankAccountItem
        v-for="account in pendingVirtualAccounts"
        :key="account.id"
        class="mb-5"
        :account="account"
      >
        <template v-slot:name>{{ account.name() }}</template>
      </BankAccountItem>
    </div>

    <FoldableSectionCard
      id="inactive-accounts"
      class="inactive"
      v-if="inactiveVirtualAccounts.length > 0"
      :isFolded="true"
      :title="$gettext('Inactive accounts')"
      :count="inactiveVirtualAccounts.length"
    >
      <p class="disabled-accounts-info">
        {{ $gettext("These accounts were disabled") }}
      </p>
      <BankAccountItem
        v-for="account in inactiveVirtualAccounts"
        :key="account.id"
        class="disabled-account"
        :account="account"
      >
        <template v-slot:name>{{ account.name() }}</template>
      </BankAccountItem>
    </FoldableSectionCard>

    <FoldableSectionCard
      id="disabled-accounts"
      class="inactive"
      v-if="pathologicalVirtualAccounts.length > 0"
      :isFolded="true"
      :title="$gettext('Disabled accounts')"
      :count="pathologicalVirtualAccounts.length"
    >
      <p class="disabled-accounts-info">
        {{
          $gettext(
            "The accounts listed below are disabled, if this is not expected please contact an administrator"
          )
        }}
      </p>
      <BankAccountItem
        v-for="account in pathologicalVirtualAccounts"
        :key="account.id"
        class="disabled-account"
        :account="account"
      >
        <template v-slot:name>{{ account.name() }}</template>
      </BankAccountItem>
    </FoldableSectionCard>
  </div>
</template>

<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import { mapGetters, mapState } from "vuex"
  import { UIError } from "@/exception"
  import BankAccountItem from "./BankAccountItem.vue"
  import FoldableSectionCard from "./FoldableSectionCard.vue"
  import Loading from "vue-loading-overlay"
  import "vue-loading-overlay/dist/css/index.css"
  import { mapModuleState } from "@/utils/vuex"
  import { showSpinnerMethod } from "@/utils/showSpinner"
  import applyDecorators from "@/utils/applyDecorators"

  let interval: any

  @Options({
    name: "TheBankAccountList",
    props: {
      loaded: Boolean,
      account: Object,
      refreshToggle: Boolean,
    },
    data() {
      return {
        isWalletUploading: false,
        isAccountsLoadingRetrying: false,
      }
    },
    components: {
      BankAccountItem,
      FoldableSectionCard,
      Loading,
    },
    mounted() {
      const accountsRefreshInterval = this.$config.accountsRefreshInterval || 90
      if (accountsRefreshInterval != -1) {
        if (interval) clearInterval(interval)

        interval = setInterval(() => {
          this.$store.dispatch("fetchAccounts")
        }, Math.max(10000, accountsRefreshInterval * 1000))
      }
    },
    unmounted() {
      if (interval) {
        clearInterval(interval)
        interval = null
      }
    },
    computed: {
      totalAccountsLoaded(): number {
        return this.$store.state.lokapi.virtualAccountTree.length
      },
      ...mapGetters([
        "activeVirtualAccounts",
        "pendingVirtualAccounts",
        "inactiveVirtualAccounts",
        "getBackends",
        "getCreatableBackends",
        "pathologicalVirtualAccounts",
      ]),
      ...mapModuleState("lokapi", ["accountsLoading", "accountsLoadingErrors"]),
    },
    watch: {
      async refreshToggle(newval, oldVal): Promise<void> {
        await this.refreshBalance(true)
      },
    },
    methods: {
      createImportWallet() {
        this.$router.push("/create-account")
      },
      async refreshBalance(retryUntilChange = false) {
        const balanceOrig = this.account?.bal
        const startTime = Date.now()
        let maxDuration = 0
        if (retryUntilChange) {
          maxDuration = 3000
        }
        this.isAccountsLoadingRetrying = true
        const checkBalance = async () => {
          try {
            await this.$lokapi.flushBackendCaches()
            await this.$store.dispatch("setBackends")
            await this.$store.dispatch("fetchAccounts")
          } catch (error) {
            this.$msg.error(
              this.$gettext("Failed to refresh account informations")
            )
            return
          }
          // The selection follows the wallet id: only wait here for the
          // expected balance change
          const account = this.activeVirtualAccounts.find(
            (a: any) => a?.active && a?.id === this.account?.id
          )
          const balance = account?.bal
          if (balanceOrig === balance) {
            if (Date.now() - startTime < maxDuration) {
              setTimeout(checkBalance, 200)
              return
            } else {
              if (retryUntilChange) {
                console.log(
                  `Expected balance change didn't happen in imparted ${
                    maxDuration / 1000
                  }s`
                )
              }
            }
          }
          this.isAccountsLoadingRetrying = false
        }
        await checkBalance()
      },
      async refreshTransactions() {
        this.$lokapi.flushBackendCaches()
        await this.$store.dispatch("fetchAccounts")
        this.$emit("refreshTransaction")
      },
    },
  })
  export default class TheBankAccountList extends Vue {}
</script>
<style lang="scss" scoped>
  @import "../assets/custom-variables.scss";

  .account-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    flex-wrap: wrap;
    max-width: 100%;
    gap: 0.5rem;
    margin-top: -1.2em;
    position: relative;
    z-index: 1;
  }
  .active-refresh-button {
    border-color: transparent;
    background-color: transparent;
    pointer-events: none;
    cursor: default;
  }
  .active-refresh-button .icon {
    color: $top-menu-link-color;
  }
  .create-import-wallet-btn {
    display: block;
    margin-left: auto;
    margin-right: auto;
    width: fit-content;
  }
  .no-wallet {
    width: 100%;
    margin: auto;
    justify-content: center;
    display: flex;
  }
  .account:not(.selected) :deep(.custom-inner-card) {
    opacity: 0.8;
    border: 1px #eee solid;
  }
  .disabled-accounts-info {
    font-style: italic;
  }
  // Space between the wallets only: the section ends at its last wallet.
  .disabled-account + .disabled-account {
    margin-top: 1.5rem;
  }
</style>
