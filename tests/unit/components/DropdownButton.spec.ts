import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import DropdownButton from "@/components/DropdownButton.vue"

function renderDropdown(
  options: { value: string; label: string; icon?: string; image?: string }[],
  modelValue: string
) {
  const wrapper = mount(DropdownButton, { props: { options, modelValue } })
  const button = wrapper.get("button")
  const items = wrapper.findAll(".dropdown-item")
  return { wrapper, button, items }
}

describe("DropdownButton", () => {
  it("shows the labels alone when no option has an icon", async () => {
    const { wrapper, button, items } = renderDropdown(
      [
        { value: "daily", label: "Day(s)" },
        { value: "weekly", label: "Week(s)" },
      ],
      "weekly"
    )

    expect(button.text()).toBe("Week(s)")
    expect(items.map((item) => item.text())).toEqual(["Day(s)", "Week(s)"])
    expect(wrapper.find(".option-icon").exists()).toBe(false)

    await items[0].trigger("click")
    expect(wrapper.emitted("update:modelValue")).toEqual([["daily"]])
  })

  it("shows an icon of the icon library before the label", () => {
    const { button, items } = renderDropdown(
      [
        { value: "user", label: "Person", icon: "user" },
        { value: "wallet", label: "Wallet", icon: "wallet" },
      ],
      "wallet"
    )

    const icons = items.map((item) =>
      item.get(".option-icon .fa-icon-stub").attributes("icon")
    )
    expect(icons).toEqual(["user", "wallet"])
    expect(items.map((item) => item.text())).toEqual(["Person", "Wallet"])
    expect(button.get(".option-icon .fa-icon-stub").attributes("icon")).toBe(
      "wallet"
    )
    expect(button.text()).toBe("Wallet")
  })

  it("uses the image when an option also has an icon", () => {
    const { button, items } = renderDropdown(
      [{ value: "user", label: "Person", icon: "user", image: "/avatar.png" }],
      "user"
    )

    for (const element of [button, items[0]]) {
      const icon = element.get(".option-icon")
      expect(icon.get("img").attributes("src")).toBe("/avatar.png")
      expect(icon.find(".fa-icon-stub").exists()).toBe(false)
    }
  })

  it("keeps the labels aligned when only some options have an icon", () => {
    const { button, items } = renderDropdown(
      [
        { value: "user", label: "Person", icon: "user" },
        { value: "other", label: "Other" },
      ],
      "other"
    )

    expect(items[0].find(".option-icon .fa-icon-stub").exists()).toBe(true)
    expect(items[1].get(".option-icon").element.children).toHaveLength(0)
    expect(button.find(".option-icon").exists()).toBe(false)
  })
})
