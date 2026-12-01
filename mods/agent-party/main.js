// One mod, several roles: the layout gives each copy props { role }. Unknown or missing role = an empty element.
import { View, div } from "gpui-kit";
import { props, nextCommand, setShared, checking } from "herdr";
import Party from "./party.js";
import Menu from "./menu.js";
import Dialogue, { PRIVATE_KEY } from "./dialogue.js";
import Picker from "./picker.js";

const ROLES = { party: Party, menu: Menu, dialogue: Dialogue, picker: Picker };

export default class AgentOffice extends View {
  init(p, cx) {
    const R = ROLES[(props() ?? p)?.role];
    this.role = R ? new R() : null;
    this.role?.init?.(p, cx);
    // Palette "대사 창: 대화 내용 숨기기/보이기". Any shown copy may get them, so they set rather than toggle.
    if (!checking())
      cx.spawn(async (cx) => {
        for (;;) {
          const c = await nextCommand();
          if (c === "dialogue-hide" || c === "dialogue-show") setShared(PRIVATE_KEY, c === "dialogue-hide");
          cx.notify();
        }
      });
  }

  close(cx) {
    return this.role?.close?.(cx);
  }

  render(cx) {
    return this.role ? this.role.render(cx) : div();
  }
}
