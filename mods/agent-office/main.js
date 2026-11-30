// One mod, several roles: the layout gives each copy props { role }. Unknown or missing role = the Office block.
import { View, div } from "gpui-kit";
import { h_flex } from "gpui-base";
import { props, theme } from "herdr";
import Office from "./office.js";
import Party from "./party.js";

// Placeholder boxes until the menu and dialogue roles exist, so their blocks don't fall back to the Office.
const titled = (title) =>
  class {
    render() {
      const t = theme();
      return h_flex().size_full().px(16).bg(t.chrome).border_t(1).border_color(t.border).child(div().text_size(11.5).text_color(t.muted).child(title));
    }
  };

const ROLES = { office: Office, party: Party, menu: titled("MENU"), dialogue: titled("") };

export default class AgentOffice extends View {
  init(p, cx) {
    const R = ROLES[(props() ?? p)?.role] ?? Office;
    this.role = new R();
    this.role.init?.(p, cx);
  }

  render(cx) {
    return this.role.render(cx);
  }
}
