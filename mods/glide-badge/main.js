import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { theme, props, setShared } from "herdr";

const text = (value) => (typeof value === "string" ? value : "");

export default class GlideBadge extends View {
  render() {
    const t = theme();
    const p = props() ?? {};
    if (p.measure) {
      return div()
        .id("glide-measure")
        .size_full()
        .on_size_change((size) => setShared("glide.window", { width: size.width, height: size.height, at: Date.now() }));
    }
    if (p.edge) {
      return div().id("glide-edge").size_full().bg(t.accent).loop("opacity", { from: 0.45, to: 1, period: 1400 });
    }
    const badge = p.badge ?? {};
    return h_flex()
      .id("glide-badge")
      .size_full()
      .gap(8)
      .px(10)
      .rounded(8)
      .bg(t.popover)
      .border(1)
      .border_color(t.accent)
      .text_size(12)
      .items_center()
      .child(div().w(6).h(6).rounded(999).bg(t.accent).loop("opacity", { from: 0.35, to: 1, period: 1400 }))
      .child(div().flex_none().font_semibold().text_color(t.accent).child(text(badge.title)))
      .child(div().flex_1().truncate().text_color(t.muted).child(text(badge.hint)));
  }
}
