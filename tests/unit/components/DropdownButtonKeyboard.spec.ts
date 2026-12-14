import { afterEach, describe, expect, it } from "vitest"
import { enableAutoUnmount, mount } from "@vue/test-utils"
import DropdownButton from "@/components/DropdownButton.vue"

enableAutoUnmount(afterEach)

function renderDropdown() {
  return mount(DropdownButton, {
    attachTo: document.body,
    props: {
      options: [
        { value: "daily", label: "Day(s)" },
        { value: "weekly", label: "Week(s)" },
      ],
      modelValue: "weekly",
    },
  })
}

describe("DropdownButton", () => {
  it("keeps the default trigger and closes on an outside click", async () => {
    const wrapper = renderDropdown()
    const button = wrapper.get("button.custom-button-modal")
    expect(button.text()).toBe("Week(s)")
    await button.trigger("click")
    expect(button.attributes("aria-expanded")).toBe("true")
    document.body.click()
    await wrapper.vm.$nextTick()
    expect(button.attributes("aria-expanded")).toBe("false")
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
  })

  it("navigates with arrows and returns focus on Escape or selection", async () => {
    const wrapper = renderDropdown()
    const button = wrapper.get("button")
    const items = wrapper.findAll(".dropdown-item")
    await button.trigger("keydown", { key: "ArrowDown" })
    expect(document.activeElement).toBe(items[0].element)
    await items[0].trigger("keydown", { key: "ArrowUp" })
    expect(document.activeElement).toBe(items[1].element)
    await items[1].trigger("keydown", { key: "Escape" })
    expect(document.activeElement).toBe(button.element)
    expect(button.attributes("aria-expanded")).toBe("false")
    expect(wrapper.emitted("update:modelValue")).toBeUndefined()
    await button.trigger("keydown", { key: "ArrowDown" })
    await items[0].trigger("keydown", { key: " " })
    expect(wrapper.emitted("update:modelValue")).toEqual([["daily"]])
    expect(document.activeElement).toBe(button.element)
  })
})
