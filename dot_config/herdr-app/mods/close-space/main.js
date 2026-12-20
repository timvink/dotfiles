// Alt+q (keys.json): mods/close for the whole space. A key can only open a
// mod, not hand it props, and a mod can't import from another mod's folder,
// so this relays: it opens mods/close with scope "space" and closes itself.

import { View, div } from "gpui-kit";
import { openOverlay, closeOverlay, props, checking } from "herdr";

export default class CloseSpace extends View {
  init() {
    if (checking()) return;
    openOverlay({ mod: "close", props: { scope: "space" }, kind: "popup", at: "top", width: 1, height: 1, frame: "none" });
    closeOverlay(props().overlay);
  }

  render() {
    return div();
  }
}
