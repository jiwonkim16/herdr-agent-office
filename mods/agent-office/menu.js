// The Menu block: spaces as a double-bordered RPG-style list (click = go, right-click = space menu, + = new space).
import { div } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { spaces, run, openOverlay, theme, shared } from "herdr";
import { menuRows, isRail } from "./party-logic.js";

const HEADER_H = 22;
const ROW_H = 18;
const SELECTED = "#ffe08a";
// The default spaces mod's palette for the color names in shared("space.colors").
const MARK = { ansi6: "#22a99a", ansi3: "#e3814f", ansi4: "#5b8def", ansi5: "#8b7cf6", ansi2: "#3fae6a", ansi1: "#d9649a" };

export default class Menu {
  init() {
    this.width = undefined;
    this.scroll = ScrollHandle.new();
    this.revealed = undefined;
  }

  render(cx) {
    const t0 = theme();
    const t = { ...t0, chip: /^#[0-9a-f]{8}$/i.test(t0.chrome) ? t0.chrome.slice(0, 7) : t0.chrome };
    const sp = spaces();
    const rows = menuRows(sp, sp.find((s) => s.active)?.id);
    const rail = this.width !== undefined && isRail(this.width);
    const colors = shared("space.colors") ?? {};
    const fill = (id) => {
      const c = colors[id] ?? "ansi6";
      return c.startsWith("#") ? c : MARK[c] ?? t[c];
    };
    const at = rows.findIndex((r) => r.current);
    if (rows[at]?.id !== this.revealed) {
      this.revealed = rows[at]?.id;
      if (at >= 0) this.scroll.scroll_to_item(at);
    }

    const root = v_flex().id("menu-root").size_full().min_h(0).p(4).bg(t.chrome).on_size_change((size, cx) => {
      if (size.width !== this.width) {
        this.width = size.width;
        cx.notify();
      }
    });
    if (rail) {
      const cur = rows[at];
      return root.child(
        div().id("menu-rail").flex().items_center().justify_center().size_full().text_size(14).text_color(SELECTED).tooltip(cur?.name ?? "").child([...(cur?.name ?? "")][0] ?? ""),
      );
    }
    const box = (kids) =>
      v_flex().size_full().min_h(0).p(2).rounded(5).border(1).border_color(t.ansi8).bg(t.chip).child(
        v_flex().size_full().min_h(0).rounded(3).border(1).border_color(t.ansi8).children(kids),
      );
    return root.child(
      box([
        h_flex()
          .h(HEADER_H)
          .flex_none()
          .px(8)
          .items_center()
          .justify_between()
          .child(div().text_size(11.5).font_medium().text_color(t.muted).child("MENU"))
          .child(div().id("menu-new").px(6).text_size(13).text_color(t.dim).cursor_pointer().hover((s) => s.text_color(t.foreground)).on_click(() => run("space.new")).child("+")),
        v_flex()
          .id("menu-list")
          .flex_1()
          .min_h(0)
          .px(4)
          .overflow_y_scrollbar()
          .track_scroll(this.scroll)
          .children(
            rows.map((r) =>
              h_flex()
                .id(`menu-${r.id}`)
                .h(ROW_H)
                .flex_none()
                .gap(4)
                .px(4)
                .items_center()
                .rounded(3)
                .cursor_pointer()
                .hover((s) => s.bg(t.hover))
                .on_click(() => run("space.select", { id: r.id }))
                .on_mouse_down("right", () => openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: r.id } } }))
                .child(div().w(8).flex_none().text_size(10).text_color(SELECTED).child(r.current ? "▶" : ""))
                .child(div().size(6).flex_none().rounded_full().bg(fill(r.id)))
                .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(r.current ? SELECTED : t.foreground).child(r.name)),
            ),
          ),
      ]),
    );
  }
}
