<template>
  <div
    class="account"
    :class="{
      active: account.active && account.isActiveAccount,
      selectable,
      selected: selectable && isAccountSelected,
      'type-barter': account.isBarter || account._obj?.isBarter,
    }"
    @click="
      selectable && !isAccountSelected && $emit('accountSelected', account)
    "
  >
    <div class="custom-inner-card card py-2 is-flex">
      <div class="is-flex-grow-1 account-title">
        <button
          v-if="selectable"
          type="button"
          class="wallet-name"
          :aria-pressed="isAccountSelected"
          :aria-expanded="hasSubAccounts ? isAccountSelected : undefined"
        >
          <slot name="name" />
        </button>
        <slot v-else name="name" />
        <Badge
          v-if="!$config.disableBadges && !isSub && !isTemporarilyUnavailable"
          :object="account"
          :refreshToggle="refreshBadge"
        />
        <div v-if="isTemporarilyUnavailable" class="account-backend error-msg">
          {{ $gettext("Temporarily unavailable - please refresh") }}
        </div>
        <div v-if="isMultiCurrency && !isSub" class="account-backend">
          {{ account?.backend }}
        </div>
      </div>

      <div class="barter-limits" v-if="account.isBarter">
        <div class="max">
          {{
            barterLimits?.max
              ? numericFormat(parseFloat(barterLimits.max))
              : numericPlaceholder(1000)
          }}
        </div>
        <div class="min">
          {{
            barterLimits?.min
              ? numericFormat(parseFloat(barterLimits.min))
              : numericPlaceholder(-1000)
          }}
        </div>
      </div>
      <div class="is-align-items-center is-flex bal">
        <span
          class="account-bal"
          v-if="
            showInactiveAccountBalance || (account?.active && isActiveAccount)
          "
        >
          {{ numericFormat(parseFloat(account?.bal)) }}
        </span>
        <span class="account-bal inactive" v-else>{{
          numericPlaceholder(10000000)
        }}</span>
        <span class="account-curr ml-1">{{ account?.curr || "--" }}</span>
        <!-- Keep the menu's space so that the balance never shifts on selection. -->
        <span
          v-if="!disableDropDown && showSubAccounts && !isSub"
          :class="{ hide: !isAccountSelected }"
        >
          <DropdownMenu
            :object="account"
            :compact="selectable"
            @refreshTransaction="refreshTransaction"
            @refreshAccounts="refreshAccounts"
          />
        </span>
      </div>
    </div>
    <div
      v-if="hasSubAccounts"
      class="wallet-details"
      :inert="selectable && !isAccountSelected ? '' : null"
    >
      <div class="sub-accounts">
        <BankAccountItem
          v-for="account in account.subAccounts"
          :key="account.id"
          :isSub="true"
          class="mt-4 subaccount"
          :account="account"
          :showInactiveAccountBalance="showInactiveAccountBalance"
          :refreshToggle="refreshSub"
        >
          <template v-slot:name>{{ account.name() }}</template>
        </BankAccountItem>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
  import { mapGetters } from "vuex"
  import { Options, Vue } from "vue-class-component"
  import { mapModuleState } from "@/utils/vuex"
  import { UIError } from "../exception"
  import { e as LokapiExc } from "@lokavaluto/lokapi-browser"

  import DropdownMenu from "@/components/DropdownMenu.vue"
  import Badge from "@/components/Badge.vue"

  @Options({
    name: "BankAccountItem",
    components: {
      DropdownMenu,
      Badge,
    },
    props: {
      selectable: Boolean,
      isAccountSelected: Boolean,
      isSub: Boolean,
      account: Object,
      showSubAccounts: Boolean,
      disableDropDown: Boolean,
      showInactiveAccountBalance: Boolean,
      refreshToggle: Boolean,
    },
    data() {
      return {
        barterLimits: {},
        refreshBadge: false,
        refreshSub: false,
      }
    },
    computed: {
      hasSubAccounts() {
        return this.showSubAccounts && this.account?.subAccounts?.length > 0
      },
      isTemporarilyUnavailable() {
        return (
          this.account instanceof Array &&
          this.account.length == 1 &&
          this.account[0] instanceof LokapiExc.BackendUnavailableTransient
        )
      },
      isActiveAccount() {
        return this.account.isActiveAccount
      },
      ...mapModuleState("lokapi", ["isMultiCurrency"]),
      ...mapGetters(["numericFormat", "numericPlaceholder"]),
    },
    async mounted() {
      await this.fetchBarterLimits()
    },
    watch: {
      refreshToggle: async function () {
        this.refreshBadge = !this.refreshBadge
        this.refreshSub = !this.refreshSub
        await this.fetchBarterLimits()
      },
      account: async function () {
        await this.fetchBarterLimits()
      },
    },
    methods: {
      async fetchBarterLimits() {
        if (this.account.isBarter) {
          const o = this.account._obj
          let min, max
          try {
            ;[min, max] = await Promise.all([o.getLowLimit(), o.getHighLimit()])
          } catch (err) {
            console.error(
              "An unexpected server error occurred while fetching barter limits",
              err
            )
            return
          }
          this.barterLimits = { min, max }
        }
      },
      refreshTransaction() {
        this.$emit("refreshTransaction")
      },
      refreshAccounts(retryUntilChange: boolean) {
        this.$emit("refreshAccounts", retryUntilChange)
      },
    },
  })
  export default class BankAccountItem extends Vue {}
</script>
<style lang="scss" scoped>
  @import "../assets/custom-variables";
  .account {
    font-size: 1.2rem;

    &.selectable {
      cursor: pointer;
    }
  }
  .custom-inner-card {
    container-type: inline-size;
    container-name: card;
    padding-inline: 1.5rem;
    border-radius: 43px;
    background-color: $inner-card-background-color;
    border: 1px solid $inner-card-border-color;
  }

  @container card (max-width: 19rem) {
    .selectable div.barter-limits {
      padding-inline: 0.4em;
    }
  }
  @container card (max-width: 17rem) {
    .account-title,
    .bal {
      font-size: 1.1rem;
    }
  }
  @container card (max-width: 15rem) {
    .account div.barter-limits {
      font-size: 0.6em;
    }
    .account-title,
    .bal {
      font-size: 1rem;
    }
  }

  .sub-accounts {
    margin-left: 1.6em;
  }
  .selectable > .wallet-details {
    display: grid;
    grid-template-rows: 1fr;

    > .sub-accounts {
      min-height: 0;
      overflow: clip;
      overflow-clip-margin: 1rem;
    }

    &[inert] {
      grid-template-rows: 0fr;
      opacity: 0;
    }
  }
  .account-name,
  .account-bal,
  .account-curr {
    color: $inner-card-text-color;
  }
  .account-bal {
    color: $inner-card-label-text-color;
    background-color: $inner-card-label-background-color;
    border-radius: 20px;
    padding: 0 0.5em;
  }
  .type-barter .account-bal {
    background-color: $barter-bg-color;
  }
  .account-backend {
    color: $inner-card-text-color-backend;
    font-size: 0.8em;
    font-style: italic;
    overflow: hidden;
    text-overflow: ellipsis;
    opacity: 0.7;
  }
  .account:not(.subaccount):not(.active) {
    opacity: 0.6;
    .custom-inner-card {
      border: 2px #eee solid;
      box-shadow: none;
    }
  }

  .wallet-name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: middle;
    font: inherit;
    color: inherit;
    cursor: inherit;
    padding: 0;
    border: 0;
    background: none;
    text-align: left;
    outline-offset: -2px;
  }

  // The accent outlines every balance, but fills only the wallet itself.
  .selected {
    --inner-card-border-color: var(--wallet-selected-background, #{$color-2});

    > .custom-inner-card {
      background-color: var(--wallet-selected-background, $color-2);
      color: var(--wallet-selected-text, $btn-pay-text-color);
      .account-bal,
      .account-curr,
      .badge,
      .account-backend {
        color: inherit;
        background-color: transparent;
        opacity: 1;
      }
    }
  }

  .selectable .custom-inner-card {
    min-height: 3.6rem;
    padding-inline: clamp(0.75rem, 4vw, 1.25rem);
  }

  // On white surfaces, soften the shadow as well to keep the text legible.
  .selectable:not(.selected) > .custom-inner-card {
    opacity: 0.76;
    border-color: #eee;
    box-shadow: 0 0.2em 0.5em rgba(10, 10, 10, 0.06);
  }

  @media (prefers-reduced-motion: no-preference) {
    .selectable {
      > .wallet-details {
        transition: grid-template-rows 400ms cubic-bezier(0.4, 0, 0.2, 1),
          opacity 240ms 80ms;
        &[inert] {
          transition-delay: 0s;
        }
      }

      .custom-inner-card,
      .account-bal,
      .account-curr,
      .account-backend {
        transition: background-color 200ms, border-color 200ms, color 200ms,
          opacity 200ms, box-shadow 200ms;
      }
    }
  }
  .dropdown-item {
    font-size: inherit;
    -webkit-user-select: none; /* Chrome, Safari, Opera */
    -moz-user-select: none; /* Firefox */
    -ms-user-select: none; /* Internet Explorer/Edge */
    user-select: none; /* Standard syntax */
  }
  .error-msg {
    font-style: italic;
  }
  .account .account-title {
    text-wrap: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 1;
    min-width: 0;
  }
  .account div.pro-badge {
    vertical-align: top;
    margin-left: 0.5em;
    display: inline;
    border-radius: 1em;
    font-size: 0.6em;
    padding: 0em 0.5em;
    background-color: $color-2;
    color: white;
    font-weight: bold;
  }
  .account div.barter-limits {
    font-size: 0.7em;
    display: flex;
    flex-direction: column;
    min-width: 5em;
    padding: 0em 1em;
    margin: auto;

    > div {
      line-height: 1.1em;
      text-align: right;
    }
  }
</style>
