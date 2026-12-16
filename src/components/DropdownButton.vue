<template>
  <div
    class="dropdown transaction-download-dropdown"
    :class="{
      'is-active': isDropdownOpen,
    }"
    ref="dropdown"
    @keydown.esc="closeDropdown"
    @keydown.down.prevent="moveFocus(1)"
    @keydown.up.prevent="moveFocus(-1)"
    @focusout="onFocusOut"
  >
    <div class="dropdown-trigger">
      <button
        ref="trigger"
        type="button"
        :class="{
          'button custom-button-modal has-text-weight-medium transaction-list-download':
            !$slots.trigger,
        }"
        :style="buttonStyle"
        :disabled="disabled"
        :aria-label="buttonLabel"
        aria-haspopup="true"
        :aria-controls="dropdownMenuId"
        :aria-expanded="isDropdownOpen"
        @click.stop="toggleDropdown"
      >
        <slot name="trigger" :open="isDropdownOpen">
          <span
            v-if="selectedOption?.image || selectedOption?.icon"
            class="option-icon"
          >
            <img
              v-if="selectedOption.image"
              :src="selectedOption.image"
              alt=""
            />
            <fa-icon v-else :icon="selectedOption.icon" />
          </span>
          <span class="custom-card-related label-text">
            {{ displayLabel }}
          </span>
          <span v-if="!disabled" class="icon caret">
            <fa-icon icon="fa-angle-down" class="fa-lg" />
          </span>
        </slot>
      </button>
    </div>
    <div class="dropdown-menu" :id="dropdownMenuId" role="menu">
      <div class="dropdown-content">
        <a
          v-for="option in normalizedOptions"
          :key="option.value"
          href="#"
          class="dropdown-item"
          role="menuitemradio"
          :aria-checked="option.value === modelValue"
          @keydown.space.prevent="onSelect(option)"
          @click.prevent="onSelect(option)"
        >
          <slot name="option" :option="option">
            <span v-if="hasIcons" class="option-icon">
              <img v-if="option.image" :src="option.image" alt="" />
              <fa-icon v-else-if="option.icon" :icon="option.icon" />
            </span>
            {{ option.label }}
          </slot>
        </a>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
  import { Options, Vue } from "vue-class-component"
  import { PropType } from "vue"

  type DropdownOption = {
    value: string
    label: string
    // An image URL takes precedence over a Font Awesome icon name.
    icon?: string
    image?: string
  }

  @Options({
    name: "DropdownButton",
    props: {
      options: Array as PropType<DropdownOption[]>,
      label: String,
      buttonLabel: String,
      customWidth: String,
      modelValue: String,
      disabled: Boolean,
    },
    emits: ["update:modelValue"],
    data() {
      return {
        isDropdownOpen: false,
        dropdownMenuId: `dropdown-menu-${Math.random()
          .toString(36)
          .slice(2, 9)}`,
      }
    },
    mounted() {
      document.addEventListener("click", this.handleOutsideClick)
    },
    beforeUnmount() {
      document.removeEventListener("click", this.handleOutsideClick)
    },
    computed: {
      normalizedOptions(this: { options: DropdownOption[] }): DropdownOption[] {
        return this.options.map((option) => ({
          ...option,
          value: option.value || option.label,
        }))
      },
      selectedOption(this: {
        normalizedOptions: DropdownOption[]
        modelValue: string
      }): DropdownOption | undefined {
        return this.normalizedOptions.find(
          (option) => option.value === this.modelValue
        )
      },
      displayLabel(): string {
        return this.selectedOption?.label || this.label
      },
      // As soon as one option has a picture, every row keeps its place so
      // that the labels stay aligned.
      hasIcons(this: { normalizedOptions: DropdownOption[] }): boolean {
        return this.normalizedOptions.some(
          (option) => option.image || option.icon
        )
      },
      buttonStyle(): Record<string, string> {
        return this.customWidth ? { width: this.customWidth } : {}
      },
    },
    methods: {
      closeDropdown() {
        if (!this.isDropdownOpen) return
        this.isDropdownOpen = false
        this.$refs.trigger.focus()
      },
      onFocusOut(event: FocusEvent) {
        if (event.relatedTarget && !this.$el.contains(event.relatedTarget)) {
          this.isDropdownOpen = false
        }
      },
      async moveFocus(direction: number) {
        if (this.disabled) return
        this.isDropdownOpen = true
        await this.$nextTick()
        const items = Array.from(
          this.$el.querySelectorAll(".dropdown-item")
        ) as HTMLElement[]
        const current = items.indexOf(document.activeElement as HTMLElement)
        const start = direction > 0 ? 0 : items.length - 1
        const next = (current + direction + items.length) % items.length
        items[current === -1 ? start : next]?.focus()
      },
      toggleDropdown() {
        if (this.disabled) return
        this.isDropdownOpen = !this.isDropdownOpen
      },
      handleOutsideClick(event: MouseEvent) {
        const dropdown = this.$refs.dropdown as HTMLElement | undefined
        if (
          this.isDropdownOpen &&
          dropdown &&
          event.target instanceof Node &&
          !dropdown.contains(event.target)
        ) {
          this.toggleDropdown()
        }
      },
      onSelect(option: DropdownOption) {
        this.closeDropdown()
        this.$emit("update:modelValue", option.value)
      },
    },
  })
  export default class DropdownButton extends Vue {}
</script>

<style lang="scss" scoped>
  @import "@/assets/custom-variables";

  .transaction-download-dropdown {
    display: inline-block;
    position: relative;
    max-width: 100%;

    .transaction-list-download {
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      width: 100%;
      text-align: left;
      padding-left: 1rem;
      padding-right: 1rem;
      gap: 0.75rem;
      color: $modal-btn-text-color;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .label-text {
      flex: 1 1 auto;
      color: inherit;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-transform: none;
    }

    .caret {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      color: inherit;
    }

    .option-icon {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 1.5rem;
      color: inherit;

      img {
        display: block;
        max-width: 100%;
        height: 1rem;
        object-fit: contain;
        border-radius: 2px;
      }
    }

    .dropdown-item .option-icon {
      margin-right: 0.75rem;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      text-align: left;
      justify-content: flex-start;
      font-size: 0.9rem;
      color: #ffffff;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      width: 100%;
    }

    .dropdown-content {
      width: 100%;
      border-radius: 0.7em;
      background: $color-2;
      box-shadow: 0 8px 16px rgba(0, 0, 0, 0.15);
      overflow: hidden;
    }

    .dropdown-menu {
      min-width: 100%;
      width: auto;
    }

    .dropdown-item:hover,
    .dropdown-item:focus-visible {
      background-color: color-mix(in srgb, $color-2 90%, #000000);
    }

    .button.custom-button-modal {
      padding-right: 1em;
      padding-left: 1em;
    }
  }
</style>
