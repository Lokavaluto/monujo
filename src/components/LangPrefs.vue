<template>
  <div class="main">
    <div class="lang-row mb-5">
      <div class="is-flex is-align-items-center">
        <div class="switch-centered">
          <label class="switch">
            <input
              type="checkbox"
              :checked="useCustomLanguage"
              @click="switchCustomLanguage"
              ref="langCheckbox"
            />
            <span class="slider round"></span>
          </label>
        </div>
        <div>{{ $gettext("Use custom language") }}</div>
      </div>
      <DropdownButton
        v-if="useCustomLanguage"
        v-model="userLanguage"
        class="lang-dropdown"
        :options="languageOptions"
        role="group"
        :aria-label="$gettext('Language settings')"
      />
    </div>
  </div>
</template>
<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import DropdownButton from "@/components/DropdownButton.vue"

  @Options({
    name: "LangPrefs",
    components: { DropdownButton },
    props: {
      prefsData: Object,
    },
    data() {
      return {
        useCustomLanguage: false,
        userLanguage: null,
      }
    },
    async mounted() {
      this.userLanguage = (await this.$localSettings.load())?.language

      if (this.userLanguage) {
        this.useCustomLanguage = true
      }
      this.userLanguage = this.userLanguage || this.$language.current
    },
    computed: {
      languageOptions(): { value: string; label: string }[] {
        return Object.entries(this.$language.available).map(
          ([value, label]) => ({ value, label: label as string })
        )
      },
    },
    watch: {
      userLanguage: function (): void {
        this.setCustomLanguage(this.userLanguage)
      },
    },
    methods: {
      setUseCustomLanguage(value: boolean) {
        this.setCustomLanguage(value ? this.userLanguage : null)
        this.useCustomLanguage = value
        // XXXvlab: nextTick didn't work.
        setTimeout(() => {
          this.$refs.langCheckbox.checked = value
        }, 0)
      },
      switchCustomLanguage(e: MouseEvent) {
        e.preventDefault()
        this.setUseCustomLanguage(!this.useCustomLanguage)
      },
      async setCustomLanguage(l: string) {
        const settings = (await this.$localSettings.load()) || {}
        if (settings.language != l) {
          settings.language = l
          if (!l || this.useCustomLanguage) {
            await this.$localSettings.save(settings)
            await this.$store.dispatch("switchLocale", l)
          }
        }
      },
    },
  })
  export default class LangPrefs extends Vue {}
</script>
<style lang="scss" scoped>
  @import "@/assets/custom-variables";
  @import "@/assets/switch-prefs";

  .switch-centered {
    padding-right: 7px;
  }

  // The switch and the language share one line; the line is as tall as
  // the language button so that nothing moves when the button appears.
  // On a screen too narrow for both, the button goes below.
  .lang-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 3rem;
    min-height: 2.5em;
  }

  // Open the list under the button, from its left edge, as a select would.
  .lang-dropdown :deep(.dropdown-menu) {
    left: 0;
    right: auto;
    min-width: 100% !important;
  }
</style>
