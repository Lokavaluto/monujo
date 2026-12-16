<template>
  <DropdownButton
    class="nav-language"
    :button-label="`${$gettext('Language settings')} · ${$language.available[$language.current]}`"
    :options="languageOptions"
    :model-value="$language.current"
    :aria-busy="switching"
    @update:model-value="changeLanguage"
  >
    <template #trigger="{ open }">
      <fa-icon icon="globe" aria-hidden="true" />
      {{ $language.current.split(/[-_]/)[0].toUpperCase() }}
      <fa-icon :icon="open ? 'angle-up' : 'angle-down'" aria-hidden="true" />
    </template>
    <template #option="{ option }">
      <span :lang="option.value">{{ option.label }}</span>
      <fa-icon
        :class="{ 'is-invisible': option.value !== $language.current }"
        icon="check"
        aria-hidden="true"
      />
    </template>
  </DropdownButton>
</template>

<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import DropdownButton from "@/components/DropdownButton.vue"

  @Options({
    name: "NavLanguage",
    components: { DropdownButton },
    data() {
      return { switching: false }
    },
    computed: {
      languageOptions() {
        return Object.entries(this.$language.available).map(
          ([value, label]) => ({ value, label })
        )
      },
    },
    methods: {
      async changeLanguage(language: string) {
        if (this.switching || language === this.$language.current) return
        this.switching = true
        try {
          await this.$store.dispatch("switchLocale", language)
          const settings = await this.$localSettings.load()
          await this.$localSettings.save({ ...settings, language })
        } finally {
          this.switching = false
        }
      },
    },
  })
  export default class NavLanguage extends Vue {}
</script>

<style lang="scss" scoped>
  @import "@/assets/custom-variables";

  .nav-language {
    margin-right: 0;

    :deep(.dropdown-trigger) {
      height: 100%;
    }

    :deep(button) {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      height: 100%;
      padding: 0 0.8rem;
      border: 0;
      background: transparent;
      color: $top-menu-link-color;
      font: inherit;
      font-weight: 500;
      cursor: pointer;

      &:hover {
        color: $top-menu-link-hover-color;
        background: $top-menu-link-hover-background-color-bg;
      }

      &:focus-visible {
        outline: 2px solid currentColor;
        outline-offset: -3px;
      }
    }

    :deep(.dropdown-menu) {
      width: max-content;
      max-width: calc(100vw - 5rem);
      right: 0;
      left: auto;
    }

    :deep(.dropdown-item) {
      align-items: center;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.75rem 1rem;
      white-space: normal;
      overflow-wrap: anywhere;
    }
  }
</style>
