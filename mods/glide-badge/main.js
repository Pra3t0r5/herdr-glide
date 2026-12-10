import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, props } from "herdr";

const text = (value) => (typeof value === "string" ? value : "");

export default class GlideBadge extends View {
  render() {
    const t = theme();
    const badge = props()?.badge ?? {};
    return h_flex()
      .id("glide-badge")
      .size_full()
      .gap(8)
      .px(12)
      .py(7)
      .rounded(999)
      .bg(t.popover)
      .border(1)
      .border_color(t.accent)
      .text_size(12)
      .items_center()
      .child(div().w(7).h(7).rounded(999).bg(t.accent))
      .child(div().flex_none().font_semibold().text_color(t.foreground).child(`Glide · ${text(badge.title)}`))
      .child(div().flex_1().truncate().text_color(t.muted).child(text(badge.hint)));
  }
}
