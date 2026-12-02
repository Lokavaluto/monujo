<template>
  <div class="is-flex is-justify-content-flex-start" v-if="recipient">
    <!-- The user's own wallets are offered without being favorites -->
    <div
      v-if="ownWalletTitle"
      class="mr-2 is-align-items-center is-flex recipient-icon"
    >
      <span class="icon">
        <fa-icon icon="wallet" />
      </span>
    </div>
    <div
      v-else
      class="mr-2 is-clickable is-align-items-center is-flex recipient-icon"
      :class="[recipient.is_favorite ? 'is-active' : '']"
      @click="toggleFavorite()"
      id="toggle-fav"
    >
      <span class="icon">
        <fa-icon
          :class="!recipient.is_favorite ? 'has-text-grey-light' : ''"
          :icon="recipient.is_favorite ? 'fa fa-star' : 'far fa-star'"
        />
      </span>
    </div>
    <div class="recipient-name is-size-5" @click="$emit('select', recipient)">
      {{ ownWalletTitle || recipient.name }}
      <Badge
        v-if="$config.disableBadges !== true"
        :object="recipient"
        :refreshToggle="refreshToggle"
      />

      <div v-if="walletLabel && !ownWalletTitle" class="wallet-label is-size-6">
        {{ walletLabel }}
      </div>
      <div v-if="recipient.markBackend" class="is-size-6 has-text-grey-light">
        {{ `${recipient.backendId}` }}
      </div>
    </div>
  </div>
</template>

<script lang="ts">
  import { Options, Vue } from "vue-class-component"

  import Badge from "@/components/Badge.vue"
  import { getRecipientWalletName } from "@/utils/account"

  import { showSpinnerMethod, replaceWithLoader } from "@/utils/showSpinner"
  import { debounceMethod } from "@/utils/debounce"
  import applyDecorators from "@/utils/applyDecorators"
  import { UIError } from "@/exception"

  @Options({
    name: "RecipientItem",
    components: {
      Badge,
    },
    props: {
      recipient: Object,
      refreshToggle: Boolean,
      // Set when the recipient is another wallet of the user: the row
      // then reads "My wallet Shop" instead of the user's own name
      ownWalletTitle: {
        type: String,
        default: "",
      },
    },
    computed: {
      walletLabel(): string {
        return getRecipientWalletName(this.recipient, this.$gettext)
      },
    },
    methods: {
      toggleFavorite: applyDecorators(
        [
          debounceMethod,
          showSpinnerMethod(function (this: any) {
            return replaceWithLoader.apply(this, [
              "#toggle-fav",
              "1.2em",
              5,
              true,
            ])
          }),
        ],
        async function (this: any): Promise<void> {
          try {
            await this.recipient.toggleFavorite()
          } catch (err: any) {
            throw new UIError(
              this.$gettext(
                "An unexpected issue occurred while switching this recipient favorite status"
              ),
              err
            )
          }
        }
      ),
    },
  })
  export default class RecipientItem extends Vue {}
</script>
<style lang="scss" scoped>
  .recipient-name {
    width: 100%;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  div.badges {
    font-size: 1.2em;
  }
  .recipient-icon {
    position: relative;

    &.is-active span {
      color: #ffb800;
    }
  }
</style>
