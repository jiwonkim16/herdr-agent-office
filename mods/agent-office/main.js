// One mod, several roles: the layout gives each copy props { role }. Unknown or missing role = the Office block.
import { View } from "gpui-kit";
import { props } from "herdr";
import Office from "./office.js";
import Party from "./party.js";
import Menu from "./menu.js";
import Dialogue from "./dialogue.js";

const ROLES = { office: Office, party: Party, menu: Menu, dialogue: Dialogue };

export default class AgentOffice extends View {
  init(p, cx) {
    const R = ROLES[(props() ?? p)?.role] ?? Office;
    this.role = new R();
    this.role.init?.(p, cx);
  }

  close(cx) {
    return this.role.close?.(cx);
  }

  render(cx) {
    return this.role.render(cx);
  }
}
