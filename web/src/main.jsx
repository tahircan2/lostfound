import { createRoot } from "react-dom/client";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import "@fontsource-variable/geist";
import "@astryxdesign/core/reset.css";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import "./style.css";
import { startAuth } from "./auth";
import { track } from "./analytics";
import App from "./App";

const { account, justSignedIn } = await startAuth();
if (justSignedIn) track("sign_in", { method: "entra" });
createRoot(document.getElementById("root")).render(
  <Theme theme={neutralTheme} mode="dark">
    <App account={account} />
  </Theme>,
);
