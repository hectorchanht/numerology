// 流年相關路由的緩存跨年行為。
import { BIRTH, setup, newYearTest } from "./helpers/aiRouteSuite.mjs";

setup("report", "fortune", "chat");
newYearTest("report", { input: BIRTH, section: "crosssystem" });
newYearTest("fortune", { input: BIRTH });
newYearTest("chat", { input: BIRTH, question: "事業如何" });
