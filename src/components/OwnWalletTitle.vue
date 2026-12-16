<template>
  <span class="own-wallet-title"
    >{{ prefix }} <span class="own-wallet-title-name">{{ name }}</span></span
  >
</template>

<script lang="ts">
  import { Options, Vue } from "vue-class-component"

  import { getUserAccountWalletName } from "@/utils/account"

  /**
   * How a wallet of the user is named in a modal when it is the other
   * party of a payment, as in "My wallet: Shop". The name of the wallet
   * is in bold whatever the weight of the text around, to tell it from
   * the words before it.
   */
  @Options({
    name: "OwnWalletTitle",
    props: {
      // The wallet of the user to name
      wallet: Object,
    },
    computed: {
      prefix(): string {
        return this.$gettext("My wallet:")
      },
      name(): string {
        return getUserAccountWalletName(this.wallet, this.$gettext)
      },
    },
  })
  export default class OwnWalletTitle extends Vue {}
</script>
<style lang="scss" scoped>
  .own-wallet-title {
    font-weight: normal;
  }
  .own-wallet-title-name {
    font-weight: bold;
  }
</style>
